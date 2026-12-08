import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = 'https://iihdcvoaiwewuddpxxim.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_LqDhYcizD0E2nRm3jz2MiA_RRaAoRRj';
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sonifer-auth' },
  realtime: { params: { eventsPerSecond: 5 } },
});

/* ---------------- state ---------------- */
export const S = {
  user: null, isSeller: false, authError: null,
  lang: lsGet('lang', 'uz'), theme: lsGet('theme', 'auto'),
  settings: {}, cats: [], products: [], banners: [],
  cart: lsGet('cart', {}),            // {productId: qty}
  favs: new Set(lsGet('favs', [])),
  alerts: new Set(),
  recent: lsGet('recent', []),
  notifs: [], unreadChat: 0, profile: null,
  promo: null,
};

export function lsGet(k, d) { try { const v = localStorage.getItem('sf_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }
export function lsSet(k, v) { try { localStorage.setItem('sf_' + k, JSON.stringify(v)); } catch {} }

/* ---------------- i18n ---------------- */
const D = {
  uz: {
    preorder: 'Buyurtma asosida', preorderDays: d => `${d} kunda keladi`, preorderBtn: 'Oldindan buyurtma', preorderPart: n => `${n} tasi oldindan buyurtma`,
    wholesale: (n, pr) => `${n} tadan olsangiz: ${pr} / dona`, wholesaleOn: 'Ulgurji narx', compare: 'Solishtirish', compareAdded: 'Solishtirishga qo\'shildi',
    compareMax: 'Ko\'pi bilan 4 ta mahsulotni solishtirish mumkin', compareEmpty: 'Solishtirish uchun mahsulot qo\'shing', compareHint: 'Mahsulot sahifasida «Solishtirish»ni bosing',
    about: 'Do\'kon haqida', hours: 'Ish vaqti', policy: 'Qaytarish va kafolat', onMap: 'Xaritada ochish', contacts: 'Aloqa',
    recentSearches: 'Oxirgi qidiruvlar', clear: 'Tozalash', deliveryDays: d => `Yetkazish muddati: ${d} kun`, variants: 'Variantlar', priceL: 'Narx', stockL: 'Zaxira', brandL: 'Brend', ratingL: 'Reyting',
    tracking: 'Trek raqami',
    search: 'Mahsulot qidirish', home: 'Bosh sahifa', catalog: 'Katalog', cart: 'Savat', fav: 'Saralangan',
    orders: 'Buyurtmalar', chat: 'Chat', profile: 'Profil', all: 'Hammasi', cats: 'Kategoriyalar',
    deals: 'Kun takliflari', popular: 'Ommabop', newest: 'Yangi kelganlar', discounts: 'Chegirmalar',
    recent: 'Yaqinda ko\'rilgan', allProducts: 'Barcha mahsulotlar', showMore: 'Yana ko\'rsatish',
    inStock: n => `Zaxirada mavjud: ${n} ta`, few: n => `Faqat ${n} ta qoldi`, out: 'Zaxirada yo\'q',
    add: 'Savatga', added: 'Savatda', buyNow: 'Hozir sotib olish', notifyMe: 'Kelganda xabar bering',
    notifyOn: 'Kelganda xabar beramiz', notifyShort: 'Xabar berish', notifyShortOn: 'Kutilmoqda', sum: 'so\'m', sold: n => `${n} ta sotilgan`, reviewsN: n => `${n} ta sharh`,
    endsIn: 'Tugashiga', days: 'kun', specs: 'Xususiyatlari', desc: 'Tavsif', reviews: 'Sharhlar',
    noReviews: 'Hali sharh yo\'q. Mahsulotni sotib olib, birinchi sharhni yozing.', similar: 'O\'xshash mahsulotlar',
    askSeller: 'Sotuvchiga yozish', share: 'Ulashish', copied: 'Havola nusxalandi', brand: 'Brend',
    delivery: 'Yetkazib berish', deliveryInfo: 'Butun O\'zbekiston bo\'ylab. Toshkent bo\'ylab 1–2 kun, viloyatlarga 2–5 kun.',
    emptyCart: 'Savat bo\'sh', emptyCartSub: 'Katalogdan mahsulot tanlang', toCatalog: 'Katalogga o\'tish',
    subtotal: 'Mahsulotlar', discount: 'Chegirma', deliveryFee: 'Yetkazish', free: 'Bepul', total: 'Jami',
    promo: 'Promokod', apply: 'Qo\'llash', promoOk: p => `Promokod qo'llandi: −${p}%`, promoBad: 'Promokod noto\'g\'ri yoki muddati o\'tgan',
    promoMin: m => `Promokod ${m} dan ortiq buyurtmaga`, checkout: 'Rasmiylashtirish',
    freeLeft: m => `Bepul yetkazish uchun yana ${m}`, freeOk: 'Yetkazib berish bepul!',
    maxStock: n => `Omborda faqat ${n} ta bor`, remove: 'O\'chirish',
    name: 'Ism familiya', phone: 'Telefon', region: 'Viloyat', address: 'Manzil (ko\'cha, uy, mo\'ljal)',
    pickup: 'Ombordan olib ketish', courier: 'Kuryer (Toshkent)', post: 'Pochta / BTS (viloyatlar)',
    payment: 'To\'lov', cash: 'Naqd, qabul qilganda', card: 'Karta, qabul qilganda', transfer: 'Karta orqali o\'tkazma',
    note: 'Izoh (ixtiyoriy)', placeOrder: 'Buyurtma berish', yourData: 'Ma\'lumotlaringiz', deliveryMethod: 'Yetkazish usuli',
    orderPlaced: 'Buyurtma qabul qilindi!', orderPlacedSub: n => `Buyurtma raqami #${n}. Sotuvchi tez orada tasdiqlaydi — holatini «Buyurtmalar»da kuzating.`,
    toOrders: 'Buyurtmalarim', continueShop: 'Xaridni davom ettirish', noOrders: 'Hali buyurtma yo\'q',
    st_new: 'Yangi', st_confirmed: 'Tasdiqlandi', st_packed: 'Qadoqlandi', st_shipped: 'Yo\'lda', st_delivered: 'Yetkazildi', st_cancelled: 'Bekor qilindi',
    cancelOrder: 'Buyurtmani bekor qilish', cancelConfirm: 'Buyurtmani bekor qilasizmi?', order: 'Buyurtma',
    writeReview: 'Sharh yozish', yourReview: 'Sharhingiz', rate: 'Baho bering', send: 'Yuborish', reviewThanks: 'Rahmat! Sharhingiz qo\'shildi',
    addPhotos: 'Rasm qo\'shish', chatTitle: 'Sotuvchi bilan chat', chatEmpty: 'Savolingizni yozing — sotuvchi shu yerda javob beradi.',
    typeMsg: 'Xabar yozing…', aboutProduct: 'Mahsulot haqida', aboutOrder: 'Buyurtma haqida', online: 'Odatda bir necha daqiqada javob beradi',
    notifs: 'Bildirishnomalar', noNotifs: 'Bildirishnoma yo\'q', markRead: 'Hammasini o\'qildi deb belgilash',
    noFav: 'Saralanganlar bo\'sh', noFavSub: 'Mahsulotdagi ♡ belgisini bosing',
    lang: 'Til', theme: 'Mavzu', light: 'Yorug\'', dark: 'Qorong\'i', auto: 'Avto', install: 'Ilova sifatida o\'rnatish',
    installed: 'Ilova o\'rnatilgan', sellerLogin: 'Sotuvchi kirishi', sellerPanel: 'Sotuvchi paneli', logout: 'Chiqish',
    email: 'Email', password: 'Parol', login: 'Kirish', loginErr: 'Email yoki parol noto\'g\'ri',
    filters: 'Filtrlar', sort: 'Saralash', s_pop: 'Ommabop', s_cheap: 'Arzonroq', s_exp: 'Qimmatroq', s_new: 'Yangi', s_rating: 'Reyting', s_disc: 'Chegirma',
    priceFrom: 'Narx dan', priceTo: 'gacha', onlyStock: 'Faqat mavjudlari', onlyDisc: 'Faqat chegirmadagilar', reset: 'Tozalash', showN: n => `${n} ta mahsulotni ko'rsatish`,
    found: n => `${n} ta mahsulot topildi`, nothing: 'Hech narsa topilmadi', nothingSub: 'Boshqa so\'z bilan qidirib ko\'ring',
    authOff: 'Hozircha buyurtma berish yoqilmagan. Tez orada ishga tushadi.', needAuth: 'Davom etish uchun kirish kerak',
    err: 'Xatolik yuz berdi. Qayta urinib ko\'ring.', outOfStockErr: 'Ba\'zi mahsulotlar tugab qoldi — savat yangilandi',
    saved: 'Saqlandi', back: 'Orqaga', close: 'Yopish', qty: 'Soni', pcs: 'ta', offline: 'Internet yo\'q — saqlangan sahifa ko\'rsatilmoqda',
    myData: 'Mening ma\'lumotlarim', save: 'Saqlash', since: 'Mijoz', hello: 'Salom',
    tgLogin: 'Telegram orqali kirish', tgPreparing: 'Tayyorlanmoqda…', tgOpen: 'Telegramni ochish',
    tgStep: '1) «Telegramni ochish»ni bosing\n2) Botda «Start», keyin «Ha, kiraman»ni bosing\n3) Shu sahifaga qayting — avtomatik kirasiz',
    tgHint: 'Parol ham, SMS ham kerak emas.', tgDone: 'Telegram orqali kirdingiz ✓', tgExpired: 'Vaqt tugadi. Qaytadan urinib ko\'ring.',
    tgLinked: 'Telegram ulangan', tgLinkedSub: 'Buyurtma holati va sotuvchi javoblari Telegramga keladi',
    tgWhy: 'Buyurtmalar va chat istalgan telefonda saqlanadi, holati Telegramga keladi', tgCheckout: 'Buyurtma holatini Telegramda oling', tgWaiting: 'Telegramda tasdiqlashingizni kutyapmiz…',
  },
  ru: {
    preorder: 'Под заказ', preorderDays: d => `привезём за ${d} дн.`, preorderBtn: 'Предзаказ', preorderPart: n => `${n} шт под заказ`,
    wholesale: (n, pr) => `От ${n} шт: ${pr} / шт`, wholesaleOn: 'Оптовая цена', compare: 'Сравнить', compareAdded: 'Добавлено к сравнению',
    compareMax: 'Можно сравнить не больше 4 товаров', compareEmpty: 'Добавьте товары для сравнения', compareHint: 'Нажмите «Сравнить» на странице товара',
    about: 'О магазине', hours: 'Часы работы', policy: 'Возврат и гарантия', onMap: 'Открыть на карте', contacts: 'Контакты',
    recentSearches: 'Недавние поиски', clear: 'Очистить', deliveryDays: d => `Срок доставки: ${d} дн.`, variants: 'Варианты', priceL: 'Цена', stockL: 'Наличие', brandL: 'Бренд', ratingL: 'Рейтинг',
    tracking: 'Трек-номер',
    search: 'Искать товары', home: 'Главная', catalog: 'Каталог', cart: 'Корзина', fav: 'Избранное',
    orders: 'Заказы', chat: 'Чат', profile: 'Профиль', all: 'Все', cats: 'Категории',
    deals: 'Товары дня', popular: 'Популярное', newest: 'Новинки', discounts: 'Скидки',
    recent: 'Вы смотрели', allProducts: 'Все товары', showMore: 'Показать ещё',
    inStock: n => `В наличии: ${n} шт`, few: n => `Осталось всего ${n} шт`, out: 'Нет в наличии',
    add: 'В корзину', added: 'В корзине', buyNow: 'Купить сейчас', notifyMe: 'Сообщить о поступлении',
    notifyOn: 'Сообщим о поступлении', notifyShort: 'Сообщить', notifyShortOn: 'Ждём', sum: 'сум', sold: n => `Продано ${n} шт`, reviewsN: n => `${n} отзывов`,
    endsIn: 'До конца', days: 'дн', specs: 'Характеристики', desc: 'Описание', reviews: 'Отзывы',
    noReviews: 'Отзывов пока нет. Купите товар и оставьте первый отзыв.', similar: 'Похожие товары',
    askSeller: 'Написать продавцу', share: 'Поделиться', copied: 'Ссылка скопирована', brand: 'Бренд',
    delivery: 'Доставка', deliveryInfo: 'По всему Узбекистану. По Ташкенту 1–2 дня, в регионы 2–5 дней.',
    emptyCart: 'Корзина пуста', emptyCartSub: 'Выберите товары в каталоге', toCatalog: 'В каталог',
    subtotal: 'Товары', discount: 'Скидка', deliveryFee: 'Доставка', free: 'Бесплатно', total: 'Итого',
    promo: 'Промокод', apply: 'Применить', promoOk: p => `Промокод применён: −${p}%`, promoBad: 'Промокод неверный или истёк',
    promoMin: m => `Промокод действует от ${m}`, checkout: 'Оформить',
    freeLeft: m => `До бесплатной доставки ещё ${m}`, freeOk: 'Доставка бесплатная!',
    maxStock: n => `На складе только ${n} шт`, remove: 'Удалить',
    name: 'Имя и фамилия', phone: 'Телефон', region: 'Регион', address: 'Адрес (улица, дом, ориентир)',
    pickup: 'Самовывоз со склада', courier: 'Курьер (Ташкент)', post: 'Почта / BTS (регионы)',
    payment: 'Оплата', cash: 'Наличными при получении', card: 'Картой при получении', transfer: 'Перевод на карту',
    note: 'Комментарий (необязательно)', placeOrder: 'Оформить заказ', yourData: 'Ваши данные', deliveryMethod: 'Способ доставки',
    orderPlaced: 'Заказ принят!', orderPlacedSub: n => `Номер заказа #${n}. Продавец скоро подтвердит — следите за статусом в «Заказах».`,
    toOrders: 'Мои заказы', continueShop: 'Продолжить покупки', noOrders: 'Заказов пока нет',
    st_new: 'Новый', st_confirmed: 'Подтверждён', st_packed: 'Упакован', st_shipped: 'В пути', st_delivered: 'Доставлен', st_cancelled: 'Отменён',
    cancelOrder: 'Отменить заказ', cancelConfirm: 'Отменить заказ?', order: 'Заказ',
    writeReview: 'Написать отзыв', yourReview: 'Ваш отзыв', rate: 'Оцените', send: 'Отправить', reviewThanks: 'Спасибо! Отзыв добавлен',
    addPhotos: 'Добавить фото', chatTitle: 'Чат с продавцом', chatEmpty: 'Напишите вопрос — продавец ответит здесь.',
    typeMsg: 'Напишите сообщение…', aboutProduct: 'О товаре', aboutOrder: 'О заказе', online: 'Обычно отвечает в течение нескольких минут',
    notifs: 'Уведомления', noNotifs: 'Уведомлений нет', markRead: 'Отметить все прочитанными',
    noFav: 'В избранном пусто', noFavSub: 'Нажмите ♡ на товаре',
    lang: 'Язык', theme: 'Тема', light: 'Светлая', dark: 'Тёмная', auto: 'Авто', install: 'Установить как приложение',
    installed: 'Приложение установлено', sellerLogin: 'Вход для продавца', sellerPanel: 'Панель продавца', logout: 'Выйти',
    email: 'Email', password: 'Пароль', login: 'Войти', loginErr: 'Неверный email или пароль',
    filters: 'Фильтры', sort: 'Сортировка', s_pop: 'Популярные', s_cheap: 'Дешевле', s_exp: 'Дороже', s_new: 'Новые', s_rating: 'Рейтинг', s_disc: 'Скидка',
    priceFrom: 'Цена от', priceTo: 'до', onlyStock: 'Только в наличии', onlyDisc: 'Только со скидкой', reset: 'Сбросить', showN: n => `Показать ${n} товаров`,
    found: n => `Найдено товаров: ${n}`, nothing: 'Ничего не найдено', nothingSub: 'Попробуйте другой запрос',
    authOff: 'Оформление заказов пока не включено. Скоро заработает.', needAuth: 'Нужно войти, чтобы продолжить',
    err: 'Произошла ошибка. Попробуйте ещё раз.', outOfStockErr: 'Некоторые товары закончились — корзина обновлена',
    saved: 'Сохранено', back: 'Назад', close: 'Закрыть', qty: 'Кол-во', pcs: 'шт', offline: 'Нет интернета — показана сохранённая страница',
    myData: 'Мои данные', save: 'Сохранить', since: 'Клиент', hello: 'Здравствуйте',
    tgLogin: 'Войти через Telegram', tgPreparing: 'Подготовка…', tgOpen: 'Открыть Telegram',
    tgStep: '1) Нажмите «Открыть Telegram»\n2) В боте нажмите «Старт», затем «Да, войти»\n3) Вернитесь на эту страницу — вход произойдёт сам',
    tgHint: 'Ни пароль, ни SMS не нужны.', tgDone: 'Вы вошли через Telegram ✓', tgExpired: 'Время вышло. Попробуйте ещё раз.',
    tgLinked: 'Telegram подключён', tgLinkedSub: 'Статус заказа и ответы продавца приходят в Telegram',
    tgWhy: 'Заказы и чат сохраняются на любом телефоне, статус приходит в Telegram', tgCheckout: 'Получайте статус заказа в Telegram', tgWaiting: 'Ждём подтверждения в Telegram…',
  },
};
export function t(k, ...a) { const v = (D[S.lang] || D.uz)[k] ?? D.uz[k] ?? k; return typeof v === 'function' ? v(...a) : v; }
export function L(obj, base) { // localized field
  if (!obj) return '';
  return (S.lang === 'ru' && obj[base + '_ru']) ? obj[base + '_ru'] : (obj[base + '_uz'] ?? obj[base] ?? '');
}

export const REGIONS = ['Toshkent shahri','Toshkent viloyati','Andijon','Buxoro','Farg\'ona','Jizzax','Xorazm','Namangan','Navoiy','Qashqadaryo','Qoraqalpog\'iston','Samarqand','Sirdaryo','Surxondaryo'];
export const STATUSES = ['new','confirmed','packed','shipped','delivered'];

/* ---------------- utils ---------------- */
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function money(n) { return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ' + t('sum'); }
export function num(n) { return Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' '); }
export function pct(p) { return p.old_price && p.old_price > p.price ? Math.round((1 - p.price / p.old_price) * 100) : 0; }
const MON = { uz: ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'], ru: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'] };
export function dateFmt(d, withTime = true) {
  const x = new Date(d); const m = (MON[S.lang] || MON.uz)[x.getMonth()];
  const y = x.getFullYear() !== new Date().getFullYear() ? ' ' + x.getFullYear() : '';
  return `${x.getDate()} ${m}${y}` + (withTime ? ', ' + timeFmt(x) : '');
}
export function timeFmt(d) { const x = new Date(d); return String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); }
export function ago(d) {
  const s = (Date.now() - new Date(d)) / 1000;
  if (s < 60) return S.lang === 'ru' ? 'только что' : 'hozirgina';
  if (s < 3600) return Math.floor(s / 60) + (S.lang === 'ru' ? ' мин назад' : ' daq oldin');
  if (s < 86400) return Math.floor(s / 3600) + (S.lang === 'ru' ? ' ч назад' : ' soat oldin');
  return dateFmt(d, false);
}
export function stockInfo(n) {
  if (n <= 0) return { cls: 'out', txt: t('out') };
  if (n <= 3) return { cls: 'red', txt: t('few', n) };
  if (n <= 6) return { cls: 'yellow', txt: t('few', n) };
  return { cls: 'green', txt: t('inStock', n) };
}
/* product-aware helpers: pre-orders, wholesale price, delivery price by region */
export const canBuy = p => !!p && (p.stock > 0 || !!p.preorder);
export const maxQty = p => (p && p.preorder ? 99 : Math.max(0, (p && p.stock) || 0));
export function stockOf(p) {
  if (p.stock <= 0 && p.preorder) return { cls: 'pre', txt: t('preorder') + (p.preorder_days ? ' · ' + t('preorderDays', p.preorder_days) : '') };
  return stockInfo(p.stock);
}
export function unitPrice(p, qty) { return p.wholesale_price != null && p.wholesale_min && qty >= p.wholesale_min ? p.wholesale_price : p.price; }
export function zoneOf(region) { return (S.settings.zones || []).find(z => z.region === region) || null; }
export function deliveryFee(region, delivery, amount) {
  if (delivery === 'pickup') return 0;
  const s = S.settings || {};
  if (s.free_delivery_from > 0 && amount >= s.free_delivery_from) return 0;
  const z = zoneOf(region); const v = z ? z[delivery + '_fee'] : null;
  if (v !== undefined && v !== null && v !== '') return +v;
  return s.delivery_fee || 0;
}
export function stars(r, size = 14) {
  let h = '';
  for (let i = 1; i <= 5; i++) {
    const f = r >= i ? 1 : r >= i - 0.5 ? 0.5 : 0;
    h += `<svg width="${size}" height="${size}" viewBox="0 0 24 24" class="star"><defs><linearGradient id="g${i}${size}${f}"><stop offset="${f * 100}%" stop-color="#ffb800"/><stop offset="${f * 100}%" stop-color="var(--line)"/></linearGradient></defs><path fill="url(#g${i}${size}${f})" d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.1 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/></svg>`;
  }
  return `<span class="stars">${h}</span>`;
}
let toastT;
export function toast(msg, kind = '') {
  let el = $('#toast'); if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.className = 'show ' + kind; el.textContent = msg; clearTimeout(toastT); toastT = setTimeout(() => el.className = '', 2600);
}
export function debounce(fn, ms) { let tm; return (...a) => { clearTimeout(tm); tm = setTimeout(() => fn(...a), ms); }; }
export function photoUrl(p) { return p && p.photos && p.photos[0] ? p.photos[0] : null; }
export function thumb(p, cls = '') {
  const u = typeof p === 'string' ? p : photoUrl(p);
  if (u) return `<img class="${cls}" src="${esc(u)}" alt="" loading="lazy" decoding="async">`;
  return `<div class="ico ${cls}">${ICONS[(p && p.icon) || 'box'] || ICONS.box}</div>`;
}
export function errText(e) {
  const m = (e && (e.message || e.error_description)) || '';
  if (m.includes('OUT_OF_STOCK')) return t('outOfStockErr');
  if (m.includes('PROMO_INVALID')) return t('promoBad');
  if (m.includes('ADDRESS_REQUIRED')) return t('address');
  if (m.includes('NOT_A_BUYER')) return S.lang === 'ru' ? 'Отзыв можно оставить после доставки' : 'Sharhni yetkazilgandan keyin yozish mumkin';
  if (/fetch|network/i.test(m)) return S.lang === 'ru' ? 'Нет соединения с интернетом' : 'Internet aloqasi yo\'q';
  return t('err');
}

/* resize an image file to max side, return Blob (jpeg) */
export function resizeImage(file, max = 1200, q = 0.85) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => {
      let { width: w, height: h } = img; const k = Math.min(1, max / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url); c.toBlob(b => b ? res(b) : rej(new Error('resize')), 'image/jpeg', q);
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('image')); };
    img.src = url;
  });
}
export async function uploadImage(bucket, path, file, max = 1200) {
  const blob = await resizeImage(file, max);
  const { error } = await sb.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
  if (error) throw error;
  return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
export function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

export function beep() {
  try {
    const A = new (window.AudioContext || window.webkitAudioContext)(); const o = A.createOscillator(); const g = A.createGain();
    o.connect(g); g.connect(A.destination); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, A.currentTime);
    g.gain.exponentialRampToValueAtTime(0.2, A.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, A.currentTime + 0.35);
    o.start(); o.stop(A.currentTime + 0.4);
  } catch {}
}

/* ---------------- icons ---------------- */
const I = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
export const UI = {
  home: I('<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>'),
  grid: I('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  cart: I('<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6"/><circle cx="10" cy="20.5" r="1.2"/><circle cx="17" cy="20.5" r="1.2"/>'),
  heart: I('<path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 22l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>'),
  heartFill: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 22l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z"/></svg>',
  box: I('<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>'),
  chat: I('<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-5A8 8 0 1 1 21 12z"/>'),
  user: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/>'),
  search: I('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>'),
  bell: I('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10.3 21a2 2 0 0 0 3.4 0"/>'),
  back: I('<path d="M15 18l-6-6 6-6"/>'),
  close: I('<path d="M18 6 6 18M6 6l12 12"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  minus: I('<path d="M5 12h14"/>'),
  trash: I('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>'),
  share: I('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>'),
  filter: I('<path d="M4 6h16M7 12h10M10 18h4"/>'),
  truck: I('<path d="M1 4h14v12H1zM15 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>'),
  shield: I('<path d="M12 2 4 5v6c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/>'),
  send: I('<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>'),
  image: I('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>'),
  moon: I('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
  sun: I('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  check: I('<path d="M20 6 9 17l-5-5"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  phone: I('<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>'),
  tag: I('<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>'),
  chart: I('<path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/>'),
  settings: I('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  star: I('<path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18.1 5.5 22l1.7-7.4-5.7-5 7.5-.7z"/>'),
  upload: I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>'),
  download: I('<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'),
  edit: I('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  copy: I('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
  eye: I('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  print: I('<path d="M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>'),
  store: I('<path d="M3 9l1.5-5h15L21 9M3 9v11h18V9M3 9h18M9 20v-6h6v6"/>'),
  install: I('<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 8v6M9 11l3 3 3-3"/>'),
  globe: I('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  tg: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M9.8 15.3 9.6 19c.4 0 .6-.2.8-.4l1.9-1.8 4 2.9c.7.4 1.3.2 1.5-.7l2.7-12.6c.3-1.1-.4-1.6-1.1-1.3L3.5 10.9c-1.1.4-1 1-.2 1.3l4 1.2 9.3-5.8c.4-.3.8-.1.5.2z"/></svg>',
};
export const ICONS = {
  coffee: '<svg viewBox="0 0 100 100"><rect x="22" y="12" width="40" height="52" rx="8" fill="#2b2140"/><rect x="30" y="20" width="24" height="10" rx="3" fill="#a78bfa"/><path d="M52 56h32v18a8 8 0 0 1-8 8H60a8 8 0 0 1-8-8z" fill="#fff"/><path d="M84 62h4a5 5 0 0 1 0 10h-4" stroke="#fff" stroke-width="4" fill="none"/><rect x="18" y="82" width="68" height="7" rx="3" fill="#2b2140"/></svg>',
  blender: '<svg viewBox="0 0 100 100"><path d="M30 12h40l-5 50H35z" fill="#fff"/><path d="M33 30h34l-2 22H35z" fill="#86efac" opacity=".8"/><rect x="28" y="62" width="44" height="26" rx="6" fill="#2b2140"/><rect x="40" y="6" width="20" height="7" rx="3" fill="#2b2140"/><circle cx="50" cy="75" r="4" fill="#a78bfa"/></svg>',
  fryer: '<svg viewBox="0 0 100 100"><rect x="16" y="14" width="68" height="70" rx="18" fill="#2b2140"/><rect x="26" y="46" width="48" height="30" rx="8" fill="#3d3058"/><circle cx="50" cy="30" r="9" fill="#fff"/><circle cx="50" cy="30" r="3" fill="#f59e0b"/><rect x="42" y="58" width="16" height="5" rx="2" fill="#fff"/></svg>',
  kettle: '<svg viewBox="0 0 100 100"><path d="M28 28h38l8 54H20z" fill="#fff"/><path d="M66 38c18 2 18 22 4 26" stroke="#2b2140" stroke-width="6" fill="none"/><rect x="34" y="18" width="26" height="10" rx="5" fill="#2b2140"/><rect x="16" y="82" width="62" height="6" rx="3" fill="#2b2140"/><rect x="36" y="44" width="6" height="26" rx="3" fill="#93c5fd"/></svg>',
  toaster: '<svg viewBox="0 0 100 100"><rect x="14" y="34" width="72" height="46" rx="14" fill="#fff"/><rect x="26" y="22" width="20" height="16" rx="3" fill="#f2c084"/><rect x="54" y="22" width="20" height="16" rx="3" fill="#f2c084"/><rect x="14" y="34" width="72" height="8" fill="#2b2140" opacity=".15"/><circle cx="74" cy="62" r="5" fill="#a78bfa"/></svg>',
  mixer: '<svg viewBox="0 0 100 100"><rect x="26" y="12" width="48" height="40" rx="16" fill="#fff"/><rect x="38" y="52" width="6" height="32" rx="3" fill="#2b2140"/><rect x="56" y="52" width="6" height="32" rx="3" fill="#2b2140"/><circle cx="50" cy="30" r="7" fill="#f472b6"/></svg>',
  rice: '<svg viewBox="0 0 100 100"><path d="M18 50a32 26 0 0 1 64 0z" fill="#fff"/><rect x="14" y="48" width="72" height="34" rx="12" fill="#2b2140"/><rect x="34" y="60" width="32" height="10" rx="3" fill="#a78bfa"/><rect x="44" y="20" width="12" height="6" rx="3" fill="#2b2140"/></svg>',
  box: '<svg viewBox="0 0 100 100"><path d="M50 14 84 30v40L50 86 16 70V30z" fill="#fff"/><path d="M16 30l34 16 34-16M50 46v40" stroke="#2b2140" stroke-width="4" fill="none" opacity=".5"/></svg>',
  phone: '<svg viewBox="0 0 100 100"><rect x="30" y="8" width="40" height="84" rx="9" fill="#2b2140"/><rect x="34" y="16" width="32" height="64" rx="3" fill="#a78bfa"/></svg>',
  headphones: '<svg viewBox="0 0 100 100"><path d="M20 60V48a30 30 0 0 1 60 0v12" stroke="#2b2140" stroke-width="7" fill="none"/><rect x="14" y="56" width="18" height="30" rx="7" fill="#fff"/><rect x="68" y="56" width="18" height="30" rx="7" fill="#fff"/></svg>',
};
export const ICON_KEYS = Object.keys(ICONS);

/* QR code (loaded only when needed) */
export async function qrSvg(text) {
  const m = await import('qrcode-generator'); const qr = (m.default || m)(0, 'M');
  qr.addData(text); qr.make();
  return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}
