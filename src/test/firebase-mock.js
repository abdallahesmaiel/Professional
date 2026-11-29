// In-memory Firebase replacement used ONLY when building with MOCK_FIREBASE=1 (tests).
const now = Date.now();
const img = (t, c) => 'data:image/svg+xml;utf8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600"><rect width="600" height="600" fill="${c}"/><text x="300" y="320" font-size="60" text-anchor="middle" fill="#fff">${t}</text></svg>`);
const prods = {};
const cats = ['عطور', 'بقالة', 'أجهزة شخصية', 'ملابس'];
for (let i = 1; i <= 12; i++) prods['p' + i] = { name: 'منتج تجريبي ' + i, price: 100 + i * 25, description: 'وصف المنتج رقم ' + i, quantity: 20, image: img('P' + i, ['#8a5a1f', '#2c6e49', '#33415c', '#7b2d26'][i % 4]), category: cats[i % 4], discountType: i % 3 === 0 ? 'percentage' : 'none', discountValue: i % 3 === 0 ? 10 : 0, createdAt: now - i * 1000, rating: { average: 4 + (i % 2) * 0.5, count: i } };
const data = {
  products: prods,
  settings: {
    shippingRates: { edfu: { name: 'إدفو', fee: 20, price: 20 }, aswan: { name: 'أسوان', fee: 40, price: 40 } },
    codFee: 10, deliveryFee: 20,
    contact: { phone: '01000000000', whatsapp: '201000000000', address: 'إدفو' },
    about: { text: 'من نحن تجريبي' },
  },
  coupons: {},
};
const get_ = (path) => path.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), data);
const snap = (v, key) => ({
  exists: () => v !== undefined && v !== null,
  val: () => (v === undefined ? null : v),
  key,
  forEach(cb) { if (v && typeof v === 'object') for (const k of Object.keys(v)) if (cb(snap(v[k], k)) === true) return true; return false; },
  child: (k) => snap(v && v[k], k),
});
export const initializeApp = () => ({});
export const getDatabase = () => ({});
export const ref = (_db, path = '') => ({ path: String(path), key: String(path).split('/').pop() });
export const onValue = (r, cb) => { setTimeout(() => cb(snap(r.path === '.info/serverTimeOffset' ? 0 : get_(r.path), r.key)), 10); return () => {}; };
export const get = async (r) => snap(get_(r.path), r.key);
export const push = (r) => ({ path: r.path + '/' + Math.random().toString(36).slice(2), key: Math.random().toString(36).slice(2), then: (f) => Promise.resolve().then(f) });
export const set = async () => {};
export const remove = async () => {};
export const update = async () => {};
export const increment = (n) => n;
export const isSupported = async () => false;
export const getMessaging = () => ({});
export const getToken = async () => '';
export const onMessage = () => {};
