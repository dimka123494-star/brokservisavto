{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const uah = n => Math.round(n).toLocaleString('uk-UA') + ' грн';
const pct = n => String(n).replace('.', ',') + '%';
const num = id => Number($(id).value.replace(/[^\d]/g, '')) || 0;
const iso = d => d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
const plus = (s, n) => { const [y,m,d] = s.split('-').map(Number); return iso(new Date(y, m-1, d+n)); };
const ua = s => s.split('-').reverse().join('.');
const days = n => { const a=n%10,b=n%100; return n + (a===1&&b!==11 ? ' день' : a>1&&a<5&&(b<12||b>14) ? ' дні' : ' днів'); };
const DMG = { none: 'без пошкоджень', body: 'кузов', accident: 'було ДТП', airbags: 'подушки', engine: 'двигун', gearbox: 'коробка', suspension: 'ходова', flood: 'затоплення' };
const damages = () => [...document.querySelectorAll('#dmg input:checked')].map(i => i.value);
let sentNo = '', ownQ = ''; // ownQ – номер або VIN, до якого належать дані про стан авто
let DB = null, type = 'car', picked = null, missing = false, example = true, found = null, summary = '';

const thisYear = new Date().getFullYear();
$('year').innerHTML = Array.from({length: 47}, (_, i) => `<option>${thisYear + 1 - i}</option>`).join('');

const models = () => ((DB[type] || []).find(b => b[0] === $('brand').value) || [0, []])[1];
function brands(v) {
  if (!DB[type]) return;
  $('brand').innerHTML = DB[type].map(b => `<option>${esc(b[0])}</option>`).join('');
  if (v) $('brand').value = v;
}
function setType(t) {
  type = t; $('tcar').setAttribute('aria-pressed', t === 'car'); $('tmoto').setAttribute('aria-pressed', t === 'moto'); $('ttruck').setAttribute('aria-pressed', t === 'truck');
  $('mdl').hidden = t === 'truck'; if (t === 'truck') { picked = null; missing = true; }
}
function choose(m) { picked = m; missing = !m; $('model').value = m ? m[0] : 'Моделі немає у списку'; closeList(); draw(); }
function closeList() { $('opts').hidden = true; $('model').setAttribute('aria-expanded', 'false'); }
function openList(all, only) {
  if (!DB) return;
  const q = all ? [] : $('model').value.toLowerCase().split(/\s+/).filter(Boolean);
  const L = only || models().filter(m => q.every(w => m[0].toLowerCase().includes(w)));
  const box = $('opts'); box.replaceChildren();
  L.forEach(m => { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role','option'); b.textContent = m[0]; b.onclick = () => { touched(); choose(m); }; box.append(b); });
  const n = document.createElement('button'); n.type = 'button'; n.className = 'none'; n.setAttribute('role','option'); n.textContent = 'Моєї моделі немає у списку'; n.onclick = () => { touched(); choose(null); }; box.append(n);
  box.hidden = false; $('model').setAttribute('aria-expanded', 'true');
}
function hideFound() { found = null; $('vm').textContent = ''; $('mh').hidden = true; $('rd').hidden = true; }
function touched() { if (example) { example = false; $('ex').hidden = true; } }

function draw() {
  if (!DB) return;
  const sale = $('sale').value, reg = $('reg').value, order = Number($('order').value), inherited = $('inh').checked;
  const price = num('price'), appr = num('appr'); let h = '', mv = null;
  if (!sale) { $('out').innerHTML = '<p>Вкажіть дату продажу.</p>'; return; }
  if (reg && reg > sale) { $('out').innerHTML = '<p class="note">Дата продажу раніша за дату реєстрації. Перевірте дати.</p>'; return; }
  const saleYear = Number(sale.slice(0, 4)), made = Number($('year').value);
  if (made > saleYear) { $('out').innerHTML = '<p class="note">Рік випуску пізніший за рік продажу. Перевірте дані.</p>'; return; }
  const kmOk = $('km').value !== '';
  if (picked && !kmOk) h += `<h2>Вкажіть пробіг</h2><p>Без нього не порахувати середньоринкову вартість ${esc($('brand').value)} ${esc(picked[0])}.</p>`;
  else if (picked) {
    mv = marketValue(type, picked[1], made, saleYear, num('km'));
    h += `<h2>Середньоринкова вартість</h2><p class="big" id="mv">${uah(mv.value)}</p><p class="sub">${esc($('brand').value)} ${esc(picked[0])}, ${made}</p>
    <div class="row"><span>Ціна нового такого авто</span><b>${uah(picked[1])}</b></div>
    <div class="row"><span>Коефіцієнт за вік</span><b>${pct(mv.age)}</b></div>
    <div class="row"><span>Поправка за пробіг</span><b>${mv.kmr ? (mv.kmr > 0 ? '+' : '−') + pct(Math.abs(mv.kmr)) : 'немає'}</b></div>`;
  } else {
    h += type === 'truck' ? `<h2>Вантажне авто</h2><p>Середньоринкову вартість для вантажних не публікують. Для податку потрібен звіт про оцінку.</p>`
      : missing ? `<h2>Моделі немає в даних міністерства</h2><p>У списку лише моделі, які зараз продають новими. Для інших авто нижньою межею для податку буде вартість зі звіту про оцінку.</p>`
      : `<h2>Оберіть модель</h2><p>Почніть вводити назву в полі «Модель».</p>`;
  }
  if (found && found.market) h += `<div class="row" style="margin-top:12px"><span>Схожі авто на AUTO.RIA, орієнтовно</span><b>$${Number(found.market.usd).toLocaleString('uk-UA')}</b></div>`;
  const floors = [mv && mv.value, appr].filter(Boolean), floor = floors.length ? Math.min(...floors) : 0;
  const base = Math.max(price, floor), t = taxRate({ sale, reg, order, inherited, type });
  const sum = (b, r) => Math.round(b * r) / 100, total = t ? sum(base, t.pit) + sum(base, t.mil) : 0;
  if (!t) h += `<div class="tax"><p>Вкажіть дату реєстрації: з 2027 року від неї залежить ставка.</p></div>`;
  else if (t.pit && picked && !kmOk) h += `<div class="tax"><p>Ставка – ${pct(t.pit + t.mil)}. Щоб побачити суму, вкажіть пробіг.</p></div>`;
  else if (!base && t.pit) h += `<div class="tax"><p>Ставка – ${pct(t.pit + t.mil)}. Щоб побачити суму, вкажіть ціну договору або вартість зі звіту про оцінку.</p></div>`;
  else {
    const why = { third: 'Третій і наступні продажі за рік оподатковують за повною ставкою.', short: 'Авто у вас менше 183 днів.', first: 'Перший продаж за рік, умови виконано.', second: 'Другий продаж за рік.', truck: 'Для вантажних авто пільги на перший продаж немає.' }[t.why];
    h += `<div class="tax ${t.pit === 0 ? 'ok' : t.pit === 18 ? 'bad' : ''}"><p>Податок${t.pit ? ' – ' + pct(t.pit + t.mil) : ''}</p><p class="big" id="tax">${uah(total)}</p><p>${why}</p></div>`;
    if (t.pit) h += `<div class="row" style="border:0"><span>Рахуємо від суми</span><b>${uah(base)}</b></div><div class="row"><span>ПДФО ${pct(t.pit)}</span><b>${uah(sum(base, t.pit))}</b></div><div class="row"><span>Військовий збір ${pct(t.mil)}</span><b>${uah(sum(base, t.mil))}</b></div>`;
    if (t.pit && !floor) h += `<p class="note">Це попередня сума від ціни договору. Якщо вартість за оцінкою вища, податок буде більшим.</p>`;
    if (t.pit && mv && appr && Math.max(price, appr) < Math.max(price, mv.value)) h += `<p class="note">Зі звітом про оцінку податок менший на <b>${uah((Math.max(price, mv.value) - base) * (t.pit + t.mil) / 100)}</b>.</p>`;
    else if (t.pit && mv && !appr && mv.value > price) h += `<p class="note">${price ? 'Ціна договору нижча за середньоринкову, тому податок рахують від середньоринкової. ' : ''}Якщо стан авто гірший за середній, звіт про оцінку може зменшити цю суму.</p>`;
  }
  if (reg && !inherited && order < 3 && plus(reg, 183) > '2027-01-01') {
    const n = heldDays(reg, sale), free = plus(reg, 184);
    h += `<h2>Правило 183 днів</h2><div class="bar" role="img" aria-label="${n} зі 183 днів"><i style="width:${Math.min(100, n / 183 * 100)}%"></i></div><p>На день продажу авто у вас ${days(n)}. ${n < 183 ? `Ставка ${order === 1 && type !== 'truck' ? '0%' : '10%'} надійно діє з <b id="free">${ua(free)}</b>${order === 1 ? ', якщо це буде перший продаж у тому році' : ', якщо це буде другий продаж у тому році'}.` : n === 183 ? 'Рівно 183 дні: за законом цього досить, але податкова пише «понад 183». Безпечніше продати наступного дня.' : 'Строк виконано.'}</p>`;
    if (sale < '2027-01-01') h += `<p class="hint">Для продажу до 31.12.2026 строк володіння ще не має значення.</p>`;
  }
  if (t && t.pit && mv && !appr && damages().some(x => x !== 'none')) h += `<p class="note">Ви вказали пошкодження. Середньоринкова вартість їх не враховує, а звіт про оцінку враховує, тому податок за ним може бути меншим.</p>`;
  $('out').innerHTML = h;
  const name = found ? found.title : type === 'truck' ? 'Вантажне авто' : missing ? $('brand').value : $('brand').value + ' ' + (picked ? picked[0] : '');
  summary = [name, made + ' р.', found && found.q, num('km') && 'пробіг ' + num('km').toLocaleString('uk-UA') + ' км', mv && 'середньоринкова ' + uah(mv.value), price && 'ціна договору ' + uah(price), t && (!t.pit || (base && (!picked || kmOk))) && 'податок ' + uah(total), reg && 'реєстрація ' + ua(reg), 'продаж ' + ua(sale), damages().length && 'стан: ' + damages().map(x => DMG[x]).join(', '), sentNo && 'дані й фото № ' + sentNo].filter(Boolean).join(', ');
  const msg = 'Добрий день! Потрібна оцінка авто для продажу. ' + (example ? '' : summary);
  $('tg').href = 'https://t.me/Dimakrykun95?text=' + encodeURIComponent(msg);
}

const group = id => { const n = num(id); $(id).value = n || (id === 'km' && /0/.test($(id).value)) ? n.toLocaleString('uk-UA') : ''; };
$('f').addEventListener('submit', e => e.preventDefault());
$('f').addEventListener('input', e => {
  touched();
  if (['km','price','appr'].includes(e.target.id)) group(e.target.id);
  if (e.target.id === 'model') { picked = null; missing = false; openList(false); }
  if (e.target.id === 'brand') { hideFound(); picked = null; missing = false; $('model').value = ''; }
  draw();
});
$('model').addEventListener('focus', () => { $('model').select(); openList(true); });
$('model').addEventListener('keydown', e => {
  const L = [...$('opts').children], i = L.findIndex(b => b.classList.contains('on'));
  if (e.key === 'Escape') closeList();
  else if (e.key === 'Enter') { e.preventDefault(); if (!$('opts').hidden && L.length) (L[i] || L[0]).click(); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if ($('opts').hidden) return openList(true); const j = Math.max(0, Math.min(L.length-1, i + (e.key === 'ArrowDown' ? 1 : -1))); L.forEach((b,k) => b.classList.toggle('on', k === j)); L[j].scrollIntoView({ block: 'nearest' }); }
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.pick')) closeList(); });
for (const t of ['car','moto','truck']) $('t' + t).onclick = () => { if (!DB || t === type) return; touched(); hideFound(); picked = null; missing = false; $('model').value = ''; setType(t); brands(); draw(); };

async function start() {
  try {
    const r = await fetch('/sale-tax/prices-2026q3.json'); if (!r.ok) throw 0; DB = await r.json();
  } catch { $('out').innerHTML = '<p class="note">Не вдалося завантажити ціни. Оновіть сторінку.</p>'; return; }
  {
    brands('Toyota'); picked = models().find(m => m[0] === 'Camry Comfort') || models()[0];
    $('year').value = 2021; $('km').value = '100000'; group('km'); $('reg').value = '2026-12-15'; $('sale').value = '2027-01-20'; $('price').value = '600000'; group('price');
  }
  $('model').value = picked ? picked[0] : missing ? 'Моделі немає у списку' : ''; draw();
}

// ── Пошук авто за номером або VIN: ті самі функції, що й у НомерОК (forwardcarua.com) ──
const API = 'https://ecdfpqhbaqjqurzedunh.supabase.co/functions/v1/';
const APIKEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVjZGZwcWhiYXFqcXVyemVkdW5oIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkyNzU3NTIsImV4cCI6MjA5NDg1MTc1Mn0.t0ry-slbPVwVHmF1KLzWX6EDonWBMC2Uu3KUobH8oFY';
const call = async (fn, body) => {
  const c = new AbortController(), t = setTimeout(() => c.abort(), 25000);
  try {
    const r = await fetch(API + fn, { method: 'POST', signal: c.signal, headers: { 'Content-Type': 'application/json', apikey: APIKEY }, body: JSON.stringify(body) });
    if (!r.ok) throw new Error(fn + ' ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
};
const cap = s => String(s || '').toLowerCase();
let run = 0;
$('q').addEventListener('input', () => { $('q').removeAttribute('aria-invalid'); });
$('vf').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('q').value.toUpperCase().replace(/[\s\-"'.]/g, ''), my = ++run;
  if (!(/^[0-9A-ZА-ЯІЇЄ]{4,17}$/.test(q) && /\d/.test(q)) || (q.length > 10 && q.length !== 17)) { $('q').setAttribute('aria-invalid', 'true'); $('vm').textContent = 'Введіть номер, напр. АА1234ВВ, або VIN із 17 символів.'; $('q').focus(); return; }
  $('go').disabled = true; $('vm').textContent = 'Шукаємо в реєстрі МВС…';
  try {
    const [car, own] = await Promise.all([call('vehicle-check', { action: 'summary', q }), call('own-since', { q }).catch(() => null), ready]);
    if (my !== run) return;
    if (!DB) throw new Error('prices');
    if (!car.found || !car.vehicle || !car.vehicle.brand) { touched(); hideFound(); setOwn(q); if (type !== 'truck') { picked = null; missing = false; $('model').value = ''; } $('reg').value = ''; draw(); $('vm').textContent = 'Цього авто немає у відкритих даних МВС. Оберіть марку й модель у формі нижче.'; return; }
    fill(q, car, own);
    try { gtag('event', 'sale_tax_lookup', { found: true }); } catch {}
  } catch (x) {
    console.error('Пошук авто:', x);
    if (my === run) { hideFound(); $('vm').textContent = 'Не вдалося отримати дані. Спробуйте ще раз або заповніть форму вручну.'; }
  } finally { if (my === run) $('go').disabled = false; }
});

function fill(q, car, own) {
  const v = car.vehicle, kind = String(v.kind || '').toUpperCase();
  touched(); hideFound(); setOwn(q); picked = null; missing = false; $('model').value = '';
  for (const i of ['km','price','appr','reg']) $(i).value = '';
  $('order').value = '1'; $('inh').checked = false; $('sale').value = iso(new Date());
  found = { q, title: [v.brand, v.model].filter(Boolean).join(' '), market: car.market_price && car.market_price.usd ? car.market_price : null };
  setType(/МОТО|МОПЕД|СКУТЕР/.test(kind) ? 'moto' : /ЛЕГКОВ/.test(kind) || !kind ? 'car' : 'truck');
  const y = String(v.year || ''); if ([...$('year').options].some(o => o.value === y)) $('year').value = y;
  const box = document.createElement('div'); box.className = 'car';
  const b = document.createElement('b'); b.textContent = found.title + (y ? ', ' + y : '');
  const link = document.createElement('a'); link.href = 'https://forwardcarua.com/perevirka-avto?q=' + encodeURIComponent(q) + '&utm_source=brokservisavto&utm_medium=referral&utm_campaign=podatok'; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'Історія авто в НомерОК';
  const info = [cap(v.color), cap(v.fuel), v.capacity && (v.capacity / 1000).toFixed(1).replace('.', ',') + ' л'].filter(Boolean).join(', ');
  box.append(b, document.createElement('br'), info ? info + '. ' : '', link);
  if (car.deregistered) box.append(document.createElement('br'), 'За даними МВС, це авто зняте з обліку.');
  $('vm').replaceChildren(box);
  let list = [];
  if (type !== 'truck') {
    const B = findBrand(DB[type], v.brand);
    brands(B ? B[0] : ''); if (!B) { const o = document.createElement('option'); o.textContent = v.brand; $('brand').prepend(o); o.selected = true; }
    list = B ? findModels(B[1], v.model) : [];
    if (list.length === 1) { picked = list[0]; $('model').value = list[0][0]; }
    else if (!list.length) { missing = true; $('model').value = 'Моделі немає у списку'; }
    $('mh').hidden = !list.length; $('mh').textContent = list.length > 1 ? 'Оберіть найближчу комплектацію: ' + list.length + ' у списку.' : list.length ? 'Комплектацію підібрано за назвою. Перевірте, чи вона ваша.' : '';
  }
  if (own && own.found && own.date) {
    $('rd').hidden = false; $('rd').textContent = `Остання реєстрація за даними МВС: ${ua(own.date)}. Якщо це ви, натисніть, щоб підставити`;
    $('rd').onclick = () => { $('reg').value = own.date; $('rd').hidden = true; draw(); };
  }
  draw();
  if (list.length > 1) openList(true, list);
}

// ── Заявка на оцінку: таблиця leads у CRM, як і в інших формах сайту ──
const CRM = 'https://rhduokjaawmorcyiuviy.supabase.co', CRMKEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJoZHVva2phYXdtb3JjeWl1dml5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA4NDE1NDgsImV4cCI6MjA5NjQxNzU0OH0.usjLWtdJW0OJt8dgUfCnkVljKN6kpG7vJ907Y_XWieg';
$('lead').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('ln').value.trim(), phone = $('lp').value.trim(), m = $('lm');
  if (!name || phone.replace(/\D/g, '').length < 9) { m.style.color = 'var(--red)'; m.textContent = 'Вкажіть ім’я та номер телефону.'; return; }
  $('ls').disabled = true; m.style.color = ''; m.textContent = 'Надсилаємо…';
  try {
    const r = await fetch(CRM + '/rest/v1/leads', { method: 'POST', headers: { apikey: CRMKEY, Authorization: 'Bearer ' + CRMKEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ utm: (() => { try { return sessionStorage.getItem('bsa_utm') || null; } catch { return null; } })(), name, phone, notes: 'Калькулятор податку. ' + (example ? 'Дані авто не введено.' : summary), source: 'Сайт', client_type: 'Фіз. особа', service: 'Оцінка / експертиза', stage: 'Новий лід' }) });
    if (!r.ok) throw new Error(await r.text());
    m.style.color = 'var(--green)'; m.textContent = 'Заявку надіслано. Ми зателефонуємо вам.'; $('ln').value = $('lp').value = '';
    try { gtag('set', 'user_data', { phone_number: phone }); gtag('event', 'conversion', { send_to: 'AW-18171698074/K4vRCNbZ26UdEJq3-NhD' }); } catch {}
  } catch (x) { console.error('Заявка:', x); m.style.color = 'var(--red)'; m.textContent = 'Не вдалося надіслати. Зателефонуйте: +38 098 172 23 42.'; }
  finally { $('ls').disabled = false; }
});

// ── Стан авто від власника: функція owner-report у базі НомерОК. Лише зі згодою й після натискання кнопки. ──
let shots = [];
const CONSENT = '2026-12-26';
function say(t, c) { $('om').style.color = c ? 'var(--' + c + ')' : ''; $('om').textContent = t; }
function drawShots() {
  $('phl').replaceChildren(...shots.map((s, i) => {
    const b = document.createElement('button'), im = document.createElement('img'), x = document.createElement('span');
    b.type = 'button'; b.setAttribute('aria-label', 'Прибрати фото ' + (i + 1)); im.src = s.url; im.alt = ''; x.textContent = '×'; b.append(im, x);
    b.onclick = () => { URL.revokeObjectURL(s.url); shots.splice(i, 1); drawShots(); }; return b;
  }));
}
function setOwn(q) { resetOwn(); ownQ = q; $('oq').hidden = !q; $('oq').textContent = q ? 'Авто: ' + q : ''; }
function resetOwn() {
  shots.forEach(s => URL.revokeObjectURL(s.url)); shots = []; drawShots(); sentNo = '';
  document.querySelectorAll('#dmg input').forEach(i => { i.checked = false; }); $('dn').value = $('en').value = ''; $('oc').checked = false; $('os').disabled = false; say('');
}
// до 1600 px і заново в JPEG: так зникають геолокація та інші дані знімка
function shrink(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      c.toBlob(b => b ? ok({ blob: b, url: URL.createObjectURL(b) }) : no(new Error('encode')), 'image/jpeg', 0.82);
    };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('decode')); };
    im.src = url;
  });
}
$('ph').addEventListener('change', async () => {
  const files = [...$('ph').files]; $('ph').value = ''; let bad = 0; say('');
  for (const f of files.slice(0, 6 - shots.length)) { try { shots.push(await shrink(f)); } catch { bad++; } }
  drawShots();
  if (bad) say('Деякі фото не вдалося відкрити. Спробуйте інші.', 'red'); else if (files.length && shots.length === 6) say('Додано 6 фото, це максимум.');
});
$('dmg').addEventListener('change', e => {
  if (e.target.checked) document.querySelectorAll('#dmg input').forEach(i => { if (i !== e.target && (e.target.value === 'none' || i.value === 'none')) i.checked = false; });
  draw();
});
$('own').addEventListener('submit', async e => {
  e.preventDefault();
  if (!ownQ) { say('Спочатку введіть номер або VIN угорі сторінки.', 'red'); $('q').focus(); return; }
  if (!$('km').value) { say('Вкажіть пробіг у формі «Ваше авто».', 'red'); $('km').focus(); return; }
  if (num('km') > 3000000) { say('Перевірте пробіг: число завелике.', 'red'); $('km').focus(); return; }
  const engine = $('en').value.replace(/\s/g, '');
  if (engine && !/^[0-9A-ZА-ЯІЇЄ*-]{4,25}$/i.test(engine)) { say('Перевірте номер двигуна: лише літери, цифри, дефіс і зірочка.', 'red'); $('en').focus(); return; }
  if (!$('oc').checked) { say('Поставте галочку згоди, щоб ми могли зберегти дані.', 'red'); $('oc').focus(); return; }
  const fd = new FormData(), q = ownQ, title = found ? found.title : type === 'truck' ? 'Вантажне авто' : [$('brand').value, picked && picked[0]].filter(Boolean).join(' ');
  fd.append('data', JSON.stringify({ q, title, year: Number($('year').value), km: num('km'), damage: damages(), note: $('dn').value, engine, consent: CONSENT }));
  shots.forEach((s, i) => fd.append('photo', s.blob, (i + 1) + '.jpg'));
  $('os').disabled = true; say('Надсилаємо…');
  try {
    const r = await fetch(API + 'owner-report', { method: 'POST', headers: { apikey: APIKEY }, body: fd }), d = await r.json().catch(() => ({}));
    if (ownQ !== q) return;
    if (!r.ok) { $('os').disabled = false; say({ too_many: 'Забагато надсилань за годину. Спробуйте пізніше.', bad_engine: 'Перевірте номер двигуна.', too_big: 'Фото завеликі. Приберіть частину.' }[d.error] || 'Не вдалося надіслати. Спробуйте ще раз.', 'red'); return; }
    sentNo = d.no; draw(); say('Дякуємо, дані збережено, № ' + d.no + '. Щоб отримати попередню оцінку, залиште телефон у формі «Замовити звіт про оцінку».', 'green');
    try { gtag('event', 'owner_report', { photos: shots.length }); } catch {}
  } catch (x) { console.error('Стан авто:', x); if (ownQ === q) { $('os').disabled = false; say('Немає зв’язку. Спробуйте ще раз.', 'red'); } }
});
const ready = start();
}
