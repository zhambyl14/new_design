// box көрінісінің жалған жауаптары (hub-harness). Жалған ат / ID ғана.
// Тара бойынша сценарий:
//   5430894738 TBX, 24 товар, 3 декларация (әдепкі)     1002252652 CON, 168 товар (мозаика)
//   1000000001 CON, декларация жоқ                       1000000002 api қатесі
//   1000000003 WMS жоқ                                    1000000004 жүктеу бітпейді
//   1000000005 бірде-бір товар жетпеген (барлығы списан)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const BASE = Date.UTC(2026, 10, 8, 15, 0, 0);
const NAMES = [
  'Цифра на дверь золото 1', 'Органайзер для кухни бамбук', 'Набор контейнеров 5 шт', 'Плед флисовый 150x200', 'Подушка ортопедическая',
  'Ваза керамическая белая', 'Светильник настольный LED', 'Коврик для ванной 50x80', 'Контейнер для хранения 12 л', 'Шторы блэкаут 2 шт',
  'Набор полотенец махровых', 'Корзина плетёная большая', 'Зеркало настенное круглое', 'Часы настенные тихие', 'Лоток для специй',
];
const PVZ = ['50138099', '50099274', '50201177'];
import * as D from '../hub/demo.js';
const EMPS = ['1000012', '1000013', '1000014', '1000015', '1000016'].map((id) => [id, D.empInfo(id, { cc: 'by' }).name]);
const pad = (n) => String(n).padStart(2, '0');
const dt = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}:000`;
};
function rnd(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SCEN = {
  '5430894738': { n: 24, type: 'TBX', mix: { pvz: 13, sold: 3, lost: 2, moved: 1, transit: 3, nohist: 2 } },
  '1002252652': { n: 168, type: 'CON', mix: { pvz: 96, sold: 22, lost: 9, moved: 12, transit: 20, nohist: 9 } },
  '1000000001': { n: 0, type: 'CON', mix: {} },
  '1000000004': { n: 24, type: 'TBX', mix: { pvz: 13, sold: 3, lost: 2, moved: 1, transit: 3, nohist: 2 }, stuck: 9 },
  '1000000005': { n: 14, type: 'TBX', mix: { lost: 14 } },
};

function build(tare, shk) {
  const sc = SCEN[tare] || SCEN['5430894738'];
  const r = rnd(sc.n * 31 + 7);
  const states = Object.entries(sc.mix).flatMap(([k, c]) => Array(c).fill(k));
  for (let i = states.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [states[i], states[j]] = [states[j], states[i]];
  }
  const items = states.map((state, i) => {
    const id = String(50000000000 + ((i + 1) * 7919317 + 12345) % 8999999999);
    const vol = Math.round((300 + r() * 4200) / 10) * 10;
    const t0 = BASE + i * 41e3;
    const pvz = PVZ[i % 3];
    const it = {
      id, sticker: String(id).replace(/^5/, '4'), type: i % 11 === 5 ? 'Вложение' : 'Товар', volume: vol, weight: Math.round(vol * 0.6) * 10,
      dtIn: dt(t0), name: NAMES[i % NAMES.length], ours: false, state, arrival: null, last: null, reason: '',
    };
    return it;
  });
  // біздің ШК: тізімдегі бір товар
  if (shk && items.length) {
    const o = items[Math.min(3, items.length - 1)];
    o.id = shk;
    o.sticker = String(shk).replace(/^5/, '4');
    o.ours = true;
    o.name = NAMES[0];
    o.state = sc.mix.lost ? 'lost' : o.state;
    o.volume = 4200;
  }
  items.forEach((it, i) => {
    const t1 = BASE + i * 41e3 + 6 * 36e5 + (i % 7) * 72e4;
    if (it.state === 'pvz' || it.state === 'sold') {
      it.arrival = { datetime: dt(t1), ms: t1, pvzId: PVZ[i % 3], block: 'ПВЗ ID: 0', mx: `Office ${PVZ[i % 3]}.movement`, status: 'ORG', desc: 'Готов к выдаче' };
      it.last = { datetime: dt(t1), ms: t1, status: it.state === 'sold' ? 'ORS' : 'ORG', desc: it.state === 'sold' ? 'Релиз - Продан' : 'Готов к выдаче', block: 'ПВЗ ID: 0', mx: `Office ${PVZ[i % 3]}.movement`, tare: '' };
    } else if (it.state === 'lost') {
      it.last = { datetime: dt(t1), ms: t1, status: 'WOG', desc: 'Списан', block: 'Минск 5 ID: 374', mx: 'Сортировка в коробки МИН.2', tare: '' };
      it.reason = 'Списан до ПВЗ';
    } else if (it.state === 'moved') {
      it.last = { datetime: dt(t1), ms: t1, status: 'WPU', desc: 'Переупакован', block: 'Минск 5 ID: 374', mx: 'МИН.Упак7', tare: '1002999111' };
      it.reason = 'Перешёл в другую тару';
    } else if (it.state === 'transit') {
      it.last = { datetime: dt(t1), ms: t1, status: 'SMS', desc: 'Отсортирован в СЦ', block: 'Минск 5 ID: 374', mx: 'Сортировка в коробки МИН.2', tare: it.tare };
      it.reason = 'ПВЗ-да әлі жоқ';
    } else if (it.state === 'nohist') it.reason = 'Тарих оқылмады';
  });
  return { sc, items };
}

function decls(tare, sc) {
  if (!sc.n) return [];
  const mk = (key, a, b, qty, cov) => ({ key, start: dt(a), changed: dt(b), startMs: a, changedMs: b, qty, block: 'Минск 5 ID: 374', mx: 'Сортировка в коробки МИН.2', emp: '1000012', covering: cov });
  return [mk('tk1', BASE - 3 * 36e5, BASE - 18e5, 18, false), mk('tk2', BASE - 36e4, BASE + 72e5, sc.n, true), mk('tk3', BASE + 20 * 36e5, BASE + 23 * 36e5, 9, false)];
}

// view-tare хабарында shk жоқ: бағыттан (?r=…&shk= немесе хэш) оқимыз
function shkOfRoute() {
  const r = new URLSearchParams(location.search).get('r') || location.hash.replace(/^#/, '');
  return new URLSearchParams(r.split('?')[1] || '').get('shk') || '';
}

const jobs = new Map();
let seq = 0;

function snap(j) {
  const total = j.items.length;
  const cap = j.sc.stuck ?? total;
  const checked = Math.min(j.checked, cap, total);
  const done = checked >= total && !j.sc.stuck;
  const items = j.items.map((it, i) => (i < checked ? it : { ...it, state: 'checking', arrival: null, last: null, reason: '' }));
  const counts = { total, pvz: 0, sold: 0, lost: 0, moved: 0, transit: 0, nohist: 0, checking: 0 };
  items.forEach((it) => counts[it.state]++);
  counts.reached = counts.pvz + counts.sold;
  const ds = decls(j.tare, j.sc);
  return {
    ok: true, job: j.id, done, checked, total, tare: j.tare, tareType: j.sc.type,
    period: { from: '07.11.2026', to: '09.11.2026' },
    decls: ds, decl: ds.find((d) => d.covering) || ds[0] || null, items, counts,
    error: ds.length ? '' : 'Декларация табылмады',
  };
}

export async function handle(msg) {
  if (msg.type === 'hub-box') {
    if (msg.job) {
      const j = jobs.get(msg.job);
      if (!j) return { ok: false, code: 'empty', error: 'Жұмыс мерзімі өтті' };
      j.checked += Math.max(3, Math.ceil(j.items.length / 5));
      return snap(j);
    }
    const tare = String(msg.tare);
    if (tare === '1000000002') return { ok: false, code: 'api', error: 'WMS API жауап бермеді (HTTP 500)' };
    if (tare === '1000000003') return { ok: false, code: 'no-wms', error: 'WMS беті табылмады' };
    const { sc, items } = build(tare, msg.shk);
    const j = { id: 'hb' + ++seq, tare, sc, items, checked: items.length }; // демо: сразу готово, без ожидания
    jobs.set(j.id, j);
    return snap(j);
  }
  if (msg.type === 'view-tare') {
    await sleep(20);
    const tare = String(msg.tare);
    const { sc, items } = build(tare, shkOfRoute());
    const base = BASE - 3 * 36e5;
    const rows = items.map((it, i) => {
      const e = EMPS[(i * 7 + (i > 9 ? 1 : 0)) % (tare === '1000000001' ? 2 : EMPS.length)];
      const ms = base + i * 97e3 + (i % 4) * 11e4;
      return { datetime: dt(ms), ms, id: it.id, sticker: it.sticker, status: 'SMS', desc: 'Отсортирован в СЦ', block: 'Минск 5 ID: 374', mx: i % 3 ? 'Сортировка в коробки МИН.2' : 'Сортировка в коробки МИН.3', tareType: sc.type, tare, emp: e[0], fio: e[1] };
    });
    if (tare === '1000000005') return { ok: true, rows: [] };
    return { ok: true, rows };
  }
  if (msg.type === 'hub-track') {
    await sleep(60);
    if (String(msg.tare) === '1000000002') return { ok: false, code: 'api', error: 'boxreport жауап бермеді' };
    const mk = (n, name, wh, sticker) => {
      const ms = BASE + n * 36e5 * 2.4;
      const d = new Date(ms);
      return { date: `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`, time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`, ms, sticker, whId: wh, placeName: name };
    };
    return {
      ok: true, url: 'https://boxreport-blr.omega.wbwh.tech/superset/dashboard/tare_tracking/', link: 'https://boxreport-blr.omega.wbwh.tech/superset/dashboard/tare_tracking/?native_filters_key=x',
      rows: [mk(0, 'Выход Сортировка в коробки МИН.2', 8742, ''), mk(1, 'Отгрузка сторонним перевозчиком', 8742, ''), mk(2, 'Принято на ворота 18 MNS6 1', 8742, ''), mk(3, 'Принято на ворота 10 MNS4 1', 8745, ''), mk(4, 'Разгрузка MNS4.Приёмка', 8745, '40125478932')],
    };
  }
  return undefined;
}
