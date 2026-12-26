// Порядок № 403 (додатки 1 і 2) та ст. 173 ПКУ. Без звернень до сторінки, щоб легко перевіряти.
const AGE = {
  car:  [74,62,50,45,42,39,36,33,31,29,27,25],
  moto: [91,82,75,69,62,57,51,47,43,39,37,35]
};
const KM_LIMITS = [5,8,10,12,14,16,18,20,22,Infinity];
const KM_LOW  = [1,3,5,6,6.5,7,7.5,8,8.5,9];      // середньорічний пробіг до 27 тис. км
const KM_HIGH = [0.5,1.5,3,4.5,5,5.5,6,6.5,7,7.5]; // понад 27 тис. км

function ageRate(type, years) {
  const t = AGE[type];
  if (years < 12) return t[years];
  return Math.max(4, t[11] - (type === 'car' ? 1 : 2) * (years - 11));
}
function kmRate(years, km) {
  if (years < 1 || !(km > 0)) return 0;
  const avg = km / 1000 / years, diff = Math.abs(avg - 27);
  if (diff <= 2) return 0;
  const i = KM_LIMITS.findIndex(x => diff <= x);
  return avg <= 27 ? KM_LOW[i] : -KM_HIGH[i];
}
function marketValue(type, newPrice, madeYear, saleYear, km) {
  const years = Math.max(0, saleYear - madeYear);
  const age = ageRate(type, years), kmr = kmRate(years, km);
  return { years, age, kmr, value: Math.round(newPrice * age / 100 * (1 + kmr / 100) * 100) / 100 };
}
const dayNo = s => { const [y,m,d] = s.split('-').map(Number); return Date.UTC(y, m-1, d) / 864e5; };
const heldDays = (reg, sale) => dayNo(sale) - dayNo(reg);

// Повертає ставки у % або null, якщо для відповіді бракує дати реєстрації.
// type: car | moto | truck. Для вантажних пільги на перший продаж немає.
function taxRate({ sale, reg, order, inherited, type }) {
  if (order >= 3) return { pit: 18, mil: 5, why: 'third' };
  const newRules = sale >= '2027-01-01';
  if (newRules && !inherited) {
    if (!reg) return null;
    if (heldDays(reg, sale) < 183) return { pit: 18, mil: 5, why: 'short' };
  }
  return order === 1 && type !== 'truck' ? { pit: 0, mil: 0, why: 'first' } : { pit: 5, mil: 5, why: order === 1 ? 'truck' : 'second' };
}

// ── Зіставлення марки й моделі з реєстру МВС зі списком Мінекономіки ──
const compact = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^0-9A-ZА-ЯІЇЄ]/g, '');
const tokens = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^0-9A-ZА-ЯІЇЄ]+/).filter(Boolean);
function findBrand(list, name) {
  const n = compact(name); if (!n) return null;
  return list.find(b => compact(b[0]) === n) || list.find(b => n.startsWith(compact(b[0])) || (n.length > 3 && compact(b[0]).startsWith(n))) || null;
}
function findModels(models, name) {
  const T = tokens(name), whole = compact(name); if (!whole) return [];
  const has = (m, t) => tokens(m).some(x => x === t || (t.length > 2 && x.startsWith(t)));
  const lead = m => { const x = tokens(m)[0]; return x === T[0] || (T[0].length > 2 && x.startsWith(T[0])); }; // назва має починатися так само: E-TRON – це не A6 e-tron
  let r = models.filter(m => lead(m[0]) && T.every(t => has(m[0], t)));
  if (!r.length && whole.length > 2) r = models.filter(m => compact(m[0]).startsWith(whole));
  if (!r.length && T[0].length > 2) r = models.filter(m => lead(m[0]));
  return r;
}
if (typeof module !== 'undefined') module.exports = { ageRate, kmRate, marketValue, taxRate, heldDays, findBrand, findModels };
