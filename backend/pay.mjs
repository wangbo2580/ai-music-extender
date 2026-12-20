// Waffo hosted checkout, webhook and status. Keys are read from env only (test keys on the preview).
import { WaffoPancake, verifyWebhook } from '@waffo/pancake-ts';
import { planAndUsage } from './auth.mjs';

const CATALOG = { single: { amount: 7.99, uses: 3, name: 'Single-Track Advanced Edit' }, credits: { amount: 9.99, uses: 10, name: 'Continuation Credits Pack' } };
const id = (p) => p + crypto.randomUUID().replaceAll('-', '').slice(0, 20);
const now = () => new Date().toISOString();

function setup(env) {
  const preview = env.SHIPSITE_ENVIRONMENT !== 'production';
  const merchantId = preview ? env.PAYMENT_TEST_MERCHANT_ID || env.PAYMENT_MERCHANT_ID : env.PAYMENT_MERCHANT_ID;
  const privateKey = preview ? env.PAYMENT_TEST_PRIVATE_KEY || env.PAYMENT_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY;
  const keysBound = Boolean(merchantId && privateKey && env.WAFFO_STORE_ID);
  const client = keysBound ? new WaffoPancake({ merchantId, privateKey }) : null;
  return { preview, mode: preview ? 'test' : 'live', keysBound, client, projectId: env.SHIPSITE_PROJECT_ID || '' };
}

/** List the store's one-time products via Waffo's GraphQL API (no REST list endpoint). */
async function listProducts(client, storeId) {
  const res = await client.graphql.query({
    query: `query($id: String!) { onetimeProducts(storeId: $id, limit: 50) { id name status metadata } }`,
    variables: { id: storeId },
  });
  const list = res?.data?.onetimeProducts || [];
  return list.map((p) => {
    let meta = p?.metadata;
    if (typeof meta === 'string') { try { meta = JSON.parse(meta); } catch { meta = {}; } }
    return { id: p?.id || '', metadata: meta || {} };
  });
}

async function products(env, s) {
  const out = { single: env.WAFFO_PRODUCT_SINGLE || '', credits: env.WAFFO_PRODUCT_CREDITS || '' };
  if (!s.client) return out;
  for (const tier of ['single', 'credits']) {
    if (out[tier]) continue;
    try {
      const found = await listProducts(s.client, env.WAFFO_STORE_ID);
      const hit = found.find((p) => p?.metadata && p.metadata.shipsite_project_id === s.projectId && p.metadata.shipsite_tier_id === tier);
      if (hit) { out[tier] = hit.id; continue; }
      const made = await s.client.onetimeProducts.create({
        storeId: env.WAFFO_STORE_ID,
        name: CATALOG[tier].name,
        prices: { USD: { amount: CATALOG[tier].amount.toFixed(2), taxCategory: 'digital_goods' } },
        metadata: { shipsite_project_id: s.projectId, shipsite_tier_id: tier },
      });
      const prod = made?.product;
      if (prod?.id && prod?.status !== 'published') { try { await s.client.onetimeProducts.publish({ id: prod.id }); } catch (e) { console.error('product_publish_failed', tier, e?.message || e); } }
      out[tier] = prod?.id || '';
    } catch (e) { console.error('product_lookup_failed', tier, e?.message || e); }
  }
  return out;
}

async function entitlement(env, sub) {
  const { results } = await env.DB.prepare('SELECT plan, uses_left FROM shipsite_entitlements WHERE user_sub = ?').bind(sub).all();
  const left = (p) => results.filter((e) => e.plan === p).reduce((n, e) => n + Math.max(0, e.uses_left), 0);
  return { single: left('single'), credits: left('credits') };
}

/** Atomic, idempotent grant keyed by order (store + mode are on the order row). */
export async function grantOrder(env, orderId, providerOrderId, mode, storeId) {
  const o = (await env.DB.prepare('SELECT * FROM shipsite_orders WHERE id = ?').bind(orderId).first());
  if (!o) return null;
  await env.DB.prepare("UPDATE shipsite_orders SET status='paid', paid_at=COALESCE(paid_at,?), provider_order_id=COALESCE(?,provider_order_id), events=json_insert(events,'$[#]',?) WHERE id=?")
    .bind(now(), providerOrderId || null, JSON.stringify({ at: now(), name: 'purchase', mode, store_id: storeId || '' }), orderId).run();
  await env.DB.prepare('INSERT OR IGNORE INTO shipsite_entitlements(id,user_sub,plan,order_id,mode,store_id,uses_total,uses_left,granted_at) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(id('ent_'), o.user_sub, o.plan, orderId, mode || o.mode, storeId || o.store_id || null, CATALOG[o.plan].uses, CATALOG[o.plan].uses, now()).run();
  await env.DB.prepare("UPDATE shipsite_orders SET granted_at=COALESCE(granted_at,?) WHERE id=?").bind(now(), orderId).run();
  return o;
}

async function settle(env, s, o) {
  // Server-side check of the original checkout with this environment's credentials.
  if (!s.client || !o.provider_checkout_id) return false;
  try {
    const r = await s.client.checkout.sessions.get(o.provider_checkout_id);
    if (r?.status === 'completed' && r?.orderId) { await grantOrder(env, o.id, r.orderId, s.mode, env.WAFFO_STORE_ID); return true; }
  } catch (e) { console.error('settle_failed', e?.message || e); }
  return false;
}

const orderView = (o) => o && { id: o.id, plan: o.plan, status: o.granted_at ? 'granted' : o.status, amount_usd: o.amount_usd, period: o.period, mode: o.mode, created_at: o.created_at, paid_at: o.paid_at };

export async function payRoute(request, env, ctx, path, url, json, user) {
  const s = setup(env);
  if (path === '/api/pay/webhook') {
    if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' });
    if (!s.keysBound) return json(503, { error: 'payment_keys_missing' });
    const body = await request.text();
    let event = null;
    try { event = verifyWebhook(body, Object.fromEntries(request.headers), { environment: s.preview ? 'test' : 'live' }); } catch { event = null; }
    if (!event || !event.eventType) return json(400, { error: 'invalid_signature' });
    if (event.storeId && env.WAFFO_STORE_ID && String(event.storeId) !== String(env.WAFFO_STORE_ID)) return json(400, { error: 'store_mismatch' });
    const d = event.data || {};
    const type = event.eventType;
    ctx.waitUntil((async () => {
      try {
        const providerOrderId = d.orderId || d.order?.id || d.id || null;
        const byProvider = providerOrderId ? await env.DB.prepare('SELECT id, plan, amount_usd FROM shipsite_orders WHERE provider_order_id = ?').bind(String(providerOrderId)).first() : null;
        const o = byProvider || (d.sessionId ? await env.DB.prepare('SELECT id, plan, amount_usd FROM shipsite_orders WHERE provider_checkout_id = ?').bind(String(d.sessionId)).first() : null) || (d.orderMerchantExternalId ? { id: String(d.orderMerchantExternalId) } : null);
        if (!o) return;
        if (type === 'order.completed' || type === 'checkout.completed') {
          if (type === 'checkout.completed' && d.status !== 'completed') return;
          await grantOrder(env, o.id, providerOrderId, event.mode || s.mode, event.storeId);
          await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)').bind(id('evt_'), 'purchase', '/pricing/', JSON.stringify({ plan: o.plan || null, amount_usd: typeof o.amount_usd === 'number' ? o.amount_usd : null, mode: event.mode || s.mode }), now(), '').run().catch(() => {});
        } else if (type === 'refund.succeeded') {
          await env.DB.prepare("UPDATE shipsite_entitlements SET uses_left=0 WHERE order_id=?").bind(o.id).run();
          await env.DB.prepare("UPDATE shipsite_orders SET status='refunded' WHERE id=?").bind(o.id).run();
          await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)').bind(id('evt_'), 'refund', '/refund/', JSON.stringify({ plan: o.plan || null, amount_usd: typeof o.amount_usd === 'number' ? o.amount_usd : null, mode: event.mode || s.mode }), now(), '').run().catch(() => {});
        }
      } catch (e) { console.error('webhook_failed', e?.message || e); }
    })());
    return json(200, { received: true });
  }

  const me = await user();
  if (path === '/api/pay/plan') {
    // Every caller gets the limits of their own plan (free for a signed-out visitor),
    // from the same numbers the Worker enforces (backend/auth.mjs planAndUsage).
    const state = me ? await planAndUsage(env, me.sub) : { plan: 'free', usage: { single: 0, credits: 0, maxSeconds: 15 } };
    return json(200, { signedIn: Boolean(me), plan: state.plan, usage: state.usage, limits: {
      plan: state.plan,
      continuation_seconds_per_edit: state.usage.maxSeconds,
      variants_per_edit: 2,
      advanced_edits_left: state.usage.single,
      continuation_edits_left: state.usage.credits,
    }, plans: {
      free: { price_usd: 0, continuation_seconds_per_edit: 15, variants_per_edit: 2 },
      single: { price_usd: CATALOG.single.amount, advanced_edits: CATALOG.single.uses },
      credits: { price_usd: CATALOG.credits.amount, continuation_edits: CATALOG.credits.uses, continuation_seconds_per_edit: 30 },
    } });
  }
  if (path === '/api/pay/status') {
    const prods = await products(env, s);
    const base = { keysBound: s.keysBound, ready: s.keysBound, mode: s.keysBound ? s.mode : 'setup', project: s.projectId, products: prods };
    if (!me) return json(200, { ...base, status: 'none', plan: 'free' });
    let o = null;
    const wanted = url.searchParams.get('order');
    if (wanted && /^[A-Za-z0-9_\-]{6,64}$/.test(wanted)) o = await env.DB.prepare('SELECT * FROM shipsite_orders WHERE id=? AND user_sub=?').bind(wanted, me.sub).first();
    if (!o) o = await env.DB.prepare('SELECT * FROM shipsite_orders WHERE user_sub=? ORDER BY created_at DESC LIMIT 1').bind(me.sub).first();
    if (!o) return json(200, { ...base, status: 'none', plan: 'free' });
    if (o.status !== 'paid' && o.status !== 'refunded') await settle(env, s, o);
    const fresh = await env.DB.prepare('SELECT * FROM shipsite_orders WHERE id=?').bind(o.id).first();
    return json(200, { ...base, order: orderView(fresh), status: fresh.granted_at ? 'paid' : fresh.status, plan: fresh.granted_at ? fresh.plan : 'free' });
  }
  if (path === '/api/pay/portal') {
    if (!me) {
      const accept = request.headers.get('Accept') || '';
      if (accept.includes('text/html') && !request.headers.has('x-requested-with')) return new Response(null, { status: 302, headers: { Location: '/api/auth/google/start?returnTo=' + encodeURIComponent('/api/pay/portal/'), 'Cache-Control': 'no-store' } });
      return json(401, { error: 'not_signed_in' });
    }
    const { results } = await env.DB.prepare('SELECT * FROM shipsite_orders WHERE user_sub=? ORDER BY created_at DESC LIMIT 50').bind(me.sub).all();
    return json(200, { orders: results.map(orderView), usage: await entitlement(env, me.sub), subscription: false, renewal: 'one-time, no renewal' });
  }
  if (path === '/api/pay/return') {
    const order = url.searchParams.get('order');
    if (!me || !order || !/^[A-Za-z0-9_\-]{6,64}$/.test(order)) return Response.redirect(new URL('/pricing/', url.origin), 303);
    const o = await env.DB.prepare('SELECT * FROM shipsite_orders WHERE id=? AND user_sub=?').bind(order, me.sub).first();
    if (o) await settle(env, s, o);
    return Response.redirect(new URL('/pricing/?order=' + order, url.origin), 303);
  }
  if (path === '/api/pay/checkout') {
    const plan = url.searchParams.get('plan');
    if (!CATALOG[plan]) return json(400, { error: 'unknown_plan' });
    if (/bot|crawl|spider|slurp/i.test(request.headers.get('user-agent') || '')) return json(403, { error: 'forbidden_crawler' });
    if (!me) return new Response(null, { status: 302, headers: { Location: '/api/auth/google/start?returnTo=' + encodeURIComponent('/api/pay/checkout?plan=' + plan), 'Cache-Control': 'no-store' } });
    if (!s.keysBound) return json(503, { error: 'payment_keys_missing' });
    const prods = await products(env, s);
    if (!prods[plan]) {
      await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)').bind(id('evt_'), 'checkout_error', '/pricing/', JSON.stringify({ plan, mode: s.mode, reason: 'product_unavailable' }), now(), me.sessionId || '').run().catch(() => {});
      return json(503, { error: 'product_unavailable' });
    }
    const orderId = id('ord_');
    await env.DB.prepare('INSERT INTO shipsite_orders(id,user_sub,email,plan,amount_usd,period,mode,provider,store_id,project_id,product_id,status,events,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(orderId, me.sub, me.email, plan, CATALOG[plan].amount, 'one-time', s.mode, 'waffo', env.WAFFO_STORE_ID || null, s.projectId || null, prods[plan], 'pending', JSON.stringify([{ at: now(), name: 'checkout_started' }]), now()).run();
    let r;
    try {
      r = await s.client.checkout.createSession({ productId: prods[plan], currency: 'USD', buyerEmail: me.email, successUrl: url.origin + '/api/pay/return?order=' + orderId, metadata: { order_id: orderId, project_id: s.projectId, tier_id: plan }, orderMerchantExternalId: orderId });
    } catch (e) {
      console.error('checkout_error', e?.message || e);
      await env.DB.prepare("UPDATE shipsite_orders SET status='failed', events=json_insert(events,'$[#]',?) WHERE id=?").bind(JSON.stringify({ at: now(), name: 'checkout_error' }), orderId).run();
      await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)').bind(id('evt_'), 'checkout_error', '/pricing/', JSON.stringify({ plan, mode: s.mode, reason: 'checkout_unavailable' }), now(), me.sessionId || '').run().catch(() => {});
      return json(502, { error: 'checkout_unavailable' });
    }
    await env.DB.prepare('UPDATE shipsite_orders SET provider_checkout_id=? WHERE id=?').bind(r?.sessionId || null, orderId).run();
    // The visitor is now on the payment page: record checkout_started in the
    // same events table the webhook records purchase and refund in, so the funnel
    // buy click -> payment page -> purchase is measurable end to end.
    await env.DB.prepare('INSERT INTO shipsite_events(id,name,path,props,occurred_at,sid) VALUES (?,?,?,?,?,?)').bind(id('evt_'), 'checkout_started', '/pricing/', JSON.stringify({ plan_id: plan, offer_id: url.searchParams.get('offer') || null, order_id: orderId, provider: 'waffo', amount_usd: CATALOG[plan].amount, mode: s.mode }), now(), me.sessionId || '').run().catch(() => {});
    if (request.headers.get('X-Shipsite-Checkout') === 'inline-v1') return json(200, { order: orderId, checkout_url: r.checkoutUrl });
    return new Response(null, { status: 302, headers: { Location: r.checkoutUrl, 'Cache-Control': 'no-store' } });
  }
  return json(404, { error: 'not_found' });
}
