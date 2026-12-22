"use client";

// The header's account area (Shipsite's starter; the site's engineer owns the file once it is in the tree).
// Owner, 2026-12-04 (bpmfinderonline.com): "Sign-in usually sits at the top right, isn't it? I signed in successfully
// and nothing changed." Render <AccountArea /> at the header's right end, after the nav links, and
// <AccountArea layout="list" /> in the phone menu. Its look is the site's: the CSS variables its globals.css defines
// (--accent, --on-accent, --surface, --text, --text-muted, --line, --radius, --radius-control); every word is a prop.
//
//   - Signed out: one "Sign in" control (data-shipsite-google-login) from GET /api/auth/config: ready, a link to
//     /api/auth/google/start?returnTo=<this page>; not ready or no answer, a disabled "Sign-in coming soon" button.
//   - Signed in: the avatar (the Google picture, else the initial) and the name or the email before the @
//     (data-shipsite-account), opening a menu: the plan, Manage subscription (/api/pay/portal) for a subscriber or
//     Upgrade (/pricing/) on the free plan, and Sign out (POST /api/auth/logout with X-Requested-With: fetch,
//     data-shipsite-sign-out — a button that fetches, never a bare link to the API).
//   - The state is read from GET /api/auth/me on every page load and on pageshow (a page restored by Back), so the page
//     the Google sign-in returns to shows the account at once, with no manual refresh. /api/auth/me is asked only
//     while the readable shipsite_session_hint cookie says a session is stored: a signed-out visit logs no 401.
//   - Signing in is itself visible (2026-12-20 inspection: pressing Sign in on /pricing/ returned to a page that showed
//     nothing): the press shows an opening notice at once; the page it returns to reads the Worker's ?sign_in=<reason>
//     status (backend/auth.mjs) and says cancelled / unavailable / failed beside the control; a return with no status
//     at all is covered by a tab-local stamp of the press, which also reports a return that comes back signed in. The
//     status leaves the address bar, so a refresh does not replay the notice.
//
// The Worker's side (read_plan("owner-accounts.md"), sign-in): GET /api/auth/me answers
// {"signedIn": true, "user": {"email", "name", "picture"}, "plan": "<tier id>"|"free", "subscription": true|false}
// for a session, 401 without one; POST /api/auth/logout ends it and clears both cookies — and answers 303 to the
// home page when the request is a browser navigation (a form post or link, an Accept for text/html, no fetch
// marker), so signing out never leaves a raw {"ok":true} page on screen; a fetch keeps the JSON answer.

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";

export type AccountUser = { email: string; name: string | null; picture: string | null };
export type Account =
  | { status: "loading" }
  | { status: "signed-out"; signInReady: boolean }
  | { status: "signed-in"; user: AccountUser; plan: string; subscription: boolean };

const HINT_COOKIE = "shipsite_session_hint";

/** A press of Sign in leaves this tab-local stamp, so the page sign-in returns to can tell a fresh attempt from an
 * ordinary page load, even when the return carries no status of its own. */
const ATTEMPT_KEY = "shipsite_sign_in_attempt";
const ATTEMPT_TTL_MS = 10 * 60_000;
/** The Worker's ?sign_in= reasons that mean sign-in cannot start, rather than failed midway (backend/auth.mjs). */
const UNAVAILABLE_REASONS = new Set(["google_auth_not_configured", "invalid_origin"]);
type SignInNote = { tone: "busy" | "ok" | "info" | "bad"; text: string };

let current: Account = { status: "loading" };
let pending: Promise<void> | null = null;
const listeners = new Set<() => void>();
const publish = (next: Account) => { current = next; listeners.forEach((listener) => listener()); };

function hasSessionHint(): boolean {
  return typeof document !== "undefined" && document.cookie.split(";").some((part) => part.trim().startsWith(`${HINT_COOKIE}=`));
}

function clearSessionHint(): void {
  try { document.cookie = `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`; } catch { /* no cookie access */ }
}

/** The signed-in user in an account answer, whatever its envelope ({data: …}, signedIn or authenticated). */
export function accountOf(body: unknown): { user: AccountUser; plan: string; subscription: boolean } | null {
  const outer = body && typeof body === "object" ? body as Record<string, unknown> : null;
  const data = outer && outer.data && typeof outer.data === "object" ? outer.data as Record<string, unknown> : outer;
  if (!data || data.signedIn === false || data.authenticated === false) return null;
  const raw = data.user && typeof data.user === "object" ? data.user as Record<string, unknown> : null;
  const email = String(raw?.email ?? data.email ?? "").trim();
  if (!email && !raw?.name) return null;
  const plan = String(data.plan ?? raw?.plan ?? "free").trim() || "free";
  return {
    user: { email, name: raw?.name ? String(raw.name) : null, picture: typeof raw?.picture === "string" && /^https:\/\//.test(raw.picture) ? raw.picture : null },
    plan,
    subscription: data.subscription === true || (data.subscription === undefined && plan !== "free"),
  };
}

async function readAccount(): Promise<void> {
  const readiness = fetch("/api/auth/config", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" })
    .then((response) => response.ok ? response.json() : null).then((body) => Boolean(body?.sign_in_ready)).catch(() => false);
  if (hasSessionHint()) {
    try {
      const response = await fetch("/api/auth/me", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" });
      const signedIn = response.ok ? accountOf(await response.json().catch(() => null)) : null;
      if (signedIn) { publish({ status: "signed-in", ...signedIn }); return; }
      if (response.status === 401) clearSessionHint();
    } catch { /* read as signed out */ }
  }
  publish({ status: "signed-out", signInReady: await readiness });
}

/** The account as last read (loading until the first read ends). */
export function accountNow(): Account {
  return current;
}

/** Reads the account again (after a sign-in or sign-out elsewhere on the page). */
export function refreshAccount(): Promise<void> {
  pending ??= readAccount().finally(() => { pending = null; });
  return pending;
}

/** Ends the session: the Worker clears its cookies, the header shows Sign in again at once. The fetch marker keeps the JSON answer — this is a button that fetches, never a bare link to the API. */
export async function signOut(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "x-requested-with": "fetch" } }).then((response) => response.body?.cancel()).catch(() => undefined);
  clearSessionHint();
  publish({ status: "signed-out", signInReady: true });
}

/** The visitor's account, read once per page load and shared by every caller (the header, the phone menu, a paywall). */
export function useAccount(): Account {
  const account = useSyncExternalStore(
    (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    () => current,
    () => ({ status: "loading" }) as Account,
  );
  useEffect(() => {
    if (current.status === "loading") void refreshAccount();
    const restored = (event: PageTransitionEvent) => { if (event.persisted) void refreshAccount(); };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, []);
  return account;
}

export type AccountAreaLabels = {
  signIn: string;
  comingSoon: string;
  signOut: string;
  manage: string;
  upgrade: string;
  /** The menu button's accessible name, e.g. "Account". */
  account: string;
  /** The plan line, e.g. (plan) => `Plan: ${plan}`; the plan id is mapped to its name by planName. */
  plan: (planName: string) => string;
  /** Shown the moment Sign in is pressed, while the browser is on its way to Google (the redirect prompt). */
  opening: string;
  /** Returned with ?sign_in=cancelled: the visitor stopped sign-in and is still signed out. */
  cancelled: string;
  /** Returned with any other ?sign_in=<reason>, or back with no status at all: sign-in did not complete. */
  failed: string;
  /** Returned with ?sign_in=google_auth_not_configured or ?sign_in=invalid_origin: sign-in cannot start. */
  unavailable: string;
  /** The page sign-in returns to, signed in. */
  signedIn: string;
};

const ENGLISH: AccountAreaLabels = {
  signIn: "Sign in", comingSoon: "Sign-in coming soon", signOut: "Sign out", manage: "Manage subscription", upgrade: "Upgrade",
  account: "Account", plan: (name) => `Plan: ${name}`,
  opening: "Opening Google sign-in… You will come back to this page.",
  cancelled: "Sign-in was cancelled, so you are still signed out. You can try again.",
  failed: "Sign-in did not complete. Please try again.",
  unavailable: "Sign-in is not available right now.",
  signedIn: "You are signed in.",
};

export type AccountAreaProps = {
  /** "menu" (the header: a button opening a small menu) or "list" (the phone menu: every item in a column). */
  layout?: "menu" | "list";
  labels?: Partial<AccountAreaLabels>;
  /** The plan's name for its id (the pricing contract's tier names); "free" → "Free" when absent. */
  planName?: (planId: string) => string;
  pricingHref?: string;
  portalHref?: string;
  className?: string;
};

const look: Record<string, CSSProperties> = {
  area: { position: "relative", display: "inline-flex", alignItems: "center", marginInlineStart: "auto" },
  list: { display: "grid", gap: "8px", width: "100%" },
  signIn: { display: "inline-flex", alignItems: "center", minHeight: "40px", padding: "8px 16px", border: "1px solid var(--accent, currentColor)", borderRadius: "var(--radius-control, 10px)", background: "var(--accent, transparent)", color: "var(--on-accent, inherit)", font: "inherit", fontWeight: 600, textDecoration: "none", whiteSpace: "nowrap", cursor: "pointer" },
  disabled: { opacity: 0.6, cursor: "not-allowed" },
  trigger: { display: "inline-flex", alignItems: "center", gap: "8px", minHeight: "40px", padding: "4px 10px 4px 4px", border: "1px solid var(--line, rgba(127, 127, 127, 0.35))", borderRadius: "999px", background: "transparent", color: "var(--text, inherit)", font: "inherit", cursor: "pointer", maxWidth: "220px" },
  avatar: { flex: "0 0 auto", display: "inline-grid", placeItems: "center", width: "32px", height: "32px", borderRadius: "999px", overflow: "hidden", background: "var(--accent, CanvasText)", color: "var(--on-accent, Canvas)", fontWeight: 700, fontSize: "0.875rem" },
  name: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  menu: { position: "absolute", insetInlineEnd: 0, top: "calc(100% + 8px)", zIndex: 50, display: "grid", gap: "2px", minWidth: "220px", padding: "8px", background: "var(--surface, Canvas)", color: "var(--text, CanvasText)", border: "1px solid var(--line, rgba(127, 127, 127, 0.35))", borderRadius: "var(--radius, 12px)", boxShadow: "0 12px 32px rgba(0, 0, 0, 0.16)" },
  meta: { margin: 0, padding: "6px 10px", fontSize: "0.875rem", color: "var(--text-muted, inherit)", overflowWrap: "anywhere" },
  /** The sign-in notice: floating below the control in the header row (the account menu's spot), in flow in the phone menu. */
  statusFloat: { position: "absolute", insetInlineEnd: 0, top: "calc(100% + 8px)", zIndex: 60, maxWidth: "300px", margin: 0, padding: "10px 12px", background: "var(--surface, Canvas)", color: "var(--text, CanvasText)", border: "1px solid var(--line, rgba(127, 127, 127, 0.35))", borderRadius: "var(--radius-control, 10px)", boxShadow: "0 12px 32px rgba(0, 0, 0, 0.16)", font: "inherit", fontSize: "0.875rem", lineHeight: 1.45, textAlign: "start", overflowWrap: "anywhere" },
  statusInline: { margin: 0, padding: "10px 12px", background: "var(--surface-alt, transparent)", color: "var(--text, inherit)", border: "1px solid var(--line, rgba(127, 127, 127, 0.35))", borderRadius: "var(--radius-control, 10px)", font: "inherit", fontSize: "0.875rem", lineHeight: 1.45, textAlign: "start", overflowWrap: "anywhere" },
  item: { display: "block", width: "100%", padding: "10px", border: "none", borderRadius: "var(--radius-control, 8px)", background: "transparent", color: "var(--text, inherit)", font: "inherit", textAlign: "start", textDecoration: "none", cursor: "pointer" },
};

/** The name a signed-in visitor is shown by: their name, else their email before the @. */
export function displayName(user: AccountUser): string {
  return (user.name?.trim() || user.email.split("@")[0] || user.email).slice(0, 40);
}

function Avatar({ user }: { user: AccountUser }) {
  const [broken, setBroken] = useState(false);
  return (
    <span aria-hidden="true" style={look.avatar}>
      {user.picture && !broken
        ? <img src={user.picture} alt="" width={32} height={32} referrerPolicy="no-referrer" onError={() => setBroken(true)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        : displayName(user).charAt(0).toUpperCase()}
    </span>
  );
}

/** The header's account area: Sign in, then the avatar and the account menu, from the visitor's account. */
export function AccountArea(props: AccountAreaProps) {
  return <AccountAreaView {...props} account={useAccount()} />;
}

/** The account area for a given account (what AccountArea renders; a page that already holds the account may use it). */
export function AccountAreaView({ account, layout = "menu", labels, planName, pricingHref = "/pricing/", portalHref = "/api/pay/portal", className }: AccountAreaProps & { account: Account }) {
  const words = { ...ENGLISH, ...labels };
  const [open, setOpen] = useState(false);
  const [here, setHere] = useState("/");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<SignInNote | null>(null);
  const menuId = useId();
  const root = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    // A return from Google carries the Worker's status in ?sign_in=<reason> (backend/auth.mjs): say what happened
    // where the visitor can see it, and take the status out of the address bar so a refresh does not replay it.
    const status = new URLSearchParams(window.location.search).get("sign_in");
    let search = window.location.search;
    if (status) {
      try { sessionStorage.removeItem(ATTEMPT_KEY); } catch { /* no session storage */ }
      const params = new URLSearchParams(search);
      params.delete("sign_in");
      const query = params.toString();
      search = query ? `?${query}` : "";
      try { window.history.replaceState(null, "", `${window.location.pathname}${search}${window.location.hash}`); } catch { /* keep the status in the address bar */ }
      setNote(status === "cancelled"
        ? { tone: "info", text: words.cancelled }
        : UNAVAILABLE_REASONS.has(status) ? { tone: "info", text: words.unavailable } : { tone: "bad", text: words.failed });
    }
    setHere(`${window.location.pathname}${search}`);
  }, [words.cancelled, words.unavailable, words.failed]);
  useEffect(() => {
    // No status in the address (an older Worker answering without one, or a stopped navigation): the stamp a press
    // left in this tab still says an attempt was made, and how it ended — signed in, or not.
    if (account.status === "loading") return;
    let stamp = 0;
    try {
      const raw = sessionStorage.getItem(ATTEMPT_KEY);
      if (raw) stamp = Number(raw);
      if (stamp) sessionStorage.removeItem(ATTEMPT_KEY);
    } catch { stamp = 0; }
    if (!stamp || Math.abs(Date.now() - stamp) > ATTEMPT_TTL_MS) return;
    setNote(account.status === "signed-in" ? { tone: "ok", text: words.signedIn } : { tone: "bad", text: words.failed });
  }, [account.status, words.signedIn, words.failed]);
  useEffect(() => {
    // Back into this page from Google (a page restored from the back/forward cache never received a status): the
    // account refresh decides how the open attempt ended — signed in, or not — and a press still waiting gets its answer.
    const restored = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      setBusy(false);
      let stamp = 0;
      try {
        const raw = sessionStorage.getItem(ATTEMPT_KEY);
        if (raw) stamp = Number(raw);
        if (stamp) sessionStorage.removeItem(ATTEMPT_KEY);
      } catch { stamp = 0; }
      const attempted = Boolean(stamp) && Math.abs(Date.now() - stamp) <= ATTEMPT_TTL_MS;
      void refreshAccount().then(() => {
        setNote((was) => accountNow().status === "signed-in"
          ? attempted ? { tone: "ok", text: words.signedIn } : was?.tone === "busy" ? null : was
          : attempted || was?.tone === "busy" ? { tone: "bad", text: words.failed } : was);
      });
    };
    window.addEventListener("pageshow", restored);
    return () => window.removeEventListener("pageshow", restored);
  }, [words.signedIn, words.failed]);
  const start = () => {
    // The control stays usable while the browser opens Google: this notice is the visible answer to the press.
    setBusy(true);
    setNote({ tone: "busy", text: words.opening });
    try { sessionStorage.setItem(ATTEMPT_KEY, String(Date.now())); } catch { /* no session storage */ }
  };
  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", escape); };
  }, [open]);
  const leave = useCallback(() => { setOpen(false); void signOut(); }, []);
  // The visible answer to a press and to a return: opening, signed in, cancelled, unavailable or failed.
  const base = layout === "list" ? look.statusInline : look.statusFloat;
  const notice = note ? <p role="status" data-shipsite-sign-in-status={note.tone} style={note.tone === "bad" ? { ...base, color: "var(--bad, #92002c)" } : base}>{note.text}</p> : null;

  if (account.status !== "signed-in") {
    const ready = account.status === "signed-out" && account.signInReady;
    return (
      <div ref={root} className={className} data-shipsite-account="signed-out" style={layout === "list" ? look.list : look.area}>
        {ready
          ? <a href={`/api/auth/google/start?returnTo=${encodeURIComponent(here)}`} data-shipsite-google-login="true" aria-busy={busy || undefined} onClick={start} style={look.signIn}>{words.signIn}</a>
          : <button type="button" disabled data-shipsite-google-login="true" style={{ ...look.signIn, ...look.disabled }}>{account.status === "loading" ? words.signIn : words.comingSoon}</button>}
        {notice}
      </div>
    );
  }

  const { user, plan, subscription } = account;
  const shownPlan = planName?.(plan) ?? (plan === "free" ? "Free" : plan.charAt(0).toUpperCase() + plan.slice(1));
  const items = (
    <>
      <p style={look.meta}>{user.email}<br />{words.plan(shownPlan)}</p>
      {subscription
        ? <a href={portalHref} data-shipsite-billing-portal="true" style={look.item}>{words.manage}</a>
        : plan === "free" ? <a href={pricingHref} style={look.item}>{words.upgrade}</a> : null}
      <button type="button" data-shipsite-sign-out="true" onClick={leave} style={look.item}>{words.signOut}</button>
    </>
  );
  if (layout === "list") {
    return (
      <div ref={root} className={className} data-shipsite-account="signed-in" style={look.list}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}><Avatar user={user} /><span style={look.name}>{displayName(user)}</span></span>
        {items}
        {notice}
      </div>
    );
  }
  return (
    <div ref={root} className={className} data-shipsite-account="signed-in" style={look.area}>
      <button type="button" aria-expanded={open} aria-controls={menuId} aria-label={`${words.account}: ${displayName(user)}`} onClick={() => setOpen((was) => !was)} style={look.trigger}>
        <Avatar user={user} />
        <span style={look.name}>{displayName(user)}</span>
      </button>
      {open ? <div id={menuId} style={look.menu}>{items}</div> : null}
      {notice}
    </div>
  );
}
