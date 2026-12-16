// ШК көрінісінің жалған жауаптары (hub-harness). Барлық ат / ID ойдан шығарылған.
// ШК: 56790516772 коробка (негізгі мысал) · 52699217157 продан · 44444444444 ұзақ маршрут (айналдыру) · 22222222222 екі станция
//      33333333333 бір станция · 11111111111 қате (no-wms) · 55555555555 толық түр қатесі · 66666666666 түр өте баяу
import { boxCounts } from '../lib/hubcore.js';
import * as boxfx from './box.js';
import * as G from './gen.js';

const parse = (s) => {
  const m = s.match(/(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):(\d{2}):(\d{3})/);
  return new Date(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6], +m[7]).getTime(); // L.parseDT-дегідей жергілікті уақыт
};
const R = (dt, o = {}) => ({
  datetime: dt, ms: parse(dt), sticker: '', status: '', desc: '', block: '', mx: '', tareType: '', tare: '', resp: '', fio: '', genericResp: '', genericFio: '', mark: '', ...o,
});
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

const P = {
  ivan: { resp: '1000001', fio: 'Иванов Иван Иванович' },
  anna: { resp: '1000002', fio: 'Петрова Анна Сергеевна' },
  sid: { resp: '1000003', fio: 'Сидоров Сидор Петрович' },
  olga: { resp: '1000005', fio: 'Кузнецова Ольга Игоревна' },
  shared: { resp: '1000099', fio: 'Иванов Иван Иванович', genericResp: '4883969', genericFio: 'WBWH WORLD BLR' },
};
const AA1 = 'Алматы Атакент 1 ID: 3201';
const KRG = 'Караганда СЦ ID: 2210';
const AST = 'Астана 2 ID: 4513';
const PVZ = 'ПВЗ Астана Кенесары 12 ID: 50138099';
const TARE = '5430894738';
const mv = (dt, desc, mx, block, o = {}) => R(dt, { desc, mx, block, tareType: 'TBX', tare: TARE, ...o });

// ---------- ШК 56790516772: коробка, 4 станция, соңында WOG ----------
const CAR1 = 'ООО «ТрансЛогистик»';
const CAR2 = 'ИП Касымов А.Б.';
const BOX_ROWS = [
  R('03.09.2026 09:12:30:100', { sticker: '56790516772', status: 'RCV', desc: 'Принят на складе', block: AA1, mx: 'Приемка АА1.П3', ...P.sid }),
  R('03.09.2026 11:40:12:500', { sticker: '56790516772', status: 'WLR', desc: 'Разложен с приемки', block: AA1, mx: 'АА1.12.04.03.02', ...P.anna }),
  R('04.09.2026 15:02:44:300', { sticker: '57990001122', oldSticker: '56790516772', status: 'LGR', desc: 'Оклеен ответственным на сортировке', block: AA1, mx: 'Оклейка АА1.О2', ...P.anna }),
  R('05.09.2026 10:05:17:000', { sticker: '58231100456', oldSticker: '57990001122', status: 'ORA', desc: 'Перестикерован после автоотмены', block: AA1, mx: 'Оклейка АА1.О2', ...P.sid }),
  R('06.09.2026 16:21:49:840', { sticker: '58231100456', status: 'SMS', desc: 'Отсортирован в СЦ', block: AA1, mx: 'Сортировка в коробки АА1.6', tareType: 'TBX', tare: TARE, ...P.ivan, mark: 'pick' }),
  mv('06.09.2026 16:44:02:000', 'Выход с КС Сортировка в коробки АА1.6', 'Выход с КС Сортировка в коробки АА1.6', AA1),
  mv('06.09.2026 19:05:11:000', 'Отгрузка сторонним перевозчиком', 'Отгрузка АА1', AA1, { ws: '32862563', carrier: CAR1, to: KRG }),
  mv('07.09.2026 01:30:25:000', 'Принято на ворота', 'Принято на ворота 5', KRG, { ws: '32862563', carrier: CAR1, from: AA1 }),
  mv('07.09.2026 03:10:00:000', 'Отгрузка', 'Отгрузка КРГ', KRG, { ws: '32870011', carrier: CAR2, to: AST }),
  mv('07.09.2026 14:20:40:000', 'Принято на ворота', 'Принято на ворота 2', AST, { ws: '32870011', carrier: CAR2, from: KRG }),
  R('08.09.2026 09:00:00:000', { status: 'WOG', desc: 'Списан', block: 'ID: 0', mark: 'wog', resp: '1000004', fio: 'Смирнов Пётр Андреевич' }),
];
const BOX_EX_ROWS = [
  R('05.09.2026 10:00:00:000', { sticker: '57110030031', status: 'RCV', desc: 'Принят на складе', block: AA1, mx: 'Приемка АА1.П3', ...P.sid }),
  R('06.09.2026 16:21:20:100', { sticker: '57110030031', status: 'SMS', desc: 'Отсортирован в СЦ', block: AA1, mx: 'Сортировка в коробки АА1.6', tareType: 'TBX', tare: TARE, ...P.ivan, mark: 'pick' }),
  mv('06.09.2026 19:05:11:000', 'Отгрузка сторонним перевозчиком', 'Отгрузка АА1', AA1),
  mv('07.09.2026 14:20:40:000', 'Принято на ворота', 'Принято на ворота 2', AST),
  R('07.09.2026 05:33:40:000', { sticker: '57110030031', status: 'ORG', desc: 'Готов к выдаче', block: PVZ, mx: 'Office 50138099.movement', tareType: 'TBX', tare: TARE, mark: 'next', ...P.shared }),
].sort((a, b) => a.ms - b.ms);

const BOX_FULL = {
  kind: 'box',
  unsure: false,
  example: { ok: true, shk: '57110030031', wmsId: '55501234567', valid: true, volume: 1850, where: 'pvz', block: PVZ, mx: 'Office 50138099.movement', status: 'ORG', desc: 'Готов к выдаче', datetime: '07.09.2026 05:33:40:000', pvzId: '50138099' },
  ex: { shk: '57110030031', header: { id: '55501234567', name: 'Цифра на дверь серебро 2', sticker: '57110030031' }, via: 'api', rows: BOX_EX_ROWS },
  checks: [{ code: 'wog', ok: true }, { code: 'mx', ok: true }, { code: 'tbx', ok: true }, { code: 'tele', ok: true }, { code: 'decl', ok: true }, { code: 'ex', ok: true }],
  fails: [],
};

// ---------- ШК 52699217157: Продан → Телепорт ----------
const PVZ2 = 'ПВЗ Алматы Абая 40 ID: 50210044';
const SOLD_ROWS = [
  R('20.09.2026 10:05:00:000', { status: 'ORG', desc: 'Готов к выдаче', block: PVZ2, mx: 'Office 50210044.movement' }),
  R('21.09.2026 12:30:10:000', { status: 'ORS', desc: 'Релиз - Продан', block: PVZ2, mx: 'Office 50210044.movement' }),
  R('23.09.2026 09:44:21:300', { status: 'WMI', desc: 'Перемещён без фиксации - Телепорт', block: AA1, mx: 'Пред сортировка МП АА1.4', ...P.olga, mark: 'pick' }),
  R('25.09.2026 18:17:03:670', { status: 'WOG', desc: 'Списан', block: 'ID: 0', mark: 'wog' }),
];
const SOLD_FULL = {
  kind: 'sold',
  unsure: false,
  example: { ok: true, shk: '52699217180', wmsId: '', valid: true, volume: 2400, where: 'self', block: AA1, mx: 'Пред сортировка МП АА1.4', status: 'PAP', desc: 'Предсортирован после сборки', datetime: '23.09.2026 09:45:03:000', dSec: 42 },
  ex: {
    shk: '52699217180',
    header: { id: '52699217180', name: 'Шкаф для обуви 3 секции', sticker: '' },
    via: 'api',
    rows: [R('23.09.2026 09:45:03:000', { status: 'PAP', desc: 'Предсортирован после сборки', block: AA1, mx: 'Пред сортировка МП АА1.4', ...P.olga, mark: 'pick' })],
  },
  checks: [{ code: 'ors', ok: true }, { code: 'org', ok: true }, { code: 'noret', ok: true }, { code: 'rid', ok: false }],
  fails: [],
};

// ---------- ШК 44444444444: ұзақ маршрут ----------
function longRows() {
  const whs = ['Алматы Атакент 1 ID: 3201', 'Алматы Цех ID: 3300', 'Караганда СЦ ID: 2210', 'Астана 2 ID: 4513', 'Астана 3 ID: 4514', 'Кокшетау СЦ ID: 2401', 'Петропавловск ID: 2402', 'Костанай ID: 2403', 'Рудный ID: 2404', 'Челябинск ID: 7001', 'Екатеринбург ID: 7002'];
  const rows = [R('01.09.2026 08:00:00:000', { status: 'RCV', desc: 'Принят на складе', block: whs[0], mx: 'Приемка 1', ...P.sid })];
  const tares = ['5430894738', '5430894738', '5430900011', '5430900011', '5430911022', '5430911022', '5430922033', '5430922033', '5430933044', '5430933044'];
  whs.forEach((b, i) => {
    const day = 2 + i;
    const dd = String(day).padStart(2, '0');
    const tare = tares[Math.min(i, tares.length - 1)];
    rows.push(R(`${dd}.09.2026 06:10:00:000`, { desc: 'Принято на ворота', mx: `Принято на ворота ${i + 1}`, block: b, tareType: 'TBX', tare }));
    if (i === 0) rows.push(R(`${dd}.09.2026 10:20:00:000`, { status: 'SMS', desc: 'Отсортирован в СЦ', block: b, mx: 'Сортировка в коробки АА1.2', tareType: 'TBX', tare, ...P.ivan, mark: 'pick' }));
    rows.push(R(`${dd}.09.2026 18:40:00:000`, { desc: 'Отгрузка', mx: `Отгрузка ${i + 1}`, block: b, tareType: 'TBX', tare }));
  });
  rows.push(R('16.09.2026 09:00:00:000', { status: 'WOG', desc: 'Списан', block: 'ID: 0', mark: 'wog' }));
  return rows;
}

const TWO_ROWS = [
  R('10.09.2026 09:00:00:000', { status: 'RCV', desc: 'Принят на складе', block: AA1, mx: 'Приемка АА1.П1', ...P.sid }),
  R('10.09.2026 12:30:00:000', { status: 'SMS', desc: 'Отсортирован в СЦ', block: AA1, mx: 'Сортировка в коробки АА1.3', tareType: 'TBX', tare: '5430777001', ...P.anna, mark: 'pick' }),
  R('11.09.2026 08:00:00:000', { status: 'WOG', desc: 'Списан', block: 'ID: 0', mark: 'wog' }),
  R('14.09.2026 10:30:00:000', { status: 'OPR', desc: 'Оприходован на склад', block: AA1, mx: 'Приемка АА1.П1', ...P.sid }),
];
const ONE_ROWS = TWO_ROWS.slice(0, 2).map((r) => ({ ...r, mark: r.mark === 'pick' ? 'pick' : '' }));

const header = (id, name) => ({ id, name, sticker: id === '56790516772' ? '' : id });

function single(shk) {
  switch (shk) {
    case '56790516772': return { ok: true, kind: 'box', pick: { datetime: '06.09.2026 16:21:49:840', mx: 'Сортировка в коробки АА1.6', block: AA1 }, wo: { shk, header: { id: '56790516772', name: 'Цифра на дверь золото 1', sticker: '' }, via: 'api', rows: BOX_ROWS }, ex: null };
    case '52699217157': return { ok: true, kind: 'sold', pick: { datetime: '23.09.2026 09:44:21:300', mx: 'Пред сортировка МП АА1.4', block: AA1 }, wo: { shk, header: { id: '52699217157', name: 'Органайзер для кухни бамбук', sticker: '52699217157' }, via: 'api', rows: SOLD_ROWS }, ex: null };
    case '44444444444': return { ok: true, kind: 'repack', pick: { datetime: '02.09.2026 10:20:00:000', mx: 'Сортировка в коробки АА1.2', block: AA1 }, wo: { shk, header: header(shk, 'Набор контейнеров для еды 5 шт'), via: 'api', rows: longRows() }, ex: null };
    case '22222222222': return { ok: true, kind: 'presort', pick: {}, wo: { shk, header: header(shk, 'Плед флисовый 150x200'), via: 'api', rows: TWO_ROWS }, ex: null };
    case '33333333333': return { ok: true, kind: '', pick: {}, wo: { shk, header: header(shk, ''), via: 'api', rows: ONE_ROWS }, ex: null };
    case '11111111111': return { ok: false, code: 'no-wms', error: 'WMS ашық емес' };
    case '55555555555': return { ok: true, kind: 'net', pick: {}, wo: { shk, header: header(shk, 'Лампа настольная светодиодная'), via: 'api', rows: TWO_ROWS }, ex: null };
    case '66666666666': return { ok: true, kind: '', pick: {}, wo: { shk, header: header(shk, 'Рюкзак городской 20 л'), via: 'api', rows: BOX_ROWS }, ex: null };
    default: {
      if (!G.isShk(shk)) return { ok: true, kind: '', pick: {}, wo: { shk, header: header(shk, ''), via: 'api', rows: [] }, ex: null };
      const m = G.model(shk);
      return { ok: true, kind: m.kind, pick: m.pick, wo: { shk, header: m.header, via: 'api', rows: m.rows.map((x) => ({ ...x })) }, ex: null };
    }
  }
}

async function full(shk) {
  if (shk === '56790516772') return { ...single(shk), ...BOX_FULL };
  if (shk === '52699217157') return { ...single(shk), ...SOLD_FULL };
  if (shk === '44444444444') return { ...single(shk), kind: 'repack', unsure: true, example: { ok: true, shk: '', where: 'none', reason: 'Раскладка табылмады' }, ex: null, checks: [{ code: 'pack', ok: true }, { code: 'con', ok: false }, { code: 'ex', ok: false }], fails: [] };
  if (shk === '55555555555') return { ok: false, code: 'api', error: 'WMS API жауап бермеді (HTTP 502)' };
  if (shk === '66666666666') {
    await delay(60000);
    return { ...single(shk), ...BOX_FULL };
  }
  if (shk === '22222222222') await delay(400);
  return { ...single(shk), kind: single(shk).kind, example: { ok: true, shk: '', where: 'none' }, ex: null, checks: [], fails: [] };
}

// ---------- v0.22.0: товар карточкасы, Superset 050 / 015.6, сотрудник пиктері ----------
const WO_MS = (dt) => parse(dt);
const CARD = {
  '56790516772': {
    nmId: 187654321, skuId: 4455667, name: 'Цифра на дверь золото 1', brand: 'ДомДекор', category: 'Дом · Декор · Таблички', size: '0', sellerName: 'ООО «ДомДекор Трейд»',
    supplier: { id: '1158600', name: 'ИП Тестов Т.Т.', portal: '250012345' }, seller: '250012345', volume: 320, prices: { site: 1290, order: 1190, avg: 1240, currency: 'KZT' }, rid: 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r',
    lost: { codes: [{ code: 'EMP', id: '1000004' }], reason: 'Утеря при сортировке', price: 5000, dt: '08.09.2026' }, pics: 4,
    wo: [
      { kind: 'wo', to: { id: '1000004', cc: 'kz' }, amount: 5000, cc: 'kz', at: WO_MS('08.09.2026 09:00:00:000'), by: 'Нурланов А.' },
      { kind: 'rewo', to: { id: '1000001', cc: 'kz' }, amount: 5000, cc: 'kz', at: WO_MS('10.09.2026 11:20:00:000'), by: 'Ахметова Д.' },
    ],
  },
  '52699217157': {
    nmId: 99887766, name: 'Органайзер для кухни бамбук', brand: 'Бамбуко', category: 'Кухня · Хранение', sellerName: 'ООО «Пример»', supplier: { id: '1170000', name: 'ООО Пример', portal: '310000001' }, seller: '310000001', volume: 2400,
    prices: { site: 4990, order: 4590, avg: 4700, currency: 'KZT' }, rid: 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r', lost: { codes: [], price: 4590 }, pics: 3,
    wo: [
      { kind: 'wo', to: { code: 'PPV', name: 'Партнёрский ПВЗ' }, amount: 4590, cc: 'kz', at: WO_MS('25.09.2026 18:17:03:670'), by: 'Система' },
      { kind: 'rewo', to: { id: '1000005', cc: 'kz' }, amount: 4590, cc: 'kz', at: WO_MS('27.09.2026 10:00:00:000'), by: 'Ахметова Д.' },
      { kind: 'annul', to: null, amount: 4590, cc: 'kz', at: WO_MS('29.09.2026 15:40:00:000'), by: 'Касымов Б.' },
    ],
  },
};
const ssIso = (dt) => {
  const m = dt.match(/(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):(\d{2})/);
  return `${m[3]}-${m[2]}-${m[1]} ${m[4]}:${m[5]}:${m[6]}`;
};
const SS_COLS = ['Время события', 'ШК', 'Код статуса', 'Статус', 'МХ', 'transfer_box_id', 'Путевой лист', 'employee_id', 'Код офиса', 'Офис', 'Код офиса назначения', 'Офис назначения', 'srid', 'rid', 'Код МХ'];
const SS_050 = {
  '56790516772': [
    ['06.09.2026 16:21:50', '56790516772', 'SMS', 'Отсортирован в СЦ', 'Сортировка в коробки АА1.6', TARE, 'N/A', '1000001', '3201', 'Алматы Атакент 1', '50138099', 'ПВЗ Астана Кенесары 12', 'N/A', 'N/A', '9001'],
    ['06.09.2026 19:05:11', '56790516772', 'N/A', 'Погружен в машину до СЦ', 'Отгрузка АА1', TARE, '32862563', 'N/A', '3201', 'Алматы Атакент 1', '2210', 'Караганда СЦ', 'N/A', 'N/A', '9002'],
    ['07.09.2026 01:30:25', '56790516772', 'N/A', 'Принят на СЦ', 'Принято на ворота 5', TARE, '32862563', 'N/A', '2210', 'Караганда СЦ', '4513', 'Астана 2', 'N/A', 'N/A', '9003'],
    ['07.09.2026 03:10:00', '56790516772', 'N/A', 'Погружен в машину до СЦ', 'Отгрузка КРГ', TARE, '32870011', 'N/A', '2210', 'Караганда СЦ', '4513', 'Астана 2', 'N/A', 'N/A', '9004'],
    ['07.09.2026 14:20:40', '56790516772', 'N/A', 'Принят на СЦ', 'Принято на ворота 2', TARE, '32870011', 'N/A', '4513', 'Астана 2', '50138099', 'ПВЗ Астана Кенесары 12', 'N/A', 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r', '9005'],
  ],
};
const WS_COLS = ['№', 'Коробка', 'Отгрузка', 'ТТН', 'ПЛ', 'Поставщика id', 'Поставщик', 'ИНН', 'Офис id погрузки', 'Офис погрузки', 'Тип офиса погрузки', 'Офис id разгрузки', 'Офис разгрузки', 'Тип офиса разгрузки', 'Дата погрузки', 'Направление', 'Тип отгрузки', 'Дата разгрузки'];
const wsTable = (ws) =>
  Array.from({ length: 14 }, (_, i) => [
    String(i + 1), i === 3 ? TARE : String(5430800000 + i * 13), '7700112', 'TTN-55012', ws, '1158681', 'ООО Перевозчик Тест', '190000000001', '3201', 'Алматы Атакент 1', 'СЦ', '2210', 'Караганда СЦ', 'СЦ',
    '2026-09-06 19:05:11', 'Магистраль', 'Межсклад', '2026-09-07 01:30:25',
  ]);
const NEAR_PICKS = [
  ['06.09.2026 16:09:02:100', '57110030101', '', 'Сортировка в коробки АА1.4', '5430800011', 'TBX'],
  ['06.09.2026 16:14:40:500', '57110030102', '57110030902', 'Сортировка в коробки АА1.6', TARE, 'TBX'],
  ['06.09.2026 16:19:12:000', '57110030103', '', 'Сортировка в коробки АА1.6', TARE, 'TBX'],
  ['06.09.2026 16:21:49:840', '56790516772', '', 'Сортировка в коробки АА1.6', TARE, 'TBX'],
  ['06.09.2026 16:22:31:300', '57110030104', '', 'Сортировка в коробки АА1.2', '5430800022', 'TBX'],
  ['06.09.2026 16:30:05:000', '57110030105', '', 'Сортировка в коробки АА1.6', TARE, 'TBX'],
].map(([dt, id, sticker, mx, tare, tareType]) => ({ datetime: dt, ms: parse(dt), id, sticker, status: 'SMS', desc: 'Отсортирован в СЦ', block: AA1, mx, tareType, tare, emp: '1000001' }));

// ортақ пиктер генераторы: сол сотрудник, ~1 пик / 70 с, абсолют минутаға байланған (терезелер қабаттасса бірдей)
const hsh = (str) => [...String(str)].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const nxt = (x) => (Math.imul(x ^ (x >>> 15), 2246822519) + 374761393) >>> 0;
function sharedPicks(emp, a, b) {
  const out = [];
  const step = 60e3;
  const mxs = ['Сортировка в коробки АА1.6', 'Сортировка в коробки АА1.6', 'Сортировка в коробки АА1.4', 'Сортировка в коробки АА1.2'];
  const tares = [TARE, TARE, '5430800011', '5430800022'];
  const names = ['Цифра на дверь серебро', 'Коврик придверный', 'Лампа настольная LED', 'Шторы блэкаут', 'Подушка ортопедическая', 'Термос 1 л', 'Чехол для телефона', 'Набор кастрюль', 'Кофемолка'];
  for (let m = Math.floor(a / step); m * step <= b; m++) {
    let x = nxt(hsh(emp) ^ (m * 2654435761));
    if (x % 100 > 80) continue;
    x = nxt(x);
    const ms = m * step + (x % 50000) + 1000;
    if (ms < a || ms > b) continue;
    x = nxt(x);
    const k = x % 4;
    const id = String(57200000000 + (nxt(x ^ 99) % 800000000));
    const d = new Date(ms);
    const p2 = (n, l = 2) => String(n).padStart(l, '0');
    out.push({ datetime: `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}:${p2(d.getMilliseconds(), 3)}`, ms, id, sticker: x % 3 ? '' : String(Number(id) + 4321), status: 'SMS', desc: 'Отсортирован в СЦ', block: AA1, mx: mxs[k], tareType: 'TBX', tare: tares[k], emp, name: names[(x >> 3) % names.length] });
  }
  return out;
}

async function v22(msg) {
  switch (msg?.type) {
    case 'hub-card': {
      const c = CARD[String(msg.shk)] || (G.isShk(msg.shk) ? { ...G.model(msg.shk).card, ali: G.model(msg.shk).scen === 'ali' } : null);
      if (!c) return { ok: false, code: 'empty', error: 'WMS-те товар туралы дерек жоқ' };
      return { ok: true, goodsId: String(msg.shk), sticker: '', pics: 3, ...c };
    }
    case 'hub-ss': {
      if (msg.report === '050') {
        const gen = G.isShk(msg.value) && !SS_050[String(msg.value)];
        const rows = gen ? null : SS_050[String(msg.value)];
        if (gen) return { ok: true, cols: SS_COLS, labels: SS_COLS, rows: G.ss050(String(msg.value)), link: '' };
        if (String(msg.value) === '11111111111') return { ok: false, code: 'login', error: 'do-superset.wb.ru-ға кіру керек' };
        return { ok: true, cols: SS_COLS, labels: SS_COLS, rows: (rows || []).map((r) => [ssIso(r[0]), ...r.slice(1)]), link: 'https://do-superset.wb.ru/superset/dashboard/report_050/?native_filters_key=demo' };
      }
      if (msg.report === '0156') {
        if (String(msg.value) === '11111111') return { ok: false, code: 'login', error: 'do-superset.wb.ru-ға кіру керек' };
        const gw = G.isShk(msg.shk) ? G.ws0156(String(msg.shk), String(msg.value)) : null;
        if (gw) return { ok: true, cols: WS_COLS, labels: WS_COLS, rows: gw, link: '' };
        return { ok: true, cols: WS_COLS, labels: WS_COLS, rows: wsTable(String(msg.value)), link: 'https://do-superset.wb.ru/superset/dashboard/report_015_6/?native_filters_key=demo' };
      }
      return undefined;
    }
    case 'view-picks': {
      // ШК бетінің «дейін / кейін» және «попутные ШК» сұранысы: shared:true. Сол сотрудниктің пиктері (тарасы ортақ)
      if (!msg.shared) return undefined;
      const w = msg.w || {};
      const a = new Date(`${w.pbDate}T${w.pbTime}`).getTime();
      const b = new Date(`${w.peDate}T${w.peTime}`).getTime();
      if (!(a > 0) || !(b > a) || b - a > 3 * 36e5 + 1) return undefined;
      const emp = String(msg.emp);
      const names = { 1000001: 'Иванов Иван Иванович', 1000002: 'Петрова Анна Сергеевна', 1000003: 'Сидоров Сидор Петрович', 1000005: 'Кузнецова Ольга Игоревна' };
      const pick = parse('06.09.2026 16:21:49:840');
      if (emp === '1000001' && a <= pick && b >= pick && b - a <= 41 * 60e3) return { ok: true, fio: names[emp], rows: NEAR_PICKS };
      return { ok: true, fio: names[emp] || '', rows: sharedPicks(emp, a, b), via: 'shared' };
    }
    default:
      return undefined;
  }
}

// ---------- hub-box тірі snapshot ----------
const jobs = {};
const STATES = ['pvz', 'pvz', 'sold', 'pvz', 'lost', 'pvz', 'moved', 'pvz', 'transit', 'pvz', 'sold', 'pvz', 'transit', 'pvz', 'pvz'];
function boxSnap(job, tare, tareType) {
  const j = jobs[job];
  j.checked = Math.min(STATES.length, j.checked + 4);
  const items = STATES.map((s, i) => ({
    id: i === 4 ? '56790516772' : String(57110030000 + i * 7), sticker: '', type: i === 0 ? 'Вложение' : 'Товар', volume: 400 + ((i * 377) % 2400), weight: 300, dtIn: '06.09.2026 16:21:49:840', name: 'Товар ' + (i + 1),
    ours: i === 4, state: i < j.checked ? s : 'checking', arrival: null, last: null, reason: '',
  }));
  const counts = boxCounts(items);
  return { ok: true, job, done: j.checked >= STATES.length, checked: j.checked, total: STATES.length, tare, tareType, period: { from: '05.09.2026', to: '07.09.2026' }, decls: [], decl: null, items, counts, error: '' };
}

export async function handle(msg) {
  const x = await v22(msg);
  if (x !== undefined) return x;
  switch (msg?.type) {
    case 'view-ticket': {
      const shk = String(msg.shk);
      return msg.single ? single(shk) : full(shk);
    }
    case 'hub-box': {
      const b = await boxfx.handle(msg);
      if (b !== undefined) return b;
      if (msg.job) return jobs[msg.job] ? boxSnap(msg.job, jobs[msg.job].tare, jobs[msg.job].type) : { ok: false, code: 'empty', error: 'Жұмыс табылмады' };
      const id = 'j' + Object.keys(jobs).length;
      jobs[id] = { checked: 0, tare: msg.tare, type: msg.tareType };
      return boxSnap(id, msg.tare, msg.tareType);
    }
    case 'hub-wbjob': {
      if (msg.shk === '52699217157') {
        return {
          ok: true,
          title: 'ШК 52699217157 Органайзер для кухни бамбук',
          rid: { rid: 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r', datetime: '25.09.2026 18:19:25', status: 'Доставлен', statusId: 16, delivered: true, after: null, count: 3, rows: [] },
          error: '',
        };
      }
      await delay(500);
      return { ok: true, title: `ШК ${msg.shk} Цифра на дверь золото 1`, rid: null, error: '' };
    }
    case 'hub-track': {
      const b = await boxfx.handle(msg);
      if (b !== undefined) return b;
      return {
        ok: true,
        url: 'https://boxreport-blr.omega.wbwh.tech/superset/dashboard/tare_tracking/',
        link: 'https://boxreport-blr.omega.wbwh.tech/superset/dashboard/tare_tracking/?native_filters_key=demo',
        rows: [
          { date: '09.09.2026', time: '08:12:40', ms: 1, sticker: '57110030031', whId: '8745', placeName: 'Принято на ворота 10 MNS4 1' },
          { date: '09.09.2026', time: '13:40:05', ms: 2, sticker: '57110030031', whId: '8745', placeName: 'Отгрузка MNS4' },
          { date: '10.09.2026', time: '06:02:11', ms: 3, sticker: '57110030031', whId: '8742', placeName: 'Принято на ворота 18 MNS6 1' },
        ],
      };
    }
    case 'pcam-lookup': {
      const items = (msg.items || []).map((x, i) => (i === 0 ? { cam: '413170', host: 'lbb.wb.ru', cn: 'АА1 Сортировка 6', pin: true, extra: [{ cam: '413171', host: 'lbb.wb.ru', cn: 'АА1 Сортировка 6 (доп)' }] } : null));
      return { ok: true, items, canPin: false, cams: [] };
    }
    case 'pcam-open':
      return { ok: true };
    default:
      return undefined;
  }
}
