import { qrSvg, sb, S, t, L, $, $$, esc, money, num, pct, stockInfo, stars, toast, debounce, thumb, photoUrl, UI, ICONS,
  lsSet, lsGet, dateFmt, timeFmt, ago, errText, REGIONS, STATUSES, uploadImage, uid,
  canBuy, maxQty, stockOf, unitPrice, zoneOf, deliveryFee } from './lib.js';
import * as data from './data.js';

const app = () => $('#app');
let route = { name: 'home', args: [] };
let cleanup = [];
let seller = null; // lazy module

/* ================= theme / lang ================= */
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.documentElement.lang = S.lang === 'ru' ? 'ru' : 'uz';
  const m = $('meta[name=theme-color]'); if (m) m.content = dark ? '#16131f' : '#ffffff';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/* ================= Telegram Mini App ================= */
const TG = window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initData ? window.Telegram.WebApp : null;
if (TG) { try { TG.ready(); TG.expand(); document.documentElement.classList.add('in-tg'); if (TG.colorScheme === 'dark' && S.theme === 'auto') S.theme = 'dark'; } catch {} }

/* ================= router ================= */
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || 'home', args: parts.slice(1), q: new URLSearchParams(qs || '') };
}
export function go(h) { if (location.hash === h) render(); else location.hash = h; }
window.addEventListener('hashchange', () => render());

async function render() {
  cleanup.forEach(f => { try { f(); } catch {} }); cleanup = [];
  closeSheet(); const lbx = $('#lb'); if (lbx) lbx.hidden = true; $$('.confetti').forEach(c => c.remove());
  route = parse();
  if (route.name === 'admin') {
    // opened from the bot's "Sotuvchi paneli" button: sign in as the staff member linked to this Telegram
    if (!S.isSeller && TG) { await data.tgWebAppLogin().catch(e => console.warn('tg staff login', e)); }
    if (!S.isSeller) { go('#/login'); return; }
    document.body.classList.add('is-admin');
    if (!seller) seller = await import('./seller.js');
    seller.render(route, { go, onCleanup: f => cleanup.push(f) });
    updateBadges();
    return;
  }
  document.body.classList.remove('is-admin');
  fillChrome(); // header/footer always show the latest store settings
  const pages = { home, c: catalog, search: catalog, p: product, cart, checkout, done, orders, order, fav: favs, chat, notifs, profile, login, about, compare };
  const fn = pages[route.name] || home;
  const main = freshMain();
  await fn(main, route);
  if (route.name !== 'p' || !route.q.get('keep')) window.scrollTo(0, 0);
  $$('.nav a').forEach(a => a.classList.toggle('on', a.dataset.r === navKey(route.name)));
  $('#hdr').classList.toggle('compact', ['p', 'cart', 'checkout', 'chat', 'order', 'done'].includes(route.name));
  updateBadges();
  if (TG) { try { route.name === 'home' ? TG.BackButton.hide() : TG.BackButton.show(); } catch {} }
}
export function freshMain() { const old = $('#main'); const m = old.cloneNode(false); old.replaceWith(m); return m; }
function navKey(n) { return ({ home: 'home', c: 'cat', search: 'cat', p: 'cat', cart: 'cart', checkout: 'cart', orders: 'orders', order: 'orders', done: 'orders', fav: 'fav', chat: 'chat', profile: 'profile', notifs: 'profile', login: 'profile', about: 'profile', compare: 'cat' })[n] || ''; }

/* ================= shell ================= */
function shell() {
  document.body.innerHTML = `
  <div id="app">
    <div class="announce" id="announce"></div>
    <header id="hdr">
      <div class="wrap hrow">
        <a href="#/" class="logo" aria-label="Sonifer"><span class="lgm">S</span><b id="storeName">Sonifer</b></a>
        <a href="#/c" class="btn-cat hide-m">${UI.grid}<span data-t="catalog">${t('catalog')}</span></a>
        <div class="sbox" role="search">
          ${UI.search}<input id="q" type="search" autocomplete="off" enterkeyhint="search" placeholder="${t('search')}" aria-label="${t('search')}">
          <div class="sugg" id="sugg" hidden></div>
        </div>
        <div class="hacts">
          <button class="ib" data-act="lang" title="${t('lang')}"><b id="langLbl">${S.lang === 'ru' ? 'RU' : 'UZ'}</b></button>
          <a class="ib" href="#/notifs" title="${t('notifs')}">${UI.bell}<i class="bdg" id="bNotif"></i></a>
          <a class="ib hide-m" href="#/fav" title="${t('fav')}">${UI.heart}<i class="bdg" id="bFav"></i></a>
          <a class="ib hide-m" href="#/chat" title="${t('chat')}">${UI.chat}<i class="bdg" id="bChat2"></i></a>
          <a class="ib hide-m" href="#/cart" title="${t('cart')}">${UI.cart}<i class="bdg" id="bCart2"></i></a>
          <a class="ib hide-m" href="#/profile" title="${t('profile')}">${UI.user}</a>
          <a class="ib seller-link" href="#/admin" id="toAdmin" hidden title="${t('sellerPanel')}">${UI.store}</a>
        </div>
      </div>
    </header>
    <main id="main" class="wrap"></main>
    <footer class="foot wrap" id="foot"></footer>
    <nav class="nav" aria-label="menu">
      <a href="#/" data-r="home">${UI.home}<span>${t('home')}</span></a>
      <a href="#/c" data-r="cat">${UI.grid}<span>${t('catalog')}</span></a>
      <a href="#/cart" data-r="cart">${UI.cart}<span>${t('cart')}</span><i class="bdg" id="bCart"></i></a>
      <a href="#/chat" data-r="chat">${UI.chat}<span>${t('chat')}</span><i class="bdg" id="bChat"></i></a>
      <a href="#/profile" data-r="profile">${UI.user}<span>${t('profile')}</span></a>
    </nav>
  </div>
  <div id="sheet" class="sheet" hidden><div class="sheet-bg" data-act="sheet-close"></div><div class="sheet-card" role="dialog"></div></div>
  <div id="lb" class="lb" hidden></div>
  <div id="toast"></div>`;
  fillChrome();
  bindSearch();
}
function fillChrome() {
  const st = S.settings || {};
  $('#storeName').textContent = st.store_name || 'Sonifer';
  const an = L(st, 'announcement'); const a = $('#announce'); a.textContent = an; a.hidden = !an;
  $('#foot').innerHTML = `<div class="frow"><div><b>${esc(st.store_name || 'Sonifer')}</b><p>${esc(st.address || '')}</p>${st.hours ? `<p class="muted small">${t('hours')}: ${esc(st.hours)}</p>` : ''}<a href="#/about">${t('about')} →</a></div>
    <div>${st.phone ? `<a href="tel:${esc(st.phone.replace(/\s/g, ''))}">${UI.phone} ${esc(st.phone)}</a>` : ''}
    ${st.telegram ? `<a href="https://t.me/${esc(st.telegram)}" target="_blank" rel="noopener">${UI.tg} @${esc(st.telegram)}</a>` : ''}</div></div>
    <p class="muted small">© ${new Date().getFullYear()} ${esc(st.store_name || 'Sonifer')}</p>`;
}
function updateBadges() {
  const set = (id, n) => { const e = document.getElementById(id); if (e) { e.textContent = n > 99 ? '99+' : n || ''; e.hidden = !n; } };
  const c = data.cartCount();
  set('bCart', c); set('bCart2', c); set('bFav', S.favs.size);
  set('bChat', S.unreadChat); set('bChat2', S.unreadChat);
  set('bNotif', S.notifs.filter(n => !n.read).length);
  const ta = $('#toAdmin'); if (ta) ta.hidden = !S.isSeller;
  if (S.isSeller && seller && seller.badges) seller.badges();
  const unread = S.unreadChat + S.notifs.filter(n => !n.read).length;
  document.title = (unread ? `(${unread}) ` : '') + (S.settings.store_name || 'Sonifer');
}

/* ================= search ================= */
function bindSearch() {
  const q = $('#q'), sg = $('#sugg');
  const show = debounce(() => {
    const v = q.value.trim().toLowerCase();
    if (!v) { // empty box: offer the last searches
      const rs = lsGet('searches', []);
      if (!rs.length) { sg.hidden = true; return; }
      sg.innerHTML = `<div class="sg-hd"><span>${t('recentSearches')}</span><button type="button" class="lnk" data-clear-rs>${t('clear')}</button></div>` +
        rs.map(x => `<a href="#/search?q=${encodeURIComponent(x)}" class="sg-rs">${UI.clock}<span>${esc(x)}</span></a>`).join('');
      sg.hidden = false; return;
    }
    if (v.length < 2) { sg.hidden = true; return; }
    const res = searchProducts(v).slice(0, 6);
    const cats = S.cats.filter(c => (c.name_uz + ' ' + c.name_ru).toLowerCase().includes(v)).slice(0, 3);
    sg.innerHTML = cats.map(c => `<a href="#/c/${c.id}" class="sg-cat">${UI.grid}<span>${esc(L(c, 'name'))}</span></a>`).join('') +
      res.map(p => `<a href="#/p/${p.id}" class="sg-item">${thumb(p, 'sg-img')}<span>${hl(L(p, 'title'), v)}</span><b>${money(p.price)}</b></a>`).join('') +
      (res.length ? `<a href="#/search?q=${encodeURIComponent(q.value.trim())}" class="sg-all">${t('found', searchProducts(v).length)} →</a>` : `<div class="sg-none">${t('nothing')}</div>`);
    sg.hidden = false;
  }, 120);
  q.addEventListener('input', show);
  q.addEventListener('focus', show);
  sg.addEventListener('mousedown', e => { if (e.target.closest('[data-clear-rs]')) { e.preventDefault(); lsSet('searches', []); sg.hidden = true; } });
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = q.value.trim(); if (!v) return; sg.hidden = true; q.blur(); saveSearch(v); go('#/search?q=' + encodeURIComponent(v)); } if (e.key === 'Escape') { sg.hidden = true; q.blur(); } });
  document.addEventListener('click', e => { if (!e.target.closest('.sbox')) sg.hidden = true; else if (e.target.closest('#sugg a')) sg.hidden = true; });
}
function saveSearch(v) { lsSet('searches', [v, ...lsGet('searches', []).filter(x => x.toLowerCase() !== v.toLowerCase())].slice(0, 8)); }
function hl(s, v) { const i = s.toLowerCase().indexOf(v); return i < 0 ? esc(s) : esc(s.slice(0, i)) + '<mark>' + esc(s.slice(i, i + v.length)) + '</mark>' + esc(s.slice(i + v.length)); }
const TRANS = { 'kofe': 'кофе', 'кофе': 'kofe', 'choynak': 'чайник', 'чайник': 'choynak', 'blender': 'блендер', 'блендер': 'blender', 'mikser': 'миксер', 'миксер': 'mikser', 'toster': 'тостер', 'тостер': 'toster' };
export function searchProducts(v) {
  const words = v.toLowerCase().split(/\s+/).filter(Boolean);
  return S.products.filter(p => p.is_active).map(p => {
    const cat = S.cats.find(c => c.id === p.category_id);
    const hay = [p.title_uz, p.title_ru, p.brand, p.desc_uz, p.desc_ru, p.variant_label, p.barcode, cat && cat.name_uz, cat && cat.name_ru].join(' ').toLowerCase();
    let score = 0;
    for (const w of words) {
      const alt = TRANS[w];
      if (hay.includes(w) || (alt && hay.includes(alt))) score += (p.title_uz + p.title_ru).toLowerCase().includes(w) ? 3 : 1;
      else return null;
    }
    return { p, score: score + Math.log10(p.sold + 1) };
  }).filter(Boolean).sort((a, b) => b.score - a.score).map(x => x.p);
}

/* ================= shared pieces ================= */
function card(p) {
  const d = pct(p), si = stockOf(p), inCart = S.cart[p.id] || 0, fav = S.favs.has(p.id);
  return `<article class="card ${!canBuy(p) ? 'is-out' : ''}" data-pid="${p.id}">
    <a href="#/p/${p.id}" class="cimg">${thumb(p)}${d ? `<span class="disc">−${d}%</span>` : ''}${p.sale_ends && new Date(p.sale_ends) > new Date() ? `<span class="flash">${UI.clock}</span>` : ''}</a>
    <button class="favb ${fav ? 'on' : ''}" data-act="fav" data-id="${p.id}" aria-label="${t('fav')}">${fav ? UI.heartFill : UI.heart}</button>
    <div class="cbody">
      <div class="price"><b>${money(p.price)}</b>${d ? `<s>${money(p.old_price)}</s>` : ''}</div>
      <a href="#/p/${p.id}" class="ctitle">${esc(L(p, 'title'))}</a>
      <div class="crate">${p.reviews_count ? `${UI.star}<b>${p.rating}</b><span>(${p.reviews_count})</span>` : `<span>${t('sold', p.sold)}</span>`}</div>
      <div class="stock ${si.cls}">${si.txt}</div>
      ${!canBuy(p)
        ? `<button class="btn ghost sm full" data-act="alert" data-id="${p.id}" title="${t('notifyMe')}">${UI.bell}${S.alerts.has(p.id) ? '✓ ' + t('notifyShortOn') : t('notifyShort')}</button>`
        : inCart ? stepper(p.id, inCart, maxQty(p), 'sm full')
          : `<button class="btn sm full ${p.stock <= 0 ? 'alt' : ''}" data-act="add" data-id="${p.id}">${UI.cart}${p.stock <= 0 ? t('preorderBtn') : t('add')}</button>`}
    </div></article>`;
}
function stepper(id, q, max, cls = '') {
  return `<div class="stepper ${cls}"><button data-act="dec" data-id="${id}" aria-label="-">${UI.minus}</button><span>${q}</span><button data-act="inc" data-id="${id}" ${q >= max ? 'disabled' : ''} aria-label="+">${UI.plus}</button></div>`;
}
const buyableFirst = list => [...list.filter(canBuy), ...list.filter(p => !canBuy(p))];
function grid(list, empty = '') { return list.length ? `<div class="grid">${list.map(card).join('')}</div>` : empty; }
function section(title, list, link) {
  if (!list.length) return '';
  return `<section class="sec"><div class="sechd"><h2>${title}</h2>${link ? `<a href="${link}">${t('all')} →</a>` : ''}</div><div class="hscroll">${buyableFirst(list).map(card).join('')}</div></section>`;
}
function emptyState(icon, title, sub, btn) {
  return `<div class="empty"><div class="eico">${icon}</div><h3>${title}</h3><p>${sub || ''}</p>${btn || ''}</div>`;
}
function refreshCards() {
  $$('.card[data-pid]').forEach(el => { const p = data.prod(el.dataset.pid); if (p) el.outerHTML = card(p); });
}
function countdown(el) {
  const end = new Date(el.dataset.end).getTime();
  const tick = () => {
    let s = Math.max(0, Math.floor((end - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s %= 86400;
    const h = String(Math.floor(s / 3600)).padStart(2, '0'), m = String(Math.floor(s % 3600 / 60)).padStart(2, '0'), x = String(s % 60).padStart(2, '0');
    el.innerHTML = `${d ? `<b>${d}</b>${t('days')} ` : ''}<b>${h}</b>:<b>${m}</b>:<b>${x}</b>`;
  };
  tick(); const i = setInterval(tick, 1000); cleanup.push(() => clearInterval(i));
}

/* ================= pages ================= */
async function home(m) {
  const act = S.products.filter(p => p.is_active);
  const deals = act.filter(p => p.sale_ends && new Date(p.sale_ends) > new Date() && p.stock > 0);
  const disc = act.filter(p => pct(p) > 0 && p.stock > 0).sort((a, b) => pct(b) - pct(a));
  const pop = [...act].sort((a, b) => b.sold - a.sold).slice(0, 12);
  const neu = [...act].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 12);
  const recent = S.recent.map(data.prod).filter(p => p && p.is_active).slice(0, 12);
  const banners = S.banners.filter(b => b.active);
  m.innerHTML = `
    ${banners.length ? `<div class="banners" id="banners"><div class="btrack">${banners.map(b => `
      <a class="banner" style="--bc:${esc(b.color)}" ${b.link ? `href="${esc(b.link)}"` : ''}>
        ${b.image ? `<img src="${esc(b.image)}" alt="">` : ''}
        <div><h2>${esc(L(b, 'title'))}</h2><p>${esc(L(b, 'sub'))}</p></div></a>`).join('')}</div>
      ${banners.length > 1 ? `<div class="dots">${banners.map((_, i) => `<i data-i="${i}" class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>` : ''}
    <div class="chips cats">${S.cats.map(c => `<a href="#/c/${c.id}" class="catchip"><span class="ci">${ICONS[c.icon] || ICONS.box}</span><span>${esc(L(c, 'name'))}</span></a>`).join('')}</div>
    <div class="perks"><div>${UI.truck}<span>${S.lang === 'ru' ? 'Доставка по Узбекистану' : 'O\'zbekiston bo\'ylab yetkazish'}</span></div>
      <div>${UI.shield}<span>${S.lang === 'ru' ? 'Официальная гарантия' : 'Rasmiy kafolat'}</span></div>
      <div>${UI.chat}<span>${S.lang === 'ru' ? 'Чат с продавцом' : 'Sotuvchi bilan chat'}</span></div></div>
    ${deals.length ? `<section class="sec deals"><div class="sechd"><h2>🔥 ${t('deals')}</h2><span class="cd" data-end="${deals.map(p => p.sale_ends).sort()[0]}"></span></div><div class="hscroll">${deals.map(card).join('')}</div></section>` : ''}
    ${section(t('discounts'), disc, '#/c?disc=1')}
    ${section(t('popular'), pop, '#/c?sort=pop')}
    ${section(t('newest'), neu, '#/c?sort=new')}
    ${section(t('recent'), recent)}
    <section class="sec"><div class="sechd"><h2>${t('allProducts')}</h2></div><div id="allg">${act.length ? '' : emptyState(UI.box, S.lang === 'ru' ? 'Товары скоро появятся' : 'Mahsulotlar tez orada qo\'shiladi', S.lang === 'ru' ? 'Загляните чуть позже или напишите нам в чат' : 'Birozdan keyin qayta kiring yoki chatda yozing', `<a class="btn ghost" href="#/chat">${UI.chat}${t('askSeller')}</a>`)}</div></section>`;
  $$('.cd', m).forEach(countdown);
  let shown = 12; const all = [...act].sort((a, b) => canBuy(b) - canBuy(a) || b.sold - a.sold);
  const drawAll = () => { if (!all.length) return; $('#allg').innerHTML = grid(all.slice(0, shown)) + (shown < all.length ? `<button class="btn ghost more" id="more">${t('showMore')}</button>` : ''); const mb = $('#more'); if (mb) mb.onclick = () => { shown += 12; drawAll(); }; };
  drawAll();
  carousel();
}
function carousel() {
  const box = $('#banners'); if (!box) return;
  const tr = $('.btrack', box), dots = $$('.dots i', box), n = dots.length; if (n < 2) return;
  let i = 0, x0 = null;
  const goTo = k => { i = (k + n) % n; tr.style.transform = `translateX(${-i * 100}%)`; dots.forEach((d, j) => d.classList.toggle('on', j === i)); };
  dots.forEach(d => d.onclick = () => goTo(+d.dataset.i));
  const timer = setInterval(() => goTo(i + 1), 5000); cleanup.push(() => clearInterval(timer));
  tr.addEventListener('touchstart', e => x0 = e.touches[0].clientX, { passive: true });
  tr.addEventListener('touchend', e => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) goTo(i + (dx < 0 ? 1 : -1)); x0 = null; });
}

async function catalog(m, r) {
  const q = r.q;
  const f = {
    cat: r.args[0] ? +r.args[0] : (q.get('cat') ? +q.get('cat') : null),
    text: r.name === 'search' ? (q.get('q') || '') : '',
    min: q.get('min') || '', max: q.get('max') || '',
    stock: q.get('stock') === '1', disc: q.get('disc') === '1',
    brands: (q.get('brands') || '').split(',').filter(Boolean),
    sort: q.get('sort') || 'pop',
  };
  if (f.text) { $('#q').value = f.text; saveSearch(f.text); }
  const base = () => f.text ? searchProducts(f.text) : S.products.filter(p => p.is_active);
  const apply = () => {
    let list = base();
    if (f.cat) list = list.filter(p => p.category_id === f.cat);
    if (f.min) list = list.filter(p => p.price >= +f.min);
    if (f.max) list = list.filter(p => p.price <= +f.max);
    if (f.stock) list = list.filter(p => p.stock > 0);
    if (f.disc) list = list.filter(p => pct(p) > 0);
    if (f.brands.length) list = list.filter(p => f.brands.includes(p.brand));
    const S_ = { pop: (a, b) => b.sold - a.sold, cheap: (a, b) => a.price - b.price, exp: (a, b) => b.price - a.price,
      new: (a, b) => new Date(b.created_at) - new Date(a.created_at), rating: (a, b) => b.rating - a.rating || b.reviews_count - a.reviews_count, disc: (a, b) => pct(b) - pct(a) };
    if (!(f.text && f.sort === 'pop')) list.sort(S_[f.sort] || S_.pop);
    return buyableFirst(list);
  };
  const brands = [...new Set(base().filter(p => !f.cat || p.category_id === f.cat).map(p => p.brand).filter(Boolean))].sort();
  const cat = S.cats.find(c => c.id === f.cat);
  const title = f.text ? `«${esc(f.text)}»` : cat ? esc(L(cat, 'name')) : t('catalog');
  const filtersHtml = () => `
    <div class="fgroup"><h4>${t('cats')}</h4><div class="chips wrapc">
      <button class="chip ${!f.cat ? 'on' : ''}" data-f="cat" data-v="">${t('all')}</button>
      ${S.cats.map(c => `<button class="chip ${f.cat === c.id ? 'on' : ''}" data-f="cat" data-v="${c.id}">${esc(L(c, 'name'))}</button>`).join('')}</div></div>
    <div class="fgroup"><h4>${S.lang === 'ru' ? 'Цена' : 'Narx'}</h4><div class="prange">
      <input type="number" inputmode="numeric" placeholder="${t('priceFrom')}" data-f="min" value="${esc(f.min)}"><span>—</span>
      <input type="number" inputmode="numeric" placeholder="${t('priceTo')}" data-f="max" value="${esc(f.max)}"></div></div>
    ${brands.length > 1 ? `<div class="fgroup"><h4>${t('brand')}</h4>${brands.map(b => `<label class="chk"><input type="checkbox" data-f="brand" value="${esc(b)}" ${f.brands.includes(b) ? 'checked' : ''}><span>${esc(b)}</span></label>`).join('')}</div>` : ''}
    <div class="fgroup"><label class="chk"><input type="checkbox" data-f="stock" ${f.stock ? 'checked' : ''}><span>${t('onlyStock')}</span></label>
    <label class="chk"><input type="checkbox" data-f="disc" ${f.disc ? 'checked' : ''}><span>${t('onlyDisc')}</span></label></div>`;
  m.innerHTML = `
    <div class="crumbs"><a href="#/">${t('home')}</a> / <span>${title}</span></div>
    <div class="cathd"><h1>${title}</h1><span class="muted" id="cnt"></span></div>
    <div class="catwrap">
      <aside class="filters hide-m" id="fside">${filtersHtml()}</aside>
      <div class="catmain">
        <div class="toolbar">
          <button class="btn ghost sm show-m" data-act="filters">${UI.filter}${t('filters')}<i class="fdot" id="fdot" hidden></i></button>
          <div class="chips sorts">${['pop', 'cheap', 'exp', 'new', 'rating', 'disc'].map(s => `<button class="chip ${f.sort === s ? 'on' : ''}" data-sort="${s}">${t('s_' + s)}</button>`).join('')}</div>
        </div>
        <div id="res"></div>
      </div>
    </div>`;
  const draw = () => {
    const list = apply();
    $('#cnt').textContent = t('found', list.length);
    $('#res').innerHTML = grid(list, emptyState(UI.search, t('nothing'), t('nothingSub'), `<button class="btn ghost" data-act="freset">${t('reset')}</button>`));
    const active = !!(f.min || f.max || f.stock || f.disc || f.brands.length);
    $('#fdot').hidden = !active;
    const qs = new URLSearchParams();
    if (f.text) qs.set('q', f.text); if (f.min) qs.set('min', f.min); if (f.max) qs.set('max', f.max);
    if (f.stock) qs.set('stock', 1); if (f.disc) qs.set('disc', 1); if (f.brands.length) qs.set('brands', f.brands.join(','));
    if (f.sort !== 'pop') qs.set('sort', f.sort);
    const base = f.text ? '#/search' : '#/c' + (f.cat ? '/' + f.cat : '');
    history.replaceState(null, '', base + (qs.toString() ? '?' + qs : ''));
  };
  const onF = (root) => {
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-f=cat]'); if (!b) return;
      f.cat = b.dataset.v ? +b.dataset.v : null; $$('[data-f=cat]', root).forEach(x => x.classList.toggle('on', x === b));
      if (!f.text) { go('#/c' + (f.cat ? '/' + f.cat : '')); closeSheet(); } else draw();
    });
    root.addEventListener('input', debounce(() => {
      const v = k => root.querySelector(`[data-f=${k}]`);
      f.min = v('min') ? v('min').value : f.min; f.max = v('max') ? v('max').value : f.max;
      f.stock = !!(v('stock') && v('stock').checked); f.disc = !!(v('disc') && v('disc').checked);
      f.brands = $$('[data-f=brand]:checked', root).map(x => x.value);
      draw();
    }, 250));
  };
  onF($('#fside'));
  m.addEventListener('click', e => {
    const s = e.target.closest('[data-sort]');
    if (s) { f.sort = s.dataset.sort; $$('[data-sort]', m).forEach(x => x.classList.toggle('on', x === s)); draw(); }
    if (e.target.closest('[data-act=filters]')) {
      openSheet(`<div class="shd"><h3>${t('filters')}</h3><button class="ib" data-act="sheet-close">${UI.close}</button></div><div class="sbody" id="fsheet">${filtersHtml()}</div>
        <div class="sfoot"><button class="btn ghost" data-act="freset">${t('reset')}</button><button class="btn" data-act="sheet-close" id="fshow">${t('showN', apply().length)}</button></div>`);
      const fs = $('#fsheet'); onF(fs);
      $('#sheet .sheet-card').onclick = ev => { if (ev.target.closest('[data-act=freset]')) { closeSheet(); go(f.text ? '#/search?q=' + encodeURIComponent(f.text) : '#/c' + (f.cat ? '/' + f.cat : '')); } };
      fs.addEventListener('input', debounce(() => { $('#fshow').textContent = t('showN', apply().length); }, 300));
    }
    if (e.target.closest('[data-act=freset]')) { closeSheet(); go(f.text ? '#/search?q=' + encodeURIComponent(f.text) : '#/c' + (f.cat ? '/' + f.cat : '')); }
  });
  draw();
}

async function product(m, r) {
  const p = data.prod(r.args[0]);
  if (!p) { m.innerHTML = emptyState(UI.box, t('nothing'), '', `<a class="btn" href="#/c">${t('toCatalog')}</a>`); return; }
  S.recent = [p.id, ...S.recent.filter(x => x !== p.id)].slice(0, 20); lsSet('recent', S.recent);
  const cat = S.cats.find(c => c.id === p.category_id);
  const photos = p.photos && p.photos.length ? p.photos : [null];
  const d = pct(p);
  const similar = S.products.filter(x => x.is_active && x.id !== p.id && x.category_id === p.category_id).slice(0, 10);
  const specs = Array.isArray(p.specs) ? p.specs : [];
  const variants = p.variant_group ? S.products.filter(x => x.is_active && x.variant_group === p.variant_group).sort((a, b) => a.price - b.price) : [];
  const inCmp = () => lsGet('compare', []).includes(p.id);
  m.innerHTML = `
    <div class="crumbs"><a href="#/">${t('home')}</a> / ${cat ? `<a href="#/c/${cat.id}">${esc(L(cat, 'name'))}</a> / ` : ''}<span>${esc(L(p, 'title'))}</span></div>
    <div class="pd">
      <div class="gal">
        <div class="gmain" id="gmain">${photos.map((u, i) => `<div class="gslide" data-zoom="${i}">${u ? `<img src="${esc(u)}" alt="" ${i ? 'loading="lazy"' : ''}>` : `<div class="ico">${ICONS[p.icon] || ICONS.box}</div>`}</div>`).join('')}
          ${p.video_url ? `<div class="gslide"><video src="${esc(p.video_url)}" controls playsinline preload="metadata"></video></div>` : ''}</div>
        ${photos.length + (p.video_url ? 1 : 0) > 1 ? `<div class="gthumbs">${photos.map((u, i) => `<button data-g="${i}" class="${i ? '' : 'on'}">${u ? `<img src="${esc(u)}" alt="">` : `<div class="ico">${ICONS[p.icon] || ICONS.box}</div>`}</button>`).join('')}${p.video_url ? `<button data-g="${photos.length}" class="vthumb">▶</button>` : ''}</div>` : ''}
        ${d ? `<span class="disc big">−${d}%</span>` : ''}
      </div>
      <div class="pinfo">
        ${p.brand ? `<div class="pbrand">${esc(p.brand)}</div>` : ''}
        <h1>${esc(L(p, 'title'))}</h1>
        <div class="prate">${p.reviews_count ? `${stars(p.rating)}<b>${p.rating}</b><a href="#rv">${t('reviewsN', p.reviews_count)}</a> · ` : ''}<span>${t('sold', p.sold)}</span></div>
        <div class="pbox">
          ${p.sale_ends && new Date(p.sale_ends) > new Date() ? `<div class="flashbar">${UI.clock}<span>${t('endsIn')}</span><span class="cd" data-end="${p.sale_ends}"></span></div>` : ''}
          <div class="pprice"><b>${money(p.price)}</b>${d ? `<s>${money(p.old_price)}</s><span class="save">−${money(p.old_price - p.price)}</span>` : ''}</div>
          ${p.wholesale_price != null && p.wholesale_min ? `<div class="whole">${UI.box}<span>${t('wholesale', p.wholesale_min, `<b>${money(p.wholesale_price)}</b>`)}</span></div>` : ''}
          ${variants.length > 1 ? `<div class="vars"><span class="muted small">${t('variants')}</span><div class="chips wrapc">${variants.map(v => `<a href="#/p/${v.id}" class="chip ${v.id === p.id ? 'on' : ''} ${canBuy(v) ? '' : 'dim'}">${esc(v.variant_label || L(v, 'title'))}</a>`).join('')}</div></div>` : ''}
          <div class="stock big ${stockOf(p).cls}" id="pstock">${stockOf(p).txt}</div>
          <div class="pbuy" id="pbuy"></div>
          <div class="prow2">
            <button class="btn ghost sm" data-act="ask" data-id="${p.id}">${UI.chat}${t('askSeller')}</button>
            <button class="btn ghost sm favtoggle" data-act="fav" data-id="${p.id}">${S.favs.has(p.id) ? UI.heartFill : UI.heart}${t('fav')}</button>
            <button class="btn ghost sm" data-act="share" data-id="${p.id}">${UI.share}${t('share')}</button>
            <button class="btn ghost sm ${inCmp() ? 'on' : ''}" data-act="cmp" data-id="${p.id}" id="cmpb">${UI.chart}${t('compare')}</button>
          </div>
        </div>
        <div class="dinfo">${UI.truck}<div><b>${t('delivery')}</b><p>${t('deliveryInfo')} ${S.settings.free_delivery_from ? (S.lang === 'ru' ? `Бесплатно от ${money(S.settings.free_delivery_from)}.` : `${money(S.settings.free_delivery_from)} dan bepul.`) : ''}</p></div></div>
      </div>
    </div>
    <div class="ptabs">
      ${specs.length ? `<section class="sec"><h2>${t('specs')}</h2><table class="specs">${specs.map(s => `<tr><td>${esc(S.lang === 'ru' ? (s.kr || s.k) : s.k)}</td><td>${esc(s.v)}</td></tr>`).join('')}</table></section>` : ''}
      ${L(p, 'desc') ? `<section class="sec"><h2>${t('desc')}</h2><p class="pdesc">${esc(L(p, 'desc')).replace(/\n/g, '<br>')}</p></section>` : ''}
      <section class="sec" id="rv"><h2>${t('reviews')}</h2><div id="reviews"><div class="skel" style="height:80px"></div></div></section>
      ${section(t('similar'), similar)}
    </div>`;
  const drawBuy = () => {
    const q = S.cart[p.id] || 0;
    $('#pbuy').innerHTML = !canBuy(p)
      ? `<button class="btn full lg ghost" data-act="alert" data-id="${p.id}">${UI.bell}${S.alerts.has(p.id) ? t('notifyOn') : t('notifyMe')}</button>`
      : q ? `${stepper(p.id, q, maxQty(p), 'lg')}<a href="#/cart" class="btn lg">${t('cart')} →</a>`
        : `<button class="btn lg" data-act="add" data-id="${p.id}">${UI.cart}${p.stock <= 0 ? t('preorderBtn') : t('add')}</button><button class="btn lg alt" data-act="buynow" data-id="${p.id}">${t('buyNow')}</button>`;
    const si = stockOf(p); const ps = $('#pstock'); ps.className = 'stock big ' + si.cls; ps.textContent = si.txt;
  };
  drawBuy();
  $$('.cd', m).forEach(countdown);
  // gallery
  const gm = $('#gmain');
  $$('.gthumbs button', m).forEach(b => b.onclick = () => { gm.scrollTo({ left: gm.clientWidth * +b.dataset.g, behavior: 'smooth' }); });
  gm.addEventListener('scroll', debounce(() => { const i = Math.round(gm.scrollLeft / gm.clientWidth); $$('.gthumbs button', m).forEach((b, j) => b.classList.toggle('on', j === i)); }, 60), { passive: true });
  $$('[data-zoom]', m).forEach(el => el.onclick = () => { if (p.photos && p.photos.length) lightbox(p.photos, +el.dataset.zoom); });
  const off = data.onChange(k => { if (k === 'cart' || k === 'alert' || k === 'products') { const np = data.prod(p.id); if (np) Object.assign(p, np); drawBuy(); }
    if (k === 'compare') { const b = $('#cmpb'); if (b) b.classList.toggle('on', inCmp()); } });
  cleanup.push(off);
  loadReviews(p);
}
async function loadReviews(p) {
  const { data: rv } = await sb.from('reviews').select('*').eq('product_id', p.id).order('created_at', { ascending: false }).limit(50);
  const el = $('#reviews'); if (!el) return;
  const list = rv || [];
  if (!list.length) { el.innerHTML = `<p class="muted">${t('noReviews')}</p>`; return; }
  const dist = [5, 4, 3, 2, 1].map(s => list.filter(r => r.rating === s).length);
  const allPhotos = list.flatMap(r => r.photos || []);
  el.innerHTML = `<div class="rvsum"><div class="rvbig"><b>${p.rating}</b>${stars(p.rating, 18)}<span>${t('reviewsN', list.length)}</span></div>
    <div class="rvbars">${dist.map((n, i) => `<div><span>${5 - i}</span><i><u style="width:${list.length ? n / list.length * 100 : 0}%"></u></i><em>${n}</em></div>`).join('')}</div></div>
    ${allPhotos.length ? `<div class="rvphotos">${allPhotos.slice(0, 10).map((u, i) => `<img src="${esc(u)}" data-rp="${i}" alt="" loading="lazy">`).join('')}</div>` : ''}
    ${list.map(r => `<div class="rv"><div class="rvh"><b>${esc(r.author || (S.lang === 'ru' ? 'Покупатель' : 'Xaridor'))}</b>${stars(r.rating)}<span class="muted">${dateFmt(r.created_at, false)}</span></div>
      ${r.body ? `<p>${esc(r.body)}</p>` : ''}${(r.photos || []).length ? `<div class="rvphotos sm">${r.photos.map(u => `<img src="${esc(u)}" alt="" loading="lazy" data-src="${esc(u)}">`).join('')}</div>` : ''}
      ${r.reply ? `<div class="reply"><b>${esc(S.settings.store_name || 'Sotuvchi')}</b><p>${esc(r.reply)}</p></div>` : ''}</div>`).join('')}`;
  $$('[data-rp]', el).forEach(img => img.onclick = () => lightbox(allPhotos, +img.dataset.rp));
  $$('[data-src]', el).forEach(img => img.onclick = () => lightbox([img.dataset.src], 0));
}

async function cart(m) {
  data.clampCart();
  const draw = async () => {
    const lines = data.cartLines();
    if (!lines.length) { m.innerHTML = `<h1 class="ph">${t('cart')}</h1>` + emptyState(UI.cart, t('emptyCart'), t('emptyCartSub'), `<a class="btn" href="#/c">${t('toCatalog')}</a>`); return; }
    const tot = totals(lines);
    const fd = S.settings.free_delivery_from || 0; const left = Math.max(0, fd - (tot.sub - tot.disc));
    m.innerHTML = `<h1 class="ph">${t('cart')} <span class="muted">${data.cartCount()} ${t('pcs')}</span></h1>
      <div class="cartwrap"><div class="clist">
        ${fd ? `<div class="freebar"><div>${left ? t('freeLeft', money(left)) : '✓ ' + t('freeOk')}</div><i><u style="width:${Math.min(100, (tot.sub - tot.disc) / fd * 100)}%"></u></i></div>` : ''}
        ${lines.map(({ p, qty }) => `<div class="cline">
          <a href="#/p/${p.id}" class="climg">${thumb(p)}</a>
          <div class="clinfo"><a href="#/p/${p.id}">${esc(L(p, 'title'))}</a>
            <div class="stock ${stockOf(p).cls}">${qty > Math.max(p.stock, 0) ? (p.stock > 0 ? stockInfo(p.stock).txt + ' · ' : '') + t('preorderPart', qty - Math.max(p.stock, 0)) + (p.preorder_days ? ' (' + t('preorderDays', p.preorder_days) + ')' : '') : stockOf(p).txt}</div>
            ${p.wholesale_price != null && p.wholesale_min ? `<div class="whole sm ${qty >= p.wholesale_min ? 'on' : ''}">${qty >= p.wholesale_min ? '✓ ' + t('wholesaleOn') : t('wholesale', p.wholesale_min, money(p.wholesale_price))}</div>` : ''}
            <div class="clrow">${stepper(p.id, qty, maxQty(p))}<button class="lnk" data-act="rm" data-id="${p.id}">${UI.trash}<span class="hide-m">${t('remove')}</span></button></div></div>
          <div class="clprice"><b>${money(unitPrice(p, qty) * qty)}</b>${qty > 1 ? `<span class="muted">${money(unitPrice(p, qty))} × ${qty}</span>` : ''}${unitPrice(p, qty) < Math.max(p.price, p.old_price || 0) ? `<s>${money(Math.max(p.price, p.old_price || 0) * qty)}</s>` : ''}</div>
        </div>`).join('')}
      </div>
      <aside class="csum">
        <div class="promo"><input id="promo" placeholder="${t('promo')}" value="${esc(S.promo ? S.promo.code : '')}" autocapitalize="characters"><button class="btn ghost sm" data-act="promo">${t('apply')}</button></div>
        <div class="pmsg ${S.promo ? 'ok' : ''}" id="pmsg">${S.promo ? t('promoOk', S.promo.percent) : ''}</div>
        ${sumRows(tot)}
        <button class="btn lg full" data-act="tocheckout">${t('checkout')}</button>
      </aside></div>`;
  };
  await draw();
  const off = data.onChange(k => { if (k === 'cart' || k === 'products') draw(); }); cleanup.push(off);
  m.addEventListener('click', async e => {
    if (e.target.closest('[data-act=promo]')) {
      const code = $('#promo').value.trim(); const pm = $('#pmsg');
      if (!code) { S.promo = null; draw(); return; }
      if (!data.canAct()) return;
      try {
        const r = await data.checkPromo(code, totals(data.cartLines()).sub);
        if (r.ok) { S.promo = { code: r.code, percent: r.percent }; draw(); toast(t('promoOk', r.percent), 'ok'); }
        else { S.promo = null; pm.className = 'pmsg bad'; pm.textContent = r.reason === 'min' ? t('promoMin', money(r.min_total)) : t('promoBad'); }
      } catch (err) { toast(errText(err), 'bad'); }
    }
    if (e.target.closest('[data-act=tocheckout]')) { if (data.canAct()) go('#/checkout'); }
  });
}
function totals(lines) {
  const sub = lines.reduce((a, l) => a + unitPrice(l.p, l.qty) * l.qty, 0);
  const old = lines.reduce((a, l) => a + (l.p.old_price && l.p.old_price > l.p.price ? l.p.old_price : l.p.price) * l.qty, 0);
  const disc = S.promo ? Math.floor(sub * S.promo.percent / 100) : 0;
  return { sub, old, disc };
}
function sumRows(tot, fee) {
  const saved = tot.old - tot.sub;
  return `<div class="srows">
    <div><span>${t('subtotal')}</span><b>${money(tot.old)}</b></div>
    ${saved ? `<div class="g"><span>${t('discount')}</span><b>−${money(saved)}</b></div>` : ''}
    ${tot.disc ? `<div class="g"><span>${t('promo')} ${esc(S.promo.code)}</span><b>−${money(tot.disc)}</b></div>` : ''}
    ${fee != null ? `<div><span>${t('deliveryFee')}</span><b>${fee ? money(fee) : t('free')}</b></div>` : ''}
    <div class="tot"><span>${t('total')}</span><b>${money(tot.sub - tot.disc + (fee || 0))}</b></div></div>`;
}

async function checkout(m) {
  data.clampCart();
  const lines = data.cartLines();
  if (!lines.length) { go('#/cart'); return; }
  if (!S.user) { m.innerHTML = emptyState(UI.user, t('authOff'), '', `<a class="btn" href="#/cart">${t('back')}</a>`); return; }
  // pre-fill from the last delivery used (falls back to the profile owner's details)
  const ld = Object.fromEntries(Object.entries((S.profile && S.profile.last_delivery) || {}).filter(([, v]) => v != null && v !== ''));
  const pr = { ...(S.profile || {}), ...ld };
  const f = { delivery: pr.delivery || (pr.region && pr.region !== REGIONS[0] ? 'post' : 'courier'), payment: 'cash', region: pr.region || REGIONS[0] };
  const fee = () => { const tot = totals(data.cartLines()); return deliveryFee(f.region, f.delivery, tot.sub - tot.disc); };
  m.innerHTML = `<a href="#/cart" class="backl">${UI.back}${t('cart')}</a><h1 class="ph">${t('checkout')}</h1>
    <form class="cartwrap" id="cof" novalidate>
      <div class="clist">
        ${!TG && !data.isTgUser() ? `<div class="tgcard sm">${UI.tg}<span>${t('tgCheckout')}</span><button type="button" class="btn ghost sm" data-act="tglogin">${t('login')}</button></div>` : ''}
        <fieldset class="fs"><legend>${t('yourData')}</legend>
          <label class="fld"><span>${t('name')}</span><input name="name" required autocomplete="name" value="${esc(pr.name || (TG && TG.initDataUnsafe.user ? [TG.initDataUnsafe.user.first_name, TG.initDataUnsafe.user.last_name].filter(Boolean).join(' ') : ''))}"></label>
          <label class="fld"><span>${t('phone')}</span><input name="phone" required type="tel" inputmode="tel" autocomplete="tel" placeholder="+998 __ ___ __ __" value="${esc(pr.phone || '+998 ')}"></label>
        </fieldset>
        <fieldset class="fs"><legend>${t('deliveryMethod')}</legend>
          <div class="radios">${['courier', 'post', 'pickup'].map(d => `<label class="radio"><input type="radio" name="delivery" value="${d}" ${f.delivery === d ? 'checked' : ''}><span><b>${t(d)}</b><em>${d === 'pickup' ? t('free') : ''}</em></span></label>`).join('')}</div>
          <div id="addr">
            <label class="fld"><span>${t('region')}</span><select name="region">${REGIONS.map(r => `<option ${(pr.region || REGIONS[0]) === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
            <label class="fld"><span>${t('address')}</span><textarea name="address" rows="2" autocomplete="street-address">${esc(pr.address || '')}</textarea></label>
            <p class="muted small" id="zdays" hidden></p>
          </div>
          <p class="muted small" id="pickupInfo" hidden>${esc(S.settings.address || '')}</p>
        </fieldset>
        <fieldset class="fs"><legend>${t('payment')}</legend>
          <div class="radios">${['cash', 'card', 'transfer'].map(d => `<label class="radio"><input type="radio" name="payment" value="${d}" ${f.payment === d ? 'checked' : ''}><span><b>${t(d)}</b></span></label>`).join('')}</div>
        </fieldset>
        <label class="fld"><span>${t('note')}</span><textarea name="note" rows="2"></textarea></label>
      </div>
      <aside class="csum">
        <div class="mini">${lines.map(({ p, qty }) => `<div>${thumb(p)}<span>${esc(L(p, 'title'))}${qty > Math.max(p.stock, 0) ? `<em class="muted small"> · ${t('preorderPart', qty - Math.max(p.stock, 0))}</em>` : ''}</span><b>×${qty}</b></div>`).join('')}</div>
        <div id="sums"></div>
        <button class="btn lg full" type="submit" id="place">${t('placeOrder')}</button>
      </aside>
    </form>`;
  const form = $('#cof');
  const upd = () => {
    f.delivery = form.delivery.value; f.payment = form.payment.value; f.region = form.region.value;
    $('#addr').hidden = f.delivery === 'pickup'; $('#pickupInfo').hidden = f.delivery !== 'pickup';
    const z = zoneOf(f.region); const zd = $('#zdays'); zd.hidden = !(z && z.days); if (z && z.days) zd.textContent = t('deliveryDays', z.days);
    $('#sums').innerHTML = sumRows(totals(data.cartLines()), fee());
  };
  form.addEventListener('change', upd); upd();
  const ph = form.phone;
  ph.addEventListener('input', () => {
    let d = ph.value.replace(/\D/g, '');
    if (!d.startsWith('998')) d = '998' + (d.length > 9 ? d.slice(-9) : d);
    d = d.slice(0, 12); const p = [d.slice(0, 3), d.slice(3, 5), d.slice(5, 8), d.slice(8, 10), d.slice(10, 12)].filter(Boolean);
    ph.value = '+' + p.join(' ');
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form));
    let bad = null;
    if (!v.name.trim()) bad = form.name;
    else if (v.phone.replace(/\D/g, '').length < 12) bad = form.phone;
    else if (v.delivery !== 'pickup' && !v.address.trim()) bad = form.address;
    $$('.fld', form).forEach(x => x.classList.remove('err'));
    if (bad) { bad.closest('.fld').classList.add('err'); bad.focus(); return; }
    if (v.delivery === 'pickup') { v.region = null; v.address = null; }
    const btn = $('#place'); btn.disabled = true; btn.classList.add('loading');
    try {
      const id = await data.placeOrder(v);
      if (TG) try { TG.HapticFeedback.notificationOccurred('success'); } catch {}
      go('#/done/' + id);
    } catch (err) {
      toast(errText(err), 'bad');
      if (/OUT_OF_STOCK/.test(err.message)) { await data.loadCatalog(); data.clampCart(); go('#/cart'); }
      else if (/PROMO_INVALID/.test(err.message)) { S.promo = null; go('#/cart'); }
    } finally { btn.disabled = false; btn.classList.remove('loading'); }
  });
}

async function done(m, r) {
  m.innerHTML = `<div class="empty success"><div class="eico ok">${UI.check}</div><h2>${t('orderPlaced')}</h2><p>${t('orderPlacedSub', esc(r.args[0]))}</p>
    <div class="row gap"><a class="btn" href="#/order/${esc(r.args[0])}">${t('toOrders')}</a><a class="btn ghost" href="#/">${t('continueShop')}</a></div></div>`;
  confetti();
}

async function orders(m) {
  if (!S.user) { m.innerHTML = emptyState(UI.box, t('noOrders'), t('authOff')); return; }
  m.innerHTML = `<h1 class="ph">${t('orders')}</h1><div id="ol"><div class="skel" style="height:120px"></div></div>`;
  const { data: os } = await sb.from('orders').select('*, order_items(*)').eq('customer_id', S.user.id).order('created_at', { ascending: false });
  const ol = $('#ol'); if (!ol) return;
  if (!os || !os.length) { ol.innerHTML = emptyState(UI.box, t('noOrders'), '', `<a class="btn" href="#/c">${t('toCatalog')}</a>`); return; }
  ol.innerHTML = os.map(o => `<a class="ocard" href="#/order/${o.id}">
    <div class="ohd"><b>${t('order')} #${o.id}</b><span class="st st-${o.status}">${t('st_' + o.status)}</span></div>
    <div class="muted small">${dateFmt(o.created_at)}</div>
    <div class="othumbs">${o.order_items.slice(0, 5).map(i => thumb(i.photo || { icon: i.icon })).join('')}${o.order_items.length > 5 ? `<span>+${o.order_items.length - 5}</span>` : ''}</div>
    <div class="ohd"><span class="muted">${o.order_items.reduce((a, i) => a + i.qty, 0)} ${t('pcs')}</span><b>${money(o.total)}</b></div></a>`).join('');
  cleanup.push(data.onChange(k => { if (k === 'order') render(); }));
}

async function order(m, r) {
  const id = +r.args[0];
  const { data: o } = await sb.from('orders').select('*, order_items(*), order_events(*)').eq('id', id).maybeSingle();
  if (!o) { m.innerHTML = emptyState(UI.box, t('nothing')); return; }
  const { data: myRv } = await sb.from('reviews').select('product_id').eq('user_id', S.user.id);
  const reviewed = new Set((myRv || []).map(x => x.product_id));
  const ev = [...o.order_events].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  const idx = STATUSES.indexOf(o.status);
  m.innerHTML = `<a href="#/orders" class="backl">${UI.back}${t('orders')}</a>
    <div class="ohd big"><h1 class="ph">${t('order')} #${o.id}</h1><span class="st st-${o.status}">${t('st_' + o.status)}</span></div>
    <p class="muted">${dateFmt(o.created_at)}</p>
    ${o.status === 'cancelled' ? '' : `<ol class="track">${STATUSES.map((s, i) => { const e = ev.find(x => x.status === s);
      return `<li class="${i <= idx ? 'done' : ''} ${i === idx ? 'cur' : ''}"><i>${i <= idx ? UI.check : ''}</i><div><b>${t('st_' + s)}</b>${e ? `<span>${dateFmt(e.created_at)}</span>` : ''}${e && e.note ? `<em>${esc(e.note)}</em>` : ''}</div></li>`; }).join('')}</ol>`}
    <div class="cartwrap"><div class="clist">
      ${o.order_items.map(i => `<div class="cline">
        <a href="#/p/${i.product_id}" class="climg">${thumb(i.photo || { icon: i.icon })}</a>
        <div class="clinfo"><a href="#/p/${i.product_id}">${esc((data.prod(i.product_id) && L(data.prod(i.product_id), 'title')) || i.title)}</a><span class="muted">${money(i.price)} × ${i.qty}</span>${i.preorder_qty ? `<span class="stock pre">${t('preorderPart', i.preorder_qty)}</span>` : ''}
          ${o.status === 'delivered' && i.product_id ? (reviewed.has(i.product_id) ? `<span class="okt">${UI.check}${t('yourReview')}</span>` : `<button class="btn ghost sm" data-act="review" data-id="${i.product_id}">${UI.star}${t('writeReview')}</button>`) : ''}</div>
        <div class="clprice"><b>${money(i.price * i.qty)}</b></div></div>`).join('')}
    </div>
    <aside class="csum">
      <div class="kv"><span>${t('name')}</span><b>${esc(o.name)}</b></div>
      <div class="kv"><span>${t('phone')}</span><b>${esc(o.phone)}</b></div>
      <div class="kv"><span>${t('deliveryMethod')}</span><b>${t(o.delivery)}</b></div>
      ${o.address ? `<div class="kv"><span>${t('address')}</span><b>${esc([o.region, o.address].filter(Boolean).join(', '))}</b></div>` : ''}
      <div class="kv"><span>${t('payment')}</span><b>${t(o.payment)}</b></div>
      ${o.tracking ? `<div class="kv"><span>${t('tracking')}</span><b class="mono">${esc(o.tracking)}</b></div>` : ''}
      <div class="srows"><div><span>${t('subtotal')}</span><b>${money(o.subtotal)}</b></div>
        ${o.discount ? `<div class="g"><span>${t('promo')} ${esc(o.promo_code || '')}</span><b>−${money(o.discount)}</b></div>` : ''}
        <div><span>${t('deliveryFee')}</span><b>${o.delivery_fee ? money(o.delivery_fee) : t('free')}</b></div>
        <div class="tot"><span>${t('total')}</span><b>${money(o.total)}</b></div></div>
      <a class="btn ghost full" href="#/chat?order=${o.id}">${UI.chat}${t('askSeller')}</a>
      ${o.status === 'new' ? `<button class="btn ghost full danger" data-act="cancel" data-id="${o.id}">${t('cancelOrder')}</button>` : ''}
    </aside></div>`;
  m.addEventListener('click', async e => {
    const c = e.target.closest('[data-act=cancel]');
    if (c) {
      if (!confirm(t('cancelConfirm'))) return;
      const { error } = await sb.rpc('set_order_status', { p_order: o.id, p_status: 'cancelled', p_note: null });
      if (error) toast(errText(error), 'bad'); else { await data.loadCatalog(); render(); }
    }
    const rv = e.target.closest('[data-act=review]'); if (rv) reviewSheet(+rv.dataset.id);
  });
  cleanup.push(data.onChange((k, x) => { if (k === 'order' && x && x.id === o.id) render(); }));
}
async function about(m) {
  const st = S.settings || {}; const tel = (st.phone || '').replace(/[^\d+]/g, '');
  const zones = (st.zones || []).filter(z => z.days || z.courier_fee !== '' || z.post_fee !== '');
  m.innerHTML = `<h1 class="ph">${t('about')}</h1>
    <div class="a2 about">
      <div class="acard">${L(st, 'about') ? `<p class="pdesc">${esc(L(st, 'about')).replace(/\n/g, '<br>')}</p>` : `<p class="muted">${esc(st.store_name || 'Sonifer')}</p>`}
        ${L(st, 'policy') ? `<h3>${t('policy')}</h3><p class="pdesc">${esc(L(st, 'policy')).replace(/\n/g, '<br>')}</p>` : ''}</div>
      <div class="acard"><h3>${t('contacts')}</h3>
        ${st.address ? `<div class="kv"><span>${t('address')}</span><b>${esc(st.address)}</b></div>` : ''}
        ${st.hours ? `<div class="kv"><span>${t('hours')}</span><b>${esc(st.hours)}</b></div>` : ''}
        ${st.phone ? `<div class="kv"><span>${t('phone')}</span><b><a href="tel:${esc(tel)}">${esc(st.phone)}</a></b></div>` : ''}
        ${st.telegram ? `<div class="kv"><span>Telegram</span><b><a href="https://t.me/${esc(st.telegram)}" target="_blank" rel="noopener">@${esc(st.telegram)}</a></b></div>` : ''}
        <div class="row gap wrapr">${st.map_url ? `<a class="btn ghost sm" href="${esc(st.map_url)}" target="_blank" rel="noopener">${UI.globe}${t('onMap')}</a>` : ''}
          <a class="btn ghost sm" href="#/chat">${UI.chat}${t('askSeller')}</a></div></div>
    </div>
    <div class="acard"><h3>${t('delivery')}</h3><p>${t('deliveryInfo')}</p>
      ${zones.length ? `<table class="specs">${zones.map(z => `<tr><td>${esc(z.region)}</td><td>${z.courier_fee !== '' && z.courier_fee != null ? `${t('courier')}: ${+z.courier_fee ? money(z.courier_fee) : t('free')}` : ''}${z.post_fee !== '' && z.post_fee != null ? ` · ${t('post')}: ${+z.post_fee ? money(z.post_fee) : t('free')}` : ''}${z.days ? ` · ${t('deliveryDays', z.days)}` : ''}</td></tr>`).join('')}</table>` : ''}
      ${st.free_delivery_from ? `<p class="muted small">${S.lang === 'ru' ? `Бесплатно от ${money(st.free_delivery_from)}` : `${money(st.free_delivery_from)} dan bepul`}</p>` : ''}</div>`;
}
async function compare(m) {
  const list = lsGet('compare', []).map(data.prod).filter(Boolean);
  if (!list.length) { m.innerHTML = `<h1 class="ph">${t('compare')}</h1>` + emptyState(UI.chart, t('compareEmpty'), t('compareHint'), `<a class="btn" href="#/c">${t('toCatalog')}</a>`); return; }
  const keys = []; list.forEach(p => (Array.isArray(p.specs) ? p.specs : []).forEach(s => { if (s.k && !keys.some(k => k.k === s.k)) keys.push(s); }));
  const val = (p, k) => { const s = (Array.isArray(p.specs) ? p.specs : []).find(x => x.k === k); return s ? esc(s.v) : '—'; };
  const same = k => new Set(list.map(p => val(p, k))).size === 1;
  m.innerHTML = `<h1 class="ph">${t('compare')} <span class="muted">${list.length}</span></h1>
    <div class="cmpwrap"><table class="cmp">
      <tr><th></th>${list.map(p => `<td class="cmphead"><button class="ib" data-act="cmprm" data-id="${p.id}" aria-label="${t('remove')}">${UI.close}</button><a href="#/p/${p.id}">${thumb(p)}<b>${esc(L(p, 'title'))}</b></a></td>`).join('')}</tr>
      <tr><th>${t('priceL')}</th>${list.map(p => `<td><b>${money(p.price)}</b>${pct(p) ? `<s class="muted small"> ${money(p.old_price)}</s>` : ''}</td>`).join('')}</tr>
      <tr><th>${t('stockL')}</th>${list.map(p => `<td><span class="stock ${stockOf(p).cls}">${stockOf(p).txt}</span></td>`).join('')}</tr>
      <tr><th>${t('brandL')}</th>${list.map(p => `<td>${esc(p.brand || '—')}</td>`).join('')}</tr>
      <tr><th>${t('ratingL')}</th>${list.map(p => `<td>${p.reviews_count ? `★ ${p.rating} (${p.reviews_count})` : '—'}</td>`).join('')}</tr>
      ${keys.map(s => `<tr class="${same(s.k) ? 'same' : ''}"><th>${esc(S.lang === 'ru' ? (s.kr || s.k) : s.k)}</th>${list.map(p => `<td>${val(p, s.k)}</td>`).join('')}</tr>`).join('')}
      <tr><th></th>${list.map(p => `<td>${canBuy(p) ? `<button class="btn sm full" data-act="add" data-id="${p.id}">${UI.cart}${t('add')}</button>` : ''}</td>`).join('')}</tr>
    </table></div>`;
}
function reviewSheet(pid) {
  const p = data.prod(pid); let rating = 5; const photos = [];
  openSheet(`<div class="shd"><h3>${t('writeReview')}</h3><button class="ib" data-act="sheet-close">${UI.close}</button></div>
    <div class="sbody"><div class="rvprod">${thumb(p)}<b>${esc(p ? L(p, 'title') : '')}</b></div>
      <p class="muted">${t('rate')}</p><div class="rstars" id="rstars">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-r="${i}">${UI.star}</button>`).join('')}</div>
      <textarea id="rtext" rows="4" placeholder="${S.lang === 'ru' ? 'Что понравилось, что нет?' : 'Nima yoqdi, nima yoqmadi?'}"></textarea>
      <div class="rph" id="rph"></div>
      <label class="btn ghost sm">${UI.image}${t('addPhotos')}<input type="file" accept="image/*" multiple hidden id="rfile"></label></div>
    <div class="sfoot"><button class="btn full" id="rsend">${t('send')}</button></div>`);
  const drawStars = () => $$('#rstars button').forEach(b => b.classList.toggle('on', +b.dataset.r <= rating));
  drawStars();
  $('#rstars').onclick = e => { const b = e.target.closest('[data-r]'); if (b) { rating = +b.dataset.r; drawStars(); } };
  $('#rfile').onchange = async e => {
    for (const f of [...e.target.files].slice(0, 5 - photos.length)) {
      try { photos.push(await uploadImage('uploads', `${S.user.id}/${uid()}.jpg`, f, 1000)); } catch (err) { toast(errText(err), 'bad'); }
    }
    $('#rph').innerHTML = photos.map(u => `<img src="${esc(u)}" alt="">`).join('');
  };
  $('#rsend').onclick = async () => {
    const b = $('#rsend'); b.disabled = true;
    const { error } = await sb.rpc('add_review', { p_product: pid, p_rating: rating, p_body: $('#rtext').value, p_photos: photos });
    b.disabled = false;
    if (error) { toast(errText(error), 'bad'); return; }
    closeSheet(); toast(t('reviewThanks'), 'ok'); await data.loadCatalog(); render();
  };
}

async function favs(m) {
  const list = [...S.favs].map(data.prod).filter(Boolean);
  m.innerHTML = `<h1 class="ph">${t('fav')}</h1>` + grid(list, emptyState(UI.heart, t('noFav'), t('noFavSub'), `<a class="btn" href="#/c">${t('toCatalog')}</a>`));
}

async function chat(m, r) {
  if (!S.user) { m.innerHTML = emptyState(UI.chat, t('chatTitle'), t('authOff')); return; }
  const attachP = r.q.get('product') ? data.prod(r.q.get('product')) : null;
  const attachO = r.q.get('order') ? +r.q.get('order') : null;
  m.innerHTML = `<div class="chatbox">
    <div class="chathd"><span class="lgm">S</span><div><b>${esc(S.settings.store_name || 'Sonifer')}</b><span class="muted small">${t('online')}</span></div></div>
    <div class="msgs" id="msgs"><div class="skel" style="height:60px"></div></div>
    ${attachP ? `<div class="attach" id="att">${thumb(attachP)}<div><span class="muted small">${t('aboutProduct')}</span><b>${esc(L(attachP, 'title'))}</b></div><button class="ib" data-act="unattach">${UI.close}</button></div>` : ''}
    ${attachO ? `<div class="attach" id="att"><div class="ico">${UI.box}</div><div><span class="muted small">${t('aboutOrder')}</span><b>#${attachO}</b></div><button class="ib" data-act="unattach">${UI.close}</button></div>` : ''}
    <form class="composer" id="cmp"><label class="ib">${UI.image}<input type="file" accept="image/*" hidden id="cimg"></label>
      <input id="ctext" placeholder="${t('typeMsg')}" autocomplete="off" enterkeyhint="send"><button class="ib send" type="submit">${UI.send}</button></form>
  </div>`;
  let att = { productId: attachP ? attachP.id : null, orderId: attachO };
  const box = $('#msgs');
  const { data: msgs } = await sb.from('messages').select('*').eq('customer_id', S.user.id).order('created_at').limit(300);
  let list = msgs || [];
  const draw = () => { box.innerHTML = list.length ? renderMsgs(list, false) : `<div class="chatempty">${UI.chat}<p>${t('chatEmpty')}</p></div>`; box.scrollTop = box.scrollHeight; };
  draw();
  const markRead = async () => {
    const ids = list.filter(x => x.from_seller && !x.read_at).map(x => x.id);
    if (ids.length) { await sb.from('messages').update({ read_at: new Date().toISOString() }).in('id', ids); list.forEach(x => { if (ids.includes(x.id)) x.read_at = new Date().toISOString(); }); data.loadUnread(); }
  };
  markRead();
  cleanup.push(data.onChange((k, msg) => {
    if (k !== 'message' || !msg || msg.customer_id !== S.user.id) return;
    const i = list.findIndex(x => x.id === msg.id); if (i >= 0) list[i] = msg; else list.push(msg);
    draw(); markRead();
  }));
  $('#cmp').addEventListener('submit', async e => {
    e.preventDefault(); const inp = $('#ctext'); const body = inp.value.trim(); if (!body) return;
    inp.value = '';
    try { const msg = await data.sendMessage({ body, ...att }); if (!list.some(x => x.id === msg.id)) list.push(msg); draw(); att = {}; const a = $('#att'); if (a) a.remove(); }
    catch (err) { toast(errText(err), 'bad'); inp.value = body; }
  });
  $('#cimg').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const url = await uploadImage('uploads', `${S.user.id}/${uid()}.jpg`, f, 1200); const msg = await data.sendMessage({ image: url, ...att }); if (!list.some(x => x.id === msg.id)) list.push(msg); draw(); }
    catch (err) { toast(errText(err), 'bad'); }
  };
  m.addEventListener('click', e => { if (e.target.closest('[data-act=unattach]')) { att = {}; $('#att').remove(); } });
}
export function renderMsgs(list, asSeller) {
  let last = '';
  return list.map(x => {
    const mine = asSeller ? x.from_seller : !x.from_seller;
    const day = new Date(x.created_at).toDateString(); const sep = day !== last ? `<div class="daysep">${dateFmt(x.created_at, false)}</div>` : ''; last = day;
    const p = x.product_id ? data.prod(x.product_id) : null;
    return sep + `<div class="msg ${mine ? 'me' : ''}">
      ${p ? `<a class="mprod" href="#/p/${p.id}">${thumb(p)}<span>${esc(L(p, 'title'))}<b>${money(p.price)}</b></span></a>` : ''}
      ${x.order_id ? `<a class="mprod" href="${asSeller ? '#/admin/order/' : '#/order/'}${x.order_id}"><span>${t('order')} #${x.order_id}</span></a>` : ''}
      ${x.image ? `<img src="${esc(x.image)}" alt="" class="mimg" data-lb="${esc(x.image)}">` : ''}
      ${x.body ? `<p>${esc(x.body)}</p>` : ''}<span class="mt">${timeFmt(x.created_at)}${mine ? (x.read_at ? ' ✓✓' : ' ✓') : ''}</span></div>`;
  }).join('');
}

async function notifs(m) {
  m.innerHTML = `<div class="ohd big"><h1 class="ph">${t('notifs')}</h1>${S.notifs.some(n => !n.read) ? `<button class="lnk" data-act="readall">${t('markRead')}</button>` : ''}</div>
    ${S.notifs.length ? `<div class="nlist">${S.notifs.map(n => `<a class="notif ${n.read ? '' : 'unread'}" href="${esc(n.link || '#/')}">
      <i>${n.kind === 'order' ? UI.box : n.kind === 'chat' ? UI.chat : UI.bell}</i><div><b>${esc(S.lang === 'ru' ? (n.title_ru || n.title_uz) : n.title_uz)}</b>
      ${n.body_uz ? `<p>${esc(S.lang === 'ru' ? (n.body_ru || n.body_uz) : n.body_uz)}</p>` : ''}<span class="muted small">${ago(n.created_at)}</span></div></a>`).join('')}</div>`
      : emptyState(UI.bell, t('noNotifs'))}`;
  m.addEventListener('click', e => { if (e.target.closest('[data-act=readall]')) data.markNotifsRead().then(render); });
  setTimeout(() => data.markNotifsRead(), 1500);
}

let deferredInstall = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
async function profile(m) {
  const pr = S.profile || {};
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  m.innerHTML = `<div class="prof">
    <div class="phero"><div class="ava">${esc((pr.name || '?').slice(0, 1).toUpperCase())}</div><div><h1>${pr.name ? esc(pr.name) : t('hello') + '!'}</h1><span class="muted">${esc(pr.phone || '')}</span></div></div>
    ${data.isTgUser() ? `<div class="tgcard ok">${UI.tg}<div><b>${t('tgLinked')}${S.profile.tg_username ? ' · @' + esc(S.profile.tg_username) : ''}</b><span>${t('tgLinkedSub')}</span></div></div>`
      : (S.isSeller ? '' : `<div class="tgcard">${UI.tg}<div><b>${t('tgLogin')}</b><span>${t('tgWhy')}</span></div><button class="btn sm" data-act="tglogin">${t('login')}</button></div>`)}
    <div class="menu">
      <a href="#/orders">${UI.box}<span>${t('orders')}</span>›</a>
      <a href="#/fav">${UI.heart}<span>${t('fav')}</span><b>${S.favs.size || ''}</b>›</a>
      <a href="#/chat">${UI.chat}<span>${t('chat')}</span><b>${S.unreadChat || ''}</b>›</a>
      <a href="#/notifs">${UI.bell}<span>${t('notifs')}</span>›</a>
      <a href="#/compare">${UI.chart}<span>${t('compare')}</span><b>${lsGet('compare', []).length || ''}</b>›</a>
      <a href="#/about">${UI.store}<span>${t('about')}</span>›</a>
    </div>
    ${S.user ? `<details class="fs"><summary>${t('myData')}</summary><form id="pf">
      <label class="fld"><span>${t('name')}</span><input name="name" value="${esc(pr.name || '')}"></label>
      <label class="fld"><span>${t('phone')}</span><input name="phone" type="tel" value="${esc(pr.phone || '')}"></label>
      <label class="fld"><span>${t('region')}</span><select name="region">${REGIONS.map(r => `<option ${pr.region === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
      <label class="fld"><span>${t('address')}</span><textarea name="address" rows="2">${esc(pr.address || '')}</textarea></label>
      <button class="btn">${t('save')}</button></form></details>` : ''}
    <div class="setrow"><span>${UI.globe}${t('lang')}</span><div class="seg"><button data-lang="uz" class="${S.lang === 'uz' ? 'on' : ''}">O'zbekcha</button><button data-lang="ru" class="${S.lang === 'ru' ? 'on' : ''}">Русский</button></div></div>
    <div class="setrow"><span>${UI.moon}${t('theme')}</span><div class="seg">${['light', 'dark', 'auto'].map(x => `<button data-set-theme="${x}" class="${S.theme === x ? 'on' : ''}">${t(x)}</button>`).join('')}</div></div>
    ${!standalone && !TG ? `<button class="btn ghost full" data-act="install">${UI.install}${t('install')}</button>` : ''}
    <div class="menu small" ${!S.isSeller && (data.isGuest() || TG) ? 'hidden' : ''}>
      ${S.isSeller ? `<a href="#/admin">${UI.store}<span>${t('sellerPanel')}</span>›</a>` : ''}
      ${!data.isGuest() && !TG ? `<a href="#" data-act="logout">${UI.back}<span>${t('logout')}</span></a>` : ''}
    </div></div>`;
  m.addEventListener('click', async e => {
    const l = e.target.closest('button[data-lang]'); if (l) setLang(l.dataset.lang);
    const th = e.target.closest('[data-set-theme]'); if (th) { S.theme = th.dataset.setTheme; lsSet('theme', S.theme); applyTheme(); render(); }
    if (e.target.closest('[data-act=install]')) {
      if (deferredInstall) { deferredInstall.prompt(); deferredInstall = null; }
      else alert(S.lang === 'ru' ? 'iPhone: «Поделиться» → «На экран Домой». Android: меню браузера → «Установить приложение».' : 'iPhone: «Ulashish» → «Bosh ekranga». Android: brauzer menyusi → «Ilovani o\'rnatish».');
    }
    if (e.target.closest('[data-act=logout]')) { e.preventDefault(); await data.logout(); go('#/'); }
  });
  const pf = $('#pf');
  if (pf) pf.addEventListener('submit', async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(pf));
    const { error } = await sb.from('profiles').upsert({ id: S.user.id, ...v });
    if (error) toast(errText(error), 'bad'); else { S.profile = { ...pr, ...v }; toast(t('saved'), 'ok'); }
  });
}
function setLang(l) {
  S.lang = l; lsSet('lang', l);
  if (S.user && !data.isGuest()) sb.from('profiles').update({ lang: l }).eq('id', S.user.id).then(() => {}); applyTheme(); shell(); render();
}

async function login(m) {
  if (S.isSeller) { go('#/admin'); return; }
  if (TG) { // inside the Telegram app: staff are recognised by their Telegram account, no password
    m.innerHTML = `<div class="loginf"><div class="lgm big">S</div><h1>${t('sellerLogin')}</h1>
      <p class="chstat warn">${S.lang === 'ru' ? 'Этот Telegram-аккаунт ещё не в команде магазина. Попросите владельца прислать ссылку-приглашение (Сотрудники → Добавить сотрудника), откройте её и нажмите «Старт».' : 'Bu Telegram akkaunt hali do\'kon jamoasida yo\'q. Do\'kon egasidan taklif havolasini so\'rang (Xodimlar → Xodim qo\'shish), uni oching va «Start» ni bosing.'}</p>
      <a class="btn lg full" href="#/">${UI.store}${S.lang === 'ru' ? 'Открыть магазин' : 'Do\'konni ochish'}</a></div>`;
    return;
  }
  m.innerHTML = `<form class="loginf" id="lf"><div class="lgm big">S</div><h1>${t('sellerLogin')}</h1>
    <label class="fld"><span>${t('email')}</span><input name="email" type="email" autocomplete="username" required></label>
    <label class="fld"><span>${t('password')}</span><input name="password" type="password" autocomplete="current-password" required></label>
    <p class="pmsg bad" id="lerr"></p><button class="btn lg full">${t('login')}</button>
    <div class="orline"><span>${S.lang === 'ru' ? 'или' : 'yoki'}</span></div>
    <button type="button" class="btn lg full ghost" data-act="tglogin">${UI.tg}${t('tgLogin')}</button>
    <p class="muted small">${S.lang === 'ru' ? 'Для сотрудников, подключённых через Telegram — без пароля.' : 'Telegram orqali ulangan xodimlar uchun — parolsiz.'}</p></form>`;
  $('#lf').addEventListener('submit', async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
    const b = $('button', e.target); b.disabled = true;
    try { await data.sellerLogin(v.email.trim(), v.password); await waitFor(() => S.isSeller, 4000); go(S.isSeller ? '#/admin' : '#/'); }
    catch { $('#lerr').textContent = t('loginErr'); }
    finally { b.disabled = false; }
  });
}
function waitFor(fn, ms) { return new Promise(res => { const t0 = Date.now(); const i = setInterval(() => { if (fn() || Date.now() - t0 > ms) { clearInterval(i); res(); } }, 100); }); }

/* ================= Telegram login (browser) ================= */
async function openTgLogin() {
  openSheet(`<div class="shd"><h3>${t('tgLogin')}</h3><button class="ib" data-act="sheet-close">${UI.close}</button></div>
    <div class="sbody tglog"><div class="tgbig">${UI.tg}</div><p id="tgmsg" class="pre">${t('tgPreparing')}</p>
    <a class="btn lg full" id="tgopen" target="_blank" rel="noopener" hidden>${UI.tg}${t('tgOpen')}</a>
    <p class="muted small" id="tgwait" hidden>${t('tgWaiting')}</p><p class="muted small">${t('tgHint')}</p></div>`);
  let stop = null;
  const sheet = $('#sheet');
  const obs = new MutationObserver(() => { if (sheet.hidden) { if (stop) stop(); obs.disconnect(); } });
  obs.observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
  try {
    const r = await data.tgLoginStart();
    const a = $('#tgopen'); if (!a) return;
    a.href = r.url; a.hidden = false; $('#tgmsg').textContent = t('tgStep');
    if (!matchMedia('(pointer: coarse)').matches) { // on a computer: also offer a QR for the phone
      const q = document.createElement('div'); q.className = 'qrwrap';
      q.innerHTML = `<div class="qr">${await qrSvg(r.url)}</div><span class="muted small">${S.lang === 'ru' ? 'Или отсканируйте телефоном' : 'Yoki telefon bilan skanerlang'}</span>`;
      a.after(q);
    }
    a.addEventListener('click', () => { const w = $('#tgwait'); if (w) w.hidden = false; });
    stop = data.tgLoginPoll(r.code, () => { closeSheet(); toast(t('tgDone'), 'ok'); if (route.name === 'login' && S.isSeller) go('#/admin'); else render(); },
      () => { const el = $('#tgmsg'); if (el) el.textContent = t('tgExpired'); const o = $('#tgopen'); if (o) o.hidden = true; });
  } catch (e) { const el = $('#tgmsg'); if (el) el.textContent = errText(e); }
}

/* ================= sheet / lightbox / confetti ================= */
export function openSheet(html) { const s = $('#sheet'); const card = $('.sheet-card', s); card.onclick = null; card.innerHTML = html; s.hidden = false; requestAnimationFrame(() => s.classList.add('open')); document.body.style.overflow = 'hidden'; }
export function closeSheet() { const s = $('#sheet'); if (!s || s.hidden) return; s.classList.remove('open'); document.body.style.overflow = ''; setTimeout(() => s.hidden = true, 200); }
export function lightbox(urls, i = 0) {
  const lb = $('#lb');
  const draw = () => { lb.innerHTML = `<button class="ib lbx" data-act="lbclose">${UI.close}</button>${urls.length > 1 ? `<button class="ib lbp" data-act="lbprev">${UI.back}</button><button class="ib lbn" data-act="lbnext">${UI.back}</button>` : ''}<img src="${esc(urls[i])}" alt=""><span class="lbc">${i + 1} / ${urls.length}</span>`; };
  draw(); lb.hidden = false;
  lb.onclick = e => {
    if (e.target.closest('[data-act=lbprev]')) { i = (i - 1 + urls.length) % urls.length; draw(); }
    else if (e.target.closest('[data-act=lbnext]')) { i = (i + 1) % urls.length; draw(); }
    else if (e.target.tagName !== 'IMG') lb.hidden = true;
  };
}
function confetti() {
  const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
  const x = c.getContext('2d'); c.width = innerWidth; c.height = innerHeight;
  const cols = ['#7000ff', '#ffb800', '#16a34a', '#f43f5e', '#0ea5e9'];
  const ps = Array.from({ length: 120 }, () => ({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * .5, r: 4 + Math.random() * 5, c: cols[Math.random() * 5 | 0], vy: 2 + Math.random() * 3, vx: -1 + Math.random() * 2, a: Math.random() * 6 }));
  let f = 0; const step = () => { x.clearRect(0, 0, c.width, c.height); ps.forEach(p => { p.y += p.vy; p.x += p.vx; p.a += .1; x.fillStyle = p.c; x.save(); x.translate(p.x, p.y); x.rotate(p.a); x.fillRect(-p.r / 2, -p.r / 2, p.r, p.r * .6); x.restore(); }); if (++f < 180) requestAnimationFrame(step); else c.remove(); };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) step(); else c.remove();
}

/* ================= global actions ================= */
document.addEventListener('click', async e => {
  const a = e.target.closest('[data-act]'); if (!a) return;
  const id = a.dataset.id, act = a.dataset.act;
  if (act === 'sheet-close') { closeSheet(); return; }
  if (act === 'lang') { setLang(S.lang === 'uz' ? 'ru' : 'uz'); return; }
  if (act === 'tglogin') { openTgLogin(); return; }
  if (act === 'fav') { e.preventDefault(); const on = data.toggleFav(id); if (on) toast(S.lang === 'ru' ? 'Добавлено в избранное' : 'Saralanganlarga qo\'shildi', 'ok'); a.classList.toggle('on', on); if (a.classList.contains('favb')) a.innerHTML = on ? UI.heartFill : UI.heart; else a.innerHTML = (on ? UI.heartFill : UI.heart) + t('fav'); updateBadges(); return; }
  if (act === 'add') { data.addToCart(id); pulseCart(); if (TG) try { TG.HapticFeedback.impactOccurred('light'); } catch {} afterCartChange(); return; }
  if (act === 'inc') { data.addToCart(id); afterCartChange(); return; }
  if (act === 'dec') { data.setQty(id, (S.cart[id] || 0) - 1); afterCartChange(); return; }
  if (act === 'rm') { data.setQty(id, 0); afterCartChange(); return; }
  if (act === 'buynow') { if (!S.cart[id]) data.addToCart(id); if (data.canAct()) go('#/checkout'); return; }
  if (act === 'alert') { await data.toggleAlert(id); refreshCards(); return; }
  if (act === 'ask') { go('#/chat?product=' + id); return; }
  if (act === 'cmp') {
    let c = lsGet('compare', []); const n = +id;
    if (c.includes(n)) c = c.filter(x => x !== n);
    else { if (c.length >= 4) { toast(t('compareMax'), 'warn'); return; } c.push(n); toast(t('compareAdded'), 'ok'); }
    lsSet('compare', c); data.emit('compare'); return;
  }
  if (act === 'cmprm') { lsSet('compare', lsGet('compare', []).filter(x => x !== +id)); render(); return; }
  if (act === 'share') {
    const p = data.prod(id); const url = location.origin + location.pathname + '#/p/' + id;
    const text = L(p, 'title') + ' — ' + money(p.price);
    if (TG) { try { TG.openTelegramLink('https://t.me/share/url?url=' + encodeURIComponent(url) + '&text=' + encodeURIComponent(text)); return; } catch {} }
    if (navigator.share) { try { await navigator.share({ title: text, url }); } catch {} }
    else { try { await navigator.clipboard.writeText(url); toast(t('copied'), 'ok'); } catch { prompt('', url); } }
    return;
  }
});
document.addEventListener('click', e => { const im = e.target.closest('[data-lb]'); if (im) lightbox([im.dataset.lb], 0); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); const lb = $('#lb'); if (lb) lb.hidden = true; } });
function afterCartChange() { updateBadges(); if (route.name !== 'cart') refreshCards(); }
function pulseCart() { $$('.nav [data-r=cart], #bCart2').forEach(x => { x.classList.remove('pulse'); void x.offsetWidth; x.classList.add('pulse'); }); }

/* ================= boot ================= */
async function boot() {
  applyTheme();
  const cached = data.loadCachedCatalog();
  shell();
  if (cached) render(); else $('#main').innerHTML = `<div class="grid">${'<div class="skel card"></div>'.repeat(8)}</div>`;
  try { await data.loadCatalog(); }
  catch (e) { if (!cached) { $('#main').innerHTML = emptyState(UI.globe, t('offline'), '', `<button class="btn" onclick="location.reload()">↻</button>`); return; } toast(t('offline'), 'warn'); }
  fillChrome();
  await data.initAuth().catch(e => console.warn(e));
  data.clampCart();
  render();
  data.subscribeCatalog();
  data.onChange(k => {
    if (['cart', 'fav', 'notif', 'unread', 'message'].includes(k)) updateBadges();
    if (k === 'auth' && !['login', 'admin'].includes(route.name)) { shell(); render(); }
    if (k === 'products' && ['home', 'c', 'search', 'fav'].includes(route.name)) refreshCards();
  });
  if (TG) TG.BackButton.onClick(() => history.length > 1 ? history.back() : go('#/'));
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.addEventListener('online', () => data.loadCatalog().then(() => render()));
}
export { render, updateBadges };
boot();
