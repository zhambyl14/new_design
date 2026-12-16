// «Информация по RID» (ТЗ стр. 19–30): История RID, Статус товара на ПВЗ, Отметки брака, История заказов.
// Данные пока демонстрационные: детерминированно строятся по номеру RID (hub/demo.js rng, OFFICES).
import { attachCalendar, card, chip, copyBtn, emptyState, flag, h, icon, router, tabs, toast } from '../core.js';
import * as D from '../demo.js';
import { denyModal, personBadge, money as moneyW } from '../people.js';
import { fitTable } from './sectools.js';

const SAMPLE = 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r';
const pad = (n) => String(n).padStart(2, '0');
const dstr = (ms) => { const d = new Date(ms); return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`; };
const tstr = (ms) => { const d = new Date(ms); return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`; };
const dtstr = (ms) => `${dstr(ms)} ${tstr(ms)}`;
const money = (n, cc) => moneyW(n, cc || 'by');
const parseD = (s) => { const m = String(s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/); return m ? Date.UTC(+m[3], +m[2] - 1, +m[1]) : NaN; };
const hashStr = (s) => [...String(s)].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const HR = 36e5;
const DAY = 864e5;

const PRODUCTS = [
  ['Сумка через плечо тканевая большая', 'Урбан Стайл'], ['Коврик придверный резиновый', 'ДомДекор'], ['Лампа настольная LED с зарядкой', 'Лайтбокс'],
  ['Шторы блэкаут 2 шт 150x270', 'Уют+'], ['Подушка ортопедическая с эффектом памяти', 'Сон и Ко'], ['Наушники беспроводные с шумоподавлением', 'Звукарь'],
  ['Кроссовки мужские демисезонные', 'Бегун'], ['Термос вакуумный 1 л', 'Термо Про'], ['Набор кастрюль 6 предметов', 'Кухонный мир'], ['Пуховик женский удлинённый', 'Север'],
  ['Игрушка мягкая медведь 60 см', 'Плюшик'], ['Чехол для телефона силиконовый', 'Кейсмастер'], ['Кофемолка электрическая', 'Бодрое утро'], ['Органайзер для кухни бамбук', 'Бамбуко'],
];
const OUTCOMES = {
  bought: { label: 'Выкуплен клиентом', tone: 'arrive', ic: 'check', last: [16, 'Доставлен'] },
  refused: { label: 'Отказ клиента', tone: 'alarm', ic: 'cross', last: [19, 'Отказ клиента при получении'] },
  cancel: { label: 'Автоотмена', tone: 'transit', ic: 'clock', last: [21, 'Автоотмена: истёк срок хранения'] },
  home: { label: 'Возврат из дома', tone: 'sold', ic: 'back', last: [24, 'Возврат из дома'] },
  defect: { label: 'Возврат бракованного товара', tone: 'alarm', ic: 'alert', last: [26, 'Возврат бракованного товара'] },
};
const PAYTYPE = ['Картой онлайн', 'При получении', 'Кошелёк WB', 'СБП', 'Рассрочка'];
const DEFECTS = [['Царапина / потёртость', 'Заметная царапина на лицевой стороне, видна при осмотре'], ['Повреждение упаковки', 'Упаковка вскрыта, пломба нарушена'], ['Не соответствует описанию', 'Цвет отличается от заявленного в карточке'], ['Загрязнение / пятно', 'Следы использования, пятно на ткани'], ['Неполная комплектация', 'Отсутствует часть комплекта'], ['Подмена товара', 'Вложен другой товар, ШК не соответствует']];
const RET_REASON = [['Не подошёл размер', 'Заказывал на рост 170, товар маломерит'], ['Брак', 'Обнаружил дефект после вскрытия упаковки'], ['Не соответствует описанию', 'В карточке была другая модель'], ['Передумал', 'Больше не нужен'], ['Привезли не тот товар', 'Вместо заказанного в пакете лежит другой товар']];

const hex = (r, n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(r() * 16)]).join('');
const mkRid = (r) => `mp.${hex(r, 32)}.r`;

// ---------- SVG-заглушки (фото брака, обложки): сеть не нужна ----------
function svgUri(seed, label, w = 480, h2 = 360) {
  const r = D.rng(hashStr(seed));
  const hue = Math.floor(r() * 360);
  const shapes = Array.from({ length: 5 }, () => `<circle cx="${Math.floor(r() * w)}" cy="${Math.floor(r() * h2)}" r="${30 + Math.floor(r() * 80)}" fill="hsl(${(hue + Math.floor(r() * 60)) % 360} 70% 70% / .35)"/>`).join('');
  const box = `<g transform="translate(${w / 2 - 44} ${h2 / 2 - 50})" fill="none" stroke="#fff" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" opacity=".92"><path d="M0 28 44 6l44 22v46L44 96 0 74z"/><path d="m0 28 44 22 44-22M44 50v46"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h2}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 65% 52%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360} 70% 36%)"/></linearGradient></defs><rect width="${w}" height="${h2}" fill="url(#g)"/>${shapes}${box}<text x="${w / 2}" y="${h2 - 26}" text-anchor="middle" font-family="Segoe UI,sans-serif" font-size="20" fill="#fff" opacity=".9">${label}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

// ---------- Данные по RID ----------
function build(rid) {
  const r = D.rng(hashStr(rid));
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const keys = Object.keys(OUTCOMES);
  const outcome = keys[[0, 0, 0, 1, 2, 3, 4][int(0, 6)]];
  const office = D.OFFICES[int(0, D.OFFICES.length - 1)];
  const wh = D.OFFICES[int(0, 3)];
  const client = String(int(100000000, 899999999));
  const ordered = Date.UTC(2026, 10, int(5, 25), int(7, 21), int(0, 59), int(0, 59));
  const nItems = r() < 0.4 ? 2 : 1;
  const items = Array.from({ length: nItems }, (_, i) => {
    const p = PRODUCTS[int(0, PRODUCTS.length - 1)];
    return { shk: String(int(50000000000, 59999999999)), sticker: String(int(40000000000, 49999999999)), name: p[0], brand: p[1], nm: int(100000000, 299999999), art: String(int(100000000, 299999999)), price: int(3, 90) * 100 + 90, supplier: String(int(1000000, 1999999)), i };
  });
  const payType = PAYTYPE[int(0, 4)];
  const flow = [[1, 'Заказ оформлен'], [3, 'Оплата подтверждена'], [7, 'Принят на сборку'], [11, 'Собран на складе'], [14, 'Отгружен со склада'], [18, 'Прибыл на ПВЗ'], [20, 'Готов к выдаче'], OUTCOMES[outcome].last];
  if (outcome === 'home' || outcome === 'defect') flow.splice(flow.length - 1, 0, [16, 'Доставлен'], [22, 'Заявка на возврат создана']);
  const history = [];
  for (const it of items) {
    let t0 = ordered + it.i * 90 * 1000;
    for (const [id, st] of flow) {
      const late = id >= 14;
      t0 += late ? int(4, 14) * 60 * 1000 + int(1, 18) * HR : int(4, 40) * 1000;
      history.push({ rid, ms: t0, id, status: st, pay: payType, price: it.price, wh: wh.id, wh_n: wh.short, dst: office.id, dst_n: office.short, supplier: it.supplier, shk: it.shk, cc: office.cc });
    }
  }
  history.sort((a, b) => a.ms - b.ms);
  const pvz = [];
  const last = outcome === 'refused' ? [106, 'Клиент отказался от товара'] : outcome === 'cancel' ? [107, 'Возврат: истёк срок хранения'] : [105, 'Выдан клиенту'];
  const pvzFlow = [[101, 'Принят на ПВЗ'], [102, 'Размещён в ячейке'], [103, 'Готов к выдаче'], last];
  for (const it of items) {
    let t0 = history.find((x) => x.shk === it.shk && x.id === 18)?.ms || ordered + 3 * DAY;
    const cell = `${'ABCD'[int(0, 3)]}-${int(1, 40)}-${int(1, 9)}`;
    for (const [id, st] of pvzFlow) {
      t0 += int(5, 600) * 60 * 1000;
      pvz.push({ ms: t0, office: office.id, office_n: office.short, id, status: st, sticker: it.sticker, cell: id >= 102 ? cell : '', barcode: '2' + String(int(100000000000, 999999999999)), client, scan: hex(r, 12).toUpperCase(), cc: office.cc });
    }
  }
  const marks = [];
  const defCount = outcome === 'defect' ? int(1, 3) : r() < 0.55 ? int(0, 2) : 0;
  for (const it of items) {
    const n = it.i === 0 ? defCount : r() < 0.3 ? 1 : 0;
    for (let k = 0; k < n; k++) {
      const same = k === 0 && outcome === 'defect';
      const d = DEFECTS[int(0, DEFECTS.length - 1)];
      const o = D.OFFICES[int(0, D.OFFICES.length - 1)];
      const ms = same ? pvz[0].ms + 2 * HR : ordered - int(3, 120) * DAY + int(0, 12) * HR;
      const photos = Array.from({ length: int(1, 4) }, (_, p) => ({ src: svgUri(it.shk + d[0] + k + p, d[0]), caption: `${d[0]} · фото ${p + 1}` }));
      marks.push({ office: o.id, office_n: o.short, shk: it.shk, type: d[0], comment: d[1], emp: int(3000000, 7999999), ms, photos, rid: same ? rid : mkRid(r), cc: o.cc, own: same });
    }
  }
  marks.sort((a, b) => a.ms - b.ms);
  const orders = [];
  const nOrd = int(7, 12);
  for (let i = 0; i < nOrd; i++) {
    const p = PRODUCTS[int(0, PRODUCTS.length - 1)];
    const oc = keys[[0, 0, 0, 0, 1, 2, 3, 4][int(0, 7)]];
    orders.push({ rid: mkRid(r), shk: String(int(50000000000, 59999999999)), name: p[0], brand: p[1], nm: int(100000000, 299999999), art: String(int(100000000, 299999999)), price: int(3, 90) * 100 + 90, ms: ordered + int(-80, 20) * DAY + int(0, 14) * HR, outcome: oc, office: D.OFFICES[int(0, D.OFFICES.length - 1)], cur: false });
  }
  for (const it of items) orders.push({ rid, shk: it.shk, name: it.name, brand: it.brand, nm: it.nm, art: it.art, price: it.price, ms: ordered, outcome, office, cur: true });
  orders.sort((a, b) => a.ms - b.ms);
  const reqs = [];
  orders.filter((o) => o.outcome === 'home' || o.outcome === 'defect' || (o.cur && outcome !== 'bought')).slice(0, 4).forEach((o) => {
    const rs = RET_REASON[int(0, RET_REASON.length - 1)];
    reqs.push({
      shk: o.shk, rid: o.rid, name: o.name, nm: o.nm, ms: o.ms + int(2, 9) * DAY, approved: r() < 0.55, reason: rs[0], text: rs[1],
      photos: Array.from({ length: int(0, 3) }, (_, p) => ({ src: svgUri(o.rid + 'ret' + p, 'Фото клиента ' + (p + 1)), caption: `${rs[0]} · фото ${p + 1}` })),
      video: r() < 0.5 ? { seed: o.rid } : null,
    });
  });
  return { rid, outcome, client, items, history, pvz, marks, orders, reqs, office, ordered, cstat: { total: orders.length, ret: orders.filter((o) => o.outcome !== 'bought').length } };
}

// ---------- UI-мелочи ----------
function productImg(o) {
  // Демо-данные: реальное фото WB не совпало бы с выдуманным названием, поэтому рисуем заглушку.
  const fb = svgUri('prod' + o.nm, (o.brand || o.name || '').slice(0, 22), 246, 328);
  return h('img', { alt: o.name, loading: 'lazy', src: fb });
}
const dtCell = (ms) => h('span.rid-dt', h('b', dstr(ms)), h('small', tstr(ms)));
const ridCell = (rid) => h('span.rid-code', h('span.code', { title: rid }, rid.length > 22 ? rid.slice(0, 10) + '…' + rid.slice(-8) : rid), copyBtn(rid));
const shkCell = (shk) => h('span.nowrap', h('a.code', { href: '#/shk/' + shk }, shk), copyBtn(shk));
const officeCell = (n, id, cc) => h('span.rid-off', flag(cc), h('b', id), n ? h('small', n) : null);
const outPill = (k) => h('span.rid-out.t-' + OUTCOMES[k].tone, icon(OUTCOMES[k].ic, 13), OUTCOMES[k].label);
const statePill = (id, st) => h('span.rid-st', h('i', id), st);
const demoNote = () => h('span.rid-demo', icon('info', 12), 'демо-данные');

function plainTable(headers, rows, empty, { sec = [], filters = [] } = {}) {
  if (!rows.length) return emptyState(empty, { icon: 'search' });
  const w = h('div.tbl-wrap', h('table.tbl.rid-tbl', h('thead', h('tr', headers.map((x) => h('th', { class: x.num ? 'num' : '' }, x.t)))), h('tbody', rows.map((cells, i) => h('tr', { style: { '--i': Math.min(i, 14) } }, cells.map((c, j) => h('td', { class: headers[j].num ? 'num' : '' }, c)))))));
  return fitTable(w, { sec, filters });
}

// ---------- Лайтбокс (фото) и видео ----------
function closeBack(back, onKey) {
  back.classList.add('out');
  document.removeEventListener('keydown', onKey, true);
  setTimeout(() => back.remove(), 180);
}
function lightbox(items, start = 0) {
  if (!items.length) return;
  let i = start;
  const img = h('img.rid-lb-img', { alt: '' });
  const cap = h('span');
  const cnt = h('span.rid-lb-cnt');
  const paint = () => {
    img.classList.remove('in');
    img.src = items[i].src;
    requestAnimationFrame(() => img.classList.add('in'));
    cap.textContent = items[i].caption || '';
    cnt.textContent = `${i + 1} / ${items.length}`;
  };
  const go = (d) => { i = (i + d + items.length) % items.length; paint(); };
  const back = h('div.rid-lb');
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); closeBack(back, onKey); }
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'ArrowRight') go(1);
  };
  back.append(
    h('button.rid-lb-x', { type: 'button', 'aria-label': 'Закрыть', on: { click: () => closeBack(back, onKey) } }, icon('x', 20)),
    items.length > 1 ? h('button.rid-lb-nav.prev', { type: 'button', 'aria-label': 'Назад', on: { click: () => go(-1) } }, icon('back', 22)) : null,
    h('figure.rid-lb-fig', img, h('figcaption', cap, cnt)),
    items.length > 1 ? h('button.rid-lb-nav.next', { type: 'button', 'aria-label': 'Вперёд', on: { click: () => go(1) } }, icon('arrow', 22)) : null,
  );
  back.addEventListener('pointerdown', (e) => e.target === back && closeBack(back, onKey));
  document.addEventListener('keydown', onKey, true);
  document.body.append(back);
  paint();
}
function videoModal(v, title) {
  const total = 24;
  let t = 0;
  let playing = true;
  const bar = h('i');
  const time = h('span.rid-vt', `0:00 / 0:${total}`);
  const stage = h('div.rid-vstage.play', h('div.rid-vb.a'), h('div.rid-vb.b'), h('div.rid-vb.c'), h('div.rid-vlabel', icon('package', 36), h('b', title || 'Видео клиента'), h('small', 'демо-видео')));
  const btn = h('button.rid-vplay', { type: 'button', 'aria-label': 'Пауза / воспроизведение' });
  const upd = () => {
    btn.replaceChildren(icon(playing ? 'minus' : 'arrow', 18));
    stage.classList.toggle('play', playing);
  };
  const timer = setInterval(() => {
    if (!playing) return;
    t = Math.min(total, t + 0.25);
    bar.style.width = (t / total) * 100 + '%';
    time.textContent = `0:${pad(Math.floor(t))} / 0:${total}`;
    if (t >= total) { playing = false; upd(); }
  }, 250);
  btn.addEventListener('click', () => { if (t >= total) t = 0; playing = !playing; upd(); });
  const back = h('div.rid-lb');
  const stop = () => { clearInterval(timer); closeBack(back, onKey); };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); stop(); }
    else if (e.key === ' ') { e.preventDefault(); btn.click(); }
  };
  back.append(h('button.rid-lb-x', { type: 'button', 'aria-label': 'Закрыть', on: { click: stop } }, icon('x', 20)), h('div.rid-video', stage, h('div.rid-vctl', btn, h('div.rid-vbar', bar), time)));
  back.addEventListener('pointerdown', (e) => e.target === back && stop());
  document.addEventListener('keydown', onKey, true);
  document.body.append(back);
  upd();
}
const thumbs = (photos) => h('div.rid-thumbs', photos.map((p, i) => h('button.rid-th', { type: 'button', title: p.caption, on: { click: () => lightbox(photos, i) } }, h('img', { src: p.src, alt: p.caption }), h('span', icon('zoom', 13)))));

// ---------- Вкладки ----------
function tabHistory(d) {
  const hdr = [{ t: 'RID' }, { t: 'Дата и время события' }, { t: 'ID статуса' }, { t: 'Статус' }, { t: 'Тип оплаты' }, { t: 'Цена покупателя', num: true }, { t: 'Склад сборки' }, { t: 'Конечный пункт выдачи' }, { t: 'ID поставщика' }, { t: 'ШК товара' }];
  const rows = d.history.map((x) => [ridCell(x.rid), dtCell(x.ms), h('span.code', x.id), statePill(x.id, x.status), x.pay, money(x.price, x.cc), officeCell(x.wh_n, x.wh, 'by'), officeCell(x.dst_n, x.dst, x.cc), h('span.code', x.supplier), shkCell(x.shk)]);
  const sum = h('div.rid-sum', h('div', h('small', 'Событий'), h('b', String(rows.length))), h('div', h('small', 'ШК в заказе'), h('b', String(d.items.length))), h('div', h('small', 'Итог'), outPill(d.outcome)), h('div', h('small', 'Первое событие'), h('b', dtstr(d.history[0].ms))), h('div', h('small', 'Последнее'), h('b', dtstr(d.history.at(-1).ms))));
  return h('div.rid-pane', sum, plainTable(hdr, rows, 'По этому RID событий не найдено', { sec: ['RID', 'ID статуса', 'ID поставщика', 'Тип оплаты', 'Склад сборки'], filters: ['Статус', 'Тип оплаты', 'Склад сборки', 'Конечный пункт'] }));
}
function tabPvz(d) {
  const hdr = [{ t: 'МХ/ПВЗ' }, { t: 'Дата' }, { t: 'ID статуса' }, { t: 'Статус' }, { t: 'ВБ стикер' }, { t: 'Ячейка' }, { t: 'Баркод' }, { t: 'ID клиента' }, { t: 'Скан код' }];
  const rows = d.pvz.map((x) => [officeCell(x.office_n, x.office, x.cc), dtCell(x.ms), h('span.code', x.id), statePill(x.id, x.status), h('span.code', x.sticker), x.cell ? h('span.rid-cell', x.cell) : h('span.muted', '·'), h('span.code', x.barcode), h('span.code', x.client), h('span.code', x.scan)]);
  return h('div.rid-pane', plainTable(hdr, rows, 'Операций на МХ/ПВЗ по этому RID не найдено', { sec: ['Скан код', 'Баркод', 'ID клиента', 'ВБ стикер', 'ID статуса'], filters: ['Статус', 'МХ/ПВЗ', 'Ячейка'] }));
}
function tabMarks(d) {
  const hdr = [{ t: 'ID офиса' }, { t: 'ШК' }, { t: 'Тип брака' }, { t: 'Комментарий' }, { t: 'ID сотрудника' }, { t: 'Дата создания отметки' }, { t: 'Медиа' }, { t: 'RID' }];
  const rows = d.marks.map((m) => [officeCell(m.office_n, m.office, m.cc), shkCell(m.shk), h('span.rid-defect', icon('alert', 13), m.type), h('span.rid-cm', m.comment), personBadge(m.emp, { name: D.person(m.emp).name, cc: m.cc, at: m.ms }), dtCell(m.ms), m.photos.length ? thumbs(m.photos) : h('span.muted', 'нет фото'), h('span', ridCell(m.rid), m.own ? h('span.rid-own', 'текущий') : null)]);
  const note = h('p.rid-note', icon('info', 14), 'Показаны все отметки по товару, независимо от RID. Отметки нельзя изменять или удалять.');
  return h('div.rid-pane', note, plainTable(hdr, rows, 'Отметок о браке по этому товару нет', { sec: ['RID', 'Комментарий'], filters: ['Тип брака', 'ID офиса'] }));
}

function productCard(o, i = 0) {
  const oc = OUTCOMES[o.outcome];
  const kv = (l, ...v) => h('div.rid-kv', h('small', l), h('div', ...v));
  return h(
    'article.rid-pc' + (o.cur ? '.cur' : ''),
    { style: { '--i': Math.min(i, 12) } },
    h('a.rid-photo', { href: `https://www.wildberries.ru/catalog/${o.nm}/detail.aspx`, target: '_blank', rel: 'noopener', title: 'Открыть товар на сайте' }, productImg(o), h('span', icon('external', 13))),
    h(
      'div.rid-pc-b',
      h('h4', o.name, o.cur ? h('span.rid-own', 'проверяемый') : null),
      h('div.rid-pc-brand', o.brand),
      h('div.rid-pc-g', kv('ШК товара', shkCell(o.shk)), kv('RID', ridCell(o.rid)), kv('Артикул', h('span.code', o.art), copyBtn(o.art)), kv('Дата оформления', dtstr(o.ms)), kv('ПВЗ', officeCell(o.office.name, o.office.id, o.office.cc)), kv('Стоимость заказа', h('b.rid-price', money(o.price, o.office.cc)))),
      h('div.rid-pay.t-' + oc.tone, h('span.ic', icon(oc.ic, 18)), h('div', h('small', 'Детализация оплаты'), h('b', oc.label)), h('span.amt', o.outcome === 'bought' ? ['+', money(o.price, o.office.cc)] : o.outcome === 'cancel' ? 'не списано' : ['−', money(o.price, o.office.cc)])),
    ),
  );
}

function tabOrders(d, state) {
  const cid = h(
    'div.rid-client',
    h('div.rid-cl-av', icon('user', 22)),
    h('div', h('small', 'ID клиента (определён по RID)'), h('div.rid-cl-id', h('b.code', d.client), copyBtn(d.client))),
    h('div.rid-cl-s', h('div', h('small', 'Заказов в выборке'), h('b', String(d.cstat.total))), h('div', h('small', 'Без выкупа'), h('b.warn', String(d.cstat.ret))), h('div', h('small', 'Доля невыкупа'), h('b' + (d.cstat.ret / d.cstat.total > 0.4 ? '.warn' : ''), Math.round((d.cstat.ret / d.cstat.total) * 100) + '%'))),
    demoNote(),
  );
  const subs = [['items', 'Товары по RID', 'cart', null, d.items.length], ['orders', 'Заказы клиента', 'calendar', 'rid_client', d.orders.length], ['returns', 'Заявки на возврат', 'package', 'rid_client', d.reqs.length]];
  const nav = h('div.rid-subnav');
  const body = h('div.rid-subbody');
  const paint = () => {
    nav.replaceChildren(...subs.map(([id, label, ic, need, n]) => {
      const locked = need && !D.can(need);
      return h('button.rid-sub' + (state.sub === id ? '.on' : '') + (locked ? '.locked' : ''), { type: 'button', 'aria-pressed': String(state.sub === id), on: { click: () => (locked ? denyModal() : ((state.sub = id), paint())) } }, icon(locked ? 'lock' : ic, 18), h('span', label), h('em', String(n)));
    }));
    body.replaceChildren(h('div.rid-fade', state.sub === 'items' ? subItems(d) : state.sub === 'orders' ? subOrders(d, state) : subReturns(d)));
  };
  paint();
  return h('div.rid-pane', cid, nav, body);
}
const subItems = (d) => h('div.rid-cards', d.orders.filter((o) => o.cur).map((o, i) => productCard(o, i)));
function subOrders(d, state) {
  const from = h('input.inp', { type: 'text', placeholder: 'ДД.ММ.ГГГГ', value: state.from, 'aria-label': 'Дата начала периода' });
  const to = h('input.inp', { type: 'text', placeholder: 'ДД.ММ.ГГГГ', value: state.to, 'aria-label': 'Дата окончания периода' });
  attachCalendar(from, { time: false });
  attachCalendar(to, { time: false });
  const out = h('div.rid-cards');
  const cnt = h('span.rid-cnt');
  const find = () => {
    state.from = from.value;
    state.to = to.value;
    const a = parseD(from.value);
    const b = parseD(to.value);
    if (Number.isNaN(a) || Number.isNaN(b)) return toast('Укажите период в формате ДД.ММ.ГГГГ', 'alarm');
    if (a > b) return toast('Дата начала позже даты окончания', 'alarm');
    const list = d.orders.filter((o) => o.ms >= a && o.ms < b + DAY);
    cnt.textContent = `Найдено заказов: ${list.length}`;
    out.replaceChildren(...(list.length ? list.map((o, i) => productCard(o, i)) : [emptyState('За выбранный период заказов не найдено', { icon: 'calendar' })]));
  };
  for (const el of [from, to]) {
    el.addEventListener('keydown', (e) => e.key === 'Enter' && find());
    el.addEventListener('change', find);
  }
  find();
  return h('div', h('div.rid-period', h('label', h('small', 'Начало периода'), from), h('label', h('small', 'Окончание периода'), to), h('button.btn.btn-primary', { type: 'button', on: { click: find } }, icon('search', 16), 'Найти заказы'), cnt), out);
}
function subReturns(d) {
  if (!d.reqs.length) return emptyState('Заявок на возврат у клиента не найдено', { icon: 'package' });
  const kv = (l, ...v) => h('div.rid-kv', h('small', l), h('div', ...v));
  return h(
    'div.rid-reqs',
    d.reqs.map((q, i) =>
      h(
        'article.rid-rq.' + (q.approved ? 'ok' : 'no'),
        { style: { '--i': i } },
        h('a.rid-rq-img', { href: `https://www.wildberries.ru/catalog/${q.nm}/detail.aspx`, target: '_blank', rel: 'noopener' }, productImg({ nm: q.nm, name: q.name, brand: '' })),
        h(
          'div.rid-rq-b',
          h('div.rid-rq-h', h('h4', q.name), h('span.rid-verdict.' + (q.approved ? 'ok' : 'no'), icon(q.approved ? 'check' : 'cross', 14), q.approved ? 'Одобрено' : 'Отклонено')),
          h('div.rid-pc-g', kv('ШК товара', shkCell(q.shk)), kv('RID', ridCell(q.rid)), kv('Дата заявки', dtstr(q.ms)), kv('Причина возврата', h('b', q.reason))),
          h('p.rid-rq-t', icon('msg', 14), q.text),
          h('div.rid-media', q.photos.length ? thumbs(q.photos) : null, q.video ? h('button.rid-vid', { type: 'button', on: { click: () => videoModal(q.video, q.name) } }, h('span.pl', icon('arrow', 16)), 'Видео клиента') : null, !q.photos.length && !q.video ? h('span.muted', 'Медиафайлы не приложены') : null),
        ),
      ),
    ),
  );
}

// ---------- Страница ----------
export function render(outlet, params) {
  const raw = decodeURIComponent(String(params[0] || '')).trim();
  const root = h('div.rid-page');
  outlet.append(root);
  if (!D.can('rid')) {
    root.append(emptyState('У вашей роли нет доступа к разделу «Информация по RID».', { icon: 'lock', title: 'Данная информация недоступна' }));
    denyModal();
    return;
  }
  const input = h('input.inp.rid-in', { type: 'text', value: raw, placeholder: 'Введите RID, например ' + SAMPLE, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Текущий RID' });
  const open = () => {
    const v = input.value.trim();
    if (!v) return toast('Введите RID', 'alarm');
    if (v === raw) return router.refresh();
    router.go('/rid/' + encodeURIComponent(v));
  };
  input.addEventListener('keydown', (e) => e.key === 'Enter' && open());
  const d = raw ? build(raw) : null;
  root.append(
    h(
      'section.card.spot.rid-hero',
      h('div.rid-eyebrow', icon('link', 15), 'Информация по RID', d ? demoNote() : null),
      h('label.rid-lbl', 'Текущий RID'),
      h('div.rid-form', input, h('button.btn.btn-primary', { type: 'button', title: 'Загрузить / обновить', on: { click: open } }, icon('refresh', 16), raw ? 'Обновить' : 'Найти'), raw ? h('button.btn', { type: 'button', 'data-copy': raw, title: 'Копировать RID' }, icon('copy', 16), 'Копировать') : null),
      d ? h('div.rid-meta', outPill(d.outcome), chip(d.client, { icon: 'user', label: 'Клиент', copy: true }), chip(`${d.items.length} ШК`, { icon: 'hash' }), chip(d.office.short, { icon: 'pin' })) : h('div.rid-hints', h('small', 'Попробуйте:'), h('button.gchip', { type: 'button', on: { click: () => router.go('/rid/' + encodeURIComponent(SAMPLE)) } }, h('span.code', SAMPLE))),
    ),
  );
  if (!d) {
    root.append(h('div.rid-empty', [['История RID', 'Хронология статусов позиции заказа', 'clock'], ['Статус товара на ПВЗ', 'Операции на МХ/ПВЗ', 'pin'], ['Отметки брака', 'Дефекты и фото по товару', 'alert'], ['Заявки на возврат', 'Заявки клиента на возврат товара', 'package']].map(([a, b, ic], i) => h('div.rid-ec', { style: { '--i': i } }, h('span.ic', icon(ic, 22)), h('b', a), h('small', b)))));
    return;
  }
  const state = { sub: 'items', from: dstr(d.ordered - 30 * DAY), to: dstr(d.ordered + 10 * DAY) };
  const host = h('div.rid-host');
  const cache = {};
  const makers = { history: () => tabHistory(d), pvz: () => tabPvz(d), marks: () => tabMarks(d), returns: () => h('div.rid-pane', subReturns(d)) };
  const show = (id) => {
    cache[id] ||= makers[id]();
    host.replaceChildren(h('div.rid-fade', cache[id]));
  };
  const tb = tabs({
    items: [{ id: 'history', label: 'История RID', count: d.history.length }, { id: 'pvz', label: 'Статус товара на ПВЗ', count: d.pvz.length }, { id: 'marks', label: 'Информация об отметках брака', count: d.marks.length }, { id: 'returns', label: 'Заявки на возврат', count: d.reqs.length }],
    value: 'history',
    onChange: show,
  });
  root.append(card({ cls: 'rid-main', spot: false, flush: true, body: [h('div.rid-tabs', tb), host] }));
  show('history');
}
