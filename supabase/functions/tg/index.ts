// Sonifer Telegram bot + Telegram login + alerts.
// One function, several jobs:
//   1. Telegram webhook (header x-telegram-bot-api-secret-token)
//   2. Database alerts (action "notify", header x-notify-secret)
//   3. Website calls: login (Mini App / deep link), seller linking, channel posting
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';

const TOKEN = Deno.env.get('TELEGRAM_BOT_TOKEN') ?? '';
const SB_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const STORE = 'https://sonifer-store.vercel.app';
const FN_URL = `${SB_URL}/functions/v1/tg`;
const db = createClient(SB_URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

/* ---------------- helpers ---------------- */
async function tg(method: string, params: Record<string, unknown> = {}) {
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(params),
  });
  const j = await r.json().catch(() => ({ ok: false, description: 'bad json' }));
  if (!j.ok) console.warn('tg', method, j.description);
  return j;
}
const enc = new TextEncoder();
async function hmac(key: ArrayBuffer | Uint8Array, data: string) {
  const k = await crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data)));
}
const hex = (b: Uint8Array) => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
async function sha256hex(s: string) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))); }
function randCode(n = 24) {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'; const b = crypto.getRandomValues(new Uint8Array(n));
  return [...b].map(x => a[x % a.length]).join('');
}
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const money = (n: number) => Math.round(n || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + " so'm";
const STATUS: Record<string, [string, string]> = {
  new: ['🆕 Yangi', '🆕 Новый'], confirmed: ['✅ Tasdiqlandi', '✅ Подтверждён'], packed: ['📦 Qadoqlandi', '📦 Упакован'],
  shipped: ["🚚 Yo'lda", '🚚 В пути'], delivered: ['🎉 Yetkazildi', '🎉 Доставлен'], cancelled: ['❌ Bekor qilindi', '❌ Отменён'],
};
const ROLE_TXT: Record<string, string> = { owner: "Ega (to'liq huquq)", manager: 'Menejer', packer: 'Qadoqlovchi / kuryer' };
const DELIV: Record<string, string> = { pickup: 'Olib ketish', courier: 'Kuryer', post: 'Pochta / BTS' };
const PAY: Record<string, string> = { cash: 'Naqd', card: 'Karta (qabulda)', transfer: "Kartaga o'tkazma" };

let botUser = '';
async function botUsername() {
  if (botUser) return botUser;
  const { data } = await db.from('settings').select('bot_username').eq('id', 1).maybeSingle();
  if (data?.bot_username) return (botUser = data.bot_username);
  const me = await tg('getMe'); botUser = me.result?.username ?? '';
  if (botUser) await db.from('settings').update({ bot_username: botUser }).eq('id', 1);
  return botUser;
}
async function sellerChats(roles?: string[]): Promise<number[]> {
  const { data } = await db.from('tg_sellers').select('chat_id, user_id');
  if (!roles) return (data ?? []).map(r => Number(r.chat_id));
  const { data: st } = await db.from('staff').select('user_id, role').in('role', roles);
  const ok = new Set((st ?? []).map(r => r.user_id));
  return (data ?? []).filter(r => ok.has(r.user_id)).map(r => Number(r.chat_id));
}
async function isSellerChat(chat: number) {
  const { data } = await db.from('tg_sellers').select('chat_id').eq('chat_id', chat).maybeSingle(); return !!data;
}
async function customerChat(userId: string): Promise<{ chat: number; ru: boolean } | null> {
  const { data } = await db.from('profiles').select('tg_id, lang').eq('id', userId).maybeSingle();
  return data?.tg_id ? { chat: Number(data.tg_id), ru: data.lang === 'ru' } : null;
}
async function userFromAuth(req: Request) {
  const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  if (!t || t.startsWith('sb_')) return null;
  // verify the caller's access token (seller or customer) with Supabase Auth
  const { data, error } = await db.auth.getUser(t);
  if (error) return null;
  return data?.user ?? null;
}
async function isSeller(uid: string) {
  const { data } = await db.from('staff').select('user_id').eq('user_id', uid).maybeSingle(); return !!data;
}

/* ---------------- login: make / find the Supabase user for a Telegram account ---------------- */
type TgUser = { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string };
const tgName = (t: TgUser) => [t.first_name, t.last_name].filter(Boolean).join(' ').trim() || t.username || 'Telegram';
// make sure a Supabase account exists for this Telegram account; returns its id + a one-time login key
async function ensureUser(t: TgUser) {
  const email = `tg${t.id}@tg.sonifer.uz`;
  const cr = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { tg_id: t.id, name: tgName(t) } });
  if (cr.error && !/already|registered|exists/i.test(cr.error.message)) throw cr.error;
  const { data: link, error } = await db.auth.admin.generateLink({ type: 'magiclink', email });
  if (error || !link?.properties?.hashed_token) throw error ?? new Error('no token');
  return { uid: link.user.id, token_hash: link.properties.hashed_token };
}
async function saveTgProfile(uid: string, t: TgUser) {
  await db.from('profiles').update({ tg_id: null }).eq('tg_id', t.id).neq('id', uid);
  const { data: prof } = await db.from('profiles').select('id, name').eq('id', uid).maybeSingle();
  const row: Record<string, unknown> = { id: uid, tg_id: t.id, tg_username: t.username ?? null };
  if (!prof?.name) row.name = tgName(t);
  if (t.language_code === 'ru') row.lang = 'ru';
  await db.from('profiles').upsert(row);
}
// a Telegram account linked to a staff member (owner, manager, packer) signs in to that staff account
async function staffLogin(tgId: number) {
  const { data: ts } = await db.from('tg_sellers').select('user_id').eq('chat_id', tgId).maybeSingle();
  if (!ts?.user_id) return null;
  const { data: st } = await db.from('staff').select('user_id').eq('user_id', ts.user_id).maybeSingle();
  if (!st) return null;
  const { data: u } = await db.auth.admin.getUserById(ts.user_id);
  const email = u?.user?.email; if (!email) return null;
  const { data: link, error } = await db.auth.admin.generateLink({ type: 'magiclink', email });
  if (error || !link?.properties?.hashed_token) return null;
  return { uid: ts.user_id as string, token_hash: link.properties.hashed_token };
}
async function sessionFor(t: TgUser, anonUser: { id: string; is_anonymous?: boolean } | null) {
  const name = tgName(t);
  const { uid, token_hash } = (await staffLogin(t.id)) ?? (await ensureUser(t));
  const link = { properties: { hashed_token: token_hash } };
  // move the anonymous shopper's cart/orders/chat onto this account
  if (anonUser && anonUser.is_anonymous && anonUser.id !== uid) {
    const m = await db.rpc('merge_users', { p_from: anonUser.id, p_to: uid }); if (m.error) console.warn('merge', m.error.message);
  }
  await saveTgProfile(uid, t);
  return { token_hash: link.properties.hashed_token, name };
}
async function verifyInitData(initData: string): Promise<TgUser | null> {
  const p = new URLSearchParams(initData); const hash = p.get('hash'); if (!hash) return null;
  p.delete('hash');
  const check = [...p.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = await hmac(enc.encode('WebAppData'), TOKEN);
  if (hex(await hmac(secret, check)) !== hash) return null;
  const age = Date.now() / 1000 - Number(p.get('auth_date') || 0); if (age > 86400) return null;
  try { return JSON.parse(p.get('user') || 'null'); } catch { return null; }
}

/* ---------------- messages ---------------- */
async function orderText(id: number, forSeller: boolean) {
  const { data: o } = await db.from('orders').select('*, order_items(title, qty, price, preorder_qty)').eq('id', id).maybeSingle();
  if (!o) return null;
  const items = (o.order_items as { title: string; qty: number; price: number; preorder_qty: number }[]).map(i => `• ${esc(i.title)} × ${i.qty} — ${money(i.price * i.qty)}` + (i.preorder_qty ? `  <i>(${i.preorder_qty} ta oldindan buyurtma)</i>` : '')).join('\n');
  const head = forSeller ? `🛒 <b>Yangi buyurtma #${o.id}</b>` : `🛒 <b>Buyurtma #${o.id} qabul qilindi</b>`;
  const who = forSeller ? `\n👤 ${esc(o.name)}\n📞 ${esc(o.phone)}` + (o.region || o.address ? `\n📍 ${esc([o.region, o.address].filter(Boolean).join(', '))}` : '') : '';
  const note = forSeller && o.note ? `\n💬 ${esc(o.note)}` : '';
  const sums = `\n\n${items}` + (o.discount ? `\nChegirma (${esc(o.promo_code)}): −${money(o.discount)}` : '') + `\nYetkazish: ${o.delivery_fee ? money(o.delivery_fee) : 'bepul'}\n<b>Jami: ${money(o.total)}</b>`;
  return { o, text: `${head}${who}\n🚚 ${DELIV[o.delivery] ?? o.delivery} · 💳 ${PAY[o.payment] ?? o.payment}${note}${sums}` };
}
const openBtn = (text: string, path: string) => ({ text, web_app: { url: `${STORE}/${path}` } });
const sellerKb = (id: number, status: string) => {
  const rows: unknown[] = [];
  if (status === 'new') rows.push([{ text: '✅ Tasdiqlash', callback_data: `C:${id}` }, { text: '❌ Bekor qilish', callback_data: `X:${id}` }]);
  rows.push([{ text: '📋 Panelda ochish', url: `${STORE}/#/admin/order/${id}` }]);
  return { inline_keyboard: rows };
};

async function handleNotify(b: Record<string, unknown>) {
  const type = String(b.type);
  if (type === 'daily') return dailySummary();
  if (type === 'backup') return weeklyBackup();
  if (type === 'staff_removed') {
    for (const chat of (b.chats as number[]) ?? []) await tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: "❌ <b>Siz Sonifer jamoasidan chiqarildingiz.</b>\n\nSotuvchi paneliga kirish yopildi, buyurtma xabarlari endi kelmaydi." });
    return;
  }
  if (type === 'staff_role') {
    const { data: ch } = await db.from('tg_sellers').select('chat_id').eq('user_id', String(b.user_id));
    for (const r of ch ?? []) await tg('sendMessage', { chat_id: r.chat_id, parse_mode: 'HTML', text: `🔄 Lavozimingiz o'zgardi: <b>${ROLE_TXT[String(b.role)] ?? b.role}</b>\n\nPanelni qayta oching — yangi ruxsatlar darhol ishlaydi.`, reply_markup: { inline_keyboard: [[openBtn('📋 Sotuvchi paneli', '#/admin')]] } });
    return;
  }
  if (type === 'order_new') {
    const id = Number(b.id); const s = await orderText(id, true); if (!s) return;
    for (const chat of await sellerChats()) await tg('sendMessage', { chat_id: chat, text: s.text, parse_mode: 'HTML', reply_markup: sellerKb(id, 'new') });
    const c = await customerChat(s.o.customer_id);
    if (c) { const t = await orderText(id, false); await tg('sendMessage', { chat_id: c.chat, text: t!.text + '\n\nSotuvchi tez orada tasdiqlaydi.', parse_mode: 'HTML', reply_markup: { inline_keyboard: [[openBtn("📦 Buyurtmani ko'rish", `#/order/${id}`)]] } }); }
  } else if (type === 'order_status') {
    const id = Number(b.order_id); const st = String(b.status); const actor = String(b.actor);
    const { data: o } = await db.from('orders').select('id, customer_id, name, total, tracking').eq('id', id).maybeSingle(); if (!o) return;
    if (actor === 'customer') {
      for (const chat of await sellerChats()) await tg('sendMessage', { chat_id: chat, text: `❌ Mijoz buyurtmani bekor qildi: <b>#${id}</b> (${esc(o.name)}, ${money(o.total)}). Mahsulotlar omborga qaytdi.`, parse_mode: 'HTML' });
    } else {
      const c = await customerChat(o.customer_id); if (!c) return;
      const lbl = STATUS[st]?.[c.ru ? 1 : 0] ?? st;
      const note = (b.note ? `\n💬 ${esc(b.note)}` : '') + (st === 'shipped' && o.tracking ? `\n📮 ${c.ru ? 'Трек-номер' : 'Trek raqami'}: <code>${esc(o.tracking)}</code>` : '');
      await tg('sendMessage', { chat_id: c.chat, text: `${c.ru ? 'Заказ' : 'Buyurtma'} <b>#${id}</b>: ${lbl}${note}`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[openBtn(c.ru ? 'Открыть заказ' : 'Buyurtmani ochish', `#/order/${id}`)]] } });
    }
  } else if (type === 'message') {
    const { data: m } = await db.from('messages').select('*').eq('id', Number(b.id)).maybeSingle(); if (!m) return;
    const body = m.body ? esc(String(m.body).slice(0, 600)) : '📷 Rasm';
    if (m.from_seller) {
      const c = await customerChat(m.customer_id); if (!c) return;
      await tg('sendMessage', { chat_id: c.chat, text: `💬 <b>${c.ru ? 'Продавец' : 'Sotuvchi'}:</b> ${body}`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[openBtn(c.ru ? 'Ответить' : 'Javob berish', '#/chat')]] } });
    } else {
      const { data: p } = await db.from('profiles').select('name, phone').eq('id', m.customer_id).maybeSingle();
      const who = esc(p?.name || 'Mijoz') + (p?.phone ? ` (${esc(p.phone)})` : '');
      for (const chat of await sellerChats(['owner', 'manager'])) await tg('sendMessage', { chat_id: chat, text: `💬 <b>${who}:</b> ${body}`, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[{ text: '↩️ Javob berish', url: `${STORE}/#/admin/chat/${m.customer_id}` }]] } });
    }
  }
}

/* ---------------- daily summary / weekly backup ---------------- */
function tashkentDayStart() { const now = new Date(Date.now() + 5 * 3600e3); now.setUTCHours(0, 0, 0, 0); return new Date(now.getTime() - 5 * 3600e3).toISOString(); }
async function dailySummary() {
  const chats = await sellerChats(['owner', 'manager']); if (!chats.length) return;
  const since = tashkentDayStart();
  const { data: os } = await db.from('orders').select('id, status, total, order_items(id, qty, price)').gte('created_at', since);
  const live = (os ?? []).filter(o => o.status !== 'cancelled');
  const revenue = live.reduce((a, o) => a + o.total, 0);
  const itemIds = live.flatMap(o => (o.order_items as { id: number }[]).map(i => i.id));
  let profitTxt = '';
  if (itemIds.length) {
    const { data: costs } = await db.from('order_costs').select('order_item_id, unit_cost').in('order_item_id', itemIds);
    const cm = new Map((costs ?? []).filter(c => c.unit_cost != null).map(c => [c.order_item_id, c.unit_cost]));
    let profit = 0, known = 0;
    for (const o of live) for (const i of o.order_items as { id: number; qty: number; price: number }[]) if (cm.has(i.id)) { profit += (i.price - (cm.get(i.id) as number)) * i.qty; known++; }
    if (known) profitTxt = `\n💵 Foyda: <b>${money(profit)}</b>` + (known < itemIds.length ? ` <i>(tannarxi kiritilgan mahsulotlar bo'yicha)</i>` : '');
  }
  const pending = (await db.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'new')).count ?? 0;
  const { data: low } = await db.from('products').select('title_uz, stock').eq('is_active', true).lte('stock', 3).order('stock').limit(8);
  const lowTxt = (low ?? []).length ? '\n\n⚠️ <b>Kam qolganlar:</b>\n' + (low ?? []).map(p => `• ${esc(p.title_uz)} — ${p.stock} ta`).join('\n') : '';
  const text = `📊 <b>Bugungi hisobot</b>\n\n🛒 Buyurtmalar: <b>${live.length}</b>` + ((os ?? []).length - live.length ? ` (+${(os ?? []).length - live.length} bekor)` : '') +
    `\n💰 Tushum: <b>${money(revenue)}</b>${profitTxt}\n⏳ Tasdiq kutayotgan: <b>${pending}</b>${lowTxt}`;
  for (const chat of chats) await tg('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', reply_markup: { inline_keyboard: [[openBtn('📋 Panelni ochish', '#/admin')]] } });
}
const csvCell = (v: unknown) => { const s = v == null ? '' : String(v); return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const toCsv = (rows: unknown[][]) => '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n');
async function sendDoc(chat: number, name: string, content: string, caption: string) {
  const fd = new FormData(); fd.append('chat_id', String(chat)); fd.append('caption', caption);
  fd.append('document', new Blob([content], { type: 'text/csv' }), name);
  const r = await fetch(`https://api.telegram.org/bot${TOKEN}/sendDocument`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({})); if (!j.ok) console.warn('sendDocument', j.description);
}
async function weeklyBackup() {
  const chats = await sellerChats(['owner']); if (!chats.length) return;
  const { data: ps } = await db.from('products').select('id, title_uz, title_ru, category_id, brand, price, old_price, wholesale_price, wholesale_min, stock, barcode, is_active, sold').order('id');
  const { data: costs } = await db.from('product_costs').select('product_id, cost_price');
  const cm = new Map((costs ?? []).map(c => [c.product_id, c.cost_price]));
  const prod = toCsv([['id', 'nomi', 'nomi_ru', 'kategoriya_id', 'brend', 'narx', 'eski_narx', 'ulgurji_narx', 'ulgurji_min', 'zaxira', 'tannarx', 'shtrix_kod', 'faol', 'sotilgan'],
    ...(ps ?? []).map(p => [p.id, p.title_uz, p.title_ru, p.category_id, p.brand, p.price, p.old_price, p.wholesale_price, p.wholesale_min, p.stock, cm.get(p.id), p.barcode, p.is_active ? 1 : 0, p.sold])]);
  const since = new Date(Date.now() - 120 * 864e5).toISOString();
  const { data: os } = await db.from('orders').select('id, created_at, status, name, phone, region, address, delivery, payment, subtotal, discount, delivery_fee, total, tracking, order_items(title, qty, price)').gte('created_at', since).order('id');
  const ord = toCsv([['id', 'sana', 'holat', 'ism', 'telefon', 'viloyat', 'manzil', 'yetkazish', 'tolov', 'mahsulotlar', 'summa', 'chegirma', 'yetkazish_narxi', 'jami', 'trek'],
    ...(os ?? []).map(o => [o.id, o.created_at, o.status, o.name, o.phone, o.region, o.address, o.delivery, o.payment,
      (o.order_items as { title: string; qty: number; price: number }[]).map(i => `${i.title} x${i.qty}`).join('; '), o.subtotal, o.discount, o.delivery_fee, o.total, o.tracking])]);
  const d = new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10);
  for (const chat of chats) {
    await sendDoc(chat, `mahsulotlar-${d}.csv`, prod, `🗄 Haftalik zaxira nusxa: mahsulotlar (${(ps ?? []).length} ta). Excel'da ochiladi.`);
    await sendDoc(chat, `buyurtmalar-${d}.csv`, ord, `🗄 Buyurtmalar (oxirgi 4 oy, ${(os ?? []).length} ta).`);
  }
}

/* ---------------- product card (channel + bot) ---------------- */
async function productPost(id: number) {
  const { data: p } = await db.from('products').select('*').eq('id', id).maybeSingle(); if (!p) return null;
  const disc = p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  const stock = p.stock <= 0 && p.preorder ? `🕒 Buyurtma asosida${p.preorder_days ? ` · ${esc(p.preorder_days)} kun` : ''}` : p.stock <= 0 ? "⛔ Zaxirada yo'q" : p.stock <= 3 ? `🔴 Faqat ${p.stock} ta qoldi` : p.stock <= 6 ? `🟡 Faqat ${p.stock} ta qoldi` : `🟢 Zaxirada mavjud: ${p.stock} ta`;
  const specs = (Array.isArray(p.specs) ? p.specs : []).slice(0, 5).map((s: { k: string; v: string }) => `▫️ ${esc(s.k)}: ${esc(s.v)}`).join('\n');
  const text = `<b>${esc(p.title_uz)}</b>\n\n` + (disc ? `💰 <b>${money(p.price)}</b>  <s>${money(p.old_price)}</s>  (−${disc}%)\n` : `💰 <b>${money(p.price)}</b>\n`) +
    `${stock}\n` + (p.wholesale_price && p.wholesale_min ? `📦 ${p.wholesale_min} tadan olsangiz: <b>${money(p.wholesale_price)}</b> / dona\n` : '') + (specs ? `\n${specs}\n` : '') + (p.desc_uz ? `\n${esc(String(p.desc_uz).slice(0, 400))}\n` : '');
  return { p, text, photo: (p.photos || [])[0] as string | undefined };
}

/* ---------------- webhook ---------------- */
async function handleUpdate(u: Record<string, any>) {
  if (u.message) {
    const m = u.message; const chat = m.chat.id; let text: string = m.text || '';
    // a t.me/...?start=... link pasted as text works the same as tapping it
    const pasted = text.match(/[?&]start=([A-Za-z0-9_]+)/); if (pasted) text = '/start ' + pasted[1];
    const ru = m.from?.language_code === 'ru';
    if (m.chat.type !== 'private') return;
    if (text.startsWith('/start')) {
      const arg = text.split(' ')[1] || '';
      if (arg.startsWith('l_')) {
        const { data: c } = await db.from('tg_codes').select('*').eq('code', arg.slice(2)).eq('kind', 'login').maybeSingle();
        if (!c || c.confirmed_at || Date.now() - new Date(c.created_at).getTime() > 10 * 60e3) return tg('sendMessage', { chat_id: chat, text: ru ? 'Ссылка устарела. Нажмите «Войти через Telegram» на сайте ещё раз.' : "Havola eskirgan. Saytda «Telegram orqali kirish»ni qaytadan bosing." });
        return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: ru ? '🔐 Войти на сайт <b>Sonifer</b> этим аккаунтом Telegram?\n\n<i>Нажимайте, только если вы сами сейчас нажали «Войти» на сайте.</i>' : "🔐 <b>Sonifer</b> saytiga shu Telegram akkaunt bilan kirasizmi?\n\n<i>Faqat hozir saytda o'zingiz «Kirish»ni bosgan bo'lsangiz tasdiqlang.</i>",
          reply_markup: { inline_keyboard: [[{ text: ru ? '✅ Да, войти' : '✅ Ha, kiraman', callback_data: `L:${c.code}` }, { text: ru ? 'Нет' : "Yo'q", callback_data: 'N' }]] } });
      }
      if (arg.startsWith('s_')) {
        const { data: c } = await db.from('tg_codes').select('*').eq('code', arg.slice(2)).eq('kind', 'seller').maybeSingle();
        if (!c || c.used_at || Date.now() - new Date(c.created_at).getTime() > 15 * 60e3) return tg('sendMessage', { chat_id: chat, text: "Havola eskirgan. Sotuvchi panelida «Telegramni ulash»ni qaytadan bosing." });
        await db.from('tg_codes').update({ used_at: new Date().toISOString() }).eq('code', c.code);
        await db.from('tg_sellers').upsert({ chat_id: chat, user_id: c.user_id, name: [m.from?.first_name, m.from?.last_name].filter(Boolean).join(' ') || m.from?.username || 'Sotuvchi' });
        return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: "✅ <b>Ulandi!</b>\n\nEndi yangi buyurtmalar, mijozlar xabarlari va bekor qilishlar shu chatga keladi. Buyurtmani shu yerdan tasdiqlashingiz mumkin." });
      }
      if (arg.startsWith('i_')) {
        const t = m.from as TgUser;
        try {
          const { uid } = await ensureUser(t); await saveTgProfile(uid, t);
          const r = await db.rpc('bot_accept_invite', { p_code: arg.slice(2), p_user: uid, p_chat: chat, p_name: tgName(t) });
          if (r.error) throw r.error;
          return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `✅ <b>Siz Sonifer jamoasiga qo'shildingiz!</b>\n\nLavozim: <b>${ROLE_TXT[String(r.data)] ?? r.data}</b>\n\nYangi buyurtmalar shu chatga keladi. Panelni pastdagi tugma orqali oching — parol kerak emas.`,
            reply_markup: { inline_keyboard: [[openBtn('📋 Sotuvchi paneli', '#/admin')]] } });
        } catch (e) {
          return tg('sendMessage', { chat_id: chat, text: "Taklif havolasi eskirgan yoki ishlatilgan. Do'kon egasidan yangi havola so'rang." });
        }
      }
      if (arg.startsWith('p_')) {
        const pp = await productPost(Number(arg.slice(2)));
        if (pp) {
          const kb = { inline_keyboard: [[openBtn(ru ? '🛒 Купить' : '🛒 Sotib olish', `#/p/${pp.p.id}`)], [openBtn(ru ? '🛍 Весь магазин' : "🛍 Butun do'kon", '')]] };
          if (pp.photo) return tg('sendPhoto', { chat_id: chat, photo: pp.photo, caption: pp.text.slice(0, 1024), parse_mode: 'HTML', reply_markup: kb });
          return tg('sendMessage', { chat_id: chat, text: pp.text, parse_mode: 'HTML', reply_markup: kb });
        }
      }
      return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML',
        text: ru ? '👋 Добро пожаловать в <b>Sonifer</b>!\n\nЗдесь видно, сколько товара на складе, можно заказать с доставкой по Узбекистану и получать статус заказа прямо в Telegram.'
          : "👋 <b>Sonifer</b>ga xush kelibsiz!\n\nBu yerda omborda nechta mahsulot borligini ko'rasiz, O'zbekiston bo'ylab yetkazib berish bilan buyurtma berasiz va buyurtma holati shu yerga keladi.",
        reply_markup: { inline_keyboard: [[openBtn(ru ? "🛍 Открыть магазин" : "🛍 Do'konni ochish", '')], [{ text: ru ? '📦 Мои заказы' : '📦 Buyurtmalarim', callback_data: 'O' }],
          ...((await isSellerChat(chat)) ? [[openBtn('📋 Sotuvchi paneli', '#/admin')]] : [])] } });
    }
    if (text.startsWith('/orders') || text.startsWith('/buyurtmalarim')) return myOrders(chat, m.from.id, ru);
    if (text.startsWith('/help') || text.startsWith('/yordam')) {
      const st = await db.from('settings').select('phone, telegram').eq('id', 1).maybeSingle();
      return tg('sendMessage', { chat_id: chat, text: (ru ? 'Связь с магазином: ' : "Do'kon bilan aloqa: ") + [st.data?.phone, st.data?.telegram ? '@' + st.data.telegram : ''].filter(Boolean).join(' · '), reply_markup: { inline_keyboard: [[openBtn(ru ? '💬 Написать продавцу' : '💬 Sotuvchiga yozish', '#/chat')]] } });
    }
    return tg('sendMessage', { chat_id: chat, text: ru ? 'Откройте магазин кнопкой ниже 👇' : "Do'konni pastdagi tugma orqali oching 👇", reply_markup: { inline_keyboard: [[openBtn(ru ? '🛍 Открыть магазин' : "🛍 Do'konni ochish", '')]] } });
  }
  if (u.callback_query) {
    const q = u.callback_query; const data: string = q.data || ''; const chat = q.message?.chat?.id; const ru = q.from?.language_code === 'ru';
    if (data.startsWith('L:')) {
      const code = data.slice(2);
      const { data: c } = await db.from('tg_codes').select('*').eq('code', code).eq('kind', 'login').maybeSingle();
      if (!c || c.confirmed_at || Date.now() - new Date(c.created_at).getTime() > 10 * 60e3) return tg('answerCallbackQuery', { callback_query_id: q.id, text: ru ? 'Ссылка устарела' : 'Havola eskirgan', show_alert: true });
      await db.from('tg_codes').update({ confirmed_at: new Date().toISOString(), tg_id: q.from.id, tg_name: [q.from.first_name, q.from.last_name].filter(Boolean).join(' '), tg_username: q.from.username ?? null }).eq('code', code);
      await tg('answerCallbackQuery', { callback_query_id: q.id });
      return tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text: ru ? '✅ Готово! Вернитесь в браузер — вы вошли.' : "✅ Tayyor! Brauzerga qayting — siz kirdingiz." });
    }
    if (data === 'N') { await tg('answerCallbackQuery', { callback_query_id: q.id }); return tg('editMessageText', { chat_id: chat, message_id: q.message.message_id, text: ru ? 'Вход отменён.' : 'Kirish bekor qilindi.' }); }
    if (data === 'O') { await tg('answerCallbackQuery', { callback_query_id: q.id }); return myOrders(chat, q.from.id, ru); }
    if (/^[CX]:\d+$/.test(data)) {
      const id = Number(data.slice(2)); const st = data[0] === 'C' ? 'confirmed' : 'cancelled';
      const r = await db.rpc('bot_set_order_status', { p_order: id, p_status: st, p_chat: chat });
      if (r.error) return tg('answerCallbackQuery', { callback_query_id: q.id, text: /FORBIDDEN/.test(r.error.message) ? 'Ruxsat yo\'q' : /ALREADY/.test(r.error.message) ? 'Buyurtma allaqachon bekor qilingan' : 'Xatolik', show_alert: true });
      await tg('answerCallbackQuery', { callback_query_id: q.id, text: STATUS[st][0] });
      return tg('editMessageReplyMarkup', { chat_id: chat, message_id: q.message.message_id, reply_markup: sellerKb(id, 'done') }).then(() =>
        tg('sendMessage', { chat_id: chat, reply_to_message_id: q.message.message_id, text: `#${id}: ${STATUS[st][0]} (${esc(q.from.first_name || '')})` }));
    }
    return tg('answerCallbackQuery', { callback_query_id: q.id });
  }
}
async function myOrders(chat: number, tgId: number, ru: boolean) {
  const { data: prof } = await db.from('profiles').select('id').eq('tg_id', tgId).maybeSingle();
  if (!prof) return tg('sendMessage', { chat_id: chat, text: ru ? 'Заказов пока нет. Откройте магазин и оформите заказ — статус будет приходить сюда.' : "Hali buyurtma yo'q. Do'konni ochib buyurtma bering — holati shu yerga keladi.", reply_markup: { inline_keyboard: [[openBtn(ru ? '🛍 Открыть магазин' : "🛍 Do'konni ochish", '')]] } });
  const { data: os } = await db.from('orders').select('id, status, total, created_at').eq('customer_id', prof.id).order('created_at', { ascending: false }).limit(5);
  if (!os?.length) return tg('sendMessage', { chat_id: chat, text: ru ? 'Заказов пока нет.' : "Hali buyurtma yo'q.", reply_markup: { inline_keyboard: [[openBtn(ru ? '🛍 Открыть магазин' : "🛍 Do'konni ochish", '')]] } });
  const lines = os.map(o => `#${o.id} — ${STATUS[o.status]?.[ru ? 1 : 0] ?? o.status} — ${money(o.total)}`).join('\n');
  return tg('sendMessage', { chat_id: chat, parse_mode: 'HTML', text: `<b>${ru ? 'Мои заказы' : 'Buyurtmalarim'}</b>\n\n${lines}`, reply_markup: { inline_keyboard: [[openBtn(ru ? 'Подробнее' : 'Batafsil', '#/orders')]] } });
}

/* ---------------- setup (webhook, menu, texts) ---------------- */
async function setup() {
  const me = await tg('getMe'); botUser = me.result?.username ?? '';
  await db.from('settings').update({ bot_username: botUser }).eq('id', 1);
  const secret = (await sha256hex(TOKEN)).slice(0, 48);
  const out: Record<string, unknown> = { me: me.result };
  out.webhook = await tg('setWebhook', { url: FN_URL, secret_token: secret, allowed_updates: ['message', 'callback_query'], drop_pending_updates: true });
  out.cmds = await tg('setMyCommands', { commands: [{ command: 'start', description: "Do'konni ochish" }, { command: 'buyurtmalarim', description: 'Buyurtmalarim holati' }, { command: 'yordam', description: "Do'kon bilan aloqa" }] });
  await tg('setMyCommands', { language_code: 'ru', commands: [{ command: 'start', description: 'Открыть магазин' }, { command: 'orders', description: 'Мои заказы' }, { command: 'help', description: 'Связь с магазином' }] });
  out.desc = await tg('setMyDescription', { description: "Sonifer — maishiy texnika va kofe mashinalari.\n\n✅ Omborda nechta borligini real vaqtda ko'ring\n🚚 O'zbekiston bo'ylab yetkazib berish\n📦 Buyurtma holati shu yerga keladi\n\n«Start»ni bosing 👇" });
  await tg('setMyDescription', { language_code: 'ru', description: 'Sonifer — бытовая техника и кофемашины.\n\n✅ Реальные остатки на складе\n🚚 Доставка по Узбекистану\n📦 Статус заказа приходит сюда\n\nНажмите «Старт» 👇' });
  await tg('setMyShortDescription', { short_description: "Maishiy texnika · ombordagi zaxira real vaqtda · O'zbekiston bo'ylab yetkazish" });
  out.menu = await tg('setChatMenuButton', { menu_button: { type: 'web_app', text: "Do'kon", web_app: { url: STORE } } });
  return out;
}

/* ---------------- entry ---------------- */
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ ok: true, service: 'sonifer-tg' });
  if (!TOKEN) return json({ error: 'TELEGRAM_BOT_TOKEN not set' }, 500);
  try {
    // 1. Telegram webhook
    const tgSecret = req.headers.get('x-telegram-bot-api-secret-token');
    if (tgSecret !== null) {
      if (tgSecret !== (await sha256hex(TOKEN)).slice(0, 48)) return json({ error: 'forbidden' }, 403);
      const u = await req.json(); await handleUpdate(u).catch(e => console.error('update', e)); return json({ ok: true });
    }
    const b = await req.json().catch(() => ({}));
    const action = String(b.action || '');
    // 2. database → bot
    const ns = req.headers.get('x-notify-secret');
    if (ns !== null) {
      const ok = await db.rpc('notify_secret_ok', { p: ns }); if (ok.data !== true) return json({ error: 'forbidden' }, 403);
      if (action === 'notify') { await handleNotify(b); return json({ ok: true }); }
      if (action === 'setup') return json(await setup());
      return json({ error: 'unknown' }, 400);
    }
    // 3. website
    const user = await userFromAuth(req);
    if (action === 'login_start') {
      const code = randCode(); await db.from('tg_codes').insert({ code, kind: 'login' });
      return json({ code, url: `https://t.me/${await botUsername()}?start=l_${code}` });
    }
    if (action === 'login_poll') {
      const { data: c } = await db.from('tg_codes').select('*').eq('code', String(b.code || '')).eq('kind', 'login').maybeSingle();
      if (!c) return json({ status: 'expired' });
      if (c.used_at) return json({ status: 'expired' });
      if (!c.confirmed_at) return json({ status: Date.now() - new Date(c.created_at).getTime() > 10 * 60e3 ? 'expired' : 'pending' });
      await db.from('tg_codes').update({ used_at: new Date().toISOString() }).eq('code', c.code).is('used_at', null);
      const s = await sessionFor({ id: Number(c.tg_id), first_name: c.tg_name ?? undefined, username: c.tg_username ?? undefined }, user);
      return json({ status: 'ok', ...s });
    }
    if (action === 'webapp_login') {
      const t = await verifyInitData(String(b.initData || '')); if (!t) return json({ error: 'bad initData' }, 401);
      return json({ status: 'ok', ...(await sessionFor(t, user)) });
    }
    // seller-only actions
    if (!user || !(await isSeller(user.id))) return json({ error: 'forbidden' }, 403);
    if (action === 'seller_link') {
      const code = randCode(); await db.from('tg_codes').insert({ code, kind: 'seller', user_id: user.id });
      return json({ url: `https://t.me/${await botUsername()}?start=s_${code}`, bot: botUser });
    }
    if (action === 'bot_info') {
      const st = await db.from('settings').select('tg_channel').eq('id', 1).maybeSingle();
      let channel: unknown = null; const ch = st.data?.tg_channel;
      if (ch) {
        const c = await tg('getChat', { chat_id: ch }); const me = await tg('getMe');
        const mem = c.ok ? await tg('getChatMember', { chat_id: ch, user_id: me.result.id }) : null;
        channel = { ok: !!c.ok, title: c.result?.title, admin: mem?.result?.status === 'administrator' && mem.result.can_post_messages !== false, error: c.ok ? null : c.description };
      }
      return json({ bot: await botUsername(), channel });
    }
    if (action === 'channel_post') {
      const st = await db.from('settings').select('tg_channel').eq('id', 1).maybeSingle();
      const ch = st.data?.tg_channel; if (!ch) return json({ error: 'NO_CHANNEL' }, 400);
      const pp = await productPost(Number(b.product_id)); if (!pp) return json({ error: 'NOT_FOUND' }, 404);
      const kb = { inline_keyboard: [[{ text: '🛒 Buyurtma berish', url: `https://t.me/${await botUsername()}?start=p_${pp.p.id}` }], [{ text: "🌐 Saytda ko'rish", url: `${STORE}/#/p/${pp.p.id}` }]] };
      const r = pp.photo ? await tg('sendPhoto', { chat_id: ch, photo: pp.photo, caption: pp.text.slice(0, 1024), parse_mode: 'HTML', reply_markup: kb })
        : await tg('sendMessage', { chat_id: ch, text: pp.text, parse_mode: 'HTML', reply_markup: kb });
      if (!r.ok) return json({ error: r.description }, 400);
      const uname = r.result.chat?.username; return json({ ok: true, link: uname ? `https://t.me/${uname}/${r.result.message_id}` : null });
    }
    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error(e); return json({ error: String((e as Error).message || e) }, 500);
  }
});
