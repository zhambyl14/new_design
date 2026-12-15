// emp көрінісінің жалған жауаптары (hub-harness): view-picks, view-picks-mx, view-volumes.
// Барлық ат / ID жалған. Жолдар терезе ішінде детерминді PRNG-мен жасалады.
// Арнайы сотрудниктер: 1000003 бос, 1000004 no-wms қатесі, 1000009 ортақ аккаунт арқылы (via: 'shared'), 1000010 баяу (2.5 с).

import * as D from '../hub/demo.js';
const LEGACY = {
  1000001: 'Иванов Иван Иванович',
  1000002: 'Петров Пётр Петрович',
  1000005: 'Сидорова Анна Сергеевна',
  1000006: 'Ким Алексей Викторович',
  1000007: 'Ахметова Айгерим Ерлановна',
  1000008: 'Нурланов Тимур Асханович',
  1000009: 'Козлов Дмитрий Олегович',
  1000010: 'Волкова Мария Игоревна',
};
const NAMES = new Proxy({}, { get: (_, id) => (typeof id === 'string' && /^\d+$/.test(id) ? D.empInfo(id, { cc: 'by' }).name : undefined) });
const MXS = [
  'Сортировка в коробки МИН.2',
  'Сортировка в коробки МИН.3',
  'Пред сортировка МП МИН.1',
  'Сортировка в сетки МИН.208',
  'Пред сортировка в СЦ МИН.4',
];
const TARES = ['5430894738', '5430894741', '1002252652', '1002432216', '5430894800', '1001109655'];
const STATUSES = [
  ['SMS', 'Отсортирован в СЦ'],
  ['SMS', 'Отсортирован в СЦ'],
  ['SMS', 'Отсортирован в СЦ'],
  ['PAP', 'Предсортирован после сборки'],
  ['SMC', 'Отсортирован в СЦ в контейнер'],
  ['WMI', 'Перемещён без фиксации - Телепорт'],
  ['SGR', 'Сортировка переупакованного на ПВЗ товара'],
  ['ORG', 'Готов к выдаче'],
];
const ITEMS = [
  'Цифра на дверь золото 1',
  'Органайзер для кухни бамбук',
  'Набор контейнеров 5 шт',
  'Плед флисовый 150x200',
  'Зеркало настенное круглое 60 см',
  'Шторы блэкаут 2 шт',
  'Коврик придверный резиновый',
  'Лампа настольная LED',
  'Подушка ортопедическая',
  'Вешалка напольная металлическая',
  'Корзина для белья складная',
  'Полка угловая навесная',
  'Ваза керамическая белая',
  'Постельное белье сатин 2 спальное',
  'Сушилка для белья напольная',
];

const p2 = (n) => String(n).padStart(2, '0');
function prng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const hash = (str) => [...String(str)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
const stamp = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}:${String(d.getMilliseconds()).padStart(3, '0')}`;
};
const winMs = (w) => [Date.parse(`${w.pbDate}T${w.pbTime}`), Date.parse(`${w.peDate}T${w.peTime}`)];
const idOf = (ms, k) => String(50000000000 + ((ms / 1000 + k * 7919) % 9999999999 | 0)).padStart(11, '5');

/** Терезе ішіндегі пиктер: топтасып келеді (пакеттер), аралығы 6–40 с */
function makeRows(seed, [a, b], { mxs = MXS, emp = '', withFio = false, multiEmp = false } = {}) {
  const rnd = prng(seed);
  const rows = [];
  let t = a + rnd() * 20000;
  let k = 0;
  let mx = mxs[0];
  let tare = TARES[0];
  while (t < b && rows.length < 1400) {
    if (rnd() < 0.12) mx = mxs[(rnd() * mxs.length) | 0];
    if (rnd() < 0.08) tare = TARES[(rnd() * TARES.length) | 0];
    const burst = rnd() < 0.25;
    t += burst ? 1500 + rnd() * 3500 : 6000 + rnd() * 34000;
    if (t >= b) break;
    const st = STATUSES[(rnd() * STATUSES.length) | 0];
    const id = idOf(t, k++);
    const e = multiEmp ? String(1000001 + ((rnd() * 5) | 0)) : emp;
    const r = {
      datetime: stamp(Math.round(t)),
      ms: Math.round(t),
      id,
      sticker: rnd() < 0.5 ? id : String(Number(id) + 1000),
      status: st[0],
      desc: st[1],
      block: 'Минск 5 ID: 374',
      mx,
      tareType: 'TBX',
      tare: st[0] === 'WMI' ? '' : tare,
      emp: e,
    };
    if (withFio) r.fio = NAMES[e] || '';
    rows.push(r);
  }
  return rows;
}

export function handle(msg) {
  if (msg.type === 'view-picks') {
    const emp = String(msg.emp);
    const [a, b] = winMs(msg.w);
    if (emp === '1000004') return { ok: false, code: 'no-wms', error: '' };
    if (emp === '1000003') return { ok: true, fio: NAMES[emp] || 'Ержанов Ержан Ержанович', rows: [] };
    const res = () => {
      const rows = makeRows(hash(emp) + Math.floor(a / 600000), [a, b], { emp });
      if (emp === '1000009') {
        rows.forEach((r) => (r.mx = 'Сортировка в сетки МИН.208'));
        return { ok: true, fio: NAMES[emp], rows, via: 'shared', places: ['Сортировка в сетки МИН.208', 'Пред сортировка МП МИН.1'] };
      }
      return { ok: true, fio: NAMES[emp] || 'Сотрудник ' + emp, rows };
    };
    if (emp === '1000010') return new Promise((r) => setTimeout(() => r(res()), 2500));
    return res();
  }
  if (msg.type === 'view-picks-mx') {
    const mx = String(msg.mx || '');
    const [a, b] = winMs(msg.w);
    if (/^Пусто/i.test(mx)) return { ok: false, code: 'mx-none' };
    if (mx === 'Сортировка в сетки') return { ok: false, code: 'mx-many', options: ['Сортировка в сетки МИН.208', 'Сортировка в сетки МИН.209', 'Сортировка в сетки МИН.210'] };
    const rows = makeRows(hash(mx) + Math.floor(a / 600000), [a, b], { mxs: [mx], withFio: true, multiEmp: true });
    return { ok: true, place: { id: 4401, name: mx, wh: 374 }, rows };
  }
  if (msg.type === 'view-volumes') {
    const vols = {};
    for (const it of msg.items || []) {
      const h = hash(it.id);
      vols[it.id] = { volume: 150 + (h % 9500), weight: 100 + (h % 3000), name: ITEMS[h % ITEMS.length] + ' · ' + (h % 97) };
    }
    return { ok: true, vols };
  }
  return undefined;
}

// ?seq=<css1>|<css2>|…: селекторларды бірінен соң бірін басады (екі қадамдық сценарийлер: қойынды -> ±10 мин, ПЛ іздеу ...)
{
  const seq = (new URLSearchParams(location.search).get('seq') || '').split('|').filter(Boolean);
  let i = 0;
  const tick = () => {
    if (i >= seq.length) return;
    const el = document.querySelector(seq[i]);
    if (el) {
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
      i++;
    }
    setTimeout(tick, 250);
  };
  if (seq.length) setTimeout(tick, 400);
}
