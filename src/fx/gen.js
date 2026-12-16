// Демо-генератор: кез келген ШК-ға (8–13 цифр) тұрақты, шынайыға ұқсас тарих, товар карточкасы және Superset 050 жолдары.
// user 2026-12-15: «не жазсам да история не найдено дейді — 30–40 ШК енгіз». Барлық деректер ойдан шығарылған.
import * as D from '../hub/demo.js';

const hashStr = (s) => [...String(s)].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const p2 = (n, l = 2) => String(n).padStart(l, '0');
const stamp = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}:${p2(d.getMilliseconds(), 3)}`;
};
const pick = (r, a) => a[Math.floor(r() * a.length)];
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));

// Склады (ID — условные)
const WH = {
  by: [
    { n: 'Минск Щомыслицкий', id: 374, c: 'МНЩ' },
    { n: 'Минск Привольный', id: 8112, c: 'МНП' },
    { n: 'Минск 5', id: 375, c: 'МИН' },
    { n: 'Гродно', id: 7351, c: 'ГРД' },
    { n: 'Брест', id: 7360, c: 'БРТ' },
    { n: 'Бобруйск', id: 7380, c: 'БОБР' },
    { n: 'Гомель', id: 7390, c: 'ГОМ' },
  ],
  kz: [
    { n: 'Астана 2', id: 4513, c: 'АСТ2' },
    { n: 'Алматы Атакент 1', id: 1712, c: 'АА1' },
    { n: 'Караганда СЦ', id: 2210, c: 'КРГ' },
    { n: 'Шымкент СЦ', id: 2250, c: 'ШМК' },
  ],
  ru: [
    { n: 'Электросталь', id: 120762, c: 'ЭЛС' },
    { n: 'Коледино', id: 507, c: 'КЛД' },
    { n: 'Подольск', id: 117501, c: 'ПДЛ' },
  ],
};
const STREETS = ['Ленина 5', 'Притыцкого 29', 'Абая 40', 'Кенесары 12', 'Победы 15', 'Сурганова 57', 'Янушкевича 1', 'Брусиловского 5', 'Иманова 41', 'Бараева 7'];
const CITY = { by: ['Минск', 'Гродно', 'Брест', 'Гомель'], kz: ['Астана', 'Алматы', 'Караганда'], ru: ['Москва', 'Подольск'] };
const CARRIERS = ['ООО «ТрансЛогистик»', 'ИП Касымов А.Б.', 'ООО «БелМагистраль»', 'ООО «ЕвроТранзит»', 'ИП Газель Сервис'];

const ITEMS = [
  ['Плед флисовый 150x200', 'Дом · Текстиль', 'HomeTex', 1800],
  ['Наушники беспроводные TWS', 'Электроника · Аудио', 'SoundUp', 450],
  ['Кроссовки мужские беговые', 'Обувь · Мужская', 'RunFast', 4200],
  ['Термос 1 л стальной', 'Дом · Посуда', 'Thermo+', 1600],
  ['Чехол для телефона силиконовый', 'Электроника · Аксессуары', 'CaseLab', 120],
  ['Набор кастрюль 6 предметов', 'Кухня · Посуда', 'КухняПро', 9800],
  ['Пуховик женский удлинённый', 'Одежда · Женская', 'NordWay', 7600],
  ['Игрушка мягкая медведь 60 см', 'Детям · Игрушки', 'ToyLand', 5200],
  ['Лампа настольная LED', 'Дом · Освещение', 'LightHouse', 2100],
  ['Шторы блэкаут 2 шт', 'Дом · Текстиль', 'HomeTex', 2600],
  ['Подушка ортопедическая', 'Дом · Сон', 'SleepWell', 3400],
  ['Органайзер для кухни бамбук', 'Кухня · Хранение', 'Бамбуко', 2400],
  ['Цифра на дверь золото 1', 'Дом · Декор', 'ДомДекор', 320],
  ['Смарт-часы спортивные', 'Электроника · Гаджеты', 'FitTime', 380],
  ['Рюкзак городской 20 л', 'Аксессуары · Сумки', 'UrbanPack', 6100],
  ['Кофемолка электрическая', 'Кухня · Техника', 'КухняПро', 1900],
  ['Джинсы женские прямые', 'Одежда · Женская', 'DenimCo', 1300],
  ['Набор отвёрток 24 предмета', 'Инструменты', 'ToolMax', 900],
  ['Сушилка для белья напольная', 'Дом · Хранение', 'HomeLine', 8800],
  ['Конструктор детский 500 деталей', 'Детям · Конструкторы', 'BrickFun', 3100],
];

// Сценарии (как в тикетах ревизии)
export const SCEN = ['box', 'delivered', 'sold', 'presort', 'net', 'repack', 'wmi', 'ali', 'oprih', 'box', 'delivered', 'net'];
const SCEN_LABEL = { box: 'Коробка → списан', delivered: 'Доставлен и выкуплен', sold: 'Продан → Телепорт → списан', presort: 'Предсортировка → списан', net: 'Сортировка в сетки → списан', repack: 'Переупаковка → списан', wmi: 'Без заказа (WMI) → списан', ali: 'Посылка AliExpress', oprih: 'Списан → оприходован' };

/** Список демо-ШК (36 шт.) — показывается на главной */
export const EXAMPLES = (() => {
  const out = [];
  const used = new Set();
  for (let i = 0; i < 36; i++) {
    let x = hashStr('ex' + i) % 900000000;
    let shk = String(58000000000 + x * 3 + i);
    while (used.has(shk)) shk = String(Number(shk) + 1);
    used.add(shk);
    out.push({ shk, scen: SCEN[i % SCEN.length] });
  }
  out.push({ shk: '53051410869', scen: 'ali' });
  return out;
})();
const FIXED = Object.fromEntries(EXAMPLES.map((e) => [e.shk, e.scen]));
export const scenLabel = (s) => SCEN_LABEL[s] || '';

function country(r, shk) {
  const v = hashStr('cc' + shk) % 10;
  return v < 6 ? 'by' : v < 9 ? 'kz' : 'ru';
}

const cache = new Map();
/** Полная демо-модель ШК (кэш) */
export function model(shk) {
  shk = String(shk);
  if (cache.has(shk)) return cache.get(shk);
  const r = D.rng(hashStr('g' + shk));
  const scen = FIXED[shk] || SCEN[hashStr('s' + shk) % SCEN.length];
  const cc = country(r, shk);
  const whs = WH[cc];
  const home = pick(r, whs);
  let other = pick(r, whs);
  if (other === home) other = whs[(whs.indexOf(home) + 1) % whs.length];
  const city = pick(r, CITY[cc]);
  const pvz = { id: String(50000000 + int(r, 10000, 299999)), name: `ПВЗ ${city} ${pick(r, STREETS)}` };
  const blk = (w) => `${w.n} ID: ${w.id}`;
  const pvzBlk = `${pvz.name} ID: ${pvz.id}`;
  const emp = (k) => {
    const id = String(1000000 + (hashStr('e' + shk + k) % 8999999));
    return { resp: id, fio: D.empInfo(id, { cc }).name };
  };
  const item = ITEMS[hashStr('i' + shk) % ITEMS.length];
  const goods = shk;
  const sticker0 = shk;
  // база: 5–80 дней назад
  const now = Date.now();
  let t = now - int(r, 5, 80) * 864e5 - int(r, 0, 86399) * 1000;
  t = Math.floor(t / 1000) * 1000;
  const step = (minMin, maxMin) => (t += int(r, minMin * 60, maxMin * 60) * 1000 + int(r, 0, 999));
  const rows = [];
  const R = (o) => rows.push({ datetime: stamp(t), ms: t, sticker: sticker0, status: '', desc: '', block: '', mx: '', tareType: '', tare: '', resp: '', fio: '', genericResp: '', genericFio: '', mark: '', ...o });
  const tbx = String(5430000000 + (hashStr('t' + shk) % 999999));
  const con = String(1000000000 + (hashStr('c' + shk) % 9999999));
  const ws1 = String(31000000 + (hashStr('w1' + shk) % 2999999));
  const ws2 = String(31000000 + (hashStr('w2' + shk) % 2999999));
  const car1 = pick(r, CARRIERS);
  const car2 = pick(r, CARRIERS);
  const B = blk(home);
  const O = blk(other);
  const picker = emp('p');

  // общее начало: приёмка, раскладка, сборка
  R({ status: 'RCV', desc: scen === 'ali' ? 'Принят от AliExpress' : 'Принят на складе', block: B, mx: `Приемка ${home.c}.П${int(r, 1, 9)}`, ...emp('a') });
  step(30, 240);
  R({ status: 'WLR', desc: 'Разложен с приемки', block: B, mx: `${home.c}.${p2(int(r, 1, 40))}.${p2(int(r, 1, 20))}.${p2(int(r, 1, 6))}.${p2(int(r, 1, 4))}`, ...emp('b') });
  step(600, 4000);
  R({ status: 'APG', desc: 'Сборка упакованного товара', block: B, mx: `Поток.${home.c}.${int(r, 1, 4)}.${int(r, 1, 3)}`, tareType: 'CON', tare: con, ...emp('c') });
  step(10, 60);
  if (r() < 0.3) {
    R({ status: 'LGR', desc: 'Оклеен ответственным на сортировке', sticker: String(Number(shk) + 101), oldSticker: shk, block: B, mx: `Оклейка ${home.c}.О${int(r, 1, 3)}`, ...emp('l') });
    step(5, 30);
  }

  const shipOut = (tareType, tare, mxSort) => {
    step(10, 50);
    R({ desc: 'Выход с КС ' + mxSort, block: B, mx: 'Выход с КС ' + mxSort, tareType, tare });
    step(60, 300);
    R({ desc: 'Отгрузка сторонним перевозчиком', block: B, mx: `Отгрузка ${home.c}`, tareType, tare, ws: ws1, carrier: car1, to: O });
    step(240, 720);
    R({ desc: 'Принято на ворота', block: O, mx: `Принято на ворота ${int(r, 1, 20)} ${other.c}`, tareType, tare, ws: ws1, carrier: car1, from: B });
  };
  const toPvz = (tareType, tare) => {
    step(60, 400);
    R({ desc: 'Отгрузка', block: O, mx: `Отгрузка ${other.c}`, tareType, tare, ws: ws2, carrier: car2, to: pvzBlk });
    step(240, 900);
    R({ status: 'ORG', desc: 'Готов к выдаче', block: pvzBlk, mx: `Офис ${pvz.id}.перемещение`, tareType, tare, resp: '1000099', fio: 'ПВЗ партнер' });
  };
  const wog = () => {
    step(1440, 6000);
    R({ status: 'WOG', desc: 'Списан', block: 'ID: 0', mx: '', mark: 'wog', resp: '1000004', fio: 'uploader' });
  };

  let kind = 'box';
  if (scen === 'box' || scen === 'delivered' || scen === 'ali' || scen === 'oprih') {
    const mxs = `Сортировка в коробки ${home.c}.${int(r, 1, 12)}`;
    step(20, 120);
    R({ status: 'SMS', desc: 'Отсортирован в СЦ', block: B, mx: mxs, tareType: 'TBX', tare: tbx, ...picker, mark: 'pick' });
    shipOut('TBX', tbx, mxs);
    if (scen === 'box') wog();
    else if (scen === 'oprih') {
      wog();
      step(1440, 4000);
      R({ status: 'OPR', desc: 'Оприходован на склад', block: B, mx: `Приемка ${home.c}.П2`, ...emp('o') });
    } else {
      toPvz('TBX', tbx);
      step(600, 4000);
      R({ status: 'ORS', desc: 'Релиз - Продан', block: pvzBlk, mx: `Офис ${pvz.id}.перемещение`, resp: '1000099', fio: 'ПВЗ партнер' });
    }
    kind = scen === 'box' ? 'box' : '';
  } else if (scen === 'sold') {
    const mxs = `Сортировка в коробки ${home.c}.${int(r, 1, 12)}`;
    step(20, 120);
    R({ status: 'SMS', desc: 'Отсортирован в СЦ', block: B, mx: mxs, tareType: 'TBX', tare: tbx, ...emp('s0') });
    shipOut('TBX', tbx, mxs);
    toPvz('TBX', tbx);
    step(600, 3000);
    R({ status: 'ORS', desc: 'Релиз - Продан', block: pvzBlk, mx: `Офис ${pvz.id}.перемещение`, resp: '1000099', fio: 'ПВЗ партнер' });
    step(1440, 5000);
    R({ status: 'WMI', desc: 'Перемещён без фиксации - Телепорт', block: B, mx: `Пред сортировка МП ${home.c}.${int(r, 1, 6)}`, ...picker, mark: 'pick' });
    wog();
    kind = 'sold';
  } else if (scen === 'presort' || scen === 'net') {
    const mxs = scen === 'net' ? `Сортировка в сетки ${home.c}.${int(r, 200, 520)}` : `Пред сортировка МП ${home.c}.${int(r, 1, 8)}`;
    step(20, 120);
    R({ status: scen === 'net' ? 'SMC' : 'PAP', desc: scen === 'net' ? 'Отсортирован в СЦ в контейнер' : 'Предсортирован после сборки', block: B, mx: mxs, tareType: 'CON', tare: con, ...picker, mark: 'pick' });
    shipOut('CON', con, mxs);
    wog();
    kind = scen;
  } else if (scen === 'repack') {
    step(20, 120);
    const mxs = `Сортировка в коробки ${home.c}.${int(r, 1, 12)}`;
    R({ status: 'SMS', desc: 'Отсортирован в СЦ', block: B, mx: mxs, tareType: 'TBX', tare: tbx, ...emp('r0') });
    shipOut('TBX', tbx, mxs);
    toPvz('TBX', tbx);
    step(1440, 4000);
    R({ status: 'OPS', desc: 'Возврат на склад', block: pvzBlk, mx: `Офис ${pvz.id}.перемещение`, tareType: 'TBX', tare: tbx, resp: '1000099', fio: 'ПВЗ партнер' });
    step(600, 2000);
    R({ status: 'RWP', desc: 'Ожидает упаковки на столе переупаковки', block: O, mx: `${other.c}.СТОЛ_РЕП.П${int(r, 1, 60)}`, ...emp('r1') });
    step(2, 20);
    R({ status: 'SGR', desc: 'Сортировка переупакованного на ПВЗ товара', block: O, mx: `${other.c}.Упак${int(r, 1, 9)}`, tareType: 'CON', tare: con, ...picker, mark: 'pick' });
    wog();
    kind = 'repack';
  } else if (scen === 'wmi') {
    step(20, 120);
    R({ status: 'WMI', desc: 'Перемещён без фиксации - Телепорт', block: B, mx: `Сортировка в коробки ${home.c}.${int(r, 1, 12)}`, ...picker, mark: 'pick' });
    step(1440, 4000);
    R({ status: 'WMI', desc: 'Перемещён без фиксации - Телепорт', block: O, mx: `Пред сортировка ${other.c}.${int(r, 1, 6)}`, ...emp('w2') });
    wog();
    kind = 'wmi';
  }

  const lastPick = rows.filter((x) => x.mark === 'pick').pop();
  const price = item[3] * (0.8 + r() * 0.6);
  const cur = { by: 'BYN', kz: 'KZT', ru: 'RUB' }[cc];
  const k = { by: 0.035, kz: 5.2, ru: 1 }[cc];
  const rnd = (v) => Math.round(v * k * (k < 1 ? 100 : 1)) / (k < 1 ? 100 : 1);
  const woRow = rows.find((x) => x.status === 'WOG');
  const card = {
    nmId: 100000000 + (hashStr('nm' + shk) % 499999999),
    name: item[0],
    brand: item[2],
    category: item[1],
    size: r() < 0.3 ? pick(r, ['S', 'M', 'L', 'XL', '42', '44']) : '0',
    sellerName: `ООО «${item[2]} Трейд»`,
    supplier: { id: String(1100000 + (hashStr('sp' + shk) % 99999)), name: `ИП ${pick(r, ['Иванов', 'Петров', 'Ким', 'Ахметов'])} ${pick(r, 'АБВГДЕ'.split(''))}.${pick(r, 'АБВГДЕ'.split(''))}.`, portal: String(250000000 + (hashStr('pt' + shk) % 9999999)) },
    seller: String(250000000 + (hashStr('pt' + shk) % 9999999)),
    volume: Math.round((300 + r() * 9000) / 10) * 10,
    prices: { site: rnd(price * 1.15), order: rnd(price), avg: rnd(price * 1.05), currency: cur },
    rid: `mp.${(hashStr('rid' + shk).toString(16) + hashStr('rid2' + shk).toString(16) + hashStr('rid3' + shk).toString(16)).padEnd(32, 'a').slice(0, 32)}.r`,
    lost: woRow ? { codes: [{ code: 'EMP', id: lastPick?.resp || '1000004' }], reason: { repack: 'Подмена', wmi: 'Кража (ЧП)' }[scen] || 'Утеря при сортировке', price: rnd(price), dt: woRow.datetime.slice(0, 10) } : { codes: [] },
    pics: int(r, 2, 5),
    goodsId: goods,
  };
  const m = { shk, scen, kind, cc, rows, card, header: { id: goods, name: item[0], sticker: rows.find((x) => x.sticker !== shk)?.sticker || '' }, pick: lastPick ? { datetime: lastPick.datetime, mx: lastPick.mx, block: lastPick.block } : {}, home, other, pvz };
  cache.set(shk, m);
  return m;
}

/** Superset 050 строки из истории (погрузка / выгрузка + сортировки) */
export function ss050(shk) {
  const m = model(shk);
  const iso = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  };
  const off = (b) => {
    const mm = String(b || '').match(/^(.*) ID: (\d+)$/);
    return mm ? [mm[2], mm[1]] : ['N/A', 'N/A'];
  };
  return m.rows
    .filter((x) => x.tare)
    .map((x, i) => {
      const [oid, oname] = off(x.block);
      const [did, dname] = off(x.to || x.block);
      const st = /Отгрузка/.test(x.desc) ? 'Погружен в машину до СЦ' : /ворота/.test(x.desc) ? 'Принят на СЦ' : x.desc;
      return [iso(x.ms), shk, x.status || 'N/A', st, x.mx, x.tare, x.ws || 'N/A', x.resp || 'N/A', oid, oname, did, dname, 'N/A', x.status === 'ORG' ? m.card.rid : 'N/A', String(9000 + i)];
    });
}

export const isShk = (s) => /^\d{8,13}$/.test(String(s || ''));

/** Superset 015.6 «Детализация отгрузки» для ПЛ из истории сгенерированного ШК: тот же склад / перевозчик / тара */
export function ws0156(shk, ws) {
  const m = model(shk);
  const legs = m.rows.filter((x) => x.ws === String(ws));
  const ld = legs.find((x) => /Отгрузка/.test(x.desc));
  const ul = legs.find((x) => /ворота|Готов/.test(x.desc));
  if (!ld) return null;
  const r = D.rng(hashStr('ws' + ws));
  const off = (b) => {
    const mm = String(b || '').match(/^(.*) ID: (\d+)$/);
    return mm ? [mm[2], mm[1]] : ['', String(b || '')];
  };
  const [lid, lname] = off(ld.block);
  const toB = ld.to || ul?.block || '';
  const [uid, uname] = off(toB);
  const iso = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  };
  const n = int(r, 12, 34);
  const ttn = 'TTN-' + int(r, 10000, 99999);
  const ship = String(7700000 + int(r, 0, 99999));
  const inn = String(190000000 + int(r, 0, 9999999));
  const supId = String(1150000 + (hashStr(ld.carrier) % 9999));
  const isPvz = /ПВЗ/.test(uname);
  return Array.from({ length: n }, (_, i) => [
    String(i + 1), i === 0 ? ld.tare : String(Number(ld.tare) + 13 * (i + 1)), ship, ttn, String(ws), supId, ld.carrier || 'ООО Перевозчик', inn,
    lid, lname, 'СЦ', uid, uname, isPvz ? 'ПВЗ' : 'СЦ', iso(ld.ms), isPvz ? 'Последняя миля' : 'Магистраль', 'Межсклад', iso((ul || ld).ms),
  ]);
}
