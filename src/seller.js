import { qrSvg, sb, S, $, $$, esc, money, num, pct, stockInfo, stockOf, stars, toast, debounce, thumb, UI, ICONS, ICON_KEYS,
  dateFmt, timeFmt, ago, errText, REGIONS, STATUSES, uploadImage, uid, L, t } from './lib.js';
import * as data from './data.js';
import { freshMain, renderMsgs, openSheet, closeSheet, lightbox, updateBadges } from './main.js';

const a = (uz, ru) => (S.lang === 'ru' ? ru : uz);
let ctx, newOrders = 0;
/* who can do what: owner = everything; manager = no profit / staff / promos / store settings; packer = orders only */
const isOwner = () => S.role === 'owner';
const isMgr = () => S.role === 'owner' || S.role === 'manager';
// what the owner allowed for this role (Xodimlar → Ruxsatlar); the database enforces the same rules
const can = p => p === 'productsOrStock' ? (can('products') || can('stock')) : isOwner() || !!(((S.settings && S.settings.staff_perms) || {})[S.role] || {})[p];
const allowed = lvl => lvl === 'all' || (lvl === 'mgr' && isMgr()) || (lvl === 'owner' && isOwner()) || (lvl.startsWith('p:') && can(lvl.slice(2)));
const PERMS = () => [['products', a('Mahsulot qo\'shish va tahrirlash', 'Добавлять и редактировать товары')], ['prices', a('Narxlarni o\'zgartirish', 'Менять цены')],
  ['delete', a('Mahsulotni o\'chirish', 'Удалять товары')], ['stock', a('Zaxira va ombor (kirim, hisobdan chiqarish)', 'Остатки и склад (приход, списание)')],
  ['excel', a('Excel yuklab olish / yuklash', 'Excel выгрузка / загрузка')], ['cancel', a('Buyurtmani bekor qilish', 'Отменять заказы')],
  ['dashboard', a('Tushum va statistika (foydasiz)', 'Выручка и статистика (без прибыли)')], ['customers', a('Mijozlar ro\'yxati', 'Список клиентов')], ['chat', a('Mijozlar bilan chat', 'Чат с клиентами')]];
const ROLE = () => ({ owner: a('Ega', 'Владелец'), manager: a('Menejer', 'Менеджер'), packer: a('Qadoqlovchi / kuryer', 'Упаковщик / курьер') });
const REASON = () => ({ receive: a('Kirim', 'Приход'), sale: a('Sotuv', 'Продажа'), cancel: a('Bekor qilindi', 'Отмена'), writeoff: a('Hisobdan chiqarildi', 'Списание'),
  return: a('Mijoz qaytardi', 'Возврат'), adjust: a('Tuzatish', 'Корректировка'), inventory: a('Inventarizatsiya', 'Инвентаризация'), import: 'Excel', edit: a('Tahrirlash', 'Редактирование'), initial: a('Boshlang\'ich', 'Начальный') });
const TABS = () => [
  ['', UI.chart, a('Bosh panel', 'Обзор'), null, 'p:dashboard'],
  ['orders', UI.box, a('Buyurtmalar', 'Заказы'), 'aOrd', 'all'],
  ['products', UI.tag, a('Mahsulotlar', 'Товары'), null, 'p:productsOrStock'],
  ['stock', UI.truck, a('Ombor', 'Склад'), null, 'p:stock'],
  ['customers', UI.user, a('Mijozlar', 'Клиенты'), null, 'p:customers'],
  ['chat', UI.chat, a('Xabarlar', 'Сообщения'), 'aChat', 'p:chat'],
  ['reviews', UI.star, a('Sharhlar', 'Отзывы'), null, 'mgr'],
  ['promos', UI.tag, a('Promokodlar', 'Промокоды'), null, 'owner'],
  ['staff', UI.shield, a('Xodimlar', 'Сотрудники'), null, 'owner'],
  ['store', UI.settings, a('Do\'kon', 'Магазин'), null, 'all'],
].filter(x => allowed(x[4]));

export function badges() {
  const set = (id, n) => { const e = document.getElementById(id); if (e) { e.textContent = n || ''; e.hidden = !n; } };
  set('aChat', S.unreadChat); set('aOrd', newOrders);
}
async function countNew() {
  const { count } = await sb.from('orders').select('id', { count: 'exact', head: true }).eq('status', 'new');
  newOrders = count || 0; badges();
}

export async function render(route, c) {
  ctx = c;
  // always use the owner's latest choices: role and permissions are re-read on every page
  const [me, st] = await Promise.all([
    sb.from('staff').select('role, name').eq('user_id', S.user.id).maybeSingle(),
    sb.from('settings').select('staff_perms').eq('id', 1).maybeSingle(),
  ]);
  if (st.data) S.settings.staff_perms = st.data.staff_perms;
  if (!me.data) { S.isSeller = false; S.role = null; toast(a('Siz endi jamoada emassiz', 'Вы больше не в команде'), 'warn'); ctx.go('#/'); return; }
  S.role = me.data.role;
  const tabs = TABS(); const lvl = { order: 'all', product: 'p:products' };
  let sub = route.args[0] || '';
  if (!tabs.some(x => x[0] === sub) && !(lvl[sub] && allowed(lvl[sub]))) sub = tabs[0][0]; // e.g. a packer lands on Orders
  const m = freshMain();
  m.innerHTML = `<div class="adm">
    <aside class="aside"><div class="ahd"><span class="lgm">S</span><div><b>${a('Sotuvchi paneli', 'Панель продавца')}</b><span class="muted small">${esc(ROLE()[S.role] || '')}</span></div></div>
      <nav>${tabs.map(([k, ic, lbl, bid]) => `<a href="#/admin${k ? '/' + k : ''}" class="${sub === k || (k === 'products' && sub === 'product') || (k === 'orders' && sub === 'order') ? 'on' : ''}">${ic}<span>${lbl}</span>${bid ? `<i class="bdg" id="${bid}" hidden></i>` : ''}</a>`).join('')}
      <a href="#/" class="tostore">${UI.store}<span>${a('Do\'konni ko\'rish', 'Открыть магазин')}</span></a></nav></aside>
    <section class="acontent" id="ac"></section></div>`;
  const ac = $('#ac');
  const pages = { '': dash, orders, order, products, product, stock, customers, chat, reviews, promos, staff, store };
  await (pages[sub] || orders)(ac, sub === (route.args[0] || '') ? route.args.slice(1) : [], route.q);
  countNew();
  ctx.onCleanup(data.onChange(k => { if (k === 'order') countNew(); }));
}

/* ======================= dashboard ======================= */
async function dash(el) {
  el.innerHTML = `<h1 class="ph">${a('Bosh panel', 'Обзор')}</h1><div class="skel" style="height:300px"></div>`;
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: os } = await sb.from('orders').select('id,status,total,region,created_at,order_items(product_id,title,qty,price)').gte('created_at', since).order('created_at');
  const list = (os || []).filter(o => o.status !== 'cancelled');
  const today = new Date().toDateString();
  const rev = list.reduce((s, o) => s + o.total, 0);
  const todayRev = list.filter(o => new Date(o.created_at).toDateString() === today).reduce((s, o) => s + o.total, 0);
  const todayN = list.filter(o => new Date(o.created_at).toDateString() === today).length;
  const pending = (os || []).filter(o => o.status === 'new').length;
  const low = S.products.filter(p => p.is_active && p.stock <= 3).sort((x, y) => x.stock - y.stock);
  // revenue per day
  const days = [...Array(30)].map((_, i) => { const d = new Date(Date.now() - (29 - i) * 864e5); return { k: d.toDateString(), d, v: 0, n: 0 }; });
  list.forEach(o => { const x = days.find(d => d.k === new Date(o.created_at).toDateString()); if (x) { x.v += o.total; x.n++; } });
  const max = Math.max(1, ...days.map(d => d.v));
  // top products
  const tp = {}; list.forEach(o => o.order_items.forEach(i => { tp[i.product_id] = tp[i.product_id] || { title: i.title, qty: 0, sum: 0, id: i.product_id }; tp[i.product_id].qty += i.qty; tp[i.product_id].sum += i.qty * i.price; }));
  const top = Object.values(tp).sort((x, y) => y.sum - x.sum).slice(0, 5);
  const reg = {}; list.forEach(o => { const r = o.region || a('Olib ketish', 'Самовывоз'); reg[r] = (reg[r] || 0) + 1; });
  const regs = Object.entries(reg).sort((x, y) => y[1] - x[1]).slice(0, 6); const rmax = Math.max(1, ...regs.map(r => r[1]));
  const stockValue = S.products.reduce((s, p) => s + p.price * Math.max(p.stock, 0), 0);
  let pr = null; if (isOwner()) { const r = await sb.rpc('profit_report', { p_days: 30 }); pr = r.data; }
  el.innerHTML = `<h1 class="ph">${a('Bosh panel', 'Обзор')}</h1>
    <div class="kpis">
      <div class="kpi"><span>${a('Bugungi tushum', 'Выручка сегодня')}</span><b>${money(todayRev)}</b><em>${todayN} ${a('ta buyurtma', 'заказов')}</em></div>
      <div class="kpi"><span>${a('30 kunlik tushum', 'Выручка за 30 дней')}</span><b>${money(rev)}</b><em>${list.length} ${a('ta buyurtma', 'заказов')}</em></div>
      <div class="kpi"><span>${a('O\'rtacha chek', 'Средний чек')}</span><b>${money(list.length ? rev / list.length : 0)}</b></div>
      <a class="kpi ${pending ? 'warn' : ''}" href="#/admin/orders?st=new"><span>${a('Kutilayotgan buyurtmalar', 'Ожидают подтверждения')}</span><b>${pending}</b><em>${a('Ko\'rish', 'Открыть')} →</em></a>
      <div class="kpi"><span>${a('Ombordagi tovar qiymati', 'Стоимость склада')}</span><b>${money(stockValue)}</b><em>${S.products.reduce((s, p) => s + Math.max(p.stock, 0), 0)} ${a('dona · sotuv narxida', 'шт · по цене продажи')}</em></div>
      ${pr ? `<div class="kpi good"><span>${a('Foyda (30 kun)', 'Прибыль (30 дней)')} 🔒</span><b>${money(pr.profit)}</b><em>${pr.revenue_known ? a('marja', 'маржа') + ' ' + Math.round(pr.profit / pr.revenue_known * 100) + '%' : a('tannarx kiritilmagan', 'себестоимость не указана')}</em></div>
        <div class="kpi"><span>${a('Ombor tannarxda', 'Склад по себестоимости')} 🔒</span><b>${money(pr.stock_value_cost)}</b><em>${a('faqat siz ko\'rasiz', 'видите только вы')}</em></div>` : ''}
    </div>
    ${pr && pr.items_no_cost ? `<p class="chstat warn">⚠ ${a(`${pr.items_no_cost} ta sotilgan mahsulotning tannarxi kiritilmagan — foyda ular hisobga olinmasdan hisoblandi. Tannarxni mahsulot sahifasida yoki «Ombor → Kirim»da kiriting.`, `У ${pr.items_no_cost} проданных позиций не указана себестоимость — прибыль посчитана без них. Укажите её в карточке товара или в «Склад → Приход».`)}</p>` : ''}
    ${pr && pr.top.length ? `<div class="acard"><h3>${a('Eng foydali mahsulotlar (30 kun)', 'Самые прибыльные товары (30 дней)')} 🔒</h3>${pr.top.map((x, i) => `<div class="trow"><b>${i + 1}</b><span>${esc(x.title)}</span><em>${x.qty} ${a('ta', 'шт')}</em><strong>${money(x.profit)}</strong></div>`).join('')}</div>` : ''}
    <div class="acard"><h3>${a('Kunlik tushum (30 kun)', 'Выручка по дням (30 дней)')}</h3>
      <div class="bars">${days.map(d => `<div class="bar" title="${dateFmt(d.d, false)} — ${money(d.v)} (${d.n})"><i style="height:${d.v / max * 100}%"></i></div>`).join('')}</div>
      <div class="baxis"><span>${dateFmt(days[0].d, false)}</span><span>${dateFmt(days[29].d, false)}</span></div></div>
    <div class="a2">
      <div class="acard"><h3>${a('Eng ko\'p sotilganlar', 'Топ товаров')}</h3>${top.length ? top.map((x, i) => `<div class="trow"><b>${i + 1}</b><span>${esc(x.title)}</span><em>${x.qty} ${a('ta', 'шт')}</em><strong>${money(x.sum)}</strong></div>`).join('') : `<p class="muted">${a('Hali sotuv yo\'q', 'Продаж пока нет')}</p>`}</div>
      <div class="acard"><h3>${a('Hududlar bo\'yicha', 'По регионам')}</h3>${regs.length ? regs.map(([r, n]) => `<div class="hbar"><span>${esc(r)}</span><i><u style="width:${n / rmax * 100}%"></u></i><b>${n}</b></div>`).join('') : `<p class="muted">—</p>`}</div>
    </div>
    <div class="acard"><h3>${a('Kam qolgan mahsulotlar', 'Заканчиваются')} <span class="muted">(≤ 3)</span></h3>
      ${low.length ? low.map(p => `<div class="lowrow">${thumb(p)}<a href="#/admin/product/${p.id}">${esc(p.title_uz)}</a><span class="stock ${stockInfo(p.stock).cls}">${p.stock} ${a('ta', 'шт')}</span>
        <div class="qadd"><input type="number" min="1" value="5" aria-label="qty"><button class="btn sm" data-restock="${p.id}">+ ${a('Qo\'shish', 'Добавить')}</button></div></div>`).join('') : `<p class="muted">${a('Hammasi yetarli', 'Всего достаточно')} ✓</p>`}</div>`;
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-restock]'); if (!b) return;
    const n = +b.previousElementSibling.value || 0; const p = data.prod(b.dataset.restock); if (!p || n <= 0) return;
    b.disabled = true;
    const { data: v, error } = await sb.rpc('receive_stock', { p_product: p.id, p_qty: n, p_unit_cost: null, p_supplier: null, p_note: null });
    if (error) { b.disabled = false; return toast(errText(error), 'bad'); }
    p.stock = v; toast(a('Zaxira yangilandi', 'Остаток обновлён') + `: ${v}`, 'ok'); ctx.go(location.hash);
  });
}

/* ======================= orders ======================= */
async function orders(el, args, q) {
  let st = q.get('st') || 'all', text = q.get('q') || '', from = '', to = '', shown = [];
  el.innerHTML = `<div class="ahead"><h1 class="ph">${a('Buyurtmalar', 'Заказы')}</h1>${can('excel') ? `<button class="btn ghost sm" id="oexp">${UI.download}Excel</button>` : ''}</div>
    <div class="toolbar"><div class="chips">${['all', 'new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].map(s => `<button class="chip ${st === s ? 'on' : ''}" data-st="${s}">${s === 'all' ? t('all') : t('st_' + s)}<i id="c_${s}"></i></button>`).join('')}</div>
      <input class="srch" placeholder="${a('№, ism yoki telefon', '№, имя или телефон')}" id="osq" value="${esc(text)}"></div>
    <div class="toolbar dates"><label>${a('dan', 'с')} <input type="date" id="ofrom"></label><label>${a('gacha', 'по')} <input type="date" id="oto"></label>
      <div class="chips">${[[0, a('Bugun', 'Сегодня')], [7, a('7 kun', '7 дней')], [30, a('30 kun', '30 дней')]].map(([d, l]) => `<button class="chip" data-days="${d}">${l}</button>`).join('')}<button class="chip" data-days="">${t('all')}</button></div>
      <span class="muted small" id="osum"></span></div>
    <div id="olist"><div class="skel" style="height:200px"></div></div>`;
  let all = [];
  const load = async () => {
    const { data: os } = await sb.from('orders').select('*, order_items(qty, title, price)').order('created_at', { ascending: false }).limit(2000);
    all = os || []; draw();
  };
  const inRange = o => { const d = new Date(o.created_at); return (!from || d >= new Date(from + 'T00:00')) && (!to || d <= new Date(to + 'T23:59:59')); };
  const draw = () => {
    const ranged = all.filter(inRange);
    ['all', 'new', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'].forEach(s => { const c = $('#c_' + s); if (c) c.textContent = (s === 'all' ? ranged.length : ranged.filter(o => o.status === s).length) || ''; });
    let list = st === 'all' ? ranged : ranged.filter(o => o.status === st);
    if (text) { const x = text.toLowerCase(); list = list.filter(o => String(o.id).includes(x) || o.name.toLowerCase().includes(x) || o.phone.replace(/\D/g, '').includes(x.replace(/\D/g, '') || '§') || (o.tracking || '').toLowerCase().includes(x)); }
    shown = list;
    const live = list.filter(o => o.status !== 'cancelled');
    $('#osum').textContent = can('dashboard') ? `${live.length} ${a('ta', 'шт')} · ${money(live.reduce((s2, o) => s2 + o.total, 0))}` : '';
    $('#olist').innerHTML = list.length ? `<div class="otable">${list.map(o => `<a class="orow ${o.status === 'new' ? 'isnew' : ''}" href="#/admin/order/${o.id}">
      <b>#${o.id}</b><span class="oname">${esc(o.name)}<em>${esc(o.phone)}</em></span><span class="muted small">${esc(o.region || t(o.delivery))}</span>
      <span class="muted small">${ago(o.created_at)}</span><span>${o.order_items.reduce((s, i) => s + i.qty, 0)} ${a('ta', 'шт')}</span><strong>${money(o.total)}</strong>
      <span class="st st-${o.status}">${t('st_' + o.status)}</span></a>`).join('')}</div>` : `<p class="muted pad">${a('Buyurtma yo\'q', 'Заказов нет')}</p>`;
  };
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-st]'); if (b) { st = b.dataset.st; $$('[data-st]', el).forEach(x => x.classList.toggle('on', x === b)); draw(); }
    const dd = e.target.closest('[data-days]');
    if (dd) { const n = dd.dataset.days; const day = x => new Date(Date.now() - x * 864e5 + 5 * 36e5).toISOString().slice(0, 10);
      from = n === '' ? '' : day(+n); to = ''; $('#ofrom').value = from; $('#oto').value = to; $$('[data-days]', el).forEach(x => x.classList.toggle('on', x === dd)); draw(); }
    if (e.target.closest('#oexp')) exportOrders(shown);
  });
  $('#ofrom').onchange = e => { from = e.target.value; $$('[data-days]', el).forEach(x => x.classList.remove('on')); draw(); };
  $('#oto').onchange = e => { to = e.target.value; $$('[data-days]', el).forEach(x => x.classList.remove('on')); draw(); };
  $('#osq').addEventListener('input', debounce(e => { text = e.target.value.trim(); draw(); }, 200));
  await load();
  ctx.onCleanup(data.onChange(k => { if (k === 'order') load(); }));
}

async function exportOrders(list) {
  const X = await import('xlsx');
  const rows = list.map(o => ({ '№': o.id, [a('Sana', 'Дата')]: dateFmt(o.created_at), [a('Holat', 'Статус')]: t('st_' + o.status), [a('Mijoz', 'Клиент')]: o.name, [a('Telefon', 'Телефон')]: o.phone,
    [a('Viloyat', 'Регион')]: o.region || '', [a('Manzil', 'Адрес')]: o.address || '', [a('Yetkazish', 'Доставка')]: t(o.delivery), [a('To\'lov', 'Оплата')]: t(o.payment),
    [a('Mahsulotlar', 'Товары')]: o.order_items.map(i => `${i.title} ×${i.qty}`).join('; '), [a('Summa', 'Сумма')]: o.subtotal, [a('Chegirma', 'Скидка')]: o.discount,
    [a('Yetkazish narxi', 'Стоимость доставки')]: o.delivery_fee, [a('Jami', 'Итого')]: o.total, [a('Trek', 'Трек')]: o.tracking || '' }));
  const ws = X.utils.json_to_sheet(rows); ws['!cols'] = [6, 16, 12, 20, 16, 14, 24, 10, 12, 50, 12, 10, 10, 12, 14].map(w => ({ wch: w }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, a('Buyurtmalar', 'Заказы'));
  X.writeFile(wb, `buyurtmalar-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
async function order(el, args) {
  const id = +args[0];
  const { data: o } = await sb.from('orders').select('*, order_items(*), order_events(*)').eq('id', id).maybeSingle();
  if (!o) { el.innerHTML = `<p class="pad">${a('Topilmadi', 'Не найдено')}</p>`; return; }
  const { count: prev } = await sb.from('orders').select('id', { count: 'exact', head: true }).eq('customer_id', o.customer_id);
  const ev = [...o.order_events].sort((x, y) => new Date(x.created_at) - new Date(y.created_at));
  const i = STATUSES.indexOf(o.status); const next = o.status !== 'cancelled' && i < STATUSES.length - 1 ? STATUSES[i + 1] : null;
  const nextLbl = { confirmed: a('Tasdiqlash', 'Подтвердить'), packed: a('Qadoqlandi', 'Упакован'), shipped: a('Jo\'natildi', 'Отправлен'), delivered: a('Yetkazildi', 'Доставлен') };
  const tel = o.phone.replace(/[^\d+]/g, '');
  el.innerHTML = `<a href="#/admin/orders" class="backl">${UI.back}${a('Buyurtmalar', 'Заказы')}</a>
    <div class="ahead"><h1 class="ph">${t('order')} #${o.id} <span class="st st-${o.status}">${t('st_' + o.status)}</span></h1>
      <button class="btn ghost sm" onclick="window.print()">${UI.print}${a('Chop etish', 'Печать')}</button></div>
    <p class="muted">${dateFmt(o.created_at)}</p>
    <div class="a2 wide">
      <div>
        <div class="acard"><h3>${a('Mahsulotlar', 'Товары')}</h3>
          ${o.order_items.map(it => { const p = data.prod(it.product_id); return `<div class="lowrow">${thumb(it.photo || { icon: it.icon })}<a href="#/admin/product/${it.product_id}">${esc(it.title)}</a><span>${money(it.price)} × ${it.qty}</span><b>${money(it.price * it.qty)}</b>${p ? `<em class="muted small">${a('qoldiq', 'остаток')}: ${p.stock}</em>` : ''}${it.preorder_qty ? `<span class="stock pre">${a(`${it.preorder_qty} tasi oldindan buyurtma — omborda yo'q edi`, `${it.preorder_qty} шт под заказ — не было на складе`)}</span>` : ''}</div>`; }).join('')}
          <div class="srows"><div><span>${t('subtotal')}</span><b>${money(o.subtotal)}</b></div>
            ${o.discount ? `<div class="g"><span>${t('promo')} ${esc(o.promo_code)}</span><b>−${money(o.discount)}</b></div>` : ''}
            <div><span>${t('deliveryFee')}</span><b>${o.delivery_fee ? money(o.delivery_fee) : t('free')}</b></div>
            <div class="tot"><span>${t('total')}</span><b>${money(o.total)}</b></div></div></div>
        <div class="acard"><h3>${a('Tarix', 'История')}</h3><ol class="track compact">${ev.map(e => `<li class="done"><i>${UI.check}</i><div><b>${t('st_' + e.status)}</b><span>${dateFmt(e.created_at)}</span>${e.note ? `<em>${esc(e.note)}</em>` : ''}</div></li>`).join('')}</ol></div>
      </div>
      <div>
        <div class="acard noprint"><h3>${a('Holatni o\'zgartirish', 'Изменить статус')}</h3>
          <textarea id="snote" rows="2" placeholder="${a('Mijozga izoh (ixtiyoriy): masalan, kuryer 14:00 da keladi', 'Комментарий клиенту (необязательно): например, курьер будет в 14:00')}"></textarea>
          <div class="row gap wrapr">
            ${next ? `<button class="btn" data-set="${next}">${UI.check}${nextLbl[next]}</button>` : ''}
            ${o.status !== 'cancelled' && o.status !== 'delivered' && can('cancel') ? `<button class="btn ghost danger" data-set="cancelled">${a('Bekor qilish', 'Отменить')}</button>` : ''}
          </div>
          ${o.status !== 'cancelled' ? `<details class="small"><summary>${a('Boshqa holat', 'Другой статус')}</summary><div class="chips">${STATUSES.filter(s => s !== o.status).map(s => `<button class="chip" data-set="${s}">${t('st_' + s)}</button>`).join('')}</div></details>` : ''}
          ${o.delivery !== 'pickup' && o.status !== 'cancelled' ? `<form class="trk" id="trkf"><label class="fld"><span>${a('Trek raqami (pochta / BTS)', 'Трек-номер (почта / BTS)')}</span><input name="tracking" value="${esc(o.tracking || '')}" placeholder="BTS 123456789"></label><button class="btn ghost sm">${t('save')}</button></form>
            <p class="muted small">${a('Mijoz «Jo\'natildi» xabarida trek raqamini ko\'radi.', 'Клиент увидит трек-номер в сообщении «Отправлен».')}</p>` : ''}
          <p class="muted small">${a('Bekor qilinsa, mahsulotlar omborga qaytadi. Mijozga bildirishnoma boradi.', 'При отмене товары возвращаются на склад. Клиент получит уведомление.')}</p></div>
        <div class="acard"><h3>${a('Mijoz', 'Клиент')}</h3>
          <div class="kv"><span>${t('name')}</span><b>${esc(o.name)}</b></div>
          <div class="kv"><span>${t('phone')}</span><b><a href="tel:${esc(tel)}">${esc(o.phone)}</a></b></div>
          <div class="kv"><span>${t('deliveryMethod')}</span><b>${t(o.delivery)}</b></div>
          ${o.address || o.region ? `<div class="kv"><span>${t('address')}</span><b>${esc([o.region, o.address].filter(Boolean).join(', '))}</b></div>` : ''}
          <div class="kv"><span>${t('payment')}</span><b>${t(o.payment)}</b></div>
          ${o.note ? `<div class="kv"><span>${a('Izoh', 'Комментарий')}</span><b>${esc(o.note)}</b></div>` : ''}
          <div class="kv"><span>${a('Buyurtmalari', 'Заказов')}</span><b>${prev || 1}</b></div>
          <div class="row gap noprint"><a class="btn ghost sm" href="tel:${esc(tel)}">${UI.phone}${a('Qo\'ng\'iroq', 'Позвонить')}</a>
            <a class="btn ghost sm" href="#/admin/chat/${o.customer_id}?order=${o.id}">${UI.chat}${a('Yozish', 'Написать')}</a></div></div>
      </div></div>`;
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-set]'); if (!b) return;
    const s = b.dataset.set;
    if (s === 'cancelled' && !confirm(a('Buyurtma bekor qilinsinmi? Mahsulotlar omborga qaytadi.', 'Отменить заказ? Товары вернутся на склад.'))) return;
    b.disabled = true;
    const { error } = await sb.rpc('set_order_status', { p_order: o.id, p_status: s, p_note: $('#snote').value || null });
    if (error) { b.disabled = false; return toast(errText(error), 'bad'); }
    toast(t('saved'), 'ok'); await data.loadCatalog(); ctx.go(location.hash);
  });
  const tf = $('#trkf');
  if (tf) tf.addEventListener('submit', async e => {
    e.preventDefault(); const v = tf.tracking.value.trim() || null;
    const { error } = await sb.from('orders').update({ tracking: v }).eq('id', o.id);
    toast(error ? errText(error) : t('saved'), error ? 'bad' : 'ok'); if (!error) o.tracking = v;
  });
}

/* ======================= products ======================= */
async function products(el, args, q) {
  let f = { text: '', cat: '', st: q.get('st') || '' };
  el.innerHTML = `<div class="ahead"><h1 class="ph">${a('Mahsulotlar', 'Товары')} <span class="muted" id="pc"></span></h1>
    ${can('excel') || can('products') ? `<div class="row gap wrapr">${can('excel') ? `<button class="btn ghost sm" data-x="export">${UI.download}Excel</button>` : ''}
      ${can('excel') && can('products') && can('prices') && can('stock') ? `<label class="btn ghost sm">${UI.upload}${a('Excel yuklash', 'Загрузить Excel')}<input type="file" accept=".xlsx,.xls,.csv" hidden id="ximp"></label>` : ''}
      ${can('products') ? `<a class="btn sm" href="#/admin/product/new">${UI.plus}${a('Yangi mahsulot', 'Новый товар')}</a>` : ''}</div>` : ''}</div>
    <div class="toolbar"><input class="srch" placeholder="${a('Nomi, brend, № yoki shtrix-kod', 'Название, бренд, № или штрихкод')}" id="psq"><button class="btn ghost sm" data-x="scan" title="${a('Shtrix-kodni skanerlash', 'Сканировать штрихкод')}">${UI.search}${a('Skaner', 'Сканер')}</button>
      <select id="pcat"><option value="">${t('cats')}: ${t('all')}</option>${S.cats.map(c => `<option value="${c.id}">${esc(c.name_uz)}</option>`).join('')}</select>
      <select id="pst"><option value="">${a('Barchasi', 'Все')}</option><option value="low" ${f.st === 'low' ? 'selected' : ''}>${a('Kam qolgan (≤3)', 'Мало (≤3)')}</option><option value="out">${a('Tugagan', 'Нет в наличии')}</option><option value="off">${a('Yashirilgan', 'Скрытые')}</option></select></div>
    ${can('stock') ? `<p class="muted small">${a('Zaxirani shu yerda tez o\'zgartiring: − / + yoki sonni yozing — avtomatik saqlanadi va mijozlar darhol ko\'radi. Har bir o\'zgarish «Ombor» tarixiga yoziladi.', 'Меняйте остаток прямо здесь: − / + или введите число — сохраняется сразу, клиенты видят мгновенно. Каждое изменение попадает в историю «Склада».')}</p>` : ''}
    <div id="plist"></div>`;
  const draw = () => {
    let list = [...S.products];
    if (f.text) { const x = f.text.toLowerCase(); list = list.filter(p => (p.title_uz + ' ' + (p.title_ru || '') + ' ' + (p.brand || '') + ' ' + p.id + ' ' + (p.barcode || '') + ' ' + (p.variant_label || '')).toLowerCase().includes(x)); }
    if (f.cat) list = list.filter(p => p.category_id == f.cat);
    if (f.st === 'low') list = list.filter(p => p.stock > 0 && p.stock <= 3);
    if (f.st === 'out') list = list.filter(p => p.stock <= 0);
    if (f.st === 'off') list = list.filter(p => !p.is_active);
    $('#pc').textContent = list.length;
    $('#plist').innerHTML = `<div class="ptable">${list.map(p => `<div class="prow ${p.is_active ? '' : 'off'}" data-id="${p.id}">
      <a href="#/admin/product/${p.id}" class="pimg">${thumb(p)}</a>
      <div class="pmeta"><a href="#/admin/product/${p.id}">${esc(p.title_uz)}</a><span class="muted small">#${p.id} · ${esc((S.cats.find(c => c.id === p.category_id) || {}).name_uz || '—')} · ${t('sold', p.sold)}${p.reviews_count ? ` · ★ ${p.rating}` : ''}</span></div>
      <div class="pprice2"><b>${money(p.price)}</b>${pct(p) ? `<s>${money(p.old_price)}</s>` : ''}</div>
      ${can('stock') ? `<div class="sedit"><button data-d="-1">−</button><input type="number" min="0" value="${p.stock}" data-stock="${p.id}" aria-label="stock"><button data-d="1">+</button></div>` : `<div class="sedit ro"><b>${p.stock}</b></div>`}
      <span class="stock ${stockOf(p).cls}">${stockOf(p).txt}</span>
      ${can('products') ? `<label class="sw" title="${a('Saytda ko\'rinadi', 'Видно на сайте')}"><input type="checkbox" data-active="${p.id}" ${p.is_active ? 'checked' : ''}><i></i></label>` : '<span></span>'}
      <div class="pact">${can('products') ? `<a class="ib" href="#/admin/product/${p.id}" title="${a('Tahrirlash', 'Изменить')}">${UI.edit}</a><button class="ib" data-dup="${p.id}" title="${a('Nusxa', 'Копия')}">${UI.copy}</button>` : ''}<a class="ib" href="#/p/${p.id}" title="${a('Saytda', 'На сайте')}">${UI.eye}</a></div>
    </div>`).join('')}</div>`;
  };
  draw();
  $('#psq').addEventListener('input', debounce(e => { f.text = e.target.value.trim(); draw(); }, 150));
  $('#pcat').onchange = e => { f.cat = e.target.value; draw(); };
  $('#pst').onchange = e => { f.st = e.target.value; draw(); };
  // stock edits: +/- send a delta (safe if a customer buys at the same moment); typing sets the exact number
  const showStock = (id, v) => {
    const p = data.prod(id); if (p) p.stock = v;
    const inp = $(`[data-stock="${id}"]`, el); if (inp && document.activeElement !== inp) inp.value = v;
    const row = $(`.prow[data-id="${id}"] .stock`, el); if (row) { const si = stockInfo(v); row.className = 'stock ' + si.cls; row.textContent = si.txt; }
  };
  const pend = {}; // per product: { delta, timer, set }
  const flush = async id => {
    const x = pend[id]; delete pend[id]; if (!x) return;
    let res;
    if (x.set != null) res = await sb.rpc('set_stock', { p_product: id, p_value: x.set, p_reason: 'adjust', p_note: null });
    else if (x.delta) res = await sb.rpc('adjust_stock', { p_product: id, p_delta: x.delta, p_reason: 'adjust', p_note: null });
    else return;
    if (res.error) return toast(errText(res.error), 'bad');
    showStock(id, res.data); toast(a('Zaxira saqlandi', 'Остаток сохранён') + `: ${res.data}`, 'ok');
  };
  const queue = (id, patch) => {
    const x = pend[id] || (pend[id] = { delta: 0, set: null });
    if ('set' in patch) { x.set = patch.set; x.delta = 0; } else if (x.set != null) x.set = Math.max(0, x.set + patch.delta); else x.delta += patch.delta;
    clearTimeout(x.timer); x.timer = setTimeout(() => flush(id), 600);
  };
  ctx.onCleanup(() => Object.keys(pend).forEach(id => { clearTimeout(pend[id].timer); flush(+id); }));
  el.addEventListener('click', async e => {
    const d = e.target.closest('[data-d]');
    if (d) { const inp = $('input', d.parentElement); const nv = Math.max(0, (+inp.value || 0) + +d.dataset.d); const delta = nv - (+inp.value || 0); inp.value = nv; if (delta) queue(+inp.dataset.stock, { delta }); }
    const dup = e.target.closest('[data-dup]');
    if (dup) {
      const p = data.prod(dup.dataset.dup); const { id, created_at, updated_at, sold, rating, reviews_count, ...rest } = p;
      const { data: np, error } = await sb.from('products').insert({ ...rest, title_uz: p.title_uz + ' (nusxa)', stock: 0, is_active: false }).select().single();
      if (error) return toast(errText(error), 'bad');
      S.products.unshift(np); ctx.go('#/admin/product/' + np.id);
    }
    const x = e.target.closest('[data-x=export]'); if (x) exportXlsx();
    if (e.target.closest('[data-x=scan]')) {
      const code = await scanBarcode(); if (!code) return;
      const hit = S.products.find(p => p.barcode === code);
      if (hit) ctx.go('#/admin/product/' + hit.id);
      else if (can('products') && confirm(a(`«${code}» shtrix-kodli mahsulot yo'q. Yangi mahsulot qo'shilsinmi?`, `Товара со штрихкодом «${code}» нет. Создать новый?`))) ctx.go('#/admin/product/new?barcode=' + encodeURIComponent(code));
      else { f.text = code; $('#psq').value = code; draw(); }
    }
  });
  el.addEventListener('input', e => { const s = e.target.closest('[data-stock]'); if (s && s.value !== '') queue(+s.dataset.stock, { set: Math.max(0, Math.round(+s.value)) }); });
  el.addEventListener('change', async e => {
    const s = e.target.closest('[data-active]');
    if (s) { const { error } = await sb.from('products').update({ is_active: s.checked }).eq('id', s.dataset.active); if (error) return toast(errText(error), 'bad'); data.prod(s.dataset.active).is_active = s.checked; draw(); toast(t('saved'), 'ok'); }
    if (e.target.id === 'ximp') { const file = e.target.files[0]; if (file) await importXlsx(file); e.target.value = ''; draw(); }
  });
  ctx.onCleanup(data.onChange(k => { if (k === 'products' && !el.contains(document.activeElement)) draw(); }));
}

const XCOLS = ['id', 'title_uz', 'title_ru', 'category', 'brand', 'price', 'old_price', 'stock', 'active', 'barcode'];
async function exportXlsx() {
  const X = await import('xlsx');
  const rows = S.products.map(p => ({ id: p.id, title_uz: p.title_uz, title_ru: p.title_ru || '', category: (S.cats.find(c => c.id === p.category_id) || {}).name_uz || '', brand: p.brand || '', price: p.price, old_price: p.old_price || '', stock: p.stock, active: p.is_active ? 1 : 0, barcode: p.barcode || '', sold: p.sold }));
  const ws = X.utils.json_to_sheet(rows, { header: [...XCOLS, 'sold'] }); ws['!cols'] = [6, 40, 40, 20, 14, 12, 12, 8, 7, 16, 8].map(w => ({ wch: w }));
  const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, 'Mahsulotlar');
  X.writeFile(wb, `mahsulotlar-${new Date().toISOString().slice(0, 10)}.xlsx`);
}
async function importXlsx(file) {
  const X = await import('xlsx');
  const wb = X.read(await file.arrayBuffer());
  const rows = X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
  const ups = [], ins = [], errs = [];
  rows.forEach((r, i) => {
    const title = String(r.title_uz || '').trim(); const price = Math.round(+String(r.price).replace(/\s/g, ''));
    if (!title || !(price >= 0)) { errs.push(i + 2); return; }
    const cat = S.cats.find(c => c.name_uz.toLowerCase() === String(r.category || '').trim().toLowerCase() || c.name_ru.toLowerCase() === String(r.category || '').trim().toLowerCase());
    const row = { title_uz: title, title_ru: String(r.title_ru || '').trim() || null, brand: String(r.brand || '').trim() || null, price,
      old_price: r.old_price === '' ? null : Math.round(+String(r.old_price).replace(/\s/g, '')) || null,
      stock: Math.max(0, Math.round(+r.stock || 0)), is_active: !(String(r.active) === '0'), category_id: cat ? cat.id : null };
    if (r.barcode !== undefined) row.barcode = String(r.barcode).trim() || null;
    if (r.id && data.prod(r.id)) ups.push({ id: +r.id, ...row }); else ins.push(row);
  });
  if (!confirm(a(`Yangilanadi: ${ups.length}, yangi qo'shiladi: ${ins.length}${errs.length ? `, xato qatorlar: ${errs.join(', ')}` : ''}. Davom etilsinmi?`,
    `Обновится: ${ups.length}, добавится: ${ins.length}${errs.length ? `, ошибки в строках: ${errs.join(', ')}` : ''}. Продолжить?`))) return;
  for (const u of ups) {
    const { id, stock, ...rest } = u; const { error } = await sb.from('products').update(rest).eq('id', id); if (error) { toast(errText(error), 'bad'); return; }
    if (data.prod(id).stock !== stock) { const r = await sb.rpc('set_stock', { p_product: id, p_value: stock, p_reason: 'import', p_note: null }); if (r.error) { toast(errText(r.error), 'bad'); return; } }
  }
  if (ins.length) { const { error } = await sb.from('products').insert(ins); if (error) { toast(errText(error), 'bad'); return; } }
  await data.loadCatalog(); toast(a('Excel yuklandi', 'Excel загружен') + ` ✓ (${ups.length + ins.length})`, 'ok');
}

async function product(el, args, q) {
  if (!can('products')) { ctx.go('#/admin/products'); return; }
  const isNew = args[0] === 'new';
  const p = isNew ? { title_uz: '', title_ru: '', desc_uz: '', desc_ru: '', brand: '', price: '', old_price: '', stock: 1, specs: [], photos: [], icon: 'box', is_active: true, category_id: S.cats[0] && S.cats[0].id, barcode: (q && q.get('barcode')) || '' } : { ...data.prod(args[0]) };
  if (!isNew && !p.id) { el.innerHTML = `<p class="pad">${a('Topilmadi', 'Не найдено')}</p>`; return; }
  let cost = null;
  if (isOwner() && !isNew) { const { data: c } = await sb.from('product_costs').select('cost_price').eq('product_id', p.id).maybeSingle(); cost = c ? c.cost_price : null; }
  const groups = [...new Set(S.products.map(x => x.variant_group).filter(Boolean))];
  let photos = [...(p.photos || [])], specs = (p.specs || []).map(s => ({ ...s })), video = p.video_url || null;
  const sale = p.sale_ends ? new Date(new Date(p.sale_ends) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  el.innerHTML = `<a href="#/admin/products" class="backl">${UI.back}${a('Mahsulotlar', 'Товары')}</a>
    <div class="ahead"><h1 class="ph">${isNew ? a('Yangi mahsulot', 'Новый товар') : esc(p.title_uz)}</h1>${!isNew ? `<div class="row gap wrapr"><button type="button" class="btn ghost sm" id="chpost">📢 ${a('Kanalga joylash', 'В канал')}</button><a class="btn ghost sm" href="#/p/${p.id}">${UI.eye}${a('Saytda ko\'rish', 'На сайте')}</a></div>` : ''}</div>
    <form id="pf" class="a2 wide" novalidate>
      <div>
        <div class="acard"><h3>${a('Rasmlar', 'Фото')} <span class="muted small">${a('birinchisi asosiy · 10 tagacha', 'первое — главное · до 10')}</span></h3>
          <div class="phgrid" id="phg"></div>
          <label class="drop" id="drop">${UI.upload}<span>${a('Rasm tanlang yoki shu yerga tashlang', 'Выберите фото или перетащите сюда')}</span><input type="file" accept="image/*" multiple hidden id="phf"></label>
          <div class="vid"><b>${a('Video (ixtiyoriy, 5 MB gacha mp4)', 'Видео (необязательно, mp4 до 5 МБ)')}</b><div id="vbox"></div>
            <label class="btn ghost sm">${UI.upload}${a('Video yuklash', 'Загрузить видео')}<input type="file" accept="video/mp4" hidden id="vf"></label></div>
          <details class="small"><summary>${a('Rasm bo\'lmasa — belgi', 'Иконка, если нет фото')}</summary><div class="icons">${ICON_KEYS.map(k => `<label class="${p.icon === k ? 'on' : ''}"><input type="radio" name="icon" value="${k}" ${p.icon === k ? 'checked' : ''} hidden>${ICONS[k]}</label>`).join('')}</div></details>
        </div>
        <div class="acard"><h3>${a('Xususiyatlar', 'Характеристики')}</h3><div id="specs"></div>
          <button type="button" class="btn ghost sm" id="addspec">${UI.plus}${a('Qator qo\'shish', 'Добавить строку')}</button></div>
      </div>
      <div>
        <div class="acard"><h3>${a('Asosiy', 'Основное')}</h3>
          <label class="fld"><span>${a('Nomi (o\'zbekcha)', 'Название (узб.)')} *</span><input name="title_uz" required value="${esc(p.title_uz)}"></label>
          <label class="fld"><span>${a('Nomi (ruscha)', 'Название (рус.)')}</span><input name="title_ru" value="${esc(p.title_ru || '')}"></label>
          <div class="row2"><label class="fld"><span>${t('cats')}</span><select name="category_id">${S.cats.map(c => `<option value="${c.id}" ${p.category_id === c.id ? 'selected' : ''}>${esc(c.name_uz)}</option>`).join('')}</select></label>
            <label class="fld"><span>${t('brand')}</span><input name="brand" value="${esc(p.brand || '')}" list="brands"><datalist id="brands">${[...new Set(S.products.map(x => x.brand).filter(Boolean))].map(b => `<option value="${esc(b)}">`).join('')}</datalist></label></div>
          <label class="fld"><span>${a('Tavsif (o\'zbekcha)', 'Описание (узб.)')}</span><textarea name="desc_uz" rows="4">${esc(p.desc_uz || '')}</textarea></label>
          <label class="fld"><span>${a('Tavsif (ruscha)', 'Описание (рус.)')}</span><textarea name="desc_ru" rows="3">${esc(p.desc_ru || '')}</textarea></label></div>
        <div class="acard"><h3>${a('Narx va zaxira', 'Цена и остаток')}</h3>
          <div class="row2"><label class="fld"><span>${a('Narx, so\'m', 'Цена, сум')} *</span><input name="price" ${!isNew && !can('prices') ? 'readonly title="Ruxsat yo\'q"' : ''} type="number" inputmode="numeric" min="0" required value="${esc(p.price)}"></label>
            <label class="fld"><span>${a('Eski narx (chegirma uchun)', 'Старая цена (для скидки)')}</span><input name="old_price" ${!isNew && !can('prices') ? 'readonly title="Ruxsat yo\'q"' : ''} type="number" inputmode="numeric" min="0" value="${esc(p.old_price || '')}"></label></div>
          <p class="muted small" id="dpct"></p>
          <div class="row2"><label class="fld"><span>${a('Omborda, dona', 'На складе, шт')}</span><input name="stock" ${!isNew && !can('stock') ? 'readonly' : ''} type="number" inputmode="numeric" min="0" value="${esc(p.stock)}"></label>
            <label class="fld"><span>${a('Aksiya tugashi (taymer)', 'Конец акции (таймер)')}</span><input name="sale_ends" type="datetime-local" value="${sale}"></label></div>
          ${isOwner() ? `<div class="row2"><label class="fld"><span>${a('Tannarx (kelish narxi), so\'m', 'Себестоимость (закупка), сум')} 🔒</span><input name="cost" type="number" inputmode="numeric" min="0" value="${cost ?? ''}" placeholder="${a('faqat siz ko\'rasiz', 'видите только вы')}"></label><p class="muted small marg" id="marg"></p></div>` : ''}
          <div class="row2"><label class="fld"><span>${a('Ulgurji narx (dona uchun)', 'Оптовая цена (за шт)')}</span><input name="wholesale_price" ${!isNew && !can('prices') ? 'readonly title="Ruxsat yo\'q"' : ''} type="number" inputmode="numeric" min="0" value="${esc(p.wholesale_price ?? '')}"></label>
            <label class="fld"><span>${a('Ulgurji — kamida necha dona', 'Опт — от скольких шт')}</span><input name="wholesale_min" ${!isNew && !can('prices') ? 'readonly title="Ruxsat yo\'q"' : ''} type="number" inputmode="numeric" min="2" value="${esc(p.wholesale_min ?? '')}" placeholder="3"></label></div>
          <label class="chk"><input type="checkbox" name="preorder" ${p.preorder ? 'checked' : ''}><span>${a('Tugasa ham buyurtma qabul qilish (oldindan buyurtma)', 'Принимать заказы, даже когда нет в наличии (предзаказ)')}</span></label>
          <label class="fld" id="pdays" ${p.preorder ? '' : 'hidden'}><span>${a('Qancha kunda keladi', 'Через сколько дней привезём')}</span><input name="preorder_days" value="${esc(p.preorder_days || '')}" placeholder="5-7"></label>
          <label class="chk"><input type="checkbox" name="is_active" ${p.is_active ? 'checked' : ''}><span>${a('Saytda ko\'rsatish', 'Показывать на сайте')}</span></label></div>
        <div class="acard"><h3>${a('Ombor va variantlar', 'Склад и варианты')}</h3>
          <div class="row2"><label class="fld"><span>${a('Shtrix-kod', 'Штрихкод')}</span><span class="inbtn"><input name="barcode" value="${esc(p.barcode || '')}" inputmode="numeric" autocomplete="off"><button type="button" class="ib" id="bscan" title="${a('Skanerlash', 'Сканировать')}">${UI.search}</button></span></label>
            <label class="fld"><span>${a('Variant nomi (rang / model)', 'Название варианта (цвет / модель)')}</span><input name="variant_label" value="${esc(p.variant_label || '')}" placeholder="${a('Qora, 1.7 L', 'Чёрный, 1.7 л')}"></label></div>
          <label class="fld"><span>${a('Variantlar guruhi — bir xil nom bergan mahsulotlar bitta sahifada tanlov bo\'lib chiqadi', 'Группа вариантов — товары с одинаковой группой показываются как выбор на одной странице')}</span><input name="variant_group" value="${esc(p.variant_group || '')}" list="vgroups" placeholder="${a('masalan: xiaomi-kettle-2', 'например: xiaomi-kettle-2')}"><datalist id="vgroups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></label>
          ${!isNew ? `<h4>${a('Zaxira tarixi', 'История остатка')}</h4><div id="pmoves" class="moves sm"><div class="skel" style="height:60px"></div></div><a class="small" href="#/admin/stock?p=${p.id}">${a('Hammasi', 'Все')} →</a>` : ''}</div>
        <div class="row gap stick"><button class="btn lg" type="submit">${t('save')}</button>${!isNew && can('delete') ? `<button type="button" class="btn ghost danger" id="pdel">${UI.trash}${a('O\'chirish', 'Удалить')}</button>` : ''}</div>
      </div>
    </form>`;
  const form = $('#pf');
  let drawPh = () => {
    $('#phg').innerHTML = photos.map((u, i) => `<div class="phi"><img src="${esc(u)}" alt="" data-z="${i}">${i ? `<button type="button" class="phm" data-first="${i}" title="${a('Asosiy qilish', 'Сделать главным')}">★</button>` : '<span class="phmain">★</span>'}<button type="button" class="phx" data-rmph="${i}">${UI.close}</button></div>`).join('');
  };
  let drawV = () => { $('#vbox').innerHTML = video ? `<div class="vprev"><video src="${esc(video)}" controls playsinline></video><button type="button" class="btn ghost sm" id="vrm">${UI.trash}</button></div>` : ''; };
  let drawSpecs = () => {
    $('#specs').innerHTML = specs.map((s, i) => `<div class="specrow"><input placeholder="${a('Nomi (uz)', 'Название (уз)')}" data-sp="${i}" data-k="k" value="${esc(s.k || '')}"><input placeholder="${a('Nomi (ru)', 'Название (ру)')}" data-sp="${i}" data-k="kr" value="${esc(s.kr || '')}"><input placeholder="${a('Qiymati', 'Значение')}" data-sp="${i}" data-k="v" value="${esc(s.v || '')}"><button type="button" class="ib" data-rmsp="${i}">${UI.trash}</button></div>`).join('') || `<p class="muted small">${a('Masalan: Quvvat — 1350 W', 'Например: Мощность — 1350 W')}</p>`;
  };
  const dp = () => {
    const pr = +form.price.value, op = +form.old_price.value; $('#dpct').textContent = op > pr && pr ? a(`Chegirma: −${Math.round((1 - pr / op) * 100)}%`, `Скидка: −${Math.round((1 - pr / op) * 100)}%`) : '';
    const mg = $('#marg'); if (mg) { const c = form.cost.value === '' ? null : +form.cost.value; mg.textContent = c != null && pr ? a(`Foyda: ${money(pr - c)} (${Math.round((pr - c) / pr * 100)}%)`, `Прибыль: ${money(pr - c)} (${Math.round((pr - c) / pr * 100)}%)`) : ''; mg.classList.toggle('bad', c != null && c > pr); }
  };
  // ---- unsaved draft: kept in this browser until Saqlash, restored when the editor is opened again
  const DKEY = 'sf_draft_' + (isNew ? 'new' : p.id); let ready = false;
  const readDraft = () => { try { return JSON.parse(localStorage.getItem(DKEY) || 'null'); } catch { return null; } };
  const dropDraft = () => { try { localStorage.removeItem(DKEY); } catch {} };
  const saveDraft = debounce(() => {
    if (!ready || !document.body.contains(form)) return;
    const fields = {}; for (const el2 of form.elements) { if (!el2.name) continue; if (el2.type === 'checkbox') fields[el2.name] = el2.checked; else if (el2.type === 'radio') { if (el2.checked) fields[el2.name] = el2.value; } else fields[el2.name] = el2.value; }
    try { localStorage.setItem(DKEY, JSON.stringify({ fields, photos, specs, video, at: Date.now() })); } catch {}
  }, 400);
  const draft = readDraft();
  if (draft && Date.now() - draft.at < 30 * 864e5) {
    photos = draft.photos || photos; specs = draft.specs || specs; video = draft.video ?? video;
    for (const el2 of form.elements) {
      if (!el2.name || !(el2.name in draft.fields)) continue;
      if (el2.type === 'checkbox') el2.checked = !!draft.fields[el2.name];
      else if (el2.type === 'radio') el2.checked = el2.value === draft.fields[el2.name];
      else if (!el2.readOnly) el2.value = draft.fields[el2.name];
    }
    if (form.preorder) $('#pdays').hidden = !form.preorder.checked;
    form.insertAdjacentHTML('beforebegin', `<p class="chstat warn draftbar" id="draftbar">${a('Saqlanmagan o\'zgarishlar tiklandi — tekshirib «Saqlash»ni bosing.', 'Восстановлены несохранённые изменения — проверьте и нажмите «Сохранить».')} <button type="button" class="lnk" id="draftdrop">${a('Bekor qilish', 'Отменить')}</button></p>`);
    $('#draftdrop').onclick = () => { dropDraft(); ctx.go(location.hash); };
  }
  form.addEventListener('input', saveDraft); form.addEventListener('change', saveDraft);
  { const _ph = drawPh, _v = drawV, _sp = drawSpecs; drawPh = () => { _ph(); saveDraft(); }; drawV = () => { _v(); saveDraft(); }; drawSpecs = () => { _sp(); saveDraft(); }; }
  drawPh(); drawV(); drawSpecs(); dp(); ready = true;
  if (!isNew) sb.from('stock_moves').select('*').eq('product_id', p.id).order('created_at', { ascending: false }).limit(12).then(({ data: mv }) => { const b = $('#pmoves'); if (b) b.innerHTML = movesHtml(mv || [], false); });
  form.addEventListener('input', e => { const s = e.target.closest('[data-sp]'); if (s) specs[+s.dataset.sp][s.dataset.k] = s.value; if (['price', 'old_price', 'cost'].includes(e.target.name)) dp(); });
  form.preorder.addEventListener('change', () => { $('#pdays').hidden = !form.preorder.checked; });
  const addFiles = async files => {
    const fl = [...files].filter(f => f.type.startsWith('image/')).slice(0, 10 - photos.length);
    if (!fl.length) return;
    $('#drop').classList.add('loading');
    for (const f of fl) {
      try { photos.push(await uploadImage('products', `p/${uid()}.jpg`, f, 1400)); drawPh(); }
      catch (err) { toast(errText(err), 'bad'); }
    }
    $('#drop').classList.remove('loading');
  };
  $('#phf').onchange = e => addFiles(e.target.files);
  const drop = $('#drop');
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); });
  drop.addEventListener('dragleave', () => drop.classList.remove('over'));
  drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });
  $('#vf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 5 * 1024 * 1024) return toast(a('Video 5 MB dan katta', 'Видео больше 5 МБ'), 'bad');
    toast(a('Yuklanmoqda…', 'Загрузка…'));
    const path = `v/${uid()}.mp4`;
    const { error } = await sb.storage.from('products').upload(path, f, { contentType: 'video/mp4' });
    if (error) return toast(errText(error), 'bad');
    video = sb.storage.from('products').getPublicUrl(path).data.publicUrl; drawV();
  };
  el.addEventListener('click', async e => {
    const rm = e.target.closest('[data-rmph]'); if (rm) { photos.splice(+rm.dataset.rmph, 1); drawPh(); }
    const fi = e.target.closest('[data-first]'); if (fi) { const [x] = photos.splice(+fi.dataset.first, 1); photos.unshift(x); drawPh(); }
    const z = e.target.closest('[data-z]'); if (z) lightbox(photos, +z.dataset.z);
    if (e.target.closest('#vrm')) { video = null; drawV(); }
    if (e.target.closest('#bscan')) { const code = await scanBarcode(); if (code) form.barcode.value = code; }
    if (e.target.closest('#addspec')) { specs.push({ k: '', kr: '', v: '' }); drawSpecs(); }
    const rs = e.target.closest('[data-rmsp]'); if (rs) { specs.splice(+rs.dataset.rmsp, 1); drawSpecs(); }
    const ic = e.target.closest('.icons label'); if (ic) { $$('.icons label', el).forEach(x => x.classList.toggle('on', x === ic)); }
    if (e.target.closest('#chpost')) {
      if (!S.settings.tg_channel) return toast(a('Avval Do\'kon → Telegram bo\'limida kanalni kiriting', 'Сначала укажите канал в Магазин → Telegram'), 'warn');
      if (!confirm(a(`«${p.title_uz}» ${S.settings.tg_channel} kanaliga joylansinmi?`, `Опубликовать «${p.title_uz}» в ${S.settings.tg_channel}?`))) return;
      const b = $('#chpost'); b.disabled = true;
      try {
        const r = await data.tgCall('channel_post', { product_id: p.id });
        toast(a('Kanalga joylandi ✓', 'Опубликовано ✓'), 'ok'); if (r.link) window.open(r.link, '_blank');
      } catch (err) {
        const m = err.message || '';
        toast(/not enough rights|administrator|chat not found|CHAT_WRITE|member/i.test(m) ? a('Bot kanalda admin emas. Do\'kon → Telegram bo\'limiga qarang.', 'Бот не админ канала. См. Магазин → Telegram.') : m, 'bad');
      }
      b.disabled = false;
    }
    if (e.target.closest('#pdel')) {
      if (!confirm(a('Mahsulot o\'chirilsinmi? Buni qaytarib bo\'lmaydi. Yashirish uchun «Saytda ko\'rsatish»ni o\'chiring.', 'Удалить товар? Это необратимо. Чтобы скрыть, снимите «Показывать на сайте».'))) return;
      const { error } = await sb.from('products').delete().eq('id', p.id);
      if (error) return toast(errText(error), 'bad');
      S.products = S.products.filter(x => x.id !== p.id); ctx.go('#/admin/products');
    }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    if (!v.title_uz.trim()) { form.title_uz.closest('.fld').classList.add('err'); form.title_uz.focus(); return; }
    if (v.price === '' || +v.price < 0) { form.price.closest('.fld').classList.add('err'); form.price.focus(); return; }
    const wp = v.wholesale_price === '' ? null : Math.round(+v.wholesale_price), wm = v.wholesale_min === '' ? null : Math.round(+v.wholesale_min);
    if ((wp == null) !== (wm == null) || (wm != null && wm < 2)) { form.wholesale_min.closest('.fld').classList.add('err'); form.wholesale_min.focus(); return toast(a('Ulgurji uchun narx va kamida 2 dona sonini kiriting', 'Для опта укажите цену и количество от 2 шт'), 'warn'); }
    const row = {
      title_uz: v.title_uz.trim(), title_ru: v.title_ru.trim() || null, desc_uz: v.desc_uz.trim() || null, desc_ru: v.desc_ru.trim() || null,
      brand: v.brand.trim() || null, category_id: +v.category_id || null, price: Math.round(+v.price),
      old_price: v.old_price && +v.old_price > +v.price ? Math.round(+v.old_price) : null,
      stock: Math.max(0, Math.round(+v.stock || 0)), sale_ends: v.sale_ends ? new Date(v.sale_ends).toISOString() : null,
      is_active: !!v.is_active, photos, video_url: video, icon: v.icon || p.icon || 'box',
      specs: specs.filter(s => s.k && s.v),
      wholesale_price: wp, wholesale_min: wm, preorder: !!v.preorder, preorder_days: v.preorder ? (v.preorder_days.trim() || null) : null,
      barcode: v.barcode.trim() || null, variant_group: v.variant_group.trim() || null, variant_label: v.variant_label.trim() || null,
    };
    const btn = $('button[type=submit]', form); btn.disabled = true;
    const q = isNew ? sb.from('products').insert(row).select().single() : sb.from('products').update(row).eq('id', p.id).select().single();
    const { data: saved, error } = await q; btn.disabled = false;
    if (error) return toast(error.code === '23505' ? a('Bu shtrix-kod boshqa mahsulotda bor', 'Этот штрихкод уже у другого товара') : errText(error), 'bad');
    if (isOwner()) { const nc = v.cost === '' ? null : Math.round(+v.cost); if (nc !== cost) { const r = await sb.rpc('set_cost', { p_product: saved.id, p_cost: nc }); if (r.error) toast(errText(r.error), 'bad'); else cost = nc; } }
    const i = S.products.findIndex(x => x.id === saved.id); if (i >= 0) S.products[i] = saved; else S.products.unshift(saved);
    ready = false; dropDraft(); const db2 = $('#draftbar'); if (db2) db2.remove();
    toast(t('saved'), 'ok'); if (isNew) ctx.go('#/admin/product/' + saved.id); else setTimeout(() => { ready = true; }, 700);
  });
}

/* ======================= stock (warehouse) ======================= */
function movesHtml(list, withProduct = true) {
  if (!list.length) return `<p class="muted small">${a('Hali harakat yo\'q', 'Движений пока нет')}</p>`;
  return `<div class="mtable">${list.map(m => { const p = withProduct ? data.prod(m.product_id) : null; return `<div class="mrow">
    <span class="muted small mdate">${dateFmt(m.created_at)}</span>
    ${withProduct ? `<a class="mprodl" href="#/admin/product/${m.product_id}">${esc(p ? p.title_uz : '#' + m.product_id)}</a>` : ''}
    <span class="rsn r-${esc(m.reason)}">${esc(REASON()[m.reason] || m.reason)}</span>
    <b class="mdelta ${m.delta > 0 ? 'plus' : 'minus'}">${m.delta > 0 ? '+' : ''}${m.delta}</b>
    <span class="muted small">→ ${m.stock_after}</span>
    <span class="small">${esc(m.actor_name || (m.reason === 'sale' ? a('Mijoz', 'Клиент') : '—'))}</span>
    <span class="muted small mnote">${[m.order_id ? `<a href="#/admin/order/${m.order_id}">#${m.order_id}</a>` : '', m.supplier ? esc(m.supplier) : '', isOwner() && m.unit_cost != null ? money(m.unit_cost) + a(' / dona', ' / шт') : '', m.note ? esc(m.note) : ''].filter(Boolean).join(' · ')}</span>
  </div>`; }).join('')}</div>`;
}
async function stock(el, args, q) {
  const f = { p: q.get('p') || '', reason: '', from: '', to: '' };
  el.innerHTML = `<div class="ahead"><h1 class="ph">${a('Ombor', 'Склад')}</h1>
    <div class="row gap wrapr">
      <button class="btn sm" data-mv="receive">${UI.plus}${a('Kirim (tovar keldi)', 'Приход товара')}</button>
      <button class="btn ghost sm" data-mv="writeoff">${UI.minus}${a('Hisobdan chiqarish', 'Списание')}</button>
      <button class="btn ghost sm" data-mv="return">↩ ${a('Mijoz qaytardi', 'Возврат')}</button>
      <button class="btn ghost sm" data-mv="inventory">${UI.check}${a('Sanash', 'Пересчёт')}</button></div></div>
    <p class="muted small">${a('Har bir o\'zgarish shu yerda: kim, qachon, nima uchun. Sotuv va bekor qilishlar avtomatik yoziladi.', 'Здесь каждое изменение остатка: кто, когда, почему. Продажи и отмены записываются автоматически.')}</p>
    <div class="kpis sm" id="skpi"></div>
    <div class="toolbar wrapr">
      <select id="sfp"><option value="">${a('Barcha mahsulotlar', 'Все товары')}</option>${[...S.products].sort((x, y) => x.title_uz.localeCompare(y.title_uz)).map(p => `<option value="${p.id}" ${f.p == p.id ? 'selected' : ''}>${esc(p.title_uz)}</option>`).join('')}</select>
      <select id="sfr"><option value="">${a('Barcha turlar', 'Все типы')}</option>${Object.entries(REASON()).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select>
      <label class="small">${a('dan', 'с')} <input type="date" id="sff"></label><label class="small">${a('gacha', 'по')} <input type="date" id="sft"></label>
    </div>
    <div id="mlist"><div class="skel" style="height:200px"></div></div>`;
  const load = async () => {
    let qq = sb.from('stock_moves').select('*').order('created_at', { ascending: false }).limit(500);
    if (f.p) qq = qq.eq('product_id', f.p);
    if (f.reason) qq = qq.eq('reason', f.reason);
    if (f.from) qq = qq.gte('created_at', new Date(f.from + 'T00:00').toISOString());
    if (f.to) qq = qq.lte('created_at', new Date(f.to + 'T23:59:59').toISOString());
    const { data: mv, error } = await qq;
    const box = $('#mlist'); if (!box) return;
    if (error) { box.innerHTML = `<p class="chstat bad">${esc(errText(error))}</p>`; return; }
    const list = mv || [];
    const sum = r => Math.abs(list.filter(m => m.reason === r).reduce((s2, m) => s2 + m.delta, 0));
    $('#skpi').innerHTML = [['receive', a('Keldi', 'Пришло')], ['sale', a('Sotildi', 'Продано')], ['writeoff', a('Hisobdan chiqdi', 'Списано')], ['return', a('Qaytdi', 'Возвращено')]]
      .map(([r, l]) => `<div class="kpi"><span>${l}</span><b>${sum(r)} ${a('dona', 'шт')}</b></div>`).join('');
    box.innerHTML = movesHtml(list, !f.p);
  };
  await load();
  $('#sfp').onchange = e => { f.p = e.target.value; load(); };
  $('#sfr').onchange = e => { f.reason = e.target.value; load(); };
  $('#sff').onchange = e => { f.from = e.target.value; load(); };
  $('#sft').onchange = e => { f.to = e.target.value; load(); };
  el.addEventListener('click', e => { const b = e.target.closest('[data-mv]'); if (b) moveSheet(b.dataset.mv, f.p ? +f.p : null, load); });
  const lz = debounce(load, 800);
  ctx.onCleanup(data.onChange(k => { if (k === 'products' || k === 'order') lz(); }));
}
function moveSheet(kind, preset, onDone) {
  const T = { receive: [a('Kirim — tovar keldi', 'Приход товара'), a('Nechta keldi', 'Сколько пришло')], writeoff: [a('Hisobdan chiqarish', 'Списание'), a('Nechta chiqariladi', 'Сколько списать')],
    return: [a('Mijoz qaytardi', 'Возврат от клиента'), a('Nechta qaytdi', 'Сколько вернули')], inventory: [a('Sanash (inventarizatsiya)', 'Пересчёт (инвентаризация)'), a('Omborda haqiqatda nechta bor', 'Сколько фактически на складе')] }[kind];
  let pid = null;
  openSheet(`<div class="shd"><h3>${T[0]}</h3><button class="ib" data-act="sheet-close">${UI.close}</button></div>
    <form class="sbody" id="mvf" novalidate>
      <label class="fld"><span>${a('Mahsulot', 'Товар')} *</span><span class="inbtn"><input id="mvq" placeholder="${a('Nomi, № yoki shtrix-kod', 'Название, № или штрихкод')}" autocomplete="off"><button type="button" class="ib" id="mvscan" title="${a('Skanerlash', 'Сканировать')}">${UI.search}</button></span></label>
      <div id="mvres" class="mvres"></div><div id="mvsel" class="mvsel"></div>
      <label class="fld"><span>${T[1]} *</span><input name="qty" type="number" inputmode="numeric" min="${kind === 'inventory' ? 0 : 1}"></label>
      ${kind === 'receive' ? `<div class="row2"><label class="fld"><span>${a('Kelish narxi (dona), so\'m', 'Закупочная цена (шт), сум')}</span><input name="cost" type="number" inputmode="numeric" min="0"></label>
        <label class="fld"><span>${a('Yetkazib beruvchi', 'Поставщик')}</span><input name="supplier" autocomplete="off"></label></div>
        <p class="muted small">${a('Kelish narxi kiritilsa, tannarx o\'rtacha hisoblanadi va foyda aniq chiqadi. Mijozlar buni ko\'rmaydi.', 'Если указать закупочную цену, себестоимость пересчитается по среднему, и прибыль будет точной. Клиенты этого не видят.')}</p>` : ''}
      <label class="fld"><span>${kind === 'writeoff' ? a('Sababi', 'Причина') + ' *' : a('Izoh', 'Комментарий')}</span><input name="note" autocomplete="off" placeholder="${kind === 'writeoff' ? a('singan, nuqsonli, yo\'qolgan…', 'сломан, брак, утерян…') : kind === 'return' ? a('buyurtma № va sabab', '№ заказа и причина') : ''}"></label>
    </form>
    <div class="sfoot"><button class="btn full" id="mvsave">${t('save')}</button></div>`);
  const card = $('#sheet .sheet-card');
  const pick = id => {
    const p = data.prod(id); if (!p) return; pid = p.id; $('#mvres').innerHTML = ''; $('#mvq').value = '';
    $('#mvsel').innerHTML = `${thumb(p)}<div><b>${esc(p.title_uz)}</b><span class="muted small">${a('Hozir omborda', 'Сейчас на складе')}: ${p.stock}</span></div>`;
    const qi = $('#mvf').qty; if (qi) qi.focus();
  };
  if (preset) pick(preset);
  $('#mvq').addEventListener('input', debounce(e => {
    const x = e.target.value.trim().toLowerCase(); if (!x) { $('#mvres').innerHTML = ''; return; }
    const exact = S.products.find(p => p.barcode && p.barcode.toLowerCase() === x); if (exact) { pick(exact.id); return; }
    $('#mvres').innerHTML = S.products.filter(p => (p.title_uz + ' ' + (p.title_ru || '') + ' ' + p.id + ' ' + (p.barcode || '') + ' ' + (p.brand || '')).toLowerCase().includes(x)).slice(0, 6)
      .map(p => `<button type="button" data-pick="${p.id}">${thumb(p)}<span>${esc(p.title_uz)}</span><em class="muted small">${p.stock} ${a('ta', 'шт')}</em></button>`).join('') || `<p class="muted small">${t('nothing')}</p>`;
  }, 150));
  $('#mvf').addEventListener('submit', e => { e.preventDefault(); if (e.submitter || document.activeElement !== $('#mvq')) $('#mvsave').click(); });
  card.onclick = async e => {
    const pk = e.target.closest('[data-pick]'); if (pk) pick(+pk.dataset.pick);
    if (e.target.closest('#mvscan')) { const code = await scanBarcode(); if (code) { const p = S.products.find(x => x.barcode === code); if (p) pick(p.id); else toast(a(`«${code}» shtrix-kodli mahsulot topilmadi`, `Товар со штрихкодом «${code}» не найден`), 'warn'); } }
    const sv = e.target.closest('#mvsave'); if (!sv) return;
    const fm = $('#mvf'); const v = Object.fromEntries(new FormData(fm));
    $$('.fld', fm).forEach(x => x.classList.remove('err'));
    if (!pid) { $('#mvq').closest('.fld').classList.add('err'); return toast(a('Mahsulotni tanlang', 'Выберите товар'), 'warn'); }
    const n = Math.round(+v.qty);
    if (v.qty === '' || !(n >= (kind === 'inventory' ? 0 : 1))) { fm.qty.closest('.fld').classList.add('err'); fm.qty.focus(); return; }
    if (kind === 'writeoff' && !v.note.trim()) { fm.note.closest('.fld').classList.add('err'); fm.note.focus(); return; }
    sv.disabled = true;
    const note = (v.note || '').trim() || null;
    const r = kind === 'receive' ? await sb.rpc('receive_stock', { p_product: pid, p_qty: n, p_unit_cost: v.cost === '' || v.cost == null ? null : Math.round(+v.cost), p_supplier: (v.supplier || '').trim() || null, p_note: note })
      : kind === 'inventory' ? await sb.rpc('set_stock', { p_product: pid, p_value: n, p_reason: 'inventory', p_note: note })
        : await sb.rpc('adjust_stock', { p_product: pid, p_delta: kind === 'writeoff' ? -n : n, p_reason: kind, p_note: note });
    sv.disabled = false;
    if (r.error) return toast(errText(r.error), 'bad');
    const p = data.prod(pid); if (p) p.stock = r.data;
    closeSheet(); toast(a('Saqlandi', 'Сохранено') + ` · ${a('omborda', 'на складе')}: ${r.data}`, 'ok'); if (onDone) onDone();
  };
}

/* ======================= barcode scanner (camera, USB scanner or typing) ======================= */
function scanBarcode() {
  return new Promise(resolve => {
    let done = false, stream = null, timer = 0;
    const ov = document.createElement('div'); ov.className = 'scanov';
    ov.innerHTML = `<div class="scanbox" role="dialog"><div class="shd"><h3>${a('Shtrix-kod', 'Штрихкод')}</h3><button class="ib" data-scx>${UI.close}</button></div>
      <div class="scanv"><video playsinline muted></video><i class="scanline"></i></div>
      <p class="muted small" id="scmsg">${a('Kamerani shtrix-kodga qarating', 'Наведите камеру на штрихкод')}</p>
      <form class="row gap scf"><input inputmode="numeric" placeholder="${a('yoki raqamini yozing / USB skaner', 'или введите цифры / USB-сканер')}" autocomplete="off"><button class="btn sm">OK</button></form></div>`;
    document.body.appendChild(ov);
    const onKey = e => { if (e.key === 'Escape') finish(null); };
    const finish = v => {
      if (done) return; done = true; clearTimeout(timer); document.removeEventListener('keydown', onKey, true);
      if (stream) stream.getTracks().forEach(x => x.stop()); ov.remove(); resolve(v ? String(v).trim() : null);
    };
    document.addEventListener('keydown', onKey, true);
    ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('[data-scx]')) finish(null); });
    const inp = $('input', ov);
    $('form', ov).addEventListener('submit', e => { e.preventDefault(); if (inp.value.trim()) finish(inp.value); });
    if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => inp.focus(), 50);
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera');
        let Det = window.BarcodeDetector;
        if (!Det) Det = (await import('barcode-detector/ponyfill')).BarcodeDetector;
        const det = new Det({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'] });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (done) { stream.getTracks().forEach(x => x.stop()); return; }
        const v = $('video', ov); v.srcObject = stream; await v.play();
        const tick = async () => {
          if (done) return;
          try { const r = await det.detect(v); if (r && r.length && r[0].rawValue) { try { navigator.vibrate && navigator.vibrate(60); } catch {} return finish(r[0].rawValue); } } catch {}
          timer = setTimeout(tick, 150);
        };
        tick();
      } catch (e) {
        const m = $('#scmsg', ov); if (m) m.textContent = a('Kamera ochilmadi — raqamni yozing yoki USB skanerdan foydalaning.', 'Камера недоступна — введите цифры или используйте USB-сканер.');
        const vv = $('.scanv', ov); if (vv) vv.hidden = true;
      }
    })();
  });
}

/* ======================= customers ======================= */
async function customers(el) {
  el.innerHTML = `<div class="ahead"><h1 class="ph">${a('Mijozlar', 'Клиенты')} <span class="muted" id="cc"></span></h1><button class="btn ghost sm" id="cexp">${UI.download}Excel</button></div>
    <div class="toolbar"><input class="srch" id="csq" placeholder="${a('Ism, telefon yoki @username', 'Имя, телефон или @username')}">
      <select id="csort"><option value="spent">${a('Ko\'p xarid qilganlar', 'По сумме покупок')}</option><option value="orders">${a('Buyurtmalar soni', 'По числу заказов')}</option><option value="last">${a('Oxirgi buyurtma', 'По последнему заказу')}</option></select></div>
    <div id="clist"><div class="skel" style="height:200px"></div></div>`;
  const { data: cs, error } = await sb.rpc('customers_report');
  if (error) { $('#clist').innerHTML = `<p class="chstat bad">${esc(errText(error))}</p>`; return; }
  const all = cs || []; let text = '', sort = 'spent', shown = [];
  const draw = () => {
    let list = all;
    if (text) { const x = text.toLowerCase(), d = x.replace(/\D/g, ''); list = list.filter(c => (c.name || '').toLowerCase().includes(x) || (c.tg_username || '').toLowerCase().includes(x.replace('@', '')) || (d && (c.phone || '').replace(/\D/g, '').includes(d))); }
    const by = { spent: (p, q2) => q2.spent - p.spent, orders: (p, q2) => q2.orders - p.orders, last: (p, q2) => new Date(q2.last_order) - new Date(p.last_order) };
    list = [...list].sort(by[sort]); shown = list;
    $('#cc').textContent = list.length;
    $('#clist').innerHTML = list.length ? `<div class="ctable">${list.map(c => `<div class="crow2">
      <div class="ava">${esc((c.name || '?').slice(0, 1).toUpperCase())}</div>
      <div class="cmeta"><b>${esc(c.name || a('Mijoz', 'Клиент'))}${c.orders >= 3 ? ' <span class="vip">VIP</span>' : ''}</b><span class="muted small">${[c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}">${esc(c.phone)}</a>` : '', c.tg_username ? `<a href="https://t.me/${esc(c.tg_username)}" target="_blank" rel="noopener">@${esc(c.tg_username)}</a>` : '', esc(c.region || '')].filter(Boolean).join(' · ')}</span></div>
      <span class="small nowrap">${c.orders} ${a('ta buyurtma', 'заказ.')}</span><b class="nowrap">${money(c.spent)}</b><span class="muted small nowrap">${c.last_order ? ago(c.last_order) : ''}</span>
      <div class="pact"><a class="ib" href="#/admin/orders?q=${encodeURIComponent((c.phone || '').replace(/\D/g, '') || c.name || '')}" title="${a('Buyurtmalari', 'Заказы')}">${UI.box}</a><a class="ib" href="#/admin/chat/${c.id}" title="${a('Yozish', 'Написать')}">${UI.chat}</a></div></div>`).join('')}</div>`
      : `<p class="muted pad">${a('Hali mijoz yo\'q', 'Клиентов пока нет')}</p>`;
  };
  draw();
  $('#csq').addEventListener('input', debounce(e => { text = e.target.value.trim(); draw(); }, 150));
  $('#csort').onchange = e => { sort = e.target.value; draw(); };
  $('#cexp').onclick = async () => {
    const X = await import('xlsx');
    const ws = X.utils.json_to_sheet(shown.map(c => ({ [a('Ism', 'Имя')]: c.name || '', [a('Telefon', 'Телефон')]: c.phone || '', Telegram: c.tg_username ? '@' + c.tg_username : '', [a('Viloyat', 'Регион')]: c.region || '',
      [a('Buyurtmalar', 'Заказов')]: c.orders, [a('Jami xarid', 'Сумма покупок')]: c.spent, [a('Oxirgi buyurtma', 'Последний заказ')]: c.last_order ? dateFmt(c.last_order) : '' })));
    ws['!cols'] = [24, 16, 16, 16, 10, 14, 18].map(w => ({ wch: w }));
    const wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, a('Mijozlar', 'Клиенты')); X.writeFile(wb, `mijozlar-${new Date().toISOString().slice(0, 10)}.xlsx`);
  };
}

/* ======================= staff (owner) ======================= */
async function staff(el) {
  el.innerHTML = `<h1 class="ph">${a('Xodimlar', 'Сотрудники')}</h1>
    <div class="acard"><h3>${a('Jamoa', 'Команда')}</h3><div id="stl"><div class="skel" style="height:80px"></div></div></div>
    <form class="acard" id="invf"><h3>${a('Xodim qo\'shish', 'Добавить сотрудника')}</h3>
      <div class="row2"><label class="fld"><span>${a('Ismi', 'Имя')}</span><input name="name" required placeholder="${a('masalan: Jasur', 'например: Жасур')}" autocomplete="off"></label>
        <label class="fld"><span>${a('Lavozimi', 'Роль')}</span><select name="role"><option value="manager">${ROLE().manager}</option><option value="packer">${ROLE().packer}</option><option value="owner">${a('Ega (sherik) — to\'liq huquq', 'Совладелец — полные права')}</option></select></label></div>
      <button class="btn">${UI.plus}${a('Taklif havolasini yaratish', 'Создать ссылку-приглашение')}</button>
      <div id="invout"></div></form>
    <form class="acard" id="permf"><h3>${a('Ruxsatlar — xodim nimani qila oladi', 'Права — что может сотрудник')}</h3>
      <p class="muted small">${a('Belgilang va saqlang. Darhol ishlaydi. Foyda, tannarx, xodimlar, promokodlar va sozlamalar faqat Egada.', 'Отметьте и сохраните — действует сразу. Прибыль, себестоимость, сотрудники, промокоды и настройки — только у владельца.')}</p>
      <div class="ptbl"><div class="ptr pth"><span></span><b>${ROLE().manager}</b><b>${ROLE().packer}</b></div>
      ${PERMS().map(([k, l]) => { const sp = S.settings.staff_perms || {}; return `<div class="ptr"><span>${l}</span>${['manager', 'packer'].map(r => `<label class="sw"><input type="checkbox" name="${r}.${k}" ${(sp[r] || {})[k] ? 'checked' : ''}><i></i></label>`).join('')}</div>`; }).join('')}
      <div class="ptr"><span>${a('Buyurtmalarni ko\'rish va holatini o\'zgartirish', 'Видеть заказы и менять статус')}</span><span class="muted small">✓ ${t('all')}</span><span class="muted small">✓</span></div></div>
      <button class="btn">${t('save')}</button></form>
    <div class="acard roles"><h3>${a('Kim nimani qila oladi', 'Кто что может')}</h3>
      <div class="kv"><span>${ROLE().owner}</span><b>${a('Hammasi: foyda va tannarx, xodimlar, promokodlar, do\'kon sozlamalari', 'Всё: прибыль и себестоимость, сотрудники, промокоды, настройки магазина')}</b></div>
      <div class="kv"><span>${ROLE().manager}</span><b>${a('Buyurtmalar, sharhlar va yuqorida siz belgilagan ishlar. Foyda va tannarxni hech qachon ko\'rmaydi.', 'Заказы, отзывы и то, что вы отметили выше. Прибыль и себестоимость не видит никогда.')}</b></div>
      <div class="kv"><span>${ROLE().packer}</span><b>${a('Buyurtmalar: qadoqlash, jo\'natish, trek raqami — va yuqorida siz belgilagan ishlar.', 'Заказы: упаковка, отправка, трек-номер — и то, что вы отметили выше.')}</b></div></div>`;
  const draw = async () => {
    const { data: list, error } = await sb.rpc('staff_list');
    const box = $('#stl'); if (!box) return;
    if (error) { box.innerHTML = `<p class="chstat bad">${esc(errText(error))}</p>`; return; }
    box.innerHTML = (list || []).map(m => { const me = m.user_id === S.user.id; return `<div class="strow"><div class="ava">${esc((m.name || '?').slice(0, 1).toUpperCase())}</div>
      <div class="cmeta"><b>${esc(m.name || '—')}${me ? ` <span class="muted small">(${a('siz', 'вы')})</span>` : ''}</b><span class="muted small">${[m.tg_username ? '@' + esc(m.tg_username) : '', m.phone ? esc(m.phone) : '', a('qo\'shilgan', 'с') + ' ' + dateFmt(m.created_at, false)].filter(Boolean).join(' · ')}</span></div>
      <select data-role="${m.user_id}" ${me ? 'disabled' : ''} aria-label="role">${['owner', 'manager', 'packer'].map(r => `<option value="${r}" ${m.role === r ? 'selected' : ''}>${ROLE()[r]}</option>`).join('')}</select>
      ${me ? '<span></span>' : `<button class="ib" data-rmstaff="${m.user_id}" data-n="${esc(m.name || '')}" title="${a('Olib tashlash', 'Удалить')}">${UI.trash}</button>`}</div>`; }).join('');
  };
  draw();
  $('#invf').addEventListener('submit', async e => {
    e.preventDefault(); const fm = e.target; const v = Object.fromEntries(new FormData(fm));
    if (!v.name.trim()) { fm.name.closest('.fld').classList.add('err'); fm.name.focus(); return; }
    if (v.role === 'owner' && !confirm(a('Bu odam ikkinchi Ega bo\'ladi: foyda, tannarx, xodimlar va barcha sozlamalarni ko\'radi va o\'zgartira oladi. Davom etasizmi?', 'Этот человек станет вторым владельцем: увидит и сможет менять прибыль, себестоимость, сотрудников и все настройки. Продолжить?'))) return;
    const b = $('button', fm); b.disabled = true;
    const { data: code, error } = await sb.rpc('create_staff_invite', { p_name: v.name.trim(), p_role: v.role });
    b.disabled = false;
    if (error) return toast(errText(error), 'bad');
    const url = `https://t.me/${S.settings.bot_username || 'SoniferStoreBot'}?start=i_${code}`;
    const share = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(a('Sonifer jamoasiga qo\'shilish uchun havola', 'Ссылка, чтобы присоединиться к команде Sonifer'))}`;
    $('#invout').innerHTML = `<div class="tgpair"><div class="qr">${await qrSvg(url)}</div><div class="tgpair-text">
      <b>${a(`${esc(v.name)} uchun taklif tayyor`, `Приглашение для ${esc(v.name)} готово`)} · ${esc(ROLE()[v.role])}</b>
      <span class="muted small">${a('Xodim telefonida QR kodni skanerlaydi yoki havolani ochadi → Telegram → «Start». Parol kerak emas. Havola 48 soat amal qiladi va faqat bir marta ishlaydi.', 'Сотрудник сканирует QR или открывает ссылку → Telegram → «Старт». Пароль не нужен. Ссылка действует 48 часов и срабатывает один раз.')}</span>
      <div class="row gap wrapr"><a class="btn sm tgbtn" href="${esc(share)}" target="_blank" rel="noopener">${UI.tg}${a('Telegramda yuborish', 'Отправить в Telegram')}</a>
        <button type="button" class="btn ghost sm" id="invcopy">${UI.copy}${a('Nusxalash', 'Копировать')}</button></div></div></div>`;
    $('#invcopy').onclick = async () => { try { await navigator.clipboard.writeText(url); toast(t('copied'), 'ok'); } catch { prompt('', url); } };
    fm.name.value = '';
    // the list refreshes once the person taps Start
    const t0 = Date.now(); const n0 = $$('.strow', el).length;
    const iv = setInterval(async () => {
      if (!document.body.contains(el) || Date.now() - t0 > 15 * 60e3) return clearInterval(iv);
      const { data: l2 } = await sb.rpc('staff_list'); if ((l2 || []).length > n0) { clearInterval(iv); toast(a('Yangi xodim qo\'shildi ✓', 'Новый сотрудник добавлен ✓'), 'ok'); draw(); }
    }, 4000);
    ctx.onCleanup(() => clearInterval(iv));
  });
  $('#permf').addEventListener('submit', async e => {
    e.preventDefault(); const fm = e.target; const perms = { manager: {}, packer: {} };
    PERMS().forEach(([k]) => ['manager', 'packer'].forEach(r => { perms[r][k] = fm.elements[r + '.' + k].checked; }));
    const b = $('button', fm); b.disabled = true;
    const { error } = await sb.from('settings').update({ staff_perms: perms, updated_at: new Date().toISOString() }).eq('id', 1);
    b.disabled = false;
    if (error) return toast(errText(error), 'bad');
    S.settings.staff_perms = perms; toast(a('Ruxsatlar saqlandi — xodimlar darhol ko\'radi', 'Права сохранены — действуют сразу'), 'ok');
  });
  el.addEventListener('change', async e => {
    const s2 = e.target.closest('[data-role]'); if (!s2) return;
    if (s2.value === 'owner' && !confirm(a('Bu odam ikkinchi Ega bo\'ladi: foyda, tannarx, xodimlar va barcha sozlamalarni ko\'radi va o\'zgartira oladi. Davom etasizmi?', 'Этот человек станет вторым владельцем со всеми правами. Продолжить?'))) { draw(); return; }
    const { error } = await sb.rpc('set_staff_role', { p_user: s2.dataset.role, p_role: s2.value });
    if (error) { toast(/LAST_OWNER/.test(error.message) ? a('Kamida bitta Ega qolishi kerak', 'Должен остаться хотя бы один владелец') : errText(error), 'bad'); draw(); return; }
    toast(t('saved'), 'ok');
  });
  el.addEventListener('click', async e => {
    const d = e.target.closest('[data-rmstaff]'); if (!d) return;
    if (!confirm(a(`${d.dataset.n || 'Xodim'} jamoadan olib tashlansinmi? U panelga kira olmaydi va buyurtma xabarlari unga bormaydi.`, `Убрать ${d.dataset.n || 'сотрудника'} из команды? Он потеряет доступ к панели и уведомлениям.`))) return;
    const { error } = await sb.rpc('remove_staff', { p_user: d.dataset.rmstaff });
    if (error) return toast(/LAST_OWNER/.test(error.message) ? a('Kamida bitta Ega qolishi kerak', 'Должен остаться хотя бы один владелец') : errText(error), 'bad');
    toast(t('saved'), 'ok'); draw();
  });
}

/* ======================= chat ======================= */
async function chat(el, args, q) {
  const cid = args[0];
  el.innerHTML = `<h1 class="ph">${a('Xabarlar', 'Сообщения')}</h1><div class="inbox ${cid ? 'has-thread' : ''}"><div class="threads" id="threads"><div class="skel" style="height:200px"></div></div><div class="thread" id="thread"></div></div>`;
  const loadThreads = async () => {
    const { data: ms } = await sb.from('messages').select('customer_id, body, image, from_seller, read_at, created_at').order('created_at', { ascending: false }).limit(1000);
    const th = new Map();
    (ms || []).forEach(m => { if (!th.has(m.customer_id)) th.set(m.customer_id, { last: m, unread: 0 }); if (!m.from_seller && !m.read_at) th.get(m.customer_id).unread++; });
    const ids = [...th.keys()];
    const { data: profs } = ids.length ? await sb.from('profiles').select('id,name,phone').in('id', ids) : { data: [] };
    const pm = new Map((profs || []).map(x => [x.id, x]));
    $('#threads').innerHTML = ids.length ? ids.map(id => { const x = th.get(id), pr = pm.get(id) || {};
      return `<a class="th ${id === cid ? 'on' : ''} ${x.unread ? 'unread' : ''}" href="#/admin/chat/${id}"><div class="ava">${esc((pr.name || '?').slice(0, 1).toUpperCase())}</div>
        <div><b>${esc(pr.name || a('Mijoz', 'Клиент') + ' ' + id.slice(0, 4))}</b><p>${x.last.from_seller ? a('Siz: ', 'Вы: ') : ''}${esc(x.last.body || '📷')}</p></div>
        <span class="muted small">${ago(x.last.created_at)}</span>${x.unread ? `<i class="bdg">${x.unread}</i>` : ''}</a>`; }).join('')
      : `<p class="muted pad">${a('Hali xabar yo\'q', 'Сообщений пока нет')}</p>`;
  };
  await loadThreads();
  if (!cid) { $('#thread').innerHTML = `<div class="chatempty">${UI.chat}<p>${a('Chap tomondan suhbatni tanlang', 'Выберите диалог слева')}</p></div>`; }
  else {
    const { data: pr } = await sb.from('profiles').select('*').eq('id', cid).maybeSingle();
    const att = { orderId: q.get('order') ? +q.get('order') : null };
    $('#thread').innerHTML = `<div class="chathd"><a href="#/admin/chat" class="ib show-m">${UI.back}</a><div class="ava">${esc(((pr && pr.name) || '?').slice(0, 1))}</div><div><b>${esc((pr && pr.name) || a('Mijoz', 'Клиент'))}</b><span class="muted small">${esc((pr && pr.phone) || '')}</span></div>
      <a class="btn ghost sm" href="#/admin/orders" title="">${UI.box}</a></div>
      <div class="msgs" id="msgs"></div>
      <div class="quick">${[a('Assalomu alaykum! Ha, mavjud.', 'Здравствуйте! Да, в наличии.'), a('Buyurtmangiz tasdiqlandi.', 'Ваш заказ подтверждён.'), a('Bugun jo\'natamiz.', 'Отправим сегодня.'), a('Rahmat!', 'Спасибо!')].map(x => `<button type="button" class="chip" data-quick="${esc(x)}">${esc(x)}</button>`).join('')}</div>
      <form class="composer" id="cmp"><label class="ib">${UI.image}<input type="file" accept="image/*" hidden id="cimg"></label><input id="ctext" placeholder="${t('typeMsg')}" autocomplete="off"><button class="ib send">${UI.send}</button></form>`;
    let list = [];
    const box = $('#msgs');
    const load = async () => { const { data: ms } = await sb.from('messages').select('*').eq('customer_id', cid).order('created_at').limit(500); list = ms || []; draw(); markRead(); };
    const draw = () => { box.innerHTML = renderMsgs(list, true); box.scrollTop = box.scrollHeight; };
    const markRead = async () => { const ids = list.filter(x => !x.from_seller && !x.read_at).map(x => x.id); if (ids.length) { await sb.from('messages').update({ read_at: new Date().toISOString() }).in('id', ids); data.loadUnread(); loadThreads(); } };
    await load();
    const send = async (body, image) => {
      try { const m = await data.sendMessage({ customerId: cid, body, image, ...att }); att.orderId = null; if (!list.some(x => x.id === m.id)) list.push(m); draw(); loadThreads(); }
      catch (err) { toast(errText(err), 'bad'); }
    };
    $('#cmp').addEventListener('submit', e => { e.preventDefault(); const v = $('#ctext').value.trim(); if (!v) return; $('#ctext').value = ''; send(v); });
    $('#cimg').onchange = async e => { const f = e.target.files[0]; if (!f) return; try { send(null, await uploadImage('uploads', `${S.user.id}/${uid()}.jpg`, f)); } catch (err) { toast(errText(err), 'bad'); } };
    el.addEventListener('click', e => { const qb = e.target.closest('[data-quick]'); if (qb) { $('#ctext').value = qb.dataset.quick; $('#ctext').focus(); } });
    ctx.onCleanup(data.onChange((k, m) => { if (k === 'message' && m && m.customer_id === cid) { const i = list.findIndex(x => x.id === m.id); if (i >= 0) list[i] = m; else list.push(m); draw(); markRead(); } }));
  }
  const lt = debounce(loadThreads, 300);
  ctx.onCleanup(data.onChange(k => { if (k === 'message') lt(); }));
}

/* ======================= reviews ======================= */
async function reviews(el) {
  el.innerHTML = `<h1 class="ph">${a('Mijozlar sharhlari', 'Отзывы клиентов')}</h1><div id="rl"><div class="skel" style="height:120px"></div></div>`;
  const { data: rv } = await sb.from('reviews').select('*').order('created_at', { ascending: false }).limit(300);
  const list = rv || [];
  $('#rl').innerHTML = list.length ? list.map(r => { const p = data.prod(r.product_id);
    return `<div class="acard rvadm"><div class="rvh">${p ? thumb(p) : ''}<div><a href="#/p/${r.product_id}">${esc(p ? p.title_uz : '#' + r.product_id)}</a><div>${stars(r.rating)} <b>${esc(r.author || '')}</b> <span class="muted small">${dateFmt(r.created_at)}</span></div></div>
      <button class="ib" data-delrv="${r.id}" title="${a('O\'chirish', 'Удалить')}">${UI.trash}</button></div>
      ${r.body ? `<p>${esc(r.body)}</p>` : ''}${(r.photos || []).length ? `<div class="rvphotos sm">${r.photos.map(u => `<img src="${esc(u)}" data-lb="${esc(u)}" alt="">`).join('')}</div>` : ''}
      <form class="replyf" data-rid="${r.id}"><input name="reply" placeholder="${a('Javob yozing…', 'Напишите ответ…')}" value="${esc(r.reply || '')}"><button class="btn sm">${r.reply ? a('Yangilash', 'Обновить') : a('Javob berish', 'Ответить')}</button></form></div>`; }).join('')
    : `<p class="muted pad">${a('Sharhlar faqat yetkazib berilgan buyurtmalardan keyin paydo bo\'ladi.', 'Отзывы появляются только после доставленных заказов.')}</p>`;
  el.addEventListener('submit', async e => {
    const f = e.target.closest('.replyf'); if (!f) return; e.preventDefault();
    const { error } = await sb.from('reviews').update({ reply: f.reply.value.trim() || null }).eq('id', f.dataset.rid);
    toast(error ? errText(error) : t('saved'), error ? 'bad' : 'ok');
  });
  el.addEventListener('click', async e => {
    const d = e.target.closest('[data-delrv]'); if (!d) return;
    if (!confirm(a('Sharh o\'chirilsinmi?', 'Удалить отзыв?'))) return;
    const { error } = await sb.from('reviews').delete().eq('id', d.dataset.delrv);
    if (error) return toast(errText(error), 'bad'); d.closest('.acard').remove(); data.loadCatalog();
  });
}

/* ======================= promos ======================= */
async function promos(el) {
  const { data: ps } = await sb.from('promos').select('*').order('created_at', { ascending: false });
  el.innerHTML = `<h1 class="ph">${a('Promokodlar', 'Промокоды')}</h1>
    <form class="acard" id="prf"><h3>${a('Yangi promokod', 'Новый промокод')}</h3>
      <div class="row4"><label class="fld"><span>${a('Kod', 'Код')}</span><input name="code" required placeholder="YANGI10" style="text-transform:uppercase"></label>
      <label class="fld"><span>${a('Chegirma %', 'Скидка %')}</span><input name="percent" type="number" min="1" max="90" required value="10"></label>
      <label class="fld"><span>${a('Minimal summa', 'Мин. сумма')}</span><input name="min_total" type="number" min="0" value="0"></label>
      <label class="fld"><span>${a('Amal qilish muddati', 'Действует до')} <em class="muted">(${a('ixtiyoriy', 'необязательно')})</em></span><input name="expires_at" type="date"></label></div>
      <button class="btn">${UI.plus}${a('Qo\'shish', 'Добавить')}</button></form>
    <div class="acard"><h3>${a('Mavjud promokodlar', 'Действующие промокоды')}</h3>${(ps || []).length ? ps.map(p => `<div class="promorow ${p.active ? '' : 'off'}">
      <div class="pcode"><b>${esc(p.code)}</b><span class="pbadge">−${p.percent}%</span></div>
      <div class="pmeta2"><span>${a('Min.', 'Мин.')} ${money(p.min_total)}</span><span>${p.expires_at ? a('gacha', 'до') + ' ' + dateFmt(p.expires_at, false) : a('Muddatsiz', 'Бессрочно')}</span><span>${a('Ishlatildi', 'Использован')}: ${p.uses}</span></div>
      <div class="pctl"><label class="sw" title="${a('Faol', 'Активен')}"><input type="checkbox" data-pact="${esc(p.code)}" ${p.active ? 'checked' : ''}><i></i></label><button class="ib" data-pdel="${esc(p.code)}" title="${a('O\'chirish', 'Удалить')}">${UI.trash}</button></div></div>`).join('') : `<p class="muted">—</p>`}</div>`;
  $('#prf').addEventListener('submit', async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
    const { error } = await sb.from('promos').insert({ code: v.code.trim().toUpperCase().replace(/\s/g, ''), percent: +v.percent, min_total: +v.min_total || 0, expires_at: v.expires_at ? new Date(v.expires_at + 'T23:59:59').toISOString() : null });
    if (error) return toast(error.code === '23505' ? a('Bu kod allaqachon bor', 'Такой код уже есть') : errText(error), 'bad');
    toast(t('saved'), 'ok'); ctx.go(location.hash);
  });
  el.addEventListener('change', async e => { const c = e.target.closest('[data-pact]'); if (c) { await sb.from('promos').update({ active: c.checked }).eq('code', c.dataset.pact); toast(t('saved'), 'ok'); } });
  el.addEventListener('click', async e => { const d = e.target.closest('[data-pdel]'); if (d && confirm(a('O\'chirilsinmi?', 'Удалить?'))) { await sb.from('promos').delete().eq('code', d.dataset.pdel); ctx.go(location.hash); } });
}

/* ======================= store settings ======================= */
async function store(el) {
  const st = S.settings || {};
  el.innerHTML = `<h1 class="ph">${a('Do\'kon sozlamalari', 'Настройки магазина')}</h1>
    <div class="acard" id="tgc"><h3>${UI.tg} Telegram</h3><div id="tgbody"><div class="skel" style="height:80px"></div></div></div>
    ${isOwner() ? `<form class="acard" id="sf"><h3>${a('Ma\'lumotlar', 'Данные')}</h3>
      <div class="row2"><label class="fld"><span>${a('Do\'kon nomi', 'Название')}</span><input name="store_name" value="${esc(st.store_name || '')}"></label>
      <label class="fld"><span>${t('phone')}</span><input name="phone" value="${esc(st.phone || '')}"></label></div>
      <div class="row2"><label class="fld"><span>Telegram (${a('kanal yoki username', 'канал или username')})</span><input name="telegram" value="${esc(st.telegram || '')}"></label>
      <label class="fld"><span>${a('Ombor manzili (olib ketish uchun)', 'Адрес склада (самовывоз)')}</span><input name="address" value="${esc(st.address || '')}"></label></div>
      <div class="row2"><label class="fld"><span>${a('Yetkazish narxi, so\'m', 'Стоимость доставки, сум')}</span><input name="delivery_fee" type="number" min="0" value="${esc(st.delivery_fee ?? 0)}"></label>
      <label class="fld"><span>${a('Bepul yetkazish, dan', 'Бесплатная доставка от')}</span><input name="free_delivery_from" type="number" min="0" value="${esc(st.free_delivery_from ?? 0)}"></label></div>
      <label class="fld"><span>${a('E\'lon satri (uz)', 'Строка объявления (уз)')}</span><input name="announcement_uz" value="${esc(st.announcement_uz || '')}"></label>
      <label class="fld"><span>${a('E\'lon satri (ru)', 'Строка объявления (ру)')}</span><input name="announcement_ru" value="${esc(st.announcement_ru || '')}"></label>
      <h4>${a('«Do\'kon haqida» sahifasi', 'Страница «О магазине»')}</h4>
      <div class="row2"><label class="fld"><span>${a('Ish vaqti', 'Часы работы')}</span><input name="hours" value="${esc(st.hours || '')}" placeholder="${a('Har kuni 9:00–20:00', 'Ежедневно 9:00–20:00')}"></label>
        <label class="fld"><span>${a('Xarita havolasi (Yandex / Google)', 'Ссылка на карту (Яндекс / Google)')}</span><input name="map_url" type="url" value="${esc(st.map_url || '')}" placeholder="https://yandex.uz/maps/…"></label></div>
      <label class="fld"><span>${a('Do\'kon haqida (uz)', 'О магазине (уз)')}</span><textarea name="about_uz" rows="3">${esc(st.about_uz || '')}</textarea></label>
      <label class="fld"><span>${a('Do\'kon haqida (ru)', 'О магазине (ру)')}</span><textarea name="about_ru" rows="3">${esc(st.about_ru || '')}</textarea></label>
      <label class="fld"><span>${a('Qaytarish va kafolat shartlari (uz)', 'Условия возврата и гарантии (уз)')}</span><textarea name="policy_uz" rows="3">${esc(st.policy_uz || '')}</textarea></label>
      <label class="fld"><span>${a('Qaytarish va kafolat shartlari (ru)', 'Условия возврата и гарантии (ру)')}</span><textarea name="policy_ru" rows="3">${esc(st.policy_ru || '')}</textarea></label>
      <button class="btn">${t('save')}</button></form>
    <form class="acard" id="zf"><h3>${a('Yetkazish: viloyatlar bo\'yicha narx va muddat', 'Доставка: цена и срок по регионам')}</h3>
      <p class="muted small">${a(`Bo'sh qoldirilsa — umumiy narx (${money(st.delivery_fee || 0)}) olinadi. 0 yozilsa — bepul. Muddat mijozga rasmiylashtirishda ko'rinadi.`, `Если пусто — берётся общая цена (${money(st.delivery_fee || 0)}). 0 — бесплатно. Срок клиент видит при оформлении.`)}</p>
      <div class="ztable"><div class="zrow zh"><span>${a('Viloyat', 'Регион')}</span><span>${t('courier')}</span><span>${t('post')}</span><span>${a('Muddat, kun', 'Срок, дн.')}</span></div>
      ${REGIONS.map((r, i) => { const z = (st.zones || []).find(x => x.region === r) || {}; return `<div class="zrow"><span>${esc(r)}</span><input name="c${i}" type="number" inputmode="numeric" min="0" value="${esc(z.courier_fee ?? '')}" aria-label="courier"><input name="p${i}" type="number" inputmode="numeric" min="0" value="${esc(z.post_fee ?? '')}" aria-label="post"><input name="d${i}" value="${esc(z.days || '')}" placeholder="2-3" aria-label="days"></div>`; }).join('')}</div>
      <button class="btn">${t('save')}</button></form>` : ''}
    ${isMgr() ? `<div class="acard"><h3>${a('Bannerlar (bosh sahifa)', 'Баннеры (главная)')}</h3><div id="bl"></div>
      <button class="btn ghost sm" id="addb">${UI.plus}${a('Banner qo\'shish', 'Добавить баннер')}</button></div>
    <div class="acard"><h3>${t('cats')}</h3><div id="cl"></div>
      <form id="cf" class="catform"><h4>${a('Yangi kategoriya', 'Новая категория')}</h4>
        <div class="row2"><input name="name_uz" placeholder="${a('Nomi (o\'zbekcha)', 'Название (узб.)')}" required><input name="name_ru" placeholder="${a('Nomi (ruscha)', 'Название (рус.)')}" required></div>
        <div class="icons">${ICON_KEYS.map((k, i) => `<label class="${i ? '' : 'on'}"><input type="radio" name="icon" value="${k}" ${i ? '' : 'checked'} hidden>${ICONS[k]}</label>`).join('')}</div>
        <button class="btn">${UI.plus}${a('Kategoriya qo\'shish', 'Добавить категорию')}</button></form></div>` : ''}
    ${S.user.email && !/@tg\.sonifer\.uz$/.test(S.user.email) ? `<form class="acard" id="pwf"><h3>${a('Parolni o\'zgartirish', 'Сменить пароль')}</h3>
      <label class="fld"><span>${a('Yangi parol (kamida 10 belgi)', 'Новый пароль (минимум 10 символов)')}</span><input name="pw" type="password" minlength="10" autocomplete="new-password" required></label>
      <button class="btn ghost">${t('save')}</button></form>` : ''}`;
  const drawB = async () => {
    if (!$('#bl')) return;
    const { data: bs } = await sb.from('banners').select('*').order('sort');
    $('#bl').innerHTML = (bs || []).map(b => `<form class="bedit" data-bid="${b.id}"><span class="bsw" style="background:${esc(b.color)}"></span>
      <input name="title_uz" value="${esc(b.title_uz)}" placeholder="${a('Sarlavha (uz)', 'Заголовок (уз)')}"><input name="title_ru" value="${esc(b.title_ru || '')}" placeholder="${a('Sarlavha (ru)', 'Заголовок (ру)')}">
      <input name="sub_uz" value="${esc(b.sub_uz || '')}" placeholder="${a('Matn (uz)', 'Текст (уз)')}"><input name="sub_ru" value="${esc(b.sub_ru || '')}" placeholder="${a('Matn (ru)', 'Текст (ру)')}">
      <input name="color" type="color" value="${esc(b.color)}"><input name="link" value="${esc(b.link || '')}" placeholder="${a('Havola, masalan #/c/1', 'Ссылка, напр. #/c/1')}">
      <div class="bact"><label class="sw" title="${a('Ko\'rsatish', 'Показывать')}"><input type="checkbox" name="active" ${b.active ? 'checked' : ''}><i></i></label><span class="muted small">${a('Ko\'rsatish', 'Показывать')}</span><button class="btn sm">${t('save')}</button><button type="button" class="ib" data-bdel="${b.id}">${UI.trash}</button></div></form>`).join('');
  };
  const drawC = () => {
    if (!$('#cl')) return;
    $('#cl').innerHTML = S.cats.map(c => `<div class="crow"><span class="ci">${ICONS[c.icon] || ICONS.box}</span><div class="cn"><b>${esc(c.name_uz)}</b><span class="muted small">${esc(c.name_ru)}</span></div><span class="muted small nowrap">${S.products.filter(p => p.category_id === c.id).length} ${a('ta', 'шт')}</span><button class="ib" data-cdel="${c.id}" title="${a('O\'chirish', 'Удалить')}">${UI.trash}</button></div>`).join('');
  };
  drawB(); drawC(); drawTg();
  async function drawTg() {
    const box = $('#tgbody'); if (!box) return;
    let info = {};
    try { info = await data.tgCall('bot_info'); } catch (e) { console.warn('bot_info', e); info = { error: e.message }; }
    const { data: chats } = await sb.from('tg_sellers').select('*').order('created_at');
    const ch = info.channel;
    const chStat = !S.settings.tg_channel ? '' : !ch ? '' : !ch.ok
      ? `<p class="chstat bad">✗ ${a('Kanal topilmadi yoki bot unga qo\'shilmagan', 'Канал не найден или бот не добавлен')}</p>`
      : ch.admin ? `<p class="chstat ok">✓ ${a('Bot «' + esc(ch.title) + '» kanalida admin — mahsulotlarni joylash mumkin', 'Бот — админ канала «' + esc(ch.title) + '», можно публиковать')}</p>`
        : `<p class="chstat warn">⚠ ${a('Bot kanalda bor, lekin admin emas — «Xabar joylash» huquqini bering', 'Бот в канале, но не админ — дайте право «Публикация сообщений»')}</p>`;
    box.innerHTML = `
      ${info.error ? `<p class="chstat bad">${a('Telegram bilan bog\'lanib bo\'lmadi. Sahifani yangilang yoki birozdan keyin urinib ko\'ring.', 'Не удалось связаться с Telegram. Обновите страницу или попробуйте позже.')}</p>` : `<p>Bot: <a href="https://t.me/${esc(info.bot)}" target="_blank" rel="noopener"><b>@${esc(info.bot)}</b></a></p>`}
      <h4>${a('Buyurtma xabarlari keladigan Telegramlar', 'Telegram для уведомлений о заказах')}</h4>
      <div class="tglist">${(chats || []).length ? chats.map(c => `<div class="tgrow">${UI.tg}<b>${esc(c.name || c.chat_id)}</b><span class="muted small">${dateFmt(c.created_at, false)}</span><button class="ib" data-tgdel="${c.chat_id}" title="${a('Uzish', 'Отключить')}">${UI.trash}</button></div>`).join('')
        : `<p class="muted small">${a('Hali ulanmagan — yangi buyurtmalar Telegramga kelmaydi.', 'Пока не подключено — уведомления не приходят.')}</p>`}</div>
      <div class="row gap wrapr"><button class="btn sm" id="tglink">${UI.tg}${a('Telegramni ulash', 'Подключить Telegram')}</button></div>
      <div id="tgpair" class="tgpair" hidden></div>
      <p class="muted small">${a('Bosing → Telegram ochiladi → «Start». Shundan keyin yangi buyurtma, mijoz xabari va bekor qilishlar shu Telegramga keladi, buyurtmani u yerdan tasdiqlash mumkin. Bir nechta xodimni ulash mumkin.', 'Нажмите → откроется Telegram → «Старт». После этого новые заказы, сообщения и отмены будут приходить туда, заказ можно подтвердить прямо в Telegram. Можно подключить несколько сотрудников.')}</p>
      <h4>${a('Telegram kanal', 'Telegram-канал')}</h4>
      <form id="chf" class="row gap"><input name="tg_channel" placeholder="@Sonifer_Uzb" value="${esc(S.settings.tg_channel || '')}"><button class="btn sm">${a('Saqlash', 'Сохранить')}</button></form>
      ${chStat}
      <ol class="steps"><li>${a('Kanal → Sozlamalar → Administratorlar → «Admin qo\'shish»', 'Канал → Настройки → Администраторы → «Добавить»')}</li><li>${a('Qidiruvga', 'Найдите')} <b>@${esc(info.bot || S.settings.bot_username || 'SoniferStoreBot')}</b> ${a('yozing va «Xabar joylash» huquqini bering', 'и дайте право «Публикация сообщений»')}</li><li>${a('Kanal nomini shu yerga kiriting va saqlang', 'Введите адрес канала здесь и сохраните')}</li></ol>`;
  }
  el.addEventListener('click', async e => {
    if (e.target.closest('#tglink')) {
      const b = $('#tglink'); b.disabled = true;
      try {
        const r = await data.tgCall('seller_link');
        const box = $('#tgpair'); box.hidden = false;
        box.innerHTML = `<div class="qr">${await qrSvg(r.url)}</div>
          <div class="tgpair-text">
            <b>${a('Telefoningizda shu QR kodni skanerlang', 'Отсканируйте QR-код телефоном')}</b>
            <span class="muted small">${a('Telefon kamerasi yoki Telegram → Sozlamalar → QR skaner. Telegram ochiladi — «Start»ni bosing.', 'Камерой телефона или Telegram → Настройки → QR. Откроется Telegram — нажмите «Старт».')}</span>
            <div class="row gap wrapr"><a class="btn sm tgbtn" href="${esc(r.url)}" target="_blank" rel="noopener">${UI.tg}${a('Shu kompyuterda ochish', 'Открыть на этом компьютере')}</a>
              <button type="button" class="btn ghost sm" id="tgcopy">${UI.copy}${a('Havolani nusxalash', 'Копировать ссылку')}</button></div>
            <p class="chstat warn" id="tgstat">⏳ ${a('Telegramda «Start» bosilishini kutyapmiz… (havola 15 daqiqa amal qiladi)', 'Ждём нажатия «Старт» в Telegram… (ссылка действует 15 минут)')}</p>
          </div>`;
        $('#tgcopy').onclick = async () => { try { await navigator.clipboard.writeText(r.url); toast(t('copied'), 'ok'); } catch { prompt('', r.url); } };
        const n0 = $$('.tgrow', el).length; const t0 = Date.now();
        const iv = setInterval(async () => {
          const { count } = await sb.from('tg_sellers').select('chat_id', { count: 'exact', head: true });
          if ((count || 0) > n0) { clearInterval(iv); toast(a('Telegram ulandi ✓', 'Telegram подключён ✓'), 'ok'); drawTg(); }
          else if (Date.now() - t0 > 15 * 60e3) { clearInterval(iv); const st = $('#tgstat'); if (st) { st.className = 'chstat bad'; st.textContent = a('Havola eskirdi. «Telegramni ulash»ni qayta bosing.', 'Ссылка устарела. Нажмите «Подключить Telegram» ещё раз.'); } }
        }, 3000);
        ctx.onCleanup(() => clearInterval(iv));
      } catch (err) { toast(a('Telegram bilan bog\'lanib bo\'lmadi. Qayta urinib ko\'ring.', 'Не удалось связаться с Telegram. Попробуйте ещё раз.'), 'bad'); console.warn(err); }
      b.disabled = false;
    }
    const d = e.target.closest('[data-tgdel]');
    if (d && confirm(a('Bu Telegram uzilsinmi? Unga buyurtma xabarlari kelmaydi.', 'Отключить этот Telegram? Уведомления перестанут приходить.'))) {
      const { error } = await sb.from('tg_sellers').delete().eq('chat_id', d.dataset.tgdel); if (error) return toast(errText(error), 'bad'); drawTg();
    }
  });
  el.addEventListener('submit', async e => {
    if (e.target.id !== 'chf') return; e.preventDefault(); e.stopImmediatePropagation();
    let v = e.target.tg_channel.value.trim().replace(/^https?:\/\/t\.me\//, '').replace(/^t\.me\//, '');
    if (v && !v.startsWith('@') && !/^-?\d+$/.test(v)) v = '@' + v;
    const { error } = await sb.from('settings').update({ tg_channel: v || null }).eq('id', 1);
    if (error) return toast(errText(error), 'bad');
    S.settings.tg_channel = v || null; toast(t('saved'), 'ok'); drawTg();
  }, true);
  el.addEventListener('submit', async e => {
    e.preventDefault(); const f = e.target; const v = Object.fromEntries(new FormData(f));
    let error;
    if (f.id === 'sf') { const row = { ...v, delivery_fee: +v.delivery_fee || 0, free_delivery_from: +v.free_delivery_from || 0, map_url: (v.map_url || '').trim() || null, updated_at: new Date().toISOString() };
      ({ error } = await sb.from('settings').update(row).eq('id', 1)); if (!error) Object.assign(S.settings, row); }
    else if (f.id === 'zf') {
      const num2 = x => (x === '' || x == null ? null : Math.max(0, Math.round(+x)));
      const zones = REGIONS.map((r, i) => ({ region: r, courier_fee: num2(v['c' + i]), post_fee: num2(v['p' + i]), days: (v['d' + i] || '').trim() || null }))
        .filter(z => z.courier_fee != null || z.post_fee != null || z.days);
      ({ error } = await sb.from('settings').update({ zones, updated_at: new Date().toISOString() }).eq('id', 1)); if (!error) S.settings.zones = zones; }
    else if (f.dataset.bid) { ({ error } = await sb.from('banners').update({ ...v, active: !!v.active }).eq('id', f.dataset.bid)); }
    else if (f.id === 'cf') { const r = await sb.from('categories').insert({ ...v, sort: S.cats.length + 1 }).select().single(); error = r.error; if (!error) { S.cats.push(r.data); f.reset(); $$('#cf .icons label').forEach((x, i) => x.classList.toggle('on', !i)); drawC(); } }
    else if (f.id === 'pwf') { ({ error } = await sb.auth.updateUser({ password: v.pw })); if (!error) f.reset(); }
    toast(error ? errText(error) : t('saved'), error ? 'bad' : 'ok');
    if (!error) data.loadCatalog();
  });
  el.addEventListener('click', async e => {
    if (e.target.closest('#addb')) { await sb.from('banners').insert({ title_uz: a('Yangi banner', 'Новый баннер'), color: '#7000ff', sort: 99, active: false }); drawB(); }
    const bd = e.target.closest('[data-bdel]'); if (bd && confirm(a('O\'chirilsinmi?', 'Удалить?'))) { await sb.from('banners').delete().eq('id', bd.dataset.bdel); drawB(); data.loadCatalog(); }
    const icl = e.target.closest('#cf .icons label'); if (icl) $$('#cf .icons label').forEach(x => x.classList.toggle('on', x === icl));
    const cd = e.target.closest('[data-cdel]');
    if (cd && confirm(a('Kategoriya o\'chirilsinmi? Mahsulotlar o\'chmaydi, faqat kategoriyasiz qoladi.', 'Удалить категорию? Товары останутся без категории.'))) {
      const { error } = await sb.from('categories').delete().eq('id', cd.dataset.cdel); if (error) return toast(errText(error), 'bad');
      S.cats = S.cats.filter(c => c.id != cd.dataset.cdel); drawC();
    }
  });
}
