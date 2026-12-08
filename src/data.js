import { sb, S, lsSet, toast, t, beep, maxQty } from './lib.js';

const listeners = new Set();
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function emit(kind, payload) { listeners.forEach(fn => { try { fn(kind, payload); } catch (e) { console.error(e); } }); }

/* ---------- auth ---------- */
/* Telegram Mini App context (opened from the bot) */
export const TGW = (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData) ? window.Telegram.WebApp : null;
const tgUserId = () => (TGW && TGW.initDataUnsafe && TGW.initDataUnsafe.user ? TGW.initDataUnsafe.user.id : null);

export async function initAuth() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) S.user = session.user;
  else if (TGW) { await tgWebAppLogin().catch(e => console.warn('tg login', e)); }
  if (!S.user) {
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) { S.authError = error.message; console.warn('anon sign-in', error.message); }
    else S.user = data.user;
  }
  await afterAuth();
  // inside Telegram: make sure we are logged in as *this* Telegram user (not a leftover anonymous one)
  if (TGW && !S.isSeller && tgUserId() && (!S.profile || Number(S.profile.tg_id) !== Number(tgUserId()))) {
    await tgWebAppLogin().catch(e => console.warn('tg login', e));
  }
  sb.auth.onAuthStateChange((ev, session) => {
    const prev = S.user && S.user.id;
    S.user = session ? session.user : null;
    if ((S.user && S.user.id) !== prev) setTimeout(() => afterAuth().then(() => emit('auth')), 0);
  });
}
async function exchange(token_hash) {
  const { data, error } = await sb.auth.verifyOtp({ token_hash, type: 'email' });
  if (error) throw error;
  S.user = data.user; await afterAuth();
}
export async function tgWebAppLogin() {
  const { data, error } = await sb.functions.invoke('tg', { body: { action: 'webapp_login', initData: TGW.initData } });
  if (error || !data || !data.token_hash) throw error || new Error('no token');
  await exchange(data.token_hash);
}
/* Browser: open the bot, user taps "Ha, kiraman", we poll until confirmed */
export async function tgLoginStart() {
  const { data, error } = await sb.functions.invoke('tg', { body: { action: 'login_start' } });
  if (error || !data || !data.url) throw error || new Error('no url');
  return data; // {code, url}
}
export function tgLoginPoll(code, onDone, onFail) {
  let stop = false; const t0 = Date.now();
  const tick = async () => {
    if (stop) return;
    if (Date.now() - t0 > 10 * 60e3) return onFail('expired');
    try {
      const { data } = await sb.functions.invoke('tg', { body: { action: 'login_poll', code } });
      if (data && data.status === 'ok') { await exchange(data.token_hash); emit('auth'); return onDone(); }
      if (data && data.status === 'expired') return onFail('expired');
    } catch (e) { /* network blip: keep trying */ }
    setTimeout(tick, 2000);
  };
  setTimeout(tick, 1500);
  return () => { stop = true; };
}
export const isTgUser = () => !!(S.profile && S.profile.tg_id);
export const isGuest = () => !S.user || !!S.user.is_anonymous;
/* seller: Telegram tools */
export async function tgCall(action, extra = {}) {
  const { data, error } = await sb.functions.invoke('tg', { body: { action, ...extra } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context.json(); msg = j.error || msg; } catch {}
    throw new Error(msg);
  }
  return data;
}
async function afterAuth() {
  S.isSeller = false; S.role = null; S.profile = null;
  if (!S.user) return;
  const [st, pr] = await Promise.all([
    sb.from('staff').select('user_id, role, name').eq('user_id', S.user.id).maybeSingle(),
    sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle(),
  ]);
  S.isSeller = !!(st.data); S.role = st.data ? st.data.role : null;
  S.profile = pr.data || null;
  if (S.isSeller) await loadCatalog().catch(() => {}); // seller also sees hidden products
  await Promise.all([syncCart(), loadFavs(), loadAlerts(), loadNotifs(), loadUnread()]);
  subscribeUser();
}
export async function sellerLogin(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function logout() {
  await sb.auth.signOut();
  S.profile = null; S.isSeller = false; S.role = null;
  S.cart = {}; lsSet('cart', {}); S.favs = new Set(); lsSet('favs', []);
  const { data, error } = await sb.auth.signInAnonymously();
  if (!error) S.user = data.user;
}
export function canAct() {
  if (S.user) return true;
  toast(S.authError ? t('authOff') : t('needAuth'), 'warn');
  return false;
}

/* ---------- catalog ---------- */
export async function loadCatalog() {
  const [st, c, p, b] = await Promise.all([
    sb.from('settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('categories').select('*').order('sort'),
    sb.from('products').select('*').order('created_at', { ascending: false }),
    sb.from('banners').select('*').order('sort'),
  ]);
  if (p.error) throw p.error;
  S.settings = st.data || {}; S.cats = c.data || []; S.products = p.data || []; S.banners = b.data || [];
  try { localStorage.setItem('sf_cache', JSON.stringify({ s: S.settings, c: S.cats, p: S.products, b: S.banners })); } catch {}
}
export function loadCachedCatalog() {
  try {
    const x = JSON.parse(localStorage.getItem('sf_cache') || 'null'); if (!x) return false;
    S.settings = x.s; S.cats = x.c; S.products = x.p; S.banners = x.b; return true;
  } catch { return false; }
}
export const prod = id => S.products.find(p => p.id == id);

/* ---------- cart (local + server) ---------- */
function saveLocalCart() { lsSet('cart', S.cart); emit('cart'); }
async function syncCart() {
  if (!S.user) return;
  const { data } = await sb.from('carts').select('product_id, qty').eq('user_id', S.user.id);
  const server = {}; (data || []).forEach(r => server[r.product_id] = r.qty);
  const merged = { ...server };
  const ups = [];
  for (const [id, q] of Object.entries(S.cart)) if (!merged[id]) { merged[id] = q; ups.push({ user_id: S.user.id, product_id: +id, qty: q }); }
  if (ups.length) await sb.from('carts').upsert(ups);
  S.cart = merged; saveLocalCart();
}
export function cartCount() { return Object.values(S.cart).reduce((a, b) => a + b, 0); }
export function setQty(id, q) {
  const p = prod(id); if (!p) return;
  q = Math.max(0, Math.min(q, maxQty(p)));
  if (q === 0) delete S.cart[id]; else S.cart[id] = q;
  saveLocalCart();
  if (S.user) {
    if (q === 0) sb.from('carts').delete().eq('user_id', S.user.id).eq('product_id', id).then(() => {});
    else sb.from('carts').upsert({ user_id: S.user.id, product_id: +id, qty: q }).then(() => {});
  }
  return q;
}
export function addToCart(id, n = 1) {
  const p = prod(id); if (!p) return 0;
  const cur = S.cart[id] || 0;
  if (cur + n > maxQty(p)) { toast(t('maxStock', maxQty(p)), 'warn'); return setQty(id, maxQty(p)); }
  return setQty(id, cur + n);
}
export function clampCart() {
  let changed = false;
  for (const id of Object.keys(S.cart)) {
    const p = prod(id);
    if (!p || !p.is_active) { delete S.cart[id]; changed = true; }
    else if (S.cart[id] > maxQty(p)) { S.cart[id] = maxQty(p); if (!S.cart[id]) delete S.cart[id]; changed = true; }
  }
  if (changed) saveLocalCart();
  return changed;
}
export function cartLines() {
  return Object.entries(S.cart).map(([id, qty]) => ({ p: prod(id), qty })).filter(x => x.p);
}

/* ---------- favorites / alerts ---------- */
async function loadFavs() {
  const { data } = await sb.from('favorites').select('product_id').eq('user_id', S.user.id);
  const local = [...S.favs];
  S.favs = new Set((data || []).map(r => r.product_id));
  const missing = local.filter(id => !S.favs.has(id));
  if (missing.length) { await sb.from('favorites').upsert(missing.map(id => ({ user_id: S.user.id, product_id: id }))); missing.forEach(id => S.favs.add(id)); }
  lsSet('favs', [...S.favs]);
}
export function toggleFav(id) {
  id = +id;
  if (S.favs.has(id)) { S.favs.delete(id); if (S.user) sb.from('favorites').delete().eq('user_id', S.user.id).eq('product_id', id).then(() => {}); }
  else { S.favs.add(id); if (S.user) sb.from('favorites').upsert({ user_id: S.user.id, product_id: id }).then(() => {}); }
  lsSet('favs', [...S.favs]); emit('fav');
  return S.favs.has(id);
}
async function loadAlerts() {
  const { data } = await sb.from('stock_alerts').select('product_id').eq('user_id', S.user.id);
  S.alerts = new Set((data || []).map(r => r.product_id));
}
export async function toggleAlert(id) {
  if (!canAct()) return;
  id = +id;
  if (S.alerts.has(id)) { S.alerts.delete(id); await sb.from('stock_alerts').delete().eq('user_id', S.user.id).eq('product_id', id); }
  else { S.alerts.add(id); await sb.from('stock_alerts').upsert({ user_id: S.user.id, product_id: id }); toast(t('notifyOn'), 'ok'); }
  emit('alert');
}

/* ---------- notifications / unread ---------- */
async function loadNotifs() {
  const { data } = await sb.from('notifications').select('*').eq('user_id', S.user.id).order('created_at', { ascending: false }).limit(50);
  S.notifs = data || []; emit('notif');
}
export async function markNotifsRead() {
  if (!S.user) return;
  S.notifs.forEach(n => n.read = true); emit('notif');
  await sb.from('notifications').update({ read: true }).eq('user_id', S.user.id).eq('read', false);
}
async function loadUnread() {
  if (S.isSeller) {
    const { count } = await sb.from('messages').select('id', { count: 'exact', head: true }).eq('from_seller', false).is('read_at', null);
    S.unreadChat = count || 0;
  } else {
    const { count } = await sb.from('messages').select('id', { count: 'exact', head: true }).eq('customer_id', S.user.id).eq('from_seller', true).is('read_at', null);
    S.unreadChat = count || 0;
  }
  emit('unread');
}
export { loadUnread };

/* ---------- realtime ---------- */
let chans = [];
function subscribeUser() {
  chans.forEach(c => sb.removeChannel(c)); chans = [];
  const u = S.user.id;
  const c1 = sb.channel('u-' + u)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${u}` }, ({ new: n }) => {
      S.notifs.unshift(n); emit('notif'); toast(S.lang === 'ru' ? (n.title_ru || n.title_uz) : n.title_uz, 'ok');
    });
  if (S.isSeller) {
    c1.on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, ({ eventType, new: m }) => {
      if (eventType === 'INSERT' && !m.from_seller) { S.unreadChat++; beep(); }
      emit('message', m); if (eventType === 'UPDATE') loadUnread();
    }).on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, ({ eventType, new: o }) => {
      if (eventType === 'INSERT') { beep(); toast((S.lang === 'ru' ? 'Новый заказ #' : 'Yangi buyurtma #') + o.id, 'ok'); }
      emit('order', o);
    });
  } else {
    c1.on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `customer_id=eq.${u}` }, ({ eventType, new: m }) => {
      if (eventType === 'INSERT' && m.from_seller) S.unreadChat++;
      emit('message', m);
    }).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter: `customer_id=eq.${u}` }, ({ new: o }) => emit('order', o));
  }
  c1.subscribe();
  chans.push(c1);
}
export function subscribeCatalog() {
  sb.channel('catalog').on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, ({ eventType, new: n, old }) => {
    if (eventType === 'DELETE') { S.products = S.products.filter(p => p.id !== old.id); }
    else {
      const i = S.products.findIndex(p => p.id === n.id);
      if (!n.is_active && !S.isSeller) { if (i >= 0) S.products.splice(i, 1); }
      else if (i >= 0) S.products[i] = { ...S.products[i], ...n }; else S.products.unshift(n);
    }
    if (clampCart()) toast(t('outOfStockErr'), 'warn');
    emit('products', n || old);
  }).subscribe();
}

/* ---------- orders ---------- */
export async function placeOrder(form) {
  const items = cartLines().map(l => ({ id: l.p.id, qty: l.qty }));
  const { data, error } = await sb.rpc('place_order', {
    p_items: items, p_name: form.name, p_phone: form.phone, p_region: form.region, p_address: form.address,
    p_delivery: form.delivery, p_payment: form.payment, p_note: form.note || null, p_promo: S.promo ? S.promo.code : null,
  });
  if (error) throw error;
  S.cart = {}; S.promo = null; lsSet('cart', {}); emit('cart');
  loadCatalog().then(() => emit('products')).catch(() => {}); // fresh stock right away, even if live updates lag
  // remember these delivery details for next time; the owner's own name/phone stay as they are
  const p = S.profile || {};
  S.profile = { ...p, name: p.name || form.name, phone: p.phone || form.phone, region: p.region || form.region, address: p.address || form.address,
    last_delivery: { name: form.name, phone: form.phone, region: form.region, address: form.address, delivery: form.delivery } };
  return data;
}
export async function checkPromo(code, subtotal) {
  const { data, error } = await sb.rpc('check_promo', { p_code: code, p_subtotal: subtotal });
  if (error) throw error; return data;
}

/* ---------- messages ---------- */
export async function sendMessage({ customerId, body, image, productId, orderId }) {
  const row = {
    customer_id: customerId || S.user.id, sender_id: S.user.id, from_seller: S.isSeller && customerId && customerId !== S.user.id,
    body: body || null, image: image || null, product_id: productId || null, order_id: orderId || null,
  };
  const { data, error } = await sb.from('messages').insert(row).select().single();
  if (error) throw error; return data;
}
