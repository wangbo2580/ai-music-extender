// Google sign-in (Authorization Code + PKCE) and the site's session cookie.
// shipsite_session: opaque "<sid>.<hmac>" value, HttpOnly, Secure, SameSite=Lax, 30 days;
// only its SHA-256 hash is stored in shipsite_sessions. shipsite_session_hint is a readable,
// non-authenticating echo of the signed-in email for the header.
const COOKIE = "shipsite_session";
const HINT = "shipsite_session_hint";
const ALLOWED_HOSTS = new Set(["aimusicextender.tools", "ai-music-extender-preview.wbo861496.workers.dev"]);

const enc = new TextEncoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(s.length / 4) * 4, "=")), (c) => c.charCodeAt(0));

async function hmac(secret, value) {
  const k = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(value)));
}
export const sha256 = async (value) => b64(await crypto.subtle.digest("SHA-256", enc.encode(value)));
export const randomId = (n = 32) => crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "").slice(0, n - 32);

/** Record a sign-in step in shipsite_events, the same table the funnel's other
 * server-side steps (checkout_started, purchase) are written to. Never blocks the flow. */
const logEvent = (env, name, path, props) => env.DB
  .prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)')
  .bind(randomId(), name, path, JSON.stringify(props || {}), new Date().toISOString(), "")
  .run().catch(() => {});

function cookieSecret(env) {
  return `${env.GOOGLE_CLIENT_SECRET || ""}|${env.WAFFO_STORE_ID || ""}|shipsite-session-v1`;
}

async function readCookie(request, name) {
  for (const part of (request.headers.get("Cookie") || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}

/** The signed-in user of this request, or null. */
export async function currentUser(request, env) {
  const token = await readCookie(request, COOKIE);
  if (!token || token.length > 400) return null;
  const sid = token.split(".")[0];
  const hash = await sha256(token);
  const row = await env.DB.prepare(
    "SELECT s.id, s.expires_at, u.sub, u.email, u.name, u.picture FROM shipsite_sessions s JOIN shipsite_users u ON u.sub = s.user_sub WHERE (s.token_hash = ?1 OR (s.id = ?2 AND s.token_hash = ?1)) LIMIT 1"
  ).bind(hash, sid).first();
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return { sub: row.sub, email: row.email, name: row.name, picture: row.picture, sessionId: row.id };
}

function sessionCookie(token, maxAge) {
  return `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
function clearCookies() {
  return [`${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`, `${HINT}=; Path=/; Secure; SameSite=Lax; Max-Age=0`];
}

function safeReturnTo(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return "/";
  try { return new URL(value, "https://x").pathname + (new URL(value, "https://x").search || "") + (new URL(value, "https://x").hash || ""); } catch { return "/"; }
}

function redirectUri(url) {
  if (!ALLOWED_HOSTS.has(url.hostname)) return null;
  return `https://${url.hostname}/api/auth/google/callback`;
}

export async function authRoute(request, env, ctx, path, url, json) {
  const ready = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  if (path === "/api/auth/config") {
    if (request.method !== "GET") return json(405, { error: "method_not_allowed" });
    return json(200, { sign_in_ready: ready });
  }
  if (path === "/api/auth/me") {
    if (request.method !== "GET") return json(405, { error: "method_not_allowed" });
    const user = await currentUser(request, env);
    if (!user) return json(401, { signedIn: false });
    const { plan, usage } = await planAndUsage(env, user.sub);
    return json(200, { signedIn: true, user: { email: user.email, name: user.name, picture: user.picture }, plan, subscription: false, usage });
  }
  if (path === "/api/auth/logout") {
    if (request.method !== "POST") return json(405, { error: "method_not_allowed" });
    const user = await currentUser(request, env);
    if (user) await env.DB.prepare("DELETE FROM shipsite_sessions WHERE id = ?").bind(user.sessionId).run();
    const headers = new Headers({ "Cache-Control": "no-store" });
    for (const c of clearCookies()) headers.append("Set-Cookie", c);
    const accept = request.headers.get("Accept") || "";
    if (accept.includes("text/html") && !request.headers.has("x-requested-with")) {
      return new Response(null, { status: 303, headers: new Headers([...headers, ["Location", "/"]]) });
    }
    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: new Headers([...headers, ["Content-Type", "application/json"]]) });
  }
  if (path === "/api/auth/google/start") {
    if (!ready) {
      if (request.headers.has("x-requested-with") || !(request.headers.get("Accept") || "").includes("text/html")) return json(409, { error: "google_auth_not_configured" });
      // No Google credentials: send the browser back to the page it came from with a
      // sign_in=<reason> status instead of a bare redirect to /.
      const target = new URL(safeReturnTo(url.searchParams.get("returnTo")), url);
      target.searchParams.set("sign_in", "google_auth_not_configured");
      return Response.redirect(target, 302);
    }
    const redirect = redirectUri(url);
    if (!redirect) {
      // Host not allowed for the Google callback: a browser navigation gets the same
      // back-to-origin treatment with a status; fetch callers keep the JSON answer.
      if (request.headers.has("x-requested-with") || !(request.headers.get("Accept") || "").includes("text/html")) return json(400, { error: "invalid_origin" });
      const target = new URL(safeReturnTo(url.searchParams.get("returnTo")), url);
      target.searchParams.set("sign_in", "invalid_origin");
      return Response.redirect(target, 302);
    }
    const verifier = b64(crypto.getRandomValues(new Uint8Array(48)));
    const state = randomId();
    const returnTo = safeReturnTo(url.searchParams.get("returnTo"));
    await env.DB.prepare("INSERT INTO shipsite_oauth_states(id, return_to, verifier, created_at) VALUES (?,?,?,?)")
      .bind(state, returnTo, verifier, new Date().toISOString()).run();
    await logEvent(env, "sign_in_request", url.pathname, { return_to: returnTo });
    const challenge = await sha256(verifier);
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID, redirect_uri: redirect, response_type: "code", scope: "openid email profile",
      state, code_challenge: challenge, code_challenge_method: "S256", access_type: "online", prompt: "select_account",
    });
    const headers = new Headers({
      Location: `https://accounts.google.com/o/oauth2/v2/auth?${q}`,
      "Set-Cookie": `shipsite_oauth=${state}.${await hmac(cookieSecret(env), state)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
      "Cache-Control": "no-store",
    });
    return new Response(null, { status: 302, headers });
  }
  if (path === "/api/auth/google/callback") {
    const clear = "shipsite_oauth=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0";
    const state = url.searchParams.get("state") || "";
    const cookieState = (await readCookie(request, "shipsite_oauth")).split(".")[0];
    const sig = (await readCookie(request, "shipsite_oauth")).split(".")[1];
    const home = new URL("/", url);
    // The page the visitor started sign-in from is stored with the OAuth state, so a
    // cancelled or failed sign-in can return there with a ?sign_in=<reason> status
    // instead of bouncing to / with a status nothing displayed. Google includes the
    // state parameter even on cancel, so the origin page is known on that path too.
    const started = state ? await env.DB.prepare("SELECT return_to, verifier, created_at FROM shipsite_oauth_states WHERE id = ?").bind(state).first().catch(() => null) : null;
    const back = async (code) => {
      const target = new URL(safeReturnTo(started?.return_to), url);
      if (code) target.searchParams.set("sign_in", code);
      await logEvent(env, "sign_in_failed", "/api/auth/google/callback", { reason: code, return_to: target.pathname });
      return new Response(null, { status: 303, headers: { Location: target.href, "Set-Cookie": clear, "Cache-Control": "no-store" } });
    };
    // A cancelled or refused consent comes back as error=<reason>: report it as its
    // own "cancelled" status rather than a generic state mismatch.
    const googleError = url.searchParams.get("error");
    if (googleError) return back(googleError === "access_denied" ? "cancelled" : "provider_error");
    if (!ready || !state || state !== cookieState || !sig || sig !== await hmac(cookieSecret(env), state)) return back("state_mismatch");
    await env.DB.prepare("DELETE FROM shipsite_oauth_states WHERE id = ? OR created_at < ?").bind(state, new Date(Date.now() - 600000).toISOString()).run();
    if (!started || new Date(started.created_at).getTime() < Date.now() - 600000) return back("state_expired");
    const code = url.searchParams.get("code");
    if (!code) return back("missing_code");
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({ code, client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET, redirect_uri: redirectUri(url), grant_type: "authorization_code", code_verifier: started.verifier }),
    }).catch(() => null);
    const tokens = tokenRes && tokenRes.ok ? await tokenRes.json().catch(() => null) : null;
    if (!tokens?.id_token && !tokens?.access_token) return back("token_exchange_failed");
    let profile = null;
    if (tokens.access_token) {
      const r = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } }).catch(() => null);
      profile = r && r.ok ? await r.json().catch(() => null) : null;
    }
    if (!profile?.email) {
      try {
        const payload = JSON.parse(new TextDecoder().decode(unb64(tokens.id_token.split(".")[1])));
        profile = payload && payload.email ? { sub: payload.sub, email: payload.email, name: payload.name, picture: payload.picture, email_verified: payload.email_verified } : null;
      } catch { profile = null; }
    }
    if (!profile?.email || profile.email_verified === false) return back("no_verified_email");
    const now = new Date().toISOString();
    const sub = `google:${profile.sub}`;
    await env.DB.prepare("INSERT INTO shipsite_users(sub,email,name,picture,created_at) VALUES (?,?,?,?,?) ON CONFLICT(sub) DO UPDATE SET email=excluded.email, name=COALESCE(excluded.name, shipsite_users.name), picture=COALESCE(excluded.picture, shipsite_users.picture)")
      .bind(sub, String(profile.email).toLowerCase().slice(0, 254), typeof profile.name === "string" ? profile.name.slice(0, 120) : null, typeof profile.picture === "string" ? profile.picture.slice(0, 500) : null, now).run();
    const sid = randomId();
    const token = `${sid}.${await hmac(cookieSecret(env), sid)}`;
    const expires = new Date(Date.now() + 30 * 86400000).toISOString();
    await env.DB.prepare("INSERT INTO shipsite_sessions(id, token_hash, user_sub, user_email, created_at, expires_at) VALUES (?,?,?,?,?,?)")
      .bind(sid, await sha256(token), sub, String(profile.email).toLowerCase(), now, expires).run();
    await logEvent(env, "sign_in_complete", "/api/auth/google/callback", {});
    const headers = new Headers({ Location: `${home.origin}${started.return_to || "/"}`, "Cache-Control": "no-store" });
    headers.append("Set-Cookie", sessionCookie(token, 30 * 86400));
    headers.append("Set-Cookie", `${HINT}=${encodeURIComponent(String(profile.email).toLowerCase())}; Path=/; Secure; SameSite=Lax; Max-Age=${30 * 86400}`);
    headers.append("Set-Cookie", clear);
    return new Response(null, { status: 303, headers });
  }
  return json(404, { error: "not_found" });
}

/** Plan and remaining usage of a user: single -> 3 uses on one track, credits -> 10 credits. */
export async function planAndUsage(env, userSub) {
  const ents = await env.DB.prepare("SELECT id, plan, uses_total, uses_left, order_id FROM shipsite_entitlements WHERE user_sub = ? ORDER BY granted_at DESC").bind(userSub).all();
  const list = ents.results || [];
  const left = (plan) => list.filter((e) => e.plan === plan).reduce((n, e) => n + Math.max(0, e.uses_left), 0);
  const credits = left("credits"), single = left("single");
  return { plan: single > 0 ? "single" : credits > 0 ? "credits" : "free", usage: { single, credits, maxSeconds: single > 0 ? 45 : credits > 0 ? 30 : 15 } };
}
