// ШК Агент — таза логика: DOM да, chrome.* да жоқ. Тесттер: tests/logic-tests.html

import { shiftDt, CAM_BEFORE, CAM_AFTER } from './camfill.js';

export const norm = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const low = (s) => norm(s).toLowerCase();
const p2 = (n) => String(n).padStart(2, '0');
const firstLongNumber = (s) => (String(s ?? '').match(/\d{5,}/) || [''])[0];
const num = (s) => {
  const v = parseFloat(String(s ?? '').replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
};

/** Мәтіннен ШК-ны алу: сілтеме, «ШК 123… атауы», бос орындар — бәрі жарайды. */
export function extractShk(text) {
  const s = String(text ?? '');
  const m = s.match(/shk_id=(\d{6,15})/i) || s.match(/[?&]id=(\d{6,15})/i) || s.match(/(?<!\d)(\d{6,15})(?!\d)/);
  return m ? m[1] : null;
}

// ---------- Дата / уақыт ----------

const DT_RE = /(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[:.,](\d{1,3}))?)?/;

/** «06.09.2026 16:21:49:840» → { raw, date: '06.09.2026', time: '16:21:49', ms } */
export function parseDT(text) {
  const m = norm(text).match(DT_RE);
  if (!m) return null;
  const [raw, dd, mm, yyyy, hh, mi, ss, ms] = m;
  const d = new Date(+yyyy, +mm - 1, +dd, +(hh || 0), +(mi || 0), +(ss || 0), +(ms || '0').padEnd(3, '0'));
  if (Number.isNaN(d.getTime())) return null;
  return {
    raw,
    date: `${p2(dd)}.${p2(mm)}.${yyyy}`,
    time: hh ? `${p2(hh)}:${mi}:${p2(ss || 0)}` : '',
    ms: d.getTime(),
  };
}

export const fmtDate = (d) => `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** Декларация периоды: пик күнінен 1 күн бұрын … 1 күн кейін (бүгіннен аспайды). */
export function declarationPeriod(pickMs, nowMs = Date.now()) {
  const pick = new Date(pickMs);
  const from = new Date(pick.getFullYear(), pick.getMonth(), pick.getDate() - 1);
  let to = new Date(pick.getFullYear(), pick.getMonth(), pick.getDate() + 1);
  const today = new Date(nowMs);
  if (dayStart(to) > dayStart(today)) to = today;
  return { from: fmtDate(from), to: fmtDate(to) };
}

// ---------- Кесте бағандары (тақырып мәтіні бойынша) ----------
// Реті маңызды: «Тип тары» «Тара»-дан бұрын, «ФИО ответственного» «Ответственный»-нан бұрын тексеріледі.

export const GOODS_FIELDS = [
  ['date', /^дата/],
  ['sticker', /стикер/],
  ['status', /^статус/],
  ['desc', /^описание/],
  ['block', /^блок/],
  ['mx', /^мх/],
  ['tareType', /^тип тары/],
  ['tare', /^тара/],
  ['fio', /^фио/],
  ['resp', /ответствен/],
];

export const DECL_FIELDS = [
  ['start', /старт/],
  ['changed', /изменени/],
  ['prepared', /подготовк/],
  ['qty', /кол-?во|количеств/],
  ['resp', /ответствен/],
  ['block', /^блок/],
  ['mx', /^мх/],
  ['cycle', /тип цикла/],
  ['dest', /назначени/],
  ['cleaned', /очистк/],
  ['dept', /отдел/],
];

export const CONTENT_FIELDS = [
  ['date', /^дата/],
  ['type', /^тип/],
  ['item', /товар|вложени/],
  ['sticker', /стикер/],
  ['source', /систем|источник/],
  ['volume', /объ[её]м/],
  ['weight', /^вес/],
];

export function mapColumns(headers, fields) {
  const map = {};
  (headers || []).forEach((h, i) => {
    const t = low(h);
    if (!t) return;
    const hit = fields.find(([key, re]) => map[key] === undefined && re.test(t));
    if (hit) map[hit[0]] = i;
  });
  return map;
}

export function missingColumns(table, fields, required) {
  const cols = mapColumns(table?.headers, fields);
  return required.filter((k) => cols[k] === undefined);
}

export function rowsToObjects(table, fields) {
  const cols = mapColumns(table?.headers, fields);
  return (table?.rows || []).map((cells, i) => {
    const o = { _i: i };
    for (const [key] of fields) o[key] = cols[key] === undefined ? '' : norm(cells[cols[key]]);
    return o;
  });
}

// ---------- Товар тарихы (WMS: goods/status/history) ----------

export function parseGoodsRows(table) {
  return rowsToObjects(table, GOODS_FIELDS)
    .map((o) => ({
      ...o,
      dt: parseDT(o.date),
      status: o.status.toUpperCase(),
      tare: firstLongNumber(o.tare) || o.tare,
      tareType: o.tareType.toUpperCase(),
      sticker: firstLongNumber(o.sticker) || o.sticker,
    }))
    .filter((r) => r.dt);
}

export const isWriteOff = (r) => r.status === 'WOG' || /^списан/i.test(r.desc) || is5lr(r);
/** v0.21.23 (wiki «Разбор списания 5LR Списание на сборке»): товар сборка кезінде МХ мезонинде табылмады — «Не найдено при сдаче сборочного листа». */
export const is5lr = (r) => !!r && (r.status === '5LR' || /списание на сборке|не найдено при сдаче сборочного листа/i.test(`${r.desc || ''}`));

export function sortByTime(rows) {
  return rows
    .map((r, i) => [r, i])
    .sort((a, b) => a[0].dt.ms - b[0].dt.ms || a[1] - b[1])
    .map(([r]) => r);
}

/** «Сортировка в коробки АА1.6» → { zone: 'АА1', cell: '6' } */
export function mxCell(mx) {
  const m = norm(mx).match(/([^\s.]+)\.(\d+)$/);
  return m ? { zone: m[1], cell: m[2] } : null;
}

/**
 * v0.19.49 (user: «өзім тапқан пример ШК-ны қойсам, сол бойынша көрсет»): қолмен қойылған примердің тарихынан
 * списан пикке ең жақын «пик» жолы (статусы бар, WOG емес): алдымен сол тара, сосын сол сотрудник (ортақ аккаунт та),
 * сосын кез келген; ±3 тәулік ішінен (жоқ болса — бүкіл тарихтан), уақыты жақыны. → rowInfo | null
 */
export function manualPick(rowsIn, ref) {
  const rows = sortByTime(rowsIn || []).filter((r) => r.status && r.dt?.ms && !isWriteOff(r));
  if (!rows.length) return null;
  const refMs = ref?.ms;
  const dist = (r) => (refMs ? Math.abs(r.dt.ms - refMs) : -r.dt.ms);
  const near = (list) => [...list].sort((a, b) => dist(a) - dist(b))[0] || null;
  const win = refMs ? rows.filter((r) => Math.abs(r.dt.ms - refMs) <= 3 * 864e5) : rows;
  const pool = win.length ? win : rows;
  const emp = [ref?.resp, ref?.genericResp].filter(Boolean);
  const r = (ref?.tare && near(pool.filter((x) => x.tare === ref.tare))) || (emp.length && near(pool.filter((x) => emp.includes(x.resp)))) || near(pool);
  return r ? rowInfo(r) : null;
}

/** Қолмен қойылған пример: пик жолынан кейінгі алғашқы статусты жол (GWS: коробкаға салған сәті — тарасы басқа). */
export function nextStatusRow(rowsIn, pick) {
  if (!pick?.ms) return null;
  const r = sortByTime(rowsIn || []).find((x) => x.status && x.dt?.ms > pick.ms && !isWriteOff(x) && (!pick.tare || x.tare !== pick.tare));
  return r ? rowInfo(r) : null;
}

/**
 * v0.19.49 (user): тикеттегі «кімге списан» сотрудник — тарихтағы сол адамның жолы (ортақ аккаунттан нақтыланғаны да,
 * genericResp). Бірнеше болса — тірек уақытқа (соңғы пик) ең жақыны, списаннан кейінгілері есептелмейді. → rowInfo | null
 */
export function finedRow(rowsIn, emp, refMs) {
  const id = String(emp || '');
  if (!id) return null;
  const rows = (rowsIn || []).filter((r) => r.dt?.ms && (String(r.resp || '') === id || String(r.genericResp || '') === id) && !isWriteOff(r));
  if (!rows.length) return null;
  const best = [...rows].sort((a, b) => (refMs ? Math.abs(a.dt.ms - refMs) - Math.abs(b.dt.ms - refMs) : b.dt.ms - a.dt.ms))[0];
  return rowInfo(best);
}

export function rowInfo(r) {
  const c = mxCell(r.mx);
  return {
    datetime: r.dt.raw,
    date: r.dt.date,
    time: r.dt.time,
    ms: r.dt.ms,
    status: r.status,
    desc: r.desc,
    mx: r.mx,
    zone: c?.zone || '',
    cell: c?.cell || '',
    tare: r.tare,
    tareType: r.tareType,
    resp: r.resp,
    fio: r.fio,
    sticker: r.sticker,
    block: r.block,
  };
}

/**
 * Списанға дейінгі соңғы пик: ең соңғы «WOG Списан» жолынан жоғары қарай
 * статусы бар (WOG емес) алғашқы жол. Статусы бос жолдар — коробканың қозғалысы, пик емес.
 */
export const isPassThrough = (r) => r?.status === 'TWR' || /передан без обработки/i.test(r?.desc || '');
export function findLastPick(rowsIn) {
  const rows = sortByTime(rowsIn);
  const warnings = [];
  let wo = -1;
  for (let i = rows.length - 1; i >= 0; i--) {
    if (isWriteOff(rows[i])) {
      wo = i;
      break;
    }
  }
  if (wo < 0) warnings.push('«WOG Списан» жолы табылмады — статусы бар ең соңғы жол алынды');
  // v0.19.60 (user, ШК 59229061444): «TWR Передан без обработки из переупаковки» (тарасыз, RWP-дан 1 с кейін) — пик ЕМЕС, тек
  // «өңделмей берілді» белгісі; соңғы пик — оның алдындағы RWP (тарасы бар). Бұрын TWR алынып, «переупак» сөзімен түрі
  // «Переупаковка» болып кететін (шын мәнінде — возвратная коробка)
  const pool = (wo < 0 ? rows : rows.slice(0, wo)).filter((r) => r.status && !isWriteOff(r) && !isPassThrough(r));
  const last = pool[pool.length - 1];
  const writeOff = wo >= 0 ? rowInfo(rows[wo]) : null;
  if (!last) return { pick: null, writeOff, warnings: [...warnings, 'Списанға дейін статусы бар жол табылмады'] };

  const pick = rowInfo(last);
  // WMS кейде бір оқиғаны жұп етіп екі рет жазады (мыс. «WWE Обнаружено НВ на переупаковке» RWP/RWP, WWE/WWE —
  // бірінде тара бар, бірінде жоқ; пайдаланушы растады, 2026-10-30). Соңғысында тара жоқ болса — бірнеше
  // секунд бұрынғы сол МХ-тағы жолдың тарасын аламыз (пик уақыты/статусы өзгермейді, тек тара толтырылады).
  // v0.19.14: предсортировка / сеткада — тек СОЛ СОТРУДНИКТІҢ жолынан (user: «главно — сотрудникі бір адам болу керек»)
  const presortish = isPresortPick(pick) || isNetPick(pick);
  const otherEmp = (r) => presortish && !!pick.resp && !!r.resp && r.resp !== pick.resp;
  // v0.19.58 (user, ШК 59539697429: соңғы пик WMI Телепорт «Сортировка в сетки МИН.506» тарасыз → «сетка» деп танылып,
  // басқа складтың 10 күн бұрынғы товары пример болған): Телепорт пигі тараға назначить етілмейді — оған басқа жолдың тарасы
  // ЕШҚАШАН берілмейді (сонда ол «Заказсыз (WMI)» болып танылады, пример — сол сотрудниктің ең үлкен пигі)
  const tele = isTeleportPick(pick);
  if (!pick.tare && !tele) {
    const idx = rows.indexOf(last);
    for (let i = idx - 1; i >= 0 && pick.ms - rows[i].dt.ms <= 10000; i--) {
      if (rows[i].tare && norm(rows[i].mx) === norm(pick.mx) && !otherEmp(rows[i])) {
        pick.tare = rows[i].tare;
        pick.tareType = rows[i].tareType || pick.tareType;
        break;
      }
    }
  }
  // v0.19.14 (user: «Предсортирован после сборки деп тұрады, тара номері жоқ, бірақ тура соның үстінде тағы бір «Предсортирован
  // после сборки» жолы — арасы 2–3 секунд (кейде көбірек, кейде азырақ) — оның тұсында тара болады; немесе үстінде «Перемещён без
  // фиксации - Телепорт» тұрады; главно — сотрудникі бір адам болу керек»). Тек предсортировка / сетка пигіне (коробка, переупаковка өзгермейді).
  if (!pick.tare && presortish && !tele) {
    const src = tareAbove(rows, last, pick);
    if (src) {
      pick.tare = src.tare;
      pick.tareType = src.tareType || pick.tareType;
      pick.tareSrc = { datetime: src.dt.raw, desc: [src.status, src.desc].filter(Boolean).join(' '), sec: Math.round((pick.ms - src.dt.ms) / 1000) };
      warnings.push(`Соңғы пик жолында тара жоқ — сол сотрудниктің ${pick.tareSrc.sec} с бұрынғы жолынан алынды: «${pick.tareSrc.desc}» (${src.dt.raw}) · ${[src.tareType, src.tare].filter(Boolean).join(' ')}`);
    }
  }
  if (!/сортировка в коробки/i.test(pick.mx)) {
    warnings.push(`Соңғы пиктің МХ-ы «Сортировка в коробки» емес («${pick.mx || '—'}») — стандарт емес жағдай, өзің қарап шық`);
  }
  if (!pick.tare) warnings.push('Соңғы пик жолында тара көрсетілмеген');
  else if (pick.tareType && pick.tareType !== 'TBX') {
    warnings.push(`Тип тары: ${pick.tareType}. Әзірге тек TBX (Передача) қолдайды`);
  }
  return { pick, writeOff, exit: findBoxExit(rows, pick), warnings };
}

/**
 * Тарасыз соңғы пиктің үстіндегі (≤ 120 с бұрын) тарасы бар жол: СОЛ СОТРУДНИК (Ответственный бірдей, екеуінде де бар) және
 * не сол МХ, не сол статус, не «Предсортирован …», не Телепорт (WMI). Ортада басқа сотрудниктің статусты жолы болса — тоқтаймыз.
 */
export const TARE_ABOVE_MS = 120000;
function tareAbove(rows, last, pick) {
  if (!pick.resp) return null;
  const idx = rows.indexOf(last);
  for (let i = idx - 1; i >= 0 && pick.ms - rows[i].dt.ms <= TARE_ABOVE_MS; i--) {
    const r = rows[i];
    if (!r.status) continue;
    if (r.resp !== pick.resp) {
      if (r.resp) return null;
      continue;
    }
    if (!r.tare || isWriteOff(r)) continue;
    const like = norm(r.mx) === norm(pick.mx) || (pick.status && r.status === pick.status) || /предсортирован/i.test(r.desc || '') || isTeleportPick(r);
    if (like) return r;
  }
  return null;
}

/** Коробка КС-тан шыққан сәт: пиктен кейінгі алғашқы «Выход с КС Сортировка в коробки …» жолы (сол тарамен). */
export const isBoxExit = (r) => /выход с кс\s+сортировка в коробки/i.test(norm(r.mx));
export function findBoxExit(rowsIn, pick) {
  if (!pick) return null;
  const r = sortByTime(rowsIn).find((x) => x.dt.ms > pick.ms && isBoxExit(x) && (!pick.tare || !x.tare || x.tare === pick.tare));
  return r ? rowInfo(r) : null;
}

/**
 * Отгрузка — УПАКОВКА БОЛҒАН СКЛАДТАН (пайдаланушы): пиктен (упаковкадан) кейінгі алғашқы «Отгрузка …» МХ жолы, сол тарамен.
 * Басқа складтың «Принято на ворота …» жолы бұрын кездессе — тара ол жерге жетіп қойған, яғни біздің складтың
 * отгрузкасы тарихта жоқ: іздеуді тоқтатамыз (келесі складтың отгрузкасын алмаймыз). Тек тексеру үшін көрсетіледі.
 */
export function findShipment(rowsIn, pick) {
  if (!pick) return null;
  const home = norm(pick.block);
  for (const x of sortByTime(rowsIn)) {
    if (x.dt.ms <= pick.ms) continue;
    if (pick.tare && x.tare && x.tare !== pick.tare) continue;
    if (/^отгрузка/i.test(norm(x.mx))) return rowInfo(x);
    if (/^принято на ворота/i.test(norm(x.mx)) && home && norm(x.block) !== home) return null;
  }
  return null;
}

// ---------- Переупаковка: «басқа складтағы қабылдау» (boxreport, тек тексеру үшін) ----------
//
// findShipment жоғарыда дәл осындай жағдайда null қайтарады: тара раскладка болған ғимаратқа жетпей тұрып,
// сол кластердің БАСҐА ғимаратына («Принято на ворота …») келген — демек біздің складымыздың отгрузкасы
// списан / пример ШК-ның ӨЗ тарихында жоқ (ол — тараның жалпы жолы, товардың тарихы емес). Оны тексеру үшін
// пайдаланушы сол кластердің boxreport («Tare Tracking») дэшбордынан тараның бүкіл жолын көреді.

/** Блок аты бойынша дэшборд URL-і (user 2026-11-03: Minsk кластері — BLR boxreport). Кейін басқа кластерлер қосылады. */
export const TARE_DASHBOARDS = [
  {
    test: /^minsk/i,
    url: 'https://boxreport-blr.omega.wbwh.tech/superset/dashboard/tare_tracking/?native_filters_key=67atJS82tot-gqQe67t-7sR16cQrZtI1BrdJOQQhycJpWfkMc5_B27tFlLzpKpzt',
  },
];

export function tareDashboardUrl(block) {
  const b = norm(block);
  const hit = TARE_DASHBOARDS.find((d) => d.test.test(b));
  return hit ? hit.url : null;
}

/** «Minsk 4 ID: 8745» → «8745» (whBlock-тің кері жағы). */
export function blockWhId(block) {
  const m = norm(block).match(/ID:\s*(\d+)/i);
  return m ? m[1] : '';
}

const ISO_DT_RE = /(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2}):(\d{2})/;
/** boxreport-тың «dt» бағаны: «2026-10-10 18:05:03» (ISO) → {raw, date: DD.MM.YYYY, time, ms}. */
export function parseIsoDT(text) {
  const m = norm(text).match(ISO_DT_RE);
  if (!m) return null;
  const [raw, yyyy, mm, dd, hh, mi, ss] = m;
  const d = new Date(+yyyy, +mm - 1, +dd, +hh, +mi, +ss);
  if (Number.isNaN(d.getTime())) return null;
  return { raw, date: `${p2(dd)}.${p2(mm)}.${yyyy}`, time: `${p2(hh)}:${mi}:${p2(ss)}`, ms: d.getTime() };
}

export const TARE_TRACK_FIELDS = [
  ['dt', /^dt$/],
  ['sticker', /tare_sticker/],
  ['whId', /^wh_id$/],
  ['placeName', /place_name/],
];

export function parseTareTrackRows(table) {
  return rowsToObjects(table, TARE_TRACK_FIELDS)
    .map((o) => ({ ...o, dt: parseIsoDT(o.dt) }))
    .filter((r) => r.dt);
}

/**
 * Выгрузка: раскладка алдындағы «Принято на ворота …» жолдың ЕҢ СОҢҒЫСЫ (сол тара) — ғимараты КЕЗ КЕЛГЕН
 * (пайдаланушы 2026-11-04: раскладканың өз ғимараты да болады — Minsk 4 / 8745, «Принято на ворота 10 MNS4 1»;
 * бұрын тек бөгде ғимарат алынатын, сондықтан табылмай қалды). Тара қайта қолданылады — `fromMs` (пик/упаковка
 * уақыты) бұрынғы циклдардың жолдарын кесіп тастайды. Тек тексеру үшін.
 */
export function findForeignArrival(rows, layout, tare, fromMs = 0, destWh = '') {
  if (!layout) return null;
  const cands = (rows || []).filter(
    (r) =>
      r.dt &&
      r.dt.ms <= layout.ms &&
      r.dt.ms >= fromMs &&
      (!tare || !r.sticker || r.sticker.includes(tare)) &&
      /^принято на ворота/i.test(norm(r.placeName)) &&
      r.whId &&
      r.whId !== '0' &&
      // v0.19.33 (user): тек пример барған складтың (раскладка) воротасы — басқа ғимараттікі емес
      (!destWh || String(r.whId) === String(destWh)),
  );
  if (!cands.length) return null;
  let best = cands.reduce((a, b) => (b.dt.ms > a.dt.ms ? b : a));
  // v0.19.34 (user, тара 1002783345: «Принято на ворота 10 MNS4 1» 13:34:16 LST, сосын 13:37:01 UNS — керегі 13:34:16):
  // сол воротаның қатар тұрған жолдарының БІРІНШІСІ (тара воротаға алғаш келген сәт)
  const line = (rows || []).filter((r) => r.dt && (!tare || !r.sticker || r.sticker.includes(tare))).sort((a, b) => a.dt.ms - b.dt.ms);
  for (let i = line.indexOf(best) - 1; i >= 0; i--) {
    const r = line[i];
    if (r.dt.ms < fromMs || norm(r.placeName) !== norm(best.placeName) || String(r.whId) !== String(best.whId)) break;
    best = r;
  }
  return { datetime: best.dt.raw, date: best.dt.date, time: best.dt.time, ms: best.dt.ms, place: norm(best.placeName), whId: best.whId, display: `${best.dt.date} ${best.dt.time}:000` };
}

/** Екі блок бір склад па: «… ID: 8750» бойынша (ID жоқ болса — атауы бойынша). */
export function sameWarehouse(block, dest) {
  const a = blockWhId(block);
  const b = blockWhId(dest);
  if (a && b) return a === b;
  const n = (x) => norm(blockName(x || '')).toLowerCase();
  return !!n(block) && n(block) === n(dest);
}

/**
 * v0.19.33 (user 2026-11-26: «кез келген жолды алып "міне выгрузка" деме — конкретно менің пример ШК қай складқа барды,
 * СОЛ жақтағы выгрузкасы керек»): пример барған складтағы (dest = раскладка блогы) «Принято на ворота …» жолы — упаковкадан
 * кейін, раскладкаға дейін, ЕҢ СОҢҒЫСЫ. rows — примердің goods/status/history немесе shk-discard тарихы (parseGoodsRows).
 */
export function findSiteGate(rowsIn, layout, dest, fromMs = 0) {
  if (!layout?.ms || !dest || !rowsIn?.length) return null;
  const line = sortByTime(rowsIn).filter((r) => r.dt);
  const gates = line.filter((r) => r.dt.ms >= fromMs && r.dt.ms <= layout.ms && /^принято на ворота/i.test(norm(r.mx)) && sameWarehouse(r.block, dest));
  let best = gates[gates.length - 1];
  if (!best) return null;
  // сол воротаның қатар тұрған жолдарының біріншісі (v0.19.34)
  for (let i = line.indexOf(best) - 1; i >= 0; i--) {
    const r = line[i];
    if (r.dt.ms < fromMs || norm(r.mx) !== norm(best.mx) || !sameWarehouse(r.block, best.block)) break;
    best = r;
  }
  return { datetime: best.dt.raw, date: best.dt.date, time: best.dt.time, ms: best.dt.ms, place: [best.block, norm(best.mx)].filter(Boolean).join(' · '), whId: blockWhId(best.block), display: best.dt.raw };
}

/**
 * Дэшборд жоқ кезде — товардың ӨЗ тарихынан: упаковкадан кейінгі, раскладкаға дейінгі, біздің тарамен БАСҚА ғимараттағы
 * («Принято на ворота …», блогы упаковка блогынан бөлек) ЕҢ СОҢҒЫ жол = раскладка болатын складқа келген выгрузка.
 */
export function findGateArrival(rowsIn, layout, tare) {
  if (!layout || !rowsIn?.length) return null;
  const rows = sortByTime(rowsIn);
  const packRow = [...rows].reverse().find((r) => r.dt.ms < layout.ms && isRepacked(r) && (!tare || r.tare === tare));
  if (!packRow) return null;
  const home = norm(packRow.block);
  const best = rows
    .filter((r) => r.dt.ms > packRow.dt.ms && r.dt.ms < layout.ms && (!tare || !r.tare || r.tare === tare) && /^принято на ворота/i.test(norm(r.mx)) && home && norm(r.block) !== home)
    .pop();
  if (!best) return null;
  return { datetime: best.dt.raw, date: best.dt.date, time: best.dt.time, ms: best.dt.ms, place: [best.block, norm(best.mx)].filter(Boolean).join(' · '), whId: blockWhId(best.block), display: best.dt.raw };
}

// ---------- «Продан → Телепорт» штрафы ----------
//
// Товар ПВЗ-да сатылған (ORS «Релиз - Продан»), бірақ оның ШК-сы басқа товарға жабысып қалып,
// кейін СЦ-та пикать етілген (әдетте WMI «Перемещён без фиксации - Телепорт»), сосын списан.
// Штраф — сол соңғы пикать еткен адамда; коробка / пример ШК / ПВЗ керек емес — тек RID (wbjob).

export const isSoldRow = (r) => /продан/i.test(r.desc || '');

/**
 * Соңғы пиктен БҰРЫН «Релиз - Продан» болса → { sold, ready, returned, sure, why } (ready = одан бұрынғы «Готов к выдаче»),
 * әйтпесе null. v0.18.17 (пайдаланушы: «списан болмай тұрып Релиз продан, оның үстінде Готов к выдаче — вот сол точно
 * продан»): sure — екеуі де бар және продан-нан кейін товардың өзі қайтарылмаған (Описание «Возврат…» жоқ).
 * why: 'noready' («Готов к выдаче» жоқ) | 'return' (продан-нан кейін возврат) | ''.
 */
export function findSold(rowsIn, pickMs) {
  if (pickMs == null) return null;
  const rows = sortByTime(rowsIn).filter((r) => r.dt.ms < pickMs);
  let i = rows.length - 1;
  while (i >= 0 && !isSoldRow(rows[i])) i--;
  if (i < 0) return null;
  let j = i - 1;
  while (j >= 0 && !/готов к выдаче/i.test(rows[j].desc || '')) j--;
  const ready = j >= 0 ? rowInfo(rows[j]) : null;
  if (ready) ready.officeId = officeId(ready.mx);
  // Тек Описание бойынша (МХ емес): стикер жабысқан басқа товар өзі возврат ағынында жүруі мүмкін — ол продан-ды жоққа шығармайды
  const ret = rows.slice(i + 1).find((r) => /возврат|возвращ/i.test(r.desc || ''));
  const returned = ret ? rowInfo(ret) : null;
  const why = !ready ? 'noready' : returned ? 'return' : '';
  return { sold: rowInfo(rows[i]), ready, returned, sure: !why, why };
}

export const RID_FIELDS = [
  ['rid', /идентификатор позиции|^rid\b/],
  ['date', /^дата/],
  ['statusId', /^id статуса/],
  ['status', /^статус$/],
];

export const isDelivered = (r) => /доставлен/i.test(r.status || '') || String(r.statusId || '').trim() === '16';

/**
 * wbjob «История RID» кестесі → ЕҢ СОҢҒЫ «Доставлен» жолының RID-і (RID жолдан жолға өзгеруі мүмкін).
 * «Доставлен» жоқ болса — ең соңғы оқиғаның RID-і (runner ескерту береді). Күні бойынша; бірдей болса — төменгі жол.
 */
export function pickRid(table) {
  const rows = rowsToObjects(table, RID_FIELDS)
    .map((r, i) => ({ ...r, i, dt: parseDT(String(r.date || '').replace(/\s+в\s+/i, ' ')) }))
    .filter((r) => r.rid);
  if (!rows.length) return null;
  rows.sort((a, b) => (a.dt?.ms ?? -1) - (b.dt?.ms ?? -1) || a.i - b.i);
  const delivered = rows.filter(isDelivered);
  const last = delivered.length ? delivered[delivered.length - 1] : rows[rows.length - 1];
  return { rid: last.rid, datetime: last.dt?.raw || last.date || '', status: last.status || '', statusId: last.statusId || '', count: rows.length };
}

/**
 * «Релиз» агенті (v0.19.59, revive.wb.ru «Заявка на релиз»): wbjob «История RID» кестесінің ЕҢ СОҢҒЫ жолы «Доставлен»
 * болу керек (user: «сол жердегі ең соңғысын қарайсың — доставлен болу керек»). → { rid, datetime, status, statusId,
 * delivered, count, rows: [{ rid, datetime, status, statusId }] } | null
 */
export function releaseRid(table) {
  const rows = rowsToObjects(table, RID_FIELDS)
    .map((r, i) => ({ ...r, i, dt: parseDT(String(r.date || '').replace(/\s+в\s+/i, ' ')) }))
    .filter((r) => r.rid);
  if (!rows.length) return null;
  rows.sort((a, b) => (a.dt?.ms ?? -1) - (b.dt?.ms ?? -1) || a.i - b.i);
  const last = rows[rows.length - 1];
  // v0.19.62 (user): соңғы жол кейде «Брак (Простой возврат)» т.б. — керегі ЕҢ СОҢҒЫ «Доставлен» жолының RID-і; кейінгі
  // статустар тек ескерту (`after`). «Доставлен» мүлдем жоқ болса — соңғы жол, delivered: false.
  const del = rows.filter(isDelivered);
  const pick = del.length ? del[del.length - 1] : last;
  const plain = (r) => ({ rid: r.rid, datetime: r.dt?.raw || r.date || '', status: r.status || '', statusId: r.statusId || '' });
  return { ...plain(pick), delivered: !!del.length, after: pick !== last ? plain(last) : null, count: rows.length, rows: rows.map(plain) };
}

/**
 * «Релиз» (v0.19.63, user): статусы бар жолдардың ЕҢ СОҢЫНДА ORS, одан кейін WMI (Телепорт) болса — заявкада ерекше «ORS»
 * белгісі. Соңындағы WOG (списан) есепке алынбайды; ORS-тан кейін бірнеше WMI болуы мүмкін. rows: { status, datetime|dt }
 * → { ors, wmi } (жолдар) | null
 */
export function orsThenWmi(rowsIn) {
  const rows = (rowsIn || [])
    .filter((r) => r && r.status)
    .map((r, i) => ({ r, i, ms: r.dt?.ms ?? parseDT(r.datetime || '')?.ms ?? 0 }))
    .sort((a, b) => a.ms - b.ms || a.i - b.i)
    .map((x) => x.r);
  while (rows.length && rows[rows.length - 1].status === 'WOG') rows.pop();
  let k = rows.length - 1;
  if (k < 0 || rows[k].status !== 'WMI') return null;
  const wmi = rows[k];
  while (k >= 0 && rows[k].status === 'WMI') k--;
  if (k < 0 || rows[k].status !== 'ORS') return null;
  const at = (r) => r.datetime || r.dt?.raw || '';
  return { ors: { datetime: at(rows[k]), desc: rows[k].desc || '' }, wmi: { datetime: at(wmi), desc: wmi.desc || '', block: wmi.block || '' } };
}

/**
 * BI «srid_tracker» жолы (ұяшықтар) → «Клиент принял заказ» мәліметі: уақыты, ПВЗ аты мен ID-і.
 * Ұяшықтар: srid | shk_id | action_id | action_description | ts3 | office_id | office_name | …
 */
export function relAccepted(cells) {
  const c = (cells || []).map((x) => norm(String(x ?? '')));
  const i = c.findIndex((x) => /клиент принял заказ/i.test(x));
  if (i < 0) return null;
  const ts = c.find((x) => /\d{2}\.\d{2}\.\d{4},?\s+\d{1,2}:\d{2}(:\d{2})?/.test(x)) || '';
  const ti = c.indexOf(ts);
  const officeId = ti >= 0 ? (c[ti + 1] || '').replace(/\s+/g, '') : '';
  const office = ti >= 0 ? c[ti + 2] || '' : '';
  return { desc: c[i], ts, officeId: /^\d+$/.test(officeId) ? officeId : '', office };
}

/** Тикетке коммент: RID + (бар болса) Яндекс папка сілтемесі келесі жолда. */
/**
 * Тикетке қойылатын коммент мәтіні: « — » (ұзын сызықша) мүлдем болмайды (пайдаланушы 2026-11-23: «бұл ИИ-дің ғана жазатыны»),
 * қарапайым « - » сызықшасына ауысады; «–» де солай.
 */
export const plainComment = (s) => String(s ?? '').replace(/[ \t]*[—–][ \t]*/g, ' - ');

export const ridComment = (rid, link = '') => plainComment([`Товар был продан по RID: ${rid}`, link].filter(Boolean).join('\n'));
/** v0.19.18 (user): «Продан → Телепорт» екінші нұсқа — товарда екі стикер болған. second — сол товардың өз ШК-сы (бос болса орны бос қалады). */
export const twoStickerComment = (rid, second = '', link = '') =>
  plainComment([`Добрый день. На товаре было два стикера, второй ШК ${second || ''}`.trim() + '.', `Товар был продан по RID: ${rid}`, link].filter(Boolean).join('\n'));
/** «Продан → Телепорт»: стикер жабысқан товардың өз ШК-сы — соңғы пиктен ±60 с ішінде сол сотрудник сканерлеген басқа товар (сол МХ бірінші). */
export const soldSecond = (R) => (R?.lastPick?.ms && R?.near?.rows?.length ? wmiSeconds(R.near.rows, R.lastPick, R.shk)[0] || null : null);

/** wbjob «Сменить ответственного» терезесіндегі деректер (v0.19.39, user: панельдегі тайлдар wbjob-та да тұрсын, барлық штраф түрінде).
 *  → { kind, items: [{ k, label, value, note }], emp: { id, fio } | null (EMP — «Найти сотрудника»), template, values }
 *  emp тек штраф кімге екені анық түрлерде (переупаковка — раскладка, предсорт / сетка / gr — қабылдаушы жақ, ожидает сортировки — соңғы пикер).
 *  template — wbjob шаблон атауы, тек белгілісі (переупаковка: «Не разложен товар на ЛО», user скрині); қалғанында шаблонды адам өзі таңдайды,
 *  біз оның өрістерін (тара / пример / ссылка / дата / второй ШК) толтырамыз. Коробка (ПВЗ) — бұрынғы толтыру (panel fillCtxOf), мұнда тек тізімі. */
export function ticketData(R) {
  if (!R?.shk) return null;
  const kind = R.kind || 'box';
  const lp = R.lastPick || {};
  const ex = R.example || null;
  const link = R.folder?.publicUrl || '';
  const dt = (x) => String(x?.datetime || '').replace(/^(\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}):\d{1,3}$/, '$1');
  const items = [];
  const add = (k, label, value, note = '') => value && items.push({ k, label, value: String(value), note: String(note || '') });
  const person = (x) => (x?.resp ? { id: String(x.resp), fio: x.fio || '' } : null);
  const fioNote = (x) => [x?.fio, x?.genericResp ? `WMS-те: ${x.genericFio || x.genericResp}` : ''].filter(Boolean).join(' · ');
  let emp = null;
  let template = '';
  let tare = lp.tare || '';
  let date = '';
  let second = '';
  if (kind === 'box' || (R.pvz && kind !== 'ret')) {
    const z = R.pvz;
    if (z) {
      add('pvz', z.kind || 'ПВЗ', z.pvzId);
      if (z.kind === 'ФПВЗ') add('emp', 'Сотрудник (ФПВЗ)', z.resp);
      tare = z.tare || tare;
      date = dt(z);
    }
    add('tare', 'Тара', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
    add('date', 'Готов к выдаче', date);
    if (!z && R.boxLost) add('note', 'Шешім', 'коробка ПВЗ-ға жетпеген → жеткізуші');
  } else if (kind === 'repack' || kind === 'acc') {
    // v0.19.81 «Приемка»: раскладка жасаған сотрудник (приемка сотрудникі салмаған болса — оның өзі, камерадан)
    const lay = R.repack?.layout;
    emp = person(lay);
    template = 'Не разложен товар на ЛО';
    date = dt(lay);
    add('emp', 'Сотрудник (раскладка)', lay?.resp, fioNote(lay));
    add('tare', 'Общая тара', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
    add('date', 'Раскладка', date, [lay?.block, lay?.mx].filter(Boolean).join(' · '));
  } else if (kind === 'gr') {
    const a = R.presort?.arrival;
    const id = R.gr?.emp || a?.resp || '';
    emp = id ? { id: String(id), fio: a?.fio || '' } : null;
    add('emp', 'Сотрудник (біздің склад)', id, a?.fio);
    add('tare', 'Тара', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
    date = dt(R.gr?.start);
    add('date', 'Тараны әкелді', date, R.gr?.start?.mx);
  } else if (kind === 'presort' || kind === 'net') {
    const a = R.presort?.arrival;
    emp = person(a);
    add('emp', kind === 'net' && R.presort?.local ? 'Сотрудник (тараны әкелген)' : 'Сотрудник', a?.resp, fioNote(a));
    add('example', 'Пример ШК', ex?.shk, ex?.name);
    add('tare', 'Тара', tare);
    if (a) add('side', kind === 'net' && !R.presort?.local ? 'Принимающая сторона' : 'Склад', kind === 'net' && !R.presort?.local ? sideName(a.block) : blockName(a.block), a.mx);
    date = dt(a);
  } else if (kind === 'gws') {
    emp = person(lp);
    add('emp', 'Сотрудник', lp.resp, fioNote(lp));
    add('tare', 'Тара', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
  } else if (kind === 'sold') {
    const sec = soldSecond(R);
    second = sec?.id || '';
    add('rid', 'RID', R.rid?.rid, R.rid?.status);
    add('second', 'Второй ШК', second, sec ? `${sec.dSec > 0 ? '+' : ''}${sec.dSec} с` : '');
    add('picker', 'Соңғы пикер', lp.resp, lp.fio);
  } else if (kind === 'wmi') {
    const s = (R.wmi?.checks || []).flatMap((c) => c.seconds || [])[0];
    second = s?.id || '';
    add('second', 'Второй ШК', second, s ? [s.mx, s.name].filter(Boolean).join(' · ') : '');
    add('example', 'Пример ШК', ex?.shk, ex?.name);
    add('picker', 'Соңғы пикер', lp.resp, lp.fio);
  } else if (kind === 'ret') {
    const rb = R.ret;
    tare = rb?.tare || tare;
    add('pvz', 'ПВЗ ID', rb?.pvz?.pvzId);
    add('tare', 'Возвратная коробка', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
  } else if (kind === 'asm') {
    const nx = R.asm?.route?.next?.row;
    add('emp', 'Келесі кезең сотрудникі', nx?.resp, nx?.fio);
    add('tare', 'Тара', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
  } else if (kind === 'lo') {
    const f = R.lo?.first;
    const l = R.lo?.last;
    add('picker', 'Бірінші пикер', f?.resp, [f?.fio, f?.time].filter(Boolean).join(' · '));
    if (l && l !== f && l.resp) add('picker2', 'Соңғы пикер', l.resp, [l.fio, l.time].filter(Boolean).join(' · '));
    add('side', 'Склад', blockName(R.lo?.block));
  } else {
    // simple / other — штраф кімге екені анық емес: тек деректер
    add('picker', 'Соңғы пикер', lp.resp, lp.fio);
    add('tare', 'Тара', tare);
    add('example', 'Пример ШК', ex?.shk, ex?.name);
  }
  add('link', 'Ссылка', link);
  return { kind, items, emp: emp?.id ? emp : null, template, values: { tare, example: ex?.shk || '', link, date, second } };
}

/** Пример ШК көшіретін фраза (тикетке қоюға): «пример ШК 54484895451». */
export const examplePhrase = (shk) => `пример ШК ${shk}`;

// ---------- «Переупаковка» штрафы ----------
//
// Списан ШК-ның соңғы пигі — «SGR Сортировка переупакованного на ПВЗ товара» (БРТ.Упак7 сияқты стол), тарамен (CON).
// Сол кісінің ±1 мин пиктерінен (preventing-goods-losses) БІЗДІҢ тараға салынған басқа товар → пример ШК.
// Примердің упаковка жолы — «WPU Переупакован» / «SGR Сортировка переупакованного…» / «RSP Переупакован в сейф-пакет» (RWP «Ожидает упаковки…» ЕМЕС). Упаковкадан кейін ол списан
// болмауы керек; оның «WLR Разложен с переупаковки» (раскладка) жолындағы сотрудникке штраф салынады.

export const isRepackPick = (p) => !!p && (/переупак/i.test(p.desc || '') || p.status === 'SGR');

/**
 * Автоматты анықтау мен пайдаланушы ▶ жанында таңдаған штраф түрін (forceKind: ''|'box'|'sold'|'repack')
 * біріктіру (user asked 2026-10-30, wbjob ▶ жанынан таңдау). Таза функция — тестеу үшін бөлек шығарылған.
 * force='box' → екеуі де false (автоматты «Продан»/«Переупаковка» белгілері болса да елемейміз).
 * force='sold' → autoSold ҚОЛДАНЫЛАДЫ БОЛҒАНДА ҒАНА (жасанды «продан» деректерін ойдан құрастырмаймыз);
 * табылмаса — шақырушы жағы (`wmsFlow`) нақты қате хабарлама көрсетеді.
 * force='repack' → әрқашан true (repackFlow өзінің «пример табылмады» т.б. қателерімен анық хабарлайды).
 */
export function resolveKind(force, autoSold, autoRepackPick, autoPresortPick = false, autoNetPick = false) {
  const sold = force ? (force === 'sold' ? autoSold : null) : autoSold;
  const repack = force ? force === 'repack' : !sold && autoRepackPick;
  // 4-түр «Предсортировка»: автоматты — тек басқа түр танылмағанда; қолмен таңдалса — әрқашан (flow өзі анық хабарлайды)
  const presort = force ? force === 'presort' : !sold && !repack && autoPresortPick;
  // 6-түр «Сортировка в сетки»: дәл солай
  const net = force ? force === 'net' : !sold && !repack && !presort && autoNetPick;
  return { sold, repack, presort, net };
}

// ---------- «Сортировка в сетки» штрафы (6-түр, пайдаланушы 2026-11-05, мыс. списан ШК 58918252243) ----------
//
// Коробка сияқты, бірақ товар СЕТКАҒА — CON тараға салынады: соңғы пик SMC «Отсортирован в СЦ в контейнер»,
// МХ «Сортировка в сетки МИН.208», тара CON 1000509879. Декларация — «Полибокс» радиосымен (CON). Пример — сол
// декларациядағы ең үлкен Объем; жарамдылығы предсортировкадағыдай: сол тарамен келесі БАСҚА складта пикать етілген
// (мыс. PAP «Предсортирован после сборки», СЦ Истра Виртуальный) — штраф сол пикать еткен сотрудникке.
// Тайлдар: «Выход с КС Сортировка в сетки …» (Выход), «Отгрузка …» (Отгрузка), келесі складтың «Принято на ворота …» (Выгрузка).

export const isNetPick = (p) =>
  !!p && !/выход/i.test(p.mx || '') && (/сортировка в сетки/i.test(p.mx || '') || /отсортирован в сц в контейнер/i.test(p.desc || ''));

/** Предсортировка мен «Сортировка в сетки» бір ағынмен жүреді (декларация «Полибокс», пример басқа складта пикать етілген). */
// v0.19.22: 10-түр «Обновлена ГР» (бізге направить етілген сетка / предсорт) — пример іздеу предсортировкадағыдай
export const presortLike = (kind) => kind === 'presort' || kind === 'net' || kind === 'gr';

// v0.19.21 (user, ШК 59546002184): WMS кейде «Выход с КС …» емес, жай «Выход Сортировка в сетки МНСКХ.ПЦ.1» деп жазады.
export const isNetExit = (r) => /(^|\s)выход(\s+с\s+кс)?\s+сортировка в сетки/i.test(norm(r.mx));

/**
 * Пиктен кейінгі алғашқы «Выход (с КС) Сортировка в сетки …» (сол тарамен). Тара сол складтан кетіп қойса
 * (біздің тарамен «Отгрузка …» не басқа складтағы статусты жол) — іздеу тоқтайды: кейінгі циклдің «Выход»-ын алмаймыз
 * (бұрын пример тарихынан 3 күннен кейінгі басқа складтың «Выход»-ы алынған).
 */
export function findNetExit(rowsIn, pick) {
  if (!pick) return null;
  const home = norm(pick.block);
  for (const x of sortByTime(rowsIn)) {
    if (x.dt.ms <= pick.ms) continue;
    if (x.status && home && norm(x.block) !== home) return null;
    if (pick.tare && x.tare && x.tare !== pick.tare) continue;
    if (isNetExit(x)) return rowInfo(x);
    if (/^отгрузка/i.test(norm(x.mx))) return null;
  }
  return null;
}

/**
 * «Сортировка в сетки» примерін тексеру. Екі жағдай:
 *  1) келесі статусты жол БАСҚА складта — предсортировкадағыдай (arrival);
 *  2) СОЛ складтың пред сортировкасында (пайдаланушы 2026-11-05, пример 58976538140): тара «Выход с КС Сортировка в сетки …»
 *     → «Пред сортировка в СЦ МИН.4» (статуссыз, БІЗДІҢ тара — сотрудник тараны алып келген, «тара» тайлы; штраф соған
 *     болуы мүмкін) → SPS «Предсортирован в СЦ» (басқа тара) → «Выход с КС Пред сортировка …». → { local: true, tareIn, sps, exitPre }.
 */
export function validateNetExample(rowsIn, tare, ref) {
  const v = validatePresortExample(rowsIn, tare, ref);
  if (v.ok || !v.pick) return v;
  const rows = sortByTime(rowsIn);
  const pi = rows.findIndex((r) => r.status && r.tare === tare && r.dt.ms === v.pick.ms);
  if (pi < 0) return v;
  const fi = rows.findIndex((r, i) => i > pi && r.status);
  const first = fi >= 0 ? rows[fi] : null;
  if (!first || isWriteOff(first) || norm(first.block) !== norm(v.pick.block) || !/пред\s*сортировка/i.test(first.mx || '')) return v;
  const between = rows.slice(pi + 1, fi).filter((r) => !r.status && r.tare === tare);
  const tareIn = between.find((r) => norm(r.mx) === norm(first.mx)) || [...between].reverse().find((r) => /пред\s*сортировка/i.test(r.mx || '')) || null;
  const sps = rowInfo(first);
  return {
    ok: true,
    local: true,
    pick: v.pick,
    tareIn: tareIn ? rowInfo(tareIn) : null,
    sps,
    exitPre: findPresortExit(rows, sps),
    exit: findNetExit(rows, v.pick),
    warnings: ['Пример сол складтың пред сортировкасына барған — отгрузка/выгрузка жоқ, тараны әкелген сотрудникті және оның пиктерін қара'],
  };
}

/**
 * Выгрузка: отгрузкадан (болмаса пиктен) кейінгі алғашқы «Принято на ворота …» жолы, сол тарамен, БАСҚА блокта
 * (мыс. 14.10.2026 04:46:46 Внуково 1 «Принято на ворота А8 ВКО 1 1»). → { datetime, date, time, ms, place, block, display }
 */
export function findUnload(rowsIn, from, tare) {
  if (!from) return null;
  const home = norm(from.block);
  const r = sortByTime(rowsIn || []).find(
    (x) => x.dt.ms > from.ms && (!tare || !x.tare || x.tare === tare) && /^принято на ворота/i.test(norm(x.mx)) && (!home || norm(x.block) !== home),
  );
  if (!r) return null;
  return { datetime: r.dt.raw, date: r.dt.date, time: r.dt.time, ms: r.dt.ms, place: [r.block, norm(r.mx)].filter(Boolean).join(' · '), block: r.block, whId: blockWhId(r.block), display: r.dt.raw };
}

/**
 * Тикет комментарийі (пайдаланушы 2026-11-05): «Товар вложен в низ сетки по примеру ШК 58907583015\n<Яндекс сілтеме>».
 * where: 'bottom' — «в низ сетки», 'middle' — «в середину сетки», басқасы — «в сетку».
 */
export function netComment(where, shk, url) {
  const place = where === 'bottom' ? 'в низ сетки' : where === 'middle' ? 'в середину сетки' : 'в сетку';
  return plainComment([`Товар вложен ${place} по примеру ШК ${shk || ''}`.trim(), url || ''].filter(Boolean).join('\n'));
}

/** Қабылдаушы жақтың қысқа аты: «СЦ Истра Виртуальный ID: 6957» → «Истра», «Внуково 1 ID: 354» → «Внуково». */
export function sideName(block) {
  return blockName(block)
    .replace(/^(сц|ск|рц)\s+/i, '')
    .replace(/\s+виртуальный$/i, '')
    .replace(/\s+\d+$/, '')
    .replace(/\s+(опер\s+)?блок$/i, '') // «Подольск блок 3» → «Подольск»; «Красный Бор опер блок 5» → «Красный Бор»
    .replace(/\s+\d+$/, '')
    .trim();
}

/** boxreport (Tare Tracking) жолдарынан: fromMs-тен кейінгі АЛҒАШҚЫ «Принято на ворота …» (сол тара). */
export function firstTrackArrival(rows, fromMs, tare) {
  const c = (rows || [])
    .filter((r) => r.dt && r.dt.ms > fromMs && (!tare || !r.sticker || r.sticker.includes(tare)) && /^принято на ворота/i.test(norm(r.placeName)) && r.whId && r.whId !== '0')
    .sort((a, b) => a.dt.ms - b.dt.ms)[0];
  return c ? { datetime: c.dt.raw, date: c.dt.date, time: c.dt.time, ms: c.dt.ms, place: norm(c.placeName), whId: c.whId, display: `${c.dt.date} ${c.dt.time}:000` } : null;
}
// Упаковка болғанын білдіретін жолдар (пайдаланушы растаған, 2026-10-29): WPU «Переупакован»,
// SGR «Сортировка переупакованного на ПВЗ товара», RSP «Переупакован в сейф-пакет».
// RWP «Ожидает упаковки на столе переупаковки» — әлі упаковка ЕМЕС.
export const isRepacked = (r) =>
  !/ожидает/i.test(r.desc || '') &&
  (['WPU', 'SGR', 'RSP'].includes(r.status) || /^переупакован/i.test(norm(r.desc)) || /сортировка переупакованного/i.test(r.desc || ''));
export const isLayout = (r) => r.status === 'WLR' || /разложен/i.test(r.desc || '');

/**
 * Переупаковка СТАНЦИЯСЫ (стол/короб) АШЫЛҒАН уақыты (пайдаланушы сұрады, 2026-10-29): РЕП/упаковка пигінен
 * бірнеше секунд бұрын, сол МХ-пен бірақ «…_ПарковкаПереупаковки» қосымшасы бар жол (тарасы да сол, TBX).
 * Бір үлкен коробканы/столды бірнеше товар кезекпен өткенде — осы жол сол товардың ӨЗ тарихында тұрады,
 * ашу сәтін білдіреді. Тек тексеру/түсіну үшін, штрафқа қатысы жоқ.
 */
export function findStationOpen(rowsIn, pick) {
  if (!pick?.mx) return null;
  const base = norm(pick.mx);
  if (!base) return null;
  let best = null;
  for (const r of sortByTime(rowsIn)) {
    if (r.dt.ms >= pick.ms) break; // жолдар уақыт бойынша өсу ретімен — бұдан әрі іздеудің қажеті жоқ
    if (pick.ms - r.dt.ms > 30 * 60 * 1000) continue; // тым алыс — басқа цикл болуы мүмкін
    const mx = norm(r.mx);
    if (mx === base || !mx.startsWith(base) || !/парковка/i.test(mx.slice(base.length))) continue;
    if (!best || r.dt.ms > best.dt.ms) best = r;
  }
  return best ? rowInfo(best) : null;
}

/** ±1 мин пиктерінен пример кандидаттары: біздің тарамен, басқа товар; упаковка жолдары (isRepacked) алдымен, сосын уақыты жақыны. */
export function repackCandidates(nearRows, pick, shk) {
  if (!pick?.tare) return [];
  const seen = new Set();
  return nearRows
    .filter((r) => !r.own && r.tare === pick.tare && r.id !== String(shk))
    .sort((a, b) => isRepacked(b) - isRepacked(a) || Math.abs(a.ms - pick.ms) - Math.abs(b.ms - pick.ms))
    .filter((r) => {
      const k = r.id || r.sticker;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map((r) => ({ id: r.id || r.sticker, sticker: r.sticker || '', datetime: r.datetime, time: r.time, desc: r.desc, tare: r.tare }));
}

/**
 * Пример жарамды ма: осы тараға «Переупакован» болған → кейін списан болмаған → қозғалысы бар.
 * Қайтарады: { ok, pick (упаковка жолы), layout (раскладка жолы | null), moves (упаковкадан раскладкаға дейін), warnings, reason }.
 */
export function validateRepackExample(rowsIn, tare, ref) {
  const rows = sortByTime(rowsIn);
  // v0.19.60: ПВЗ-дағы OSS «Переупакован на ПВЗ для продажи» (Офис …перемещение) — складтағы упаковка емес
  const packs = rows.filter((r) => r.tare === tare && isRepacked(r) && !officeId(r.mx));
  if (!packs.length) return { ok: false, reason: `${tare} тарасына упаковка жолы (Переупакован / Сортировка переупакованного / сейф-пакет) жоқ` };
  const near = (r) => Math.abs(r.dt.ms - (ref?.ms ?? r.dt.ms));
  const p = packs.reduce((a, b) => (near(b) < near(a) ? b : a));
  const pick = rowInfo(p);
  // Упаковка жолындағы стикер упаковкада ЖАҢА пайда болды ма (алдыңғы жолдарда басқа стикер: 50280231882 → 48257573504),
  // әлде бұрыннан бар ма (мысалы ORA «Перестикерован после автоотмены» упаковкаға дейін ауыстырған).
  // Бұрыннан барда пайдаланушы көшіретіні — ВБ стикер емес, ID товара (тарихтың бірінші ШК-сы).
  pick.stickerFromRepack = !rows.slice(0, rows.indexOf(p)).some((r) => r.sticker && r.sticker === p.sticker);
  const after = rows.slice(rows.indexOf(p) + 1);
  const wo = after.find(isWriteOff);
  if (wo) return { ok: false, pick, reason: `Пример де упаковкадан кейін списан болған (${wo.dt.raw})` };
  if (!after.length) return { ok: false, pick, reason: 'Упаковкадан кейін қозғалысы жоқ' };
  const li = after.findIndex(isLayout);
  const layout = li >= 0 ? rowInfo(after[li]) : null;
  const moves = [p, ...(li >= 0 ? after.slice(0, li + 1) : after)].slice(0, 30).map(rowInfo);
  const warnings = [];
  if (ref && (norm(pick.mx) !== norm(ref.mx) || norm(pick.block) !== norm(ref.block))) {
    warnings.push(`Пример басқа жерде упаковка болған: ${[pick.block, pick.mx].filter(Boolean).join(' · ')}`);
  }
  if (!layout) warnings.push('Пример ШК-ның раскладкасы («Разложен с переупаковки») табылмады — қозғалысын өзің қара');
  return { ok: true, pick, layout, moves, warnings };
}

// «WBWH WORLD BLR» сияқты ортақ аккаунт — goods/status/history-де нақты сотрудник көрінбейді.
// Ондайда shk-discard тарихынан (revision/shk-discard/shk-history) сол жолдың нақты сотрудникін аламыз.
export const isGenericResp = (r) => /wbwh/i.test(r?.fio || '');

// shk-discard арқылы нақтылауға ТҰРАРЛЫҚ жол: ортақ аккаунт ЖӘНЕ статусы бар (нағыз пик/оқиға).
// Статусы жоқ жолдар — тара қозғалысы (Буфер, «Задания раскладки …», Выход, Отгрузка, СК_…): оларды
// ортақ (жүйелік) аккаунт істейді, нақты адамы жоқ, сондықтан shk-discard-та да табылмайды (v0.19.26,
// пайдаланушы 2026-11-26: «Задания раскладки MNS3» жолы WBWH қалып, жалған «өзің қара» ескертуі шыққан).
export const needsDiscard = (r) => isGenericResp(r) && !!(r && r.status);

/**
 * shk-discard жолдарынан нақты сотрудник: уақыты сол секунд (±1 с) және МХ-ы немесе статусы бірдей жол
 * (МХ дәл бірдей жол бірінші). → { rows, fixed }
 */
export function matchDiscard(m, discardRows) {
  const sec = (ms) => Math.floor(ms / 1000);
  const ok = discardRows.filter((x) => x.dt && Math.abs(sec(x.dt.ms) - sec(m.ms)) <= 1 && x.resp && !isGenericResp(x));
  return ok.find((x) => norm(x.mx) === norm(m.mx)) || ok.find((x) => m.status && x.status === m.status) || null;
}

export function fixGenericResp(rowsInfo, discardRows) {
  let fixed = 0;
  const rows = rowsInfo.map((m) => {
    if (!m || !isGenericResp(m)) return m;
    const d = matchDiscard(m, discardRows);
    if (!d) return m;
    fixed++;
    return { ...m, resp: d.resp, fio: d.fio, genericResp: m.resp, genericFio: m.fio };
  });
  return { rows, fixed };
}

// ---------- «Предсортировка» штрафы (4-түр) ----------
//
// Списан ШК-ның соңғы пигі — PAP «Предсортирован после сборки», МХ «Пред сортировка МП МНПРВ.4», тара CON
// (бокстағыдай «Сортировка в коробки» емес). Тарасының декларациясынан (revision-tare-history) пример ШК алынады
// (бокстағыдай — Объем бойынша ең үлкені). Пример тексеру: сол тараға пикать етілген → кейін қайта пикать/тара
// ауыстырусыз БАСҚА складқа жеткен (келесі статусты жол — басқа блок, мыс. SPS «Предсортирован в СЦ», Гродно).
// Керегі: сол басқа складтағы пикать уақыты, склад аты, сотрудник (фотосымен), «Выход с КС Пред сортировка …» уақыты.

export const isPresortPick = (p) => !!p && (/пред\s*сортировка/i.test(p.mx || '') || /предсортирован после сборки/i.test(p.desc || ''));

export const isPresortExit = (r) => /выход с кс\s+пред\s*сортировка/i.test(norm(r.mx));

/** Пиктен кейінгі алғашқы «Выход с КС Пред сортировка …» жолы (сол тарамен) — тара толып шыққан уақыт. */
export function findPresortExit(rowsIn, pick) {
  if (!pick) return null;
  const r = sortByTime(rowsIn).find((x) => x.dt.ms > pick.ms && isPresortExit(x) && (!pick.tare || !x.tare || x.tare === pick.tare));
  return r ? rowInfo(r) : null;
}

/** «Гродно ID: 3509» → «Гродно» (блок аты, ID-сіз). */
export const blockName = (block) => norm(block).replace(/\s*ID:\s*\d+\s*$/i, '').trim();

/** «Minsk 4 ID: 8745» — бұл складтың тарихында ортақ аккаунт көрінеді, нақты сотрудник shk-discard арқылы (пайдаланушы 2026-11-04). */
export const isMinsk4 = (block) => /^minsk\s*[46](\s|$)/i.test(norm(block)); // Minsk 6 де солай (пайдаланушы 2026-11-05)
/** v0.19.49: Великий Камень — Minsk 3 / 4 / 6 (пиктер ортақ аккаунтта WBWH WORLD BLR, нақты сотрудник shk-discard-та) */
export const isVk = (block) => /^minsk\s*[346](\s|$)/i.test(norm(block));

/**
 * v0.19.49 (user, Великий Камень): «Код МХ» бойынша сол уақытта сол МХ-та пикать етілген товарлардан пример кандидаттары —
 * тек біздің тараға салынғандары (тара бар болса), көлемі үлкені бірінші (белгісізі соңында, уақыты жақыны бұрын).
 * rows — preventing-goods-losses кестесі (parseNear), vols — { id: { volume } }.
 */
export function placeMates(rows, pick, shk, vols = {}) {
  if (!pick?.tare) return [];
  const ex = new Set([shk, pick.sticker].filter(Boolean).map(String));
  const mx = norm(pick.mx);
  return (rows || [])
    .filter((r) => r.status && !isWriteOff(r) && r.tare === pick.tare && r.id && !ex.has(String(r.id)) && !(r.sticker && ex.has(String(r.sticker))) && (!mx || norm(r.mx) === mx) && !isGwsPick(r))
    .map((r) => ({ ...r, volume: vols[r.id]?.volume ?? null, name: vols[r.id]?.name || r.name || '' }))
    .sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || Math.abs(a.ms - pick.ms) - Math.abs(b.ms - pick.ms));
}

/**
 * Ортақ аккаунттың (WBWH WORLD BLR) пиктері — бүкіл склад(тар)дың пиктері бір ID-де. Тек біздің ШК-ның МХ-ындағы
 * жолдарды қалдырамыз (бір сетка/ұяшықта бір адам жұмыс істейді) + өз жолымыз. Нақты сотрудник — shk-discard арқылы.
 */
export const sharedNear = (rows, pick) => (rows || []).filter((r) => r.own || (pick?.mx && norm(r.mx) === norm(pick.mx)));

/** Басқа складтағы склад аты + «пример ШК …» — тікелей көшіруге: «Гродно, пример ШК 57632603562». */
export const arrivalCopy = (arrival, shk) => [blockName(arrival?.block), examplePhrase(shk)].filter(Boolean).join(', ');

/**
 * Предсортировка примері жарамды ма: осы тараға пикать етілген → кейін сол складта қайта пикать етілмеген →
 * басқа складқа жеткен (пиктен кейінгі алғашқы статусты жол — БАСҚА блок). Жеткен жолдың тарасы басқа болуы мүмкін.
 * Қайтарады: { ok, pick, arrival, exit, warnings, reason }.
 */
export function validatePresortExample(rowsIn, tare, ref) {
  const rows = sortByTime(rowsIn);
  const inTare = rows.filter((r) => r.status && r.tare === tare && !isWriteOff(r));
  if (!inTare.length) return { ok: false, reason: `${tare} тарасына пикать етілмеген` };
  // v0.19.16: примердің тараға САЛЫНҒАН жолы — списан ШК-мен бір станцияда (сол МХ), тарадан алынған (GWS басқа МХ-та) жолы емес
  const sameSt = ref?.mx ? inTare.filter((r) => norm(r.mx) === norm(ref.mx) && !isGwsPick(r)) : [];
  const puts = inTare.filter((r) => !isGwsPick(r));
  if (!puts.length) {
    const g = inTare[0];
    return { ok: false, pick: rowInfo(g), reason: `${tare} тарасынан тек АЛЫНҒАН (GWS «Ожидает сортировки», «${g.mx}», ${g.dt.raw}) — тараға салынған жолы жоқ, пример емес` };
  }
  const cand = sameSt.length ? sameSt : puts;
  const dist = (r) => Math.abs(r.dt.ms - (ref?.ms ?? r.dt.ms));
  const p = cand.reduce((a, b) => (dist(b) < dist(a) ? b : a));
  if (ref?.ms && dist(p) > 2 * 864e5) return { ok: false, reason: `${tare} тарасына пикать етілген, бірақ списан ШК пигінен тым алыс (${p.dt.raw})` };
  const pick = rowInfo(p);
  // v0.19.16 (user: «уақыты да алыс, МХ да бірдей емес — айдаладағы біреуді ұсынып тұрсың»): списан пиктен 5 сағаттан алыс
  // және басқа станцияда салынған — пример емес; сол станцияда, бірақ 5 сағаттан алыс — ескертумен
  const far = ref?.ms ? dist(p) > TARE_FAR : false;
  const otherSt = !!ref?.mx && norm(p.mx) !== norm(ref.mx);
  if (far && otherSt) return { ok: false, pick, reason: `Тараға басқа МХ-та («${p.mx}») және списан пиктен ${Math.round(dist(p) / 36e5)} сағ алыс салынған — пример емес` };
  const first = rows.slice(rows.indexOf(p) + 1).find((r) => r.status);
  if (!first) return { ok: false, pick, reason: 'Пиктен кейін басқа складқа жеткені көрінбейді' };
  if (isWriteOff(first)) return { ok: false, pick, reason: `Пиктен кейін списан болған (${first.dt.raw})` };
  const home = norm(pick.block);
  // v0.19.12 (user, ШК 59420760157 / пример 59520837362: «сол складта жоғалған товар — пример предсортировкадан кейін тура сол
  // складта сорт сетки болған ғой»): сол складтың КЕЛЕСІ КЕЗЕҢІ (Сортировка в сетки / в коробки, SMC / SMS) — жарамды пример
  // (wiki «Предсорт — КС»: тараның разборын келесі кезеңде қара). Сол складта қайта ПРЕДсортировка — бұрынғыдай жарамсыз.
  const nextStage = (r) => /^(SMC|SMS)$/.test(r.status || '') || (/сортировка в (сетки|коробки)/i.test(r.mx || '') && !/пред|выход/i.test(r.mx || ''));
  const sameSite = !!home && norm(first.block) === home;
  if (sameSite && !nextStage(first)) {
    return { ok: false, pick, reason: `Пиктен кейін сол складта қайта пикать етілген: ${first.tare || '—'} (${first.dt.raw})` };
  }
  const warnings = [];
  if (sameSite) warnings.push(`Пример сол складтың келесі кезеңіне жеткен: «${first.mx}» (${first.dt.raw}) — товар осы складта жоғалған, разбор осы кезеңде`);
  if (ref?.mx && norm(pick.mx) !== norm(ref.mx)) warnings.push(`Пример басқа МХ-та пикать етілген: «${pick.mx}»`);
  return { ok: true, pick, arrival: rowInfo(first), exit: findPresortExit(rows, pick), warnings };
}

// ---------- «Простой» (5-түр) ----------
//
// Диск ашпайтын жылдам қарау (тек қолмен таңдалады, автоматты анықталмайды): списан ШК-ны пикать еткен сотрудниктің
// preventing-goods-losses пиктерінен (±1 → 2 → 5 → 10 мин, табылғанша) пример ШК: сол кісі списан ШК-дан КЕЙІН
// пикать еткен ең жақын басқа товар; кейін ештеңе болмаса — бұрынғы ең жақыны.

export function simpleExamples(nearRows, pick, shk) {
  if (!pick) return [];
  const ok = nearRows.filter((r) => !r.own && r.id && r.id !== String(shk) && r.sticker !== String(shk));
  const after = ok.filter((r) => r.ms >= pick.ms).sort((a, b) => a.ms - b.ms);
  const before = ok.filter((r) => r.ms < pick.ms).sort((a, b) => b.ms - a.ms);
  const seen = new Set();
  return [...after, ...before]
    .filter((r) => (seen.has(r.id) ? false : seen.add(r.id)))
    .map((r) => ({
      id: r.id,
      sticker: r.sticker || '',
      datetime: r.datetime,
      time: r.time,
      ms: r.ms,
      status: r.status,
      desc: r.desc,
      block: r.block,
      mx: r.mx,
      tare: r.tare,
      tareType: r.tareType,
      emp: r.emp,
      after: r.ms >= pick.ms,
    }));
}

// «Простой» пример нұсқалары (пайдаланушы 2026-11-05, диагностика 31.json):
//  1) сол сотрудниктің списан ШК-дан кейінгі келесі пигі (simpleExamples[0]);
//  2) сол 1-нұсқа салынған тараға, СОЛ МХ-та пикать етілген товарлардың ең үлкені (мл) — кім салғаны маңызды емес
//     (камерадан сол жерді тез табу үшін);
//  3) сотрудниктің өз пиктерінің ең үлкені (мл).
const uniqById = (rows) => {
  const seen = new Set();
  return rows.filter((r) => (seen.has(r.id) ? false : seen.add(r.id)));
};
const notShk = (r, shk) => r.id && r.id !== String(shk) && r.sticker !== String(shk);

/** 2-нұсқаның кандидаттары: tare + МХ бірдей статусы бар жолдар, ref уақытына жақынынан. */
export function sameTareMxPicks(rows, ref, shk) {
  if (!ref?.tare) return [];
  const mx = norm(ref.mx);
  return uniqById(
    (rows || [])
      .filter((r) => r.status && !r.own && notShk(r, shk) && r.tare === ref.tare && (!mx || norm(r.mx) === mx))
      .sort((a, b) => Math.abs(a.ms - ref.ms) - Math.abs(b.ms - ref.ms)),
  );
}

/** 3-нұсқаның кандидаттары: сотрудниктің өз пиктері (статусы бар), списан ШК-ның өзі емес. */
export function ownPicks(rows, emp, shk) {
  return uniqById((rows || []).filter((r) => r.status && !r.own && notShk(r, shk) && (!emp || !r.emp || r.emp === String(emp))));
}

/** Көлемі (мл) ең үлкені (тең болса — салмағы). vols: { id: { volume, weight, name } }. Көлемі белгісіздер алынбайды. */
export function largestByVolume(cands, vols) {
  let best = null;
  for (const c of cands || []) {
    const v = vols?.[c.id];
    if (v?.volume == null) continue;
    if (!best || v.volume > best.volume || (v.volume === best.volume && (v.weight ?? -1) > (best.weight ?? -1))) {
      best = { ...c, volume: v.volume, weight: v.weight ?? null, name: v.name || '' };
    }
  }
  return best;
}

/** Көлемі (мл) бойынша кемімелі тізім (тең болса — салмағы), көлемі белгісіздер алынбайды. */
export function topByVolume(cands, vols, n = 5) {
  return (cands || [])
    .map((c) => ({ c, v: vols?.[c.id] }))
    .filter((x) => x.v?.volume != null)
    .sort((a, b) => b.v.volume - a.v.volume || (b.v.weight ?? -1) - (a.v.weight ?? -1))
    .slice(0, n)
    .map(({ c, v }) => ({ ...c, volume: v.volume, weight: v.weight ?? null, name: v.name || '' }));
}

/**
 * v0.21.22 (user, Сборка, Minsk 3: «списан ШК-ны пикать еткен адамның сол жақын арадағы ең үлкен товарын көрсет — МХ + ID арқылы
 * ізде»): ортақ аккаунттың (WBWH) МХ-тағы пиктерінен нақты сотрудниктікін қалдыру. rows — parseNear жолдары (id = ID товара),
 * disc — shks_history шикі жолдары ({ goods_id, dt «YYYY-MM-DD HH:MM:SS.mmm», employee_id, place_name }). Жол біздікі:
 * өзі сол сотрудникте немесе shk-discard-та сол товардың сол секундтағы (±1 с, МХ сай жолы бірінші) жолы сол сотрудникте.
 */
export function realPicksOf(rows, disc, emp) {
  emp = String(emp || '');
  if (!emp) return [];
  const sec = (s) => {
    const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    return m ? Math.floor(new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime() / 1000) : 0;
  };
  const by = new Map();
  for (const d of disc || []) {
    const k = String(Number(d.goods_id));
    if (!by.has(k)) by.set(k, []);
    by.get(k).push({ s: sec(d.dt), emp: String(d.employee_id || ''), place: d.place_name || '' });
  }
  return (rows || []).filter((r) => {
    if (String(r.emp || '') === emp) return true;
    const h = by.get(String(Number(r.id)));
    if (!h) return false;
    const s = Math.floor(r.ms / 1000);
    const c = h.filter((y) => y.emp && Math.abs(y.s - s) <= 1);
    const m = c.find((y) => norm(y.place) === norm(r.mx || '')) || c[0];
    return m?.emp === emp;
  });
}

/** Соңғы пик «WMI Перемещён без фиксации - Телепорт» — товарда екі ШК болуы мүмкін (стикер басқа товарға жабысқан). */
export const isTeleportPick = (p) => !!p && (/телепорт/i.test(p.desc || '') || (p.status === 'WMI' && /без фиксации/i.test(p.desc || '')));

// Сол кісінің ±1 минуттағы пиктері (WMS: information/preventing-goods-losses).
// Пик 02.10.2026 01:17:11:280 → 02.10.2026 01:16:11 … 02.10.2026 01:18:11 (түн ортасы ауысса — күн де ауысады).
const isoDate = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const isoTime = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
export function nearWindow(pickMs, spanMs = 60000, afterMs = spanMs) {
  const a = new Date(pickMs - spanMs);
  const b = new Date(pickMs + afterMs);
  return { pbDate: isoDate(a), pbTime: isoTime(a), peDate: isoDate(b), peTime: isoTime(b) };
}

export const NEAR_FIELDS = [
  ['date', /^дата/],
  ['id', /^id товара/],
  ['sticker', /^стикер/],
  ['status', /^статус/],
  ['desc', /^описание/],
  ['block', /^блок/],
  ['mx', /место хранения|^мх/],
  ['tareType', /^тип тары/],
  ['tare', /^тара/],
  ['emp', /^сотрудник/],
];

/** Кесте → уақыт бойынша жолдар; өз ШК-мыз own=true. Тара «0» — тара жоқ. */
export function parseNear(table, shk) {
  const rows = rowsToObjects(table, NEAR_FIELDS)
    .map((o) => {
      const dt = parseDT(o.date);
      const tare = o.tare === '0' ? '' : o.tare;
      return { ...o, tare, dt, time: dt?.time || '', datetime: dt?.raw || o.date, own: !!shk && (o.id === String(shk) || o.sticker === String(shk)) };
    })
    .filter((r) => r.dt && (r.id || r.sticker));
  return sortByTime(rows).map(({ dt, _i, ...r }) => ({ ...r, ms: dt.ms }));
}

/** Көшіруге: Дата / ID товара / Стикер / Описание / Тара — таб арқылы (Excel/Блокнотқа). */
export const nearTsv = (rows) =>
  rows.map((r) => [r.datetime, r.id, r.sticker, r.desc, r.tare].join('\t')).join('\n');

// ---------- WMS API жауабы → кесте ----------
//
// Агент WMS-тің өз API-ін шақырады (content/wms-api.js, беттің өз тақырыптарымен) — бетті ашпай, жылдам әрі көзге
// көрінбейді. Жауап WMS бетіндегі кестемен БІРДЕЙ пішінге ({ headers, rows }, мәтін форматы да сондай) келтіріледі,
// сондықтан қалған логика (parseGoodsRows, parseDeclRows, parseContents, parseNear) өзгеріссіз жұмыс істейді.
// Өрістердің сәйкестігі нақты беттің кестесімен салыстырылып тексерілген (пайдаланушының диагностикасы, 2026-10-29).

const z = (v) => (v == null || v === 0 || v === '0' ? '' : String(v));

/** «2026-09-25 18:17:03.67» → «25.09.2026 18:17:03:670» (бетте солай); бөлшегі жоқ болса — «…:SS». */
export function apiDt(s) {
  const m = String(s ?? '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d+))?/);
  if (!m) return String(s ?? '');
  const [, y, mo, d, h, mi, se, fr] = m;
  const base = `${d}.${mo}.${y} ${h}:${mi}:${se}`;
  return fr != null ? `${base}:${(fr + '00').slice(0, 3)}` : base;
}

/** Бетте «Блок» ұяшығы: «Брест ID: 446»; атауы жоқ (wh_id 0) — «ID: 0». */
export const whBlock = (name, id) => [name || '', `ID: ${id ?? 0}`].filter(Boolean).join(' ');

/** shk_history_split_main / _shard жолдары (+ wh_id → атауы) → goods/status/history кестесі. */
export function apiHistoryTable(rows, whNames = {}) {
  return {
    headers: ['Дата', 'ВБ Стикер', 'Статус', 'Описание', 'Блок', 'МХ', 'Тип тары', 'Тара', 'Ответственный', 'ФИО'],
    rows: (rows || []).map((r) => [
      apiDt(r.dt),
      z(r.wbsticker_id),
      r.state_id || '',
      r.state_descr || '',
      whBlock(whNames[r.wh_id], r.wh_id),
      r.place_name || r.place_name_ || '',
      r.tare_type || '',
      z(r.tare_id),
      z(r.state_employee_id),
      r.state_employee_name || '',
    ]),
  };
}

/** tare_declaration_history_v3 → «История деклараций» кестесі (+ әр жолдың t_key-і — ішін сұрау үшін). */
export function apiDeclTable(rows) {
  const list = rows || [];
  return {
    headers: ['Старт жизненного цикла', 'Изменение декларации', 'Подготовка тары', 'Кол-во единиц в таре', 'Ответственный', 'Блок', 'МХ', 'Тип цикла', 'Тип назначения тары', 'Прошла очистку'],
    rows: list.map((r) => [
      apiDt(r.dt_lifecycle),
      apiDt(r.dt),
      apiDt(r.prepare_dt),
      z(r.qty_shk),
      z(r.employee_id),
      r.wh_name || '',
      r.place_name || z(r.place_cod),
      r.lifecycle_init || '',
      r.lifecycle_dst_type || '',
      r.is_tare_content_empty ? 'Да' : 'Нет',
    ]),
    keys: list.map((r) => String(r.t_key ?? '')),
  };
}

/** tare_declaration_history_det_v2 → декларация ішіндегілер (Вложение / Тип / ВБ стикер / Объем / Вес). */
export function apiContentsTable(rows) {
  return {
    headers: ['Дата', 'Вложение', 'Тип', 'ВБ стикер', 'Система-источник заказа', 'Объем (мл)', 'Вес (мг)'],
    rows: (rows || []).map((r) => [
      apiDt(r.dt_in_tare),
      z(r.goods_id),
      r.nm_id != null || r.sku_id != null ? 'Товар' : 'Вложение',
      z(r.wbsticker_id),
      r.entry || '',
      r.volume_ml != null ? String(r.volume_ml) : '',
      r.weight_mg != null ? String(r.weight_mg) : '',
    ]),
  };
}

/** goods_history (сотрудник + уақыт аралығы) → preventing-goods-losses кестесі. Өшірілген жолдар алынбайды. */
export function apiNearTable(rows) {
  return {
    headers: ['Дата', 'ID товара', 'Стикер', 'Статус товара', 'Описание', 'Блок', 'Место хранения (МХ)', 'Тип тары', 'Тара', 'Сотрудник'],
    rows: (rows || [])
      .filter((r) => !r.isdeleted)
      .map((r) => [apiDt(r.dt), z(r.goods_id), z(r.wbsticker_id), r.state_id || '', r.state_descr || '', r.wh_name || '', r.place_name || '', r.tare_type || '', z(r.tare_id), z(r.employee_id)]),
  };
}

/** «05.09.2026» → «2026-09-05» (API күндері). */
export const isoDay = (ddmmyyyy) => {
  const m = String(ddmmyyyy ?? '').match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : String(ddmmyyyy ?? '');
};

// ---------- Декларациялар (WMS: revision-tare-history → История деклараций) ----------

export function parseDeclRows(table) {
  return rowsToObjects(table, DECL_FIELDS).map((o) => ({
    ...o,
    startDt: parseDT(o.start),
    changedDt: parseDT(o.changed),
  }));
}

/**
 * Ашу реті: пик уақыты [старт … өзгеріс] аралығына түсетіні бірінші (ішінен ең соңғы өзгерісі —
 * коробка жабылғандағы толық тізім), сосын пиктен бұрын басталғандары, қалғаны соңында.
 */
export function orderDeclarations(decls, pickMs) {
  const key = (d) => {
    const s = d.startDt?.ms ?? -Infinity;
    const e = d.changedDt?.ms ?? Infinity;
    if (s <= pickMs && pickMs <= e) return [0, -(d.changedDt?.ms ?? 0)];
    if (s <= pickMs) return [1, -(d.startDt?.ms ?? 0)];
    return [2, d.startDt?.ms ?? 0];
  };
  return decls
    .map((d, i) => ({ d, i, k: key(d) }))
    .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.i - b.i)
    .map((x) => x.d);
}

// ---------- Декларация ішіндегілер (вложение) ----------

export function parseContents(table) {
  return rowsToObjects(table, CONTENT_FIELDS).map((o) => ({
    ...o,
    item: firstLongNumber(o.item),
    sticker: firstLongNumber(o.sticker),
    volume: num(o.volume),
    weight: num(o.weight),
  }));
}

export const contentsHas = (items, shk, sticker) =>
  items.some((c) => c.item === shk || (!!sticker && c.sticker === sticker));

/**
 * Пример ШК кандидаттары: списан ШК-ның өзі емес, тек «Товар», Объем бойынша (тең болса Вес бойынша) үлкенінен.
 * shk / sticker — бір мән немесе тізім (тикетте бірнеше ШК болса — БАРЛЫҒЫ кандидаттардан алынады).
 */
export function rankCandidates(items, shk, sticker) {
  const seen = new Set();
  const ids = new Set([].concat(shk ?? []).filter(Boolean).map(String));
  const sts = new Set([].concat(sticker ?? []).filter(Boolean).map(String));
  return items
    .filter((c) => c.item && !ids.has(c.item) && !(c.sticker && sts.has(c.sticker)))
    .filter((c) => !c.type || /товар/i.test(c.type))
    .filter((c) => (seen.has(c.item) ? false : seen.add(c.item)))
    .sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1) || (b.weight ?? -1) - (a.weight ?? -1))
    .map((c) => ({ shk: c.item, sticker: c.sticker, volume: c.volume, weight: c.weight }));
}

// ---------- Тикетте бірнеше ШК (v0.13.0): бір тараға түскен заттарға БІР ортақ пример ----------

/** Бірегей ШК тізімі (реті сақталады): бірдей ШК бірнеше рет кездессе — бір ШК. Массив те, «a,b c» мәтіні де жарайды. */
export function uniqueShks(list) {
  const arr = Array.isArray(list) ? list : String(list ?? '').split(/[\s,;]+/);
  const out = [];
  for (const x of arr) {
    const s = extractShk(x);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** «Тара 5580166731» / « 5580166731 » → цифрлар; « - » (тара жоқ) → ''. */
export const tareDigits = (s) => (String(s ?? '').match(/\d{6,}/) || [''])[0];

/** Бүкіл тикетке БІР Яндекс папка (wbjob атауынсыз): Коробка → «коробка <тара>», Сетки → «тара <тара>». */
export const multiFolderName = (kind, tare) => (tare ? `${['net', 'repack', 'acc'].includes(kind) ? 'тара' : 'коробка'} ${tare}` : '');

/** Коробка пигі: МХ «Сортировка в коробки …» (коробка ұяшығы), «Выход с КС …» емес. */
export const isBoxPick = (p) => !!p && /сортировка в коробки/i.test(p.mx || '') && !/выход/i.test(p.mx || '');

/**
 * Тарих + соңғы пик → автоматты анықталған штраф түрі ('sold' | 'repack' | 'presort' | 'net' | 'box').
 * strict (v0.18.17, пайдаланушы: «ұқсағаны үшін типке бөлме»): МХ «Сортировка в коробки» болмаса — 'box' емес, 'other'.
 */
export function autoKind(rows, pick, { strict = false } = {}) {
  if (!pick) return '';
  const k = resolveKind('', findSold(rows, pick.ms), isRepackPick(pick), isPresortPick(pick), isNetPick(pick));
  const kind = k.sold ? 'sold' : isTeleportNoTare(pick) ? 'wmi' : findReturnBox(rows, pick) ? 'ret' : k.repack ? 'repack' : k.presort ? 'presort' : k.net ? 'net' : isAsmPick(pick) ? 'asm' : isGwsPick(pick) ? 'gws' : isAccPick(pick) ? 'acc' : 'box';
  return strict && kind === 'box' && (!isBoxPick(pick) || isTeleportNoTare(pick)) ? 'other' : kind;
}

/**
 * v0.19.8 (user, тикет 9506994: «бұл коробки штраф түріне жатпайды — коробкада сотрудник товарды салады, пример ШК-ны да салады,
 * пример ПВЗ-да қабылданады»): соңғы пик WMI «Перемещён без фиксации — Телепорт» және тарасы (коробка нөмірі) жоқ → коробка ЕМЕС
 * (wiki 13 «Разбор списаний после статуса WMI»: алдымен задвоение, сосын старший / слепая зона). Тарасы бар коробка пигі өзгермейді.
 */
export const isTeleportNoTare = (p) => isTeleportPick(p) && !p?.tare;

/**
 * Штраф түрінің ТОЛЫҚ тексерісі (v0.18.17, пайдаланушы: «ұқсағаны үшін типке бөлме … тек коробка мен продан емес, жалпы
 * полный»): түрдің анықтамасындағы әр шарт — ok: true (✓) / false (✗) / null (әлі тексерілмеген / тексеру мүмкін емес).
 * Панель мен сканер ортақ. f: { pick, writeOff, sold (findSold), decl ({ exists, contains } | null),
 *   example ({ valid, where, layout } | null), rid ({ delivered } | null) }
 * → { kind, sure (✗ жоқ), items: [{ code, ok, text }], failed: [code] }
 */
export function kindCheck(kind, f = {}) {
  const p = f.pick || {};
  const items = [];
  const add = (code, ok, text) => items.push({ code, ok: ok == null ? null : !!ok, text });
  const ex = f.example;
  const decl = f.decl;
  const tele = isTeleportPick(p);
  if (!kind || kind === 'simple') return { kind, sure: true, items, failed: [] };
  add('wog', !!f.writeOff, '«WOG Списан» жолы бар');
  if (kind === 'box') {
    add('mx', isBoxPick(p), 'МХ «Сортировка в коробки …»');
    add('tbx', !!p.tare && (!p.tareType || p.tareType === 'TBX'), 'тарада коробка нөмірі (TBX)');
    add('tele', !tele, 'соңғы пик Телепорт емес');
    add('decl', decl ? !!decl.contains : null, 'сол коробканың декларациясында списан ШК бар');
    add('ex', ex ? !!ex.valid && ex.where === 'pvz' : null, 'пример сол коробкамен ПВЗ-ға жетті (Готов к выдаче)');
  } else if (kind === 'sold') {
    const s = f.sold;
    add('ors', !!s, '«Релиз - Продан» соңғы пиктен бұрын');
    add('org', s ? !!s.ready : null, 'оның алдында «Готов к выдаче»');
    add('noret', s ? !s.returned : null, 'продан-нан кейін возврат жоқ');
    add('rid', f.rid ? !!f.rid.delivered : null, 'RID «Доставлен» (wbjob)');
  } else if (kind === 'acc') {
    // 13-түр «Приемка» (v0.19.81)
    add('acc', isAccPick(p), 'соңғы пик — приемка (WIJ «Приемка по предраспечатанным ШК», стол приемки)');
    add('tare', !!p.tare, 'приемкада тараға салынған');
    add('ex', ex ? !!ex.valid : null, 'пример сол тараға приемкада салынған, кейін раскладка жасалған');
  } else if (kind === 'repack') {
    add('pack', isRepacked(p), 'соңғы пик — упаковка (SGR / WPU / RSP)');
    add('con', !!p.tare && (!p.tareType || p.tareType === 'CON'), 'упаковкадан кейін тараға (CON) салынған');
    add('ex', ex ? !!ex.valid : null, 'пример сол тараға упаковка болған, кейін списан емес');
    add('layout', ex?.valid ? !!ex.layout : null, 'примердің раскладкасы («Разложен с переупаковки») бар');
  } else if (kind === 'presort' || kind === 'net') {
    if (kind === 'presort') {
      add('mx', /пред\s*сортировка/i.test(p.mx || ''), 'МХ «Пред сортировка …»');
      add('pap', /предсортирован/i.test(p.desc || ''), 'статус «Предсортирован …» (PAP)');
    } else {
      add('mx', /сортировка в сетки/i.test(p.mx || '') && !/выход/i.test(p.mx || ''), 'МХ «Сортировка в сетки …»');
      add('smc', p.status === 'SMC' || /отсортирован в сц в контейнер/i.test(p.desc || ''), 'статус «Отсортирован в СЦ в контейнер» (SMC)');
    }
    add('tele', !tele, 'соңғы пик Телепорт емес');
    add('con', !!p.tare, 'тара (CON) бар');
    // v0.19.13 (user, ШК 48798938383: «нет в декларации деп дұрыс талдамай жатсың — декларация тараларда бола бермейді»):
    // сеткада / предсортировкада декларация шешуші емес — ішінде списан ШК болса ✓, болмаса тексерілмеген (✗ емес; пример тара бойынша)
    add('decl', decl?.contains ? true : null, 'тараның декларациясында списан ШК бар');
    add('ex', ex ? !!ex.valid : null, kind === 'net' ? 'пример басқа складқа / пред сортировкаға жетті' : 'пример басқа складқа жетті');
  } else if (kind === 'gr') {
    add('tele', !tele, 'соңғы пик Телепорт емес');
    add('con', !!p.tare, 'тара (CON) бар');
    add('ex', ex ? !!ex.valid : null, 'пример сол тарамен келесі складқа (бізге) жетті');
    add('start', f.grStart == null ? null : !!f.grStart, 'біздің складта тараны әкелген сәт табылды');
  } else if (kind === 'wmi') {
    add('tele', isTeleportPick(p), 'соңғы пик WMI «Перемещён без фиксации - Телепорт» (заказсыз)');
    add('notare', !p.tare, 'тара жоқ (товармен емес — стикер жүрген)');
  } else if (kind === 'gws') {
    add('gws', isGwsPick(p), 'соңғы пик — «Ожидает сортировки» (GWS): тарадан алынған, коробкаға салынбаған');
    add('tare', !!p.tare, 'товар алынған тара бар');
    add('ex', ex ? !!ex.valid : null, 'сол сотрудник сол тарадан алып коробкаға салған товар (пример) бар');
  } else if (kind === 'asm') {
    add('asm', isAsmPick(p), 'соңғы пик — сборка (APG / ASI)');
    add('tare', !!p.tare, 'тара бар');
    add('ex', ex ? !!ex.valid : null, 'пример ШК тара маршрутын көрсетті');
  } else if (kind === 'ret') {
    // 12-түр «Возвратная коробка — недостача» (v0.19.36)
    const rb = f.ret;
    add('rwp', p.status === 'RWP' || /ожидает упаковки/i.test(p.desc || ''), 'соңғы пик — «Ожидает упаковки на столе переупаковки» (RWP)');
    add('box', rb == null ? null : !!rb, 'тара — ПВЗ-дан келген возвратная коробка, кейін упаковка жоқ');
    add('ex', ex ? !!ex.valid : null, 'пример сол коробкадан столда өңделді');
  } else if (kind === 'lo') {
    // 11-түр «Свой ЛО» (v0.19.35): басқа склад тикетті «разбор на своём ЛО» деп қайтарды
    add('seg', f.lo == null ? null : !!f.lo, 'біздің складтағы бөлік табылды');
    add('away', f.lo ? f.lo.key !== whKey(p.block) : null, 'соңғы пик басқа складта');
  } else if (kind === 'other') {
    add('known', false, 'белгілі түрлердің ешқайсысына сай емес');
  }
  const failed = items.filter((x) => x.ok === false).map((x) => x.code);
  return { kind, sure: !failed.length, items, failed };
}

/** Панель нәтижесінен (R) толық тексеріс: қай қадамдар біткеніне қарай (біткенде ғана ✗ болады). «Простой» — тексерілмейді. */
export function resultKindCheck(R) {
  if (!R?.lastPick) return null;
  const kind = R.autoOther ? 'other' : R.kind || 'box';
  if (kind === 'simple') return null;
  const st = (k) => R.steps?.[k]?.state || '';
  const fin = (k) => ['ok', 'warn', 'err'].includes(st(k));
  const ex = R.example;
  let example = null;
  if (ex) example = { valid: ex.state === 'valid', where: R.pvz?.pvzId ? 'pvz' : R.presort?.arrival ? 'other' : 'none', layout: !!R.repack?.layout };
  else if (fin('example')) example = { valid: false };
  const d = R.declaration;
  const decl = d ? { exists: true, contains: !!d.containsShk } : fin('decl') ? { exists: false, contains: false } : null;
  const rid = R.rid?.rid ? { delivered: isDelivered(R.rid) } : null;
  // «Обновлена ГР»: тараны әкелген сәт (R.gr.start) — талдау біткенше белгісіз (null), табылмаса ✗
  const grStart = kind === 'gr' ? (R.gr ? R.gr.start || false : R.finishedAt ? false : null) : null;
  const lo = kind === 'lo' ? R.lo || (R.finishedAt ? false : null) : null;
  const ret = kind === 'ret' ? R.ret || (R.finishedAt ? false : null) : null;
  return kindCheck(kind, { pick: R.lastPick, writeOff: !!R.writeOff, sold: R.sold || null, decl, example, rid, grStart, lo, ret });
}

// ---------- 10-түр «Обновлена ГР» — бізге направить етілген (v0.19.22) ----------
//
// Пайдаланушы 2026-11-26 (тикет 9466085, ШК 54163665313, тара CON 1000819863, статус «Новый (обновлена ГР)»): басқа склад (Омск)
// өз сеткасын / предсортын тексеріп, тикетті бізге жіберген: «Не обработанный товар из сетки 1000819863, пример обработанного
// 58368796436. Товар вложен на дно, просьба провести разбор». Біз — қабылдаушы жақ: тара біздің складқа келді (Минск 5),
// сотрудник оны пикать ететін жерге алып келді (оның аты тара жолдарында алғаш шыққан сәт: «Сортировка в сетки МИН.501» 23:14:03 —
// скринде «тара» / «вид сетки»), ішіндегілерді пикать етті (пример SMC 23:21:20). Камерадан сол адамды табу үшін — оның сол
// жерде жақын арада пикать еткен ең үлкен товарлары (`grSuggest`). Wiki 7 / Miro «Межсклад активный заказ»: товар тарада болды ма →
// болса неге өңделмеді (слепая зона / бессистемная сортировка / не обработан товар из тары → EMP; задвойка → AWH / EMP / SEL).

/**
 * Біздің складта тара: примердің (немесе списанның) тарихынан arrival (бізде алғашқы статусты жол) алдындағы біздің тараның
 * сол складтағы жолдары, соңғы «Принято на ворота …»-дан бастап (тара қайта қолданылады).
 * start — arrival-ды пикать еткен сотрудниктің тара жолдарындағы АЛҒАШҚЫ жолы (тараны пикать ететін жерге әкелген сәт);
 * ол жоқ болса — arrival алдындағы соңғы «Сортировка в сетки / Пред сортировка / Сортировка в коробки» жолы.
 * → { gate, start, last, sameEmp, moves } | null
 */
export function grTareIn(rowsIn, tare, arrival) {
  if (!tare || !arrival?.ms) return null;
  const home = norm(arrival.block);
  const rows = sortByTime(rowsIn || []).filter((r) => r.tare === tare && norm(r.block) === home && r.dt.ms < arrival.ms && arrival.ms - r.dt.ms <= 24 * 3600000);
  let gi = -1;
  rows.forEach((r, i) => {
    if (/^принято на ворота/i.test(norm(r.mx))) gi = i;
  });
  const seg = gi >= 0 ? rows.slice(gi) : rows;
  const moves = seg.filter((r) => !r.status);
  if (!moves.length) return null;
  const emps = new Set([arrival.resp, arrival.genericResp].filter(Boolean).map(String));
  const byEmp = moves.filter((r) => emps.has(String(r.resp || '')));
  const place = (r) => /сортировка в сетки|пред\s*сортировка|сортировка в коробки/i.test(r.mx || '') && !/выход/i.test(r.mx || '');
  const start = byEmp[0] || [...moves].reverse().find(place) || null;
  return {
    gate: gi >= 0 ? rowInfo(rows[gi]) : null,
    start: start ? rowInfo(start) : null,
    last: byEmp.length > 1 ? rowInfo(byEmp[byEmp.length - 1]) : null,
    sameEmp: byEmp.length > 0,
    moves: moves.map(rowInfo),
  };
}

/**
 * Камерадан сотрудникті табу үшін ұсыныс: оның пиктерінен (preventing-goods-losses жолдары) — алдымен тара тұрған МХ-тағылар
 * (mxs), сосын қалғаны; әр топта көлемі (мл) үлкені бірінші, тең / белгісіз болса уақытқа жақыны. Біздің ШК-лар алынбайды.
 * rows: [{ id, sticker, ms, mx, volume?, … }] → [{ …row, sameMx, rank }]
 */
export function grSuggest(rows, { at = 0, mxs = [], ours = [], limit = 6 } = {}) {
  const M = new Set(mxs.filter(Boolean).map((x) => norm(x).toLowerCase()));
  const O = new Set(ours.filter(Boolean).map(String));
  return (rows || [])
    .filter((x) => x?.id && !O.has(String(x.id)) && !(x.sticker && O.has(String(x.sticker))))
    .map((x) => ({ x, same: M.has(norm(x.mx).toLowerCase()) ? 0 : 1 }))
    .sort((a, b) => a.same - b.same || (b.x.volume ?? -1) - (a.x.volume ?? -1) || Math.abs(a.x.ms - at) - Math.abs(b.x.ms - at))
    .slice(0, limit)
    .map(({ x, same }, i) => ({ ...x, sameMx: !same, rank: i + 1 }));
}

/** Тикет комментарийінен пример ШК-лары: «пример …» сөзінен кейінгі 8–13 таңбалы сандар (басқа склад жазғаны). */
export function commentExamples(text) {
  const out = [];
  const re = /пример[^\d\n]{0,40}(\d{8,13})/gi;
  let m;
  while ((m = re.exec(String(text || '')))) if (!out.includes(m[1])) out.push(m[1]);
  return out.slice(0, 4);
}

// ---------- Пример кандидаттары: тараның ішіндегілер (v0.18.17) ----------

/**
 * Тараға салынған басқа товарлар (search-by-tare немесе сотрудник пиктерінің жолдары) → пример кандидаттары (пайдаланушы:
 * «сол тараға тағы не салынды — именно сол сотрудник салғаны бойынша»). Топтар (g): 0 — сол сотрудник + сол МХ,
 * 1 — сол сотрудник, 2 — сол МХ, 3 — қалғаны; топ ішінде уақытқа жақыны (d) бірінші. exclude — тексерілген / тикеттегі ШК.
 * Ортақ аккаунт (WBWH): pick.genericResp та «сол сотрудник» саналады. → [{ shk, sticker, g, d, ms, datetime, mx, block, emp, status, desc, tare, tareType }]
 */
export function tareMates(rows, pick, shk, exclude = [], { sameMx = false } = {}) {
  if (!pick?.tare) return [];
  const ex = new Set([].concat(shk ?? [], exclude ?? []).filter(Boolean).map(String));
  const mx = norm(pick.mx);
  const emps = new Set([pick.resp, pick.genericResp].filter(Boolean).map(String));
  // sameMx (v0.19.16, предсортировка / сетка): тараға САЛУ — тек сол станцияда (сол МХ); басқа МХ-тағы жол (мыс. GWS
  // «Ожидает сортировки» «Сортировка в коробки …»-да — тарадан АЛУ, тараның басқа толуы) салу емес
  const put = (r) => !sameMx || !mx || (norm(r.mx) === mx && !isGwsPick(r));
  const list = (rows || [])
    .filter((r) => r.status && !r.own && !isWriteOff(r) && r.tare === pick.tare && r.id && !ex.has(r.id) && !(r.sticker && ex.has(r.sticker)) && put(r))
    .map((r) => {
      const same = emps.has(String(r.emp || ''));
      const sameMx = !!mx && norm(r.mx) === mx;
      return {
        shk: r.id,
        sticker: r.sticker || '',
        g: same ? (sameMx ? 0 : 1) : sameMx ? 2 : 3,
        d: Math.abs(r.ms - pick.ms),
        ms: r.ms,
        datetime: r.datetime,
        mx: r.mx,
        block: r.block,
        emp: r.emp || '',
        status: r.status,
        desc: r.desc,
        tare: r.tare,
        tareType: r.tareType,
      };
    })
    .sort((a, b) => a.g - b.g || a.d - b.d);
  const seen = new Set();
  return list.filter((m) => (seen.has(m.shk) ? false : seen.add(m.shk)));
}

/** tareMates → тексеру реті: топ бойынша, топ ішінде көлемі (мл) үлкені (белгісіздері соңында), сосын уақыты жақыны. */
export function orderMates(mates, vols = {}) {
  const v = (m) => vols?.[m.shk]?.volume ?? null;
  return [...(mates || [])]
    .sort((a, b) => a.g - b.g || (v(b) ?? -1) - (v(a) ?? -1) || a.d - b.d)
    .map((m) => ({ ...m, volume: v(m), weight: vols?.[m.shk]?.weight ?? null, name: vols?.[m.shk]?.name || m.name || '' }));
}

// ---------- Предсортировка / сетка: тара бойынша пример (v0.19.13) ----------
//
// Пайдаланушы (ШК 48798938383, CON 1000750372, пример 11 сағаттан кейін басқа адамның пигі болып шыққан — «арасы тым ұзақ»):
// списан ШК-ның тарасына салынғандарды search-by-tare арқылы қара, «Сотрудник» сүзгісінде списан ШК-ны пикать еткен адамды
// таңда — 2–3 сағат ішінде (тіптен 4–5 сағат) сол адам салғандардың ҮЛКЕНІ; сол адам салмаса ғана басқа адамдар.
// Декларация бар болса (ішінде списан ШК) — жақсы, бірақ тараларда бола бермейді.

export const TARE_NEAR = 3 * 3600e3;
export const TARE_FAR = 5 * 3600e3;

/**
 * Тараның бір циклі: пиктен бұрынғы соңғы және кейінгі алғашқы «Выход с КС …» (сол тарамен) — тара толып шыққан сәт.
 * Цикл сыртында салынғандар — тараның басқа толуы (тара қайта қолданылады), пример емес. → { from, to } (мс; шегі жоқ — ±Infinity)
 */
export function tareCycle(rows, pick) {
  let from = -Infinity;
  let to = Infinity;
  if (!pick?.ms) return { from, to };
  // v0.19.16: шекара — «Выход с КС …» және тараны басқа станцияда босату (GWS «Ожидает сортировки» басқа МХ-та: тара келесі кезеңде ашылды)
  const edge = (r) => /выход с кс/i.test(r.mx || '') || (isGwsPick(r) && norm(r.mx) !== norm(pick.mx));
  for (const r of rows || []) {
    if (!edge(r) || (pick.tare && r.tare && r.tare !== pick.tare) || !Number.isFinite(r.ms)) continue;
    if (r.ms < pick.ms && r.ms > from) from = r.ms;
    if (r.ms > pick.ms && r.ms < to) to = r.ms;
  }
  return { from, to };
}

/**
 * Тараға салынғандар (search-by-tare) → пример кандидаттары, деңгеймен (tier): 0 — сол сотрудник ≤ 3 сағ, 1 — сол сотрудник
 * ≤ 5 сағ, 2 — басқалар ≤ 3 сағ, 3 — басқалар ≤ 5 сағ. Тек тараның сол циклі (tareCycle) және ≤ 5 сағ. Ретін orderTiered береді.
 */
export function cycleMates(rows, pick, shk, exclude = []) {
  const cyc = tareCycle(rows, pick);
  // v0.19.16 (user: «ол сотрудник списан ШК-ға дейін де, кейін де сол тараға салған»): сол сотрудниктікі — цикл шекарасына
  // қарамай ≤ 5 сағ (тара жабылып, қайта ашылса да); басқа адамдікі — тек сол цикл
  return tareMates(rows, pick, shk, exclude, { sameMx: true })
    .filter((m) => m.d <= TARE_FAR && (m.g <= 1 || (m.ms > cyc.from && m.ms < cyc.to)))
    .map((m) => ({ ...m, tier: (m.g <= 1 ? 0 : 2) + (m.d <= TARE_NEAR ? 0 : 1) }));
}

/** cycleMates → тексеру реті: деңгей бойынша, деңгей ішінде көлемі (мл) үлкені (белгісіздері соңында), сосын уақыты жақыны. */
export function orderTiered(mates, vols = {}) {
  const v = (m) => vols?.[m.shk]?.volume ?? null;
  return [...(mates || [])]
    .sort((a, b) => (a.tier ?? 9) - (b.tier ?? 9) || (v(b) ?? -1) - (v(a) ?? -1) || a.d - b.d)
    .map((m) => ({ ...m, volume: v(m), weight: vols?.[m.shk]?.weight ?? null, name: vols?.[m.shk]?.name || m.name || '' }));
}

/** Түрі белгісіз (other): пример жарамды — сол тарамен ПВЗ-ға жетті (коробкадағыдай) немесе басқа складқа жетті (предсортировкадағыдай). */
export function validateAnyExample(rowsIn, tare, ref) {
  const a = validateExample(rowsIn, tare, ref?.mx, ref?.ms);
  if (a.ok) return a;
  const b = validatePresortExample(rowsIn, tare, ref);
  if (b.ok) return b;
  return a.pick ? a : b;
}

/**
 * Бірнеше ШК-ның ортақ түрі (тек 'box' / 'net'). force — пайдаланушы таңдағаны; әйтпесе көпшілігі (тең болса — бірінші кездескені).
 * mixed — автоматты түрлері әртүрлі шықты (ескерту үшін). Ешқайсысы box/net болмаса — kind ''.
 */
/** Бірнеше ШК тикетінде коробка / сеткадан басқа рұқсат етілген түрлер (бір ортақ тара, бір пример). */
export const MULTI_SINGLE = ['repack', 'acc', 'ret'];
export function multiKind(force, kinds) {
  const list = (kinds || []).filter(Boolean);
  const mixed = new Set(list).size > 1;
  if (force === 'box' || force === 'net') return { kind: force, mixed };
  // v0.21.11 (user: 4 ШК бір переупаковка столынан — «неге пример ШК жоқ?»): Переупаковка / Приемка / Возвратная коробка
  // та бірнеше ШК-мен — ортақ тара, бір пример (тікелей таңдалса немесе ШК-лардың бәрі сол түр болса)
  if (MULTI_SINGLE.includes(force)) return { kind: force, mixed };
  if (list.length && !mixed && MULTI_SINGLE.includes(list[0])) return { kind: list[0], mixed };
  const n = (k) => list.filter((x) => x === k).length;
  const kind = n('net') > n('box') ? 'net' : n('box') > n('net') ? 'box' : list.find((x) => x === 'box' || x === 'net') || '';
  return { kind, mixed };
}

/**
 * Барлық ШК бір тарада болуы керек: тикеттің «Тара» мәні, болмаса бірінші ШК-ның пик тарасы.
 * items: [{ shk, tare }] (соңғы пигі табылғандар). → { tare, ticketMiss, group, others }:
 * others — басқа тарада (бөлек көрсетіледі); пик жолында тарасы жоқтар топта қалады.
 * ticketMiss — тикеттің тарасы ешбір пикте жоқ (онда бірінші ШК-ның пик тарасы алынады).
 */
export function groupByTare(items, ticketTare = '') {
  const list = items || [];
  const withTare = list.filter((x) => x.tare);
  let tare = tareDigits(ticketTare);
  let ticketMiss = false;
  if (tare && withTare.length && !withTare.some((x) => x.tare === tare)) {
    ticketMiss = true;
    tare = '';
  }
  if (!tare) tare = withTare[0]?.tare || '';
  return { tare, ticketMiss, group: list.filter((x) => !x.tare || x.tare === tare), others: list.filter((x) => x.tare && x.tare !== tare) };
}

/** Декларация ішінде жоқ ШК-лар (group: [{ shk, sticker }]). */
export const contentsMissing = (items, group) => (group || []).filter((g) => !contentsHas(items, g.shk, g.sticker)).map((g) => g.shk);

// ---------- Тикеттер тізімін сканерлеу (v0.15.0, пайдаланушы 2026-11-17) ----------
//
// wbjob «Тикеты» бетіндегі «Сканерлеу» батырмасы әр тикеттің ШК-сын WMS тарихынан қарап шығып, тізімнің өзінде көрсетеді:
// списанға дейінгі соңғы пик (МХ, статус, описание) және агент оны қай штраф түрімен қарайтыны.

/**
 * Тарих жолдары → { kind, pick, writeOff, sold, notes }.
 * kind: 'sold' | 'repack' | 'presort' | 'net' | 'box' — autoKind-тағыдай; 'other' — ешбір түрге сай келмеді (соңғы пиктің
 * МХ-ы «Сортировка в коробки» емес: autoKind оны әдепкі бойынша 'box' дейді, ал тізімде «өзің қара» деп бөлек көрсетеміз);
 * '' — списанға дейін пик табылмады.
 * notes — кодтар (мәтіні content/wbjob-scan.js-те): 'nowog' («WOG Списан» жолы жоқ), 'teleport', 'notare' (пик жолында
 * тара жоқ), 'tare:<тип>' (коробка, бірақ тара TBX емес). Сотрудник деректері (ID, ФИО) ӘДЕЙІ қайтарылмайды.
 */
export function scanInfo(rowsIn) {
  const lp = findLastPick(rowsIn);
  const writeOff = lp.writeOff ? { datetime: lp.writeOff.datetime } : null;
  if (!lp.pick) return { kind: '', pick: null, writeOff, sold: null, notes: ['nopick'] };
  const p = lp.pick;
  const kind = autoKind(rowsIn, p, { strict: true });
  const notes = [];
  if (!writeOff) notes.push('nowog');
  else if (is5lr(lp.writeOff)) notes.push('5lr');
  if (isTeleportPick(p)) notes.push('teleport');
  if (kind !== 'sold' && kind !== 'other' && kind !== 'wmi' && !p.tare) notes.push('notare');
  if (kind === 'box' && p.tare && p.tareType && p.tareType !== 'TBX') notes.push('tare:' + p.tareType);
  const fs = kind === 'sold' ? findSold(rowsIn, p.ms) : null;
  if (fs?.why) notes.push(fs.why); // noready | return
  if (kind === 'repack' && !isRepacked(p)) notes.push('norepack');
  const sold = fs?.sold || null;
  return {
    kind,
    pick: { datetime: p.datetime, status: p.status, desc: p.desc, mx: p.mx, block: p.block, tare: p.tare, tareType: p.tareType },
    writeOff,
    sold: sold ? { datetime: sold.datetime } : null,
    notes,
  };
}

/**
 * Сканер (v0.15.3): пример ШК қайда пикать етілді — тексеру нәтижесінен (validateExample / validatePresortExample /
 * validateNetExample) қысқа ақпарат. where: 'pvz' (ПВЗ-ға жетті), 'other' (басқа склад), 'local' (сол складтың өзінде —
 * онда МХ маңызды), 'none' (кейінгі пик көрінбейді). Сотрудник деректері қайтарылмайды.
 */
export function scanExampleWhere(v, pickBlock) {
  if (!v) return { where: 'none' };
  const pick = v.pick ? { datetime: v.pick.datetime, mx: v.pick.mx, block: v.pick.block } : null;
  const at = (r) => (r ? { block: r.block || '', mx: r.mx || '', status: r.status || '', desc: r.desc || '', datetime: r.datetime || '' } : {});
  if (v.local) return { where: 'local', pick, ...at(v.sps || v.tareIn) };
  // Переупаковка (v0.18.17): примердің раскладкасы («Разложен с переупаковки») — штраф сол жерде
  if (v.layout) {
    const home = norm(pickBlock || '');
    return { where: home && norm(v.layout.block) === home ? 'local' : 'other', step: 'layout', pick, ...at(v.layout) };
  }
  // Продан / түрі белгісіз: сол сотрудниктің пигі (камерадан табу үшін), тексерілетін «келесі жер» жоқ
  if (v.self) return { where: 'self', pick, ...at(v.pick), dSec: v.dSec ?? null };
  const a = v.arrival;
  if (!a) return { where: 'none', pick };
  const pvz = officeId(a.mx);
  if (pvz) return { where: 'pvz', pick, pvzId: pvz, ...at(a) };
  const home = norm(pickBlock || v.pick?.block || '');
  return { where: home && norm(a.block) === home ? 'local' : 'other', pick, ...at(a) };
}

// ---------- «Скрин құралы» (v0.14.0): камера бетіндегі аймақ скриншоты ----------

/**
 * Скринді сақтағанда ұсынылатын атаулар = панельдегі көшіру чиптерінің атаулары (уақыттардан басқасы), штраф түрі бойынша.
 * Атауға нөмір қосылады (пайдаланушы таңдады, 2026-11-13): ШК-ға қатыстылары — ШК, коробка/сетка қозғалыстары — тара.
 * r — панельдің ағымдағы нәтижесі (жоқ болса — нөмірсіз жалпы тізім). → [{ label, name }] (name — кеңейтусіз файл атауы).
 */
export function screenshotNames(kind, r) {
  const out = [];
  const add = (label, num) => {
    const name = sanitizeFolderName(num ? `${label} ${num}` : label);
    if (name && !out.some((x) => x.name === name)) out.push({ label, name });
  };
  if (!r || !kind) {
    ['вложение', 'товар', 'пример', 'закрытие', 'перемещение', 'наполнение', 'выход', 'заэтажка', 'отгрузка', 'выгрузка', 'простой'].forEach((x) => add(x, ''));
    return out;
  }
  // Тикетте бірнеше ШК: ортақ талдауға кірген әр вложение
  const wo = r.multi ? (r.multi.items || []).filter((x) => x.lastPick && !x.otherTare).map((x) => x.shk) : [r.shk];
  const shks = wo.length ? wo : [r.shk];
  const ex = r.example?.shk || '';
  const tare = r.multi?.ticketTare || r.multi?.tare || r.lastPick?.tare || '';
  const each = (label) => shks.forEach((s) => add(label, s));
  if (kind === 'box') {
    each('вложение');
    if (ex) add('пример', ex);
    ['закрытие', 'перемещение', 'наполнение'].forEach((x) => add(x, tare));
  } else if (kind === 'net') {
    each('вложение');
    each('товар');
    if (ex) add('пример', ex);
    ['выход', 'заэтажка', 'отгрузка', 'выгрузка', 'наполнение'].forEach((x) => add(x, tare)); // заэтажка — отгрузкаға дейін (пайдаланушы, v0.15.5)
    if (r.presort?.local) {
      add('тара', tare);
      if (ex) add('пикать', ex);
    }
  } else if (kind === 'sold') {
    add('товар', r.shk);
    if (ex) add('пример', ex);
  } else if (kind === 'repack') {
    add('короб открыт', tare); // v0.19.25 (user): атаулар тек орысша
    add('тара', tare); // v0.19.44 (user): «мұнда тара деген болу керек»
    each('вложение');
    each('товар'); // v0.19.43 (user): кейде «вложение», кейде «товар»
    add('товар', ''); // v0.19.44 (user): «жай "товар" деген болсын, ШК-сыз»
    add('искомый товар', ''); // v0.19.43 (user): «неге искомый товар жоқ»; v0.19.45: ШК-сыз
    if (ex) add('пример', ex);
    ['выход', 'заэтажка', 'отгрузка', 'выгрузка'].forEach((x) => add(x, tare)); // v0.19.31 (user): «выход» — заэтажкадан бұрын, сеткадағыдай
    ['коробка', 'разбор'].forEach((x) => add(x, tare)); // v0.19.43 (user): «неге коробка немесе разбор жоқ»
  } else if (kind === 'acc') {
    // 13-түр «Приемка» (v0.19.81): приемкада тараға салу, отгрузка, раскладка складындағы выгрузка
    add('тара', tare);
    each('вложение');
    each('товар');
    add('товар', '');
    add('искомый товар', '');
    if (ex) add('пример', ex);
    ['отгрузка', 'выгрузка', 'раскладка', 'разбор'].forEach((x) => add(x, tare));
  } else if (kind === 'presort') {
    each('вложение');
    each('товар');
    if (ex) add('пример', ex);
    add('выход', tare);
    if (ex && r.presort?.arrival) add('пикать', ex);
  } else if (kind === 'gr') {
    // v0.19.22 (user): тараны әкелген сәт — «тара» / «вид сетки»; сосын разбор (wiki 7 — обработка тары)
    each('вложение');
    each('товар');
    if (ex) add('пример', ex);
    ['тара', 'вид сетки'].forEach((x) => add(x, tare));
    if (ex) add('пикать', ex);
    add('разбор', tare);
  } else if (kind === 'wmi') {
    add('товар', r.shk);
    if (ex) add('пример', ex); // v0.19.27: сол сотрудниктің ең үлкен пигі
    (r.wmi?.checks || []).forEach((c) => c.seconds?.[0] && add('второй шк', c.seconds[0].id));
  } else if (kind === 'gws') {
    add('товар', r.shk);
    if (ex) add('пример', ex);
    add('тара', tare);
  } else if (kind === 'asm') {
    each('вложение');
    each('товар');
    if (ex) add('пример', ex);
    ['пропикивание', 'точка сброса', 'предсортировка', 'нет архива'].forEach((x) => add(x, tare));
  } else if (kind === 'ret') {
    // 12-түр «Возвратная коробка — недостача» (v0.19.36)
    const bt = r.ret?.tare || tare;
    add('короб открыт', bt);
    add('товар', r.shk);
    if (ex) add('пример', ex);
    add('выгрузка', bt);
  } else if (kind === 'lo') {
    // 11-түр «Свой ЛО» (v0.19.35): біздің складтағы кезеңдер (обмер, предсорт, вложение …), тара, пустая упаковка
    const seen = new Set();
    (r.lo?.picks || []).filter((x) => !x.dup).forEach((x) => {
      const st = x.stage && !['выход', 'отгрузка', 'выгрузка', ''].includes(x.stage) ? x.stage : 'пикать';
      if (!seen.has(st)) add(st, r.shk);
      seen.add(st);
    });
    const lt = r.lo?.last?.tare || '';
    ['выход', 'отгрузка'].forEach((x) => add(x, lt));
    add('пустая упаковка', r.shk);
  } else if (kind === 'simple') {
    add('товар', r.shk);
    const vs = (r.simple?.variants || []).map((v) => v.shk).filter(Boolean);
    (vs.length ? vs : [ex]).filter(Boolean).forEach((s) => add('пример', s));
  } else {
    return screenshotNames('', null);
  }
  if (kind !== 'box') {
    // v0.19.46 (user, предсортировка тізімі: «неге разбор жоқ? скрин жасарда жай "тара" деген жоқ») — коробкадан басқа барлық түрде
    if (tare) add('разбор', tare);
    add('тара', '');
  }
  add('простой', ''); // v0.19.43 (user): «бүкіл жерде простой деген болсын» — әр түрде, скрин де, видео да; v0.19.45: ШК-сыз
  return out;
}

// ---------- Камера уақытына сай атау бірінші (v0.21.40, user: «скрин / видеода максимально пайдалы дайын атаулар») ----------

/** Атау → оқиға уақыты («ДД.ММ.ГГГГ сс:мм:сс…»): вложение / товар — сол ШК-ның соңғы пигі, пример — примердің пигі, выход,
 *  отгрузка, выгрузка, короб открыт, тара (ГР), пикать (басқа складта), раскладка. screenshotNames-тегі атаулармен бірдей. */
export function nameTimes(kind, r) {
  const out = {};
  if (!r) return out;
  const nm = (label, num) => sanitizeFolderName(num ? `${label} ${num}` : label);
  const put = (label, num, dt) => {
    if (dt) out[nm(label, num)] = dt;
  };
  const tare = r.multi?.ticketTare || r.multi?.tare || r.lastPick?.tare || '';
  const items = r.multi ? (r.multi.items || []).filter((x) => x.lastPick && !x.otherTare) : [{ shk: r.shk, lastPick: r.lastPick }];
  for (const it of items) for (const lab of ['вложение', 'товар', 'искомый товар']) put(lab, it.shk, it.lastPick?.datetime);
  const ex = r.example?.shk || '';
  if (ex) put('пример', ex, r.example?.pick?.datetime);
  put('выход', tare, (r.boxExit || r.example?.exit)?.datetime);
  put('отгрузка', tare, (r.shipment || r.example?.shipment)?.datetime);
  put('выгрузка', tare, (r.foreignArrival || r.unload || r.example?.unload)?.datetime);
  put('короб открыт', r.ret?.tare || tare, (r.stationOpen || r.ret?.open)?.datetime);
  put('тара', tare, (r.gr?.start || r.presort?.local?.tareIn || r.presort?.arrival)?.datetime);
  put('вид сетки', tare, r.gr?.start?.datetime);
  if (ex) put('пикать', ex, (r.presort?.arrival || r.presort?.local?.sps)?.datetime);
  put('раскладка', tare, r.repack?.layout?.datetime);
  return out;
}

/** Камера уақытына (at: «ДД.ММ.ГГГГ сс:мм:сс» немесе «сс:мм:сс») ең жақын оқиғаның атауы (≤ 5 мин) — тізімде бірінші, hint: true.
 *  Салыстыру тәулік уақыты бойынша (камераның «к дате» күні архивте бүгінгі болып тұруы мүмкін). */
export function rankNames(names, times, at) {
  const tod = (s) => {
    const m = /(\d{2}):(\d{2}):(\d{2})/.exec(String(s || ''));
    return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : NaN;
  };
  const a = tod(at);
  const list = (names || []).map((n) => ({ ...n }));
  if (!Number.isFinite(a)) return list;
  let best = null;
  for (const n of list) {
    const b = tod(times?.[n.name]);
    if (!Number.isFinite(b)) continue;
    let d = Math.abs(a - b);
    d = Math.min(d, 86400 - d);
    if (d <= 300 && (!best || d < best.d)) best = { n, d };
  }
  if (!best) return list;
  best.n.hint = true;
  return [best.n, ...list.filter((x) => x !== best.n)];
}

// ---------- «вложение + пример ШК» бір видео (v0.19.25) ----------

/** Екі пик (вложение мен пример) уақыты жақын болса (≤ maxGap с) — бір видео аралығы: БІРІНШІ салынғаны −before с …
 *  ЕКІНШІСІ +after с (user 2026-11-26: «бірінші қайсысы салынды — содан −10 с, екінші қайсысы — содан +15 с»).
 *  → { from, to, gap, first: 'wo'|'ex' } (from/to «ДД.ММ.ГГГГ сс:мм:сс») немесе null (уақыт жоқ / алыс). */
export function pairRange(wo, ex, { maxGap = 120, before = 10, after = 15 } = {}) {
  const a = parseDT(wo?.datetime);
  const b = parseDT(ex?.datetime);
  if (!a?.time || !b?.time) return null;
  const gap = Math.abs(a.ms - b.ms) / 1000;
  if (gap > maxGap) return null;
  const [p, q, first] = a.ms <= b.ms ? [wo, ex, 'wo'] : [ex, wo, 'ex'];
  const from = shiftDt(p.datetime, -before);
  const to = shiftDt(q.datetime, after);
  return from && to ? { from, to, gap: Math.round(gap), first } : null;
}

/** «вложение + пример» видеосының файл атауы (тек орысша). */
export const pairVideoName = (wo, ex) => sanitizeFolderName(`вложение ${wo} + пример ${ex}`);

// ---------- «Наполнение» видео / выгрузка — атау сұралмайды (v0.18.12) ----------

/** «ДД.ММ.ГГГГ сс:мм:сс[:мс]» → мс (тек салыстыру үшін, UTC ретінде). Жарамсыз — NaN. */
function camMs(s) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(String(s || '').trim());
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]) : NaN;
}

/**
 * Камера бетінде «от» өрісі «от–до» батырмасы қойған күйде (пик −5 с, күнімен) өзгермей тұрса, ал «до»-ны пайдаланушы өзі
 * өзгертсе (тараны / коробканы жапқан сәтке дейін қарап) — бұл «наполнение»: камераның «Скачать видео» немесе S3 (выгрузка)
 * батырмасы басылғанда атау СҰРАЛМАЙДЫ (user 2026-11-21). Қай пиктің «от–до»-сы есепке алынады:
 *   «Сортировка в сетки» / «Предсортировка» — списан (вложение) ШК(-лар);
 *   «Коробка» — списан ШК(-лар) ЖӘНЕ пример ШК (қайсысы коробкаға бірінші салынса, пайдаланушы соның «от–до»-сын басады).
 * Басқа түрлер — null (бұрынғыдай сұралады).
 * → { ranges: [{ from, to }] (батырма қоятын «от» / «до», «ДД.ММ.ГГГГ сс:мм:сс»), name: видео атауы «наполнение <тара>»,
 *     label: 'наполнение' (сілтеме .txt атауы — выгрузка тізіміндегідей, нөмірсіз) } | null
 */
export function autoFillInfo(kind, r) {
  if (!r?.shk) return null;
  const k = kind || r.kind || 'box';
  if (!['box', 'net', 'presort'].includes(k)) return null;
  // Тикетте бірнеше ШК: ортақ талдауға кірген әр вложение (screenshotNames-тегідей)
  const multi = r.multi ? (r.multi.items || []).filter((x) => x.lastPick && !x.otherTare).map((x) => x.lastPick) : [];
  const wo = multi.length ? multi : [r.lastPick];
  const picks = k === 'box' ? [...wo, r.example?.pick] : wo;
  const ranges = [];
  for (const p of picks) {
    const from = shiftDt(p?.datetime, -CAM_BEFORE);
    const to = shiftDt(p?.datetime, CAM_AFTER);
    if (from && to && !ranges.some((x) => x.from === from)) ranges.push({ from, to });
  }
  if (!ranges.length) return null;
  const tare = r.multi?.ticketTare || r.multi?.tare || r.lastPick?.tare || '';
  return { ranges, name: sanitizeFolderName(tare ? `наполнение ${tare}` : 'наполнение'), label: 'наполнение' };
}

/**
 * Камерадағы ағымдағы аралық (range = { from, to }, «ДД.ММ.ГГГГ сс:мм:сс») «наполнение» ме:
 *   «от» — батырма қойған мәнмен ДӘЛ бірдей (өзгермеген), «до» — батырманың мәні ЕМЕС (пайдаланушы өзгерткен) және «от»-тан кейін.
 * «до» өзгермесе — бұл вложение / пример видеосы (−5 … +15 с): атау бұрынғыдай сұралады.
 */
export function isAutoFill(auto, range) {
  if (!auto?.ranges?.length || !range) return false;
  const from = String(range.from || '').trim();
  const to = String(range.to || '').trim();
  const a = camMs(from);
  const b = camMs(to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return false;
  return auto.ranges.some((x) => x.from === from && x.to !== to);
}

/** Екі тіктөртбұрыш қиылыса ма ({ left, top, width, height }; шеті жанасса — қиылыспайды). */
export function rectsOverlap(a, b) {
  if (!a || !b) return false;
  return a.left < b.left + b.width && b.left < a.left + a.width && a.top < b.top + b.height && b.top < a.top + a.height;
}

/**
 * Панель терезесін (win) скрин аймағынан (region) тыс, экранның жұмыс аймағы (area) ішіне қою орны.
 * Ретімен: аймақтың оң жағы, сол жағы, асты, үсті. Сыймаса — null (шақырушы терезені кішірейтеді). Бәрі экран (DIP) px.
 */
export function placeOutside(win, region, area, gap = 8) {
  if (!rectsOverlap(win, region)) return { left: win.left, top: win.top, moved: false };
  const { width: w, height: h } = win;
  const clampY = (y) => Math.min(Math.max(y, area.top), area.top + area.height - h);
  const clampX = (x) => Math.min(Math.max(x, area.left), area.left + area.width - w);
  const cands = [
    { left: region.left + region.width + gap, top: clampY(win.top) },
    { left: region.left - w - gap, top: clampY(win.top) },
    { left: clampX(win.left), top: region.top + region.height + gap },
    { left: clampX(win.left), top: region.top - h - gap },
  ];
  const inside = (c) => c.left >= area.left && c.top >= area.top && c.left + w <= area.left + area.width && c.top + h <= area.top + area.height;
  const ok = cands.find((c) => inside(c) && !rectsOverlap({ ...c, width: w, height: h }, region));
  return ok ? { left: Math.round(ok.left), top: Math.round(ok.top), moved: true } : null;
}

// ---------- Пример ШК тексеру ----------

/** «Office 50138099.movement» / «Офис102755.перемещение» → ПВЗ ID */
export function officeId(mx) {
  const m = norm(mx).match(/(?:office|офис)\s*(\d+)/i);
  return m ? m[1] : null;
}

/**
 * Пример жарамды ма: осы тараға пикать етілген → кейін басқа тараға ауыспаған →
 * ПВЗ-ға (Office…) осы тарамен жеткен.
 */
export function validateExample(rowsIn, tare, refMx, refMs) {
  const st = sortByTime(rowsIn).filter((r) => r.status);
  // Тара басқа күндері қайта қолданылуы мүмкін — списан ШК пигіне жақын (±2 күн) жолды аламыз
  const near = refMs ? st.findIndex((r) => r.tare === tare && Math.abs(r.dt.ms - refMs) <= 2 * 864e5) : -1;
  const i = near >= 0 ? near : st.findIndex((r) => r.tare === tare);
  if (i < 0) return { ok: false, reason: `${tare} тарасына пикать етілмеген` };

  const pick = rowInfo(st[i]);
  const after = st.slice(i + 1);
  const j = after.findIndex((r) => officeId(r.mx));
  const moved = (j < 0 ? after : after.slice(0, j)).find((r) => r.tare && r.tare !== tare && !isWriteOff(r));
  if (moved) return { ok: false, pick, reason: `Кейін басқа тараға ауысқан: ${moved.tare} (${moved.dt.raw})` };
  if (j < 0) return { ok: false, pick, reason: 'ПВЗ-ға жеткені (Готов к выдаче) көрінбейді' };

  const arrival = rowInfo(after[j]);
  if (arrival.tare && arrival.tare !== tare) {
    return { ok: false, pick, arrival, reason: `ПВЗ-ға басқа тарамен жеткен: ${arrival.tare}` };
  }
  const warnings = [];
  if (refMx && norm(pick.mx) !== norm(refMx)) warnings.push(`Пример басқа МХ-та пикать етілген: «${pick.mx}»`);
  if (!arrival.tare) warnings.push('ПВЗ жолында тара көрсетілмеген');
  return { ok: true, pick, arrival, exit: findBoxExit(rowsIn, pick), warnings };
}

// ---------- 7-түр «Сборка (APG / ASI)» (v0.19.2, wiki 15 «Разбор списаний после статусов APG / ASI») ----------
//
// Соңғы пик APG «Сборка упакованного товара» / ASI «Собран на потоковой сборке». Шешім тара маршрутына тәуелді: тара точка сброса
// арқылы өтті ме («Пропикивание при сдаче сборочного листа в сетку» — пример ШК тарихында), келесі кезең Предсортировка ма әлде
// Автосортер ме. Автосортер МХ-ының нақты атауы белгісіз — «автосорт / сортер» сөздерімен ізделеді (расталмаған).

export const isAsmPick = (p) => !!p && (/^(APG|ASI)$/.test(p.status || '') || /сборка упакованного|собран на потоковой сборке/i.test(p.desc || ''));
const isDropRow = (r) => /пропикивание при сдаче сборочного листа|точк\S* сброса/i.test(`${r.desc} ${r.mx}`);
const isAutoSorter = (r) => /автосорт|сортер/i.test(`${r.mx} ${r.desc}`);
const isPresortStage = (r) => r.status === 'SPS' || r.status === 'PAP' || /пред\s*сортировк|предсортирован/i.test(`${r.mx} ${r.desc}`);

/**
 * Пример ШК тарихы → тара маршруты: { ok, pick (сол тараға түскен жолы), drop (точка сброса жолы | null),
 *   next: { stage: 'presort' | 'autosorter', row } | null, reason }.
 */
export function asmRoute(rowsIn, tare, refMs) {
  const st = sortByTime(rowsIn);
  const near = st.findIndex((r) => r.tare === tare && Math.abs(r.dt.ms - refMs) <= 2 * 864e5);
  const i = near >= 0 ? near : st.findIndex((r) => r.tare === tare);
  if (i < 0) return { ok: false, reason: `${tare} тарасы тарихта жоқ` };
  const pick = rowInfo(st[i]);
  let drop = isDropRow(st[i]) ? pick : null;
  let next = null;
  for (const r of st.slice(i + 1)) {
    if (isWriteOff(r)) break;
    if (!drop && isDropRow(r)) {
      drop = rowInfo(r);
      continue;
    }
    if (isAutoSorter(r)) {
      next = { stage: 'autosorter', row: rowInfo(r) };
      break;
    }
    if (isPresortStage(r)) {
      next = { stage: 'presort', row: rowInfo(r) };
      break;
    }
    if (r.status && r.tare && r.tare !== tare) break;
  }
  return { ok: !!next, pick, drop, next, reason: next ? '' : 'Келесі кезең (предсортировка / автосортер) тарихта көрінбейді' };
}

/** Wiki 15 кестесі: маршрут → шешім (мәтін). */
export function asmAdvice(route) {
  if (!route?.next) return 'Тара маршруты анықталмады — пример ШК тарихын өзің қара (точка сброса? келесі кезең?).';
  const viaDrop = !!route.drop;
  if (route.next.stage === 'presort') {
    return viaDrop
      ? 'Тара → точка сброса → Предсортировка: «Пропикивание при сдаче сборочного листа» кезіндегі вложение дұрыс па тексер; дұрыс болса → Предсортировка в СЦ операциясын тексер (разбор сол кезеңде).'
      : 'Тара → точка сбросасыз → Предсортировка: предсортировка операциясын тексер; товар тарада болмаса, тара толық өңделіп, аномалия жоқ болса → долг сборка сотрудникіне.';
  }
  return viaDrop
    ? 'Тара → точка сброса → Автосортер: «Пропикивание»-де вложение дұрыс, бірақ автосортерде қадағалау мүмкін емес → AWH; товар «Пропикивание» кезінде болмаған → долг сборка сотрудникіне.'
    : 'Тара → точка сбросасыз → Автосортер: сборкадағы вложениенің дұрыстығын анықтау мүмкін болмаса — списание по КО (коллективное) → AWH, коммент «Не выявлена вина исполнителя по коллективному списанию»; списание на одного EMP + AWH → өзгеріссіз, коммент «Сборка без точки сброса».';
}

// ---------- ПВЗ / ФПВЗ ----------

export function pvzInfo(arrival, tare) {
  if (!arrival) return null;
  const fio = norm(arrival.fio);
  const kind = /пвз\s*партн[её]р/i.test(fio) ? 'ПВЗ' : fio ? 'ФПВЗ' : '?';
  return {
    tare: arrival.tare,
    tareMatch: !!arrival.tare && arrival.tare === tare,
    pvzId: officeId(arrival.mx),
    datetime: arrival.datetime,
    time: arrival.time,
    fio,
    kind,
    resp: arrival.resp,
    mx: arrival.mx,
    status: arrival.status,
    desc: arrival.desc,
  };
}

// ---------- Атау / Яндекс Диск ----------

/** WMS тақырыбы: «Идентификатор товара 4855… / Полуботинки босоногие / ВБ стикер … / Не в заказе» */
export function parseGoodsHeader(text) {
  const parts = norm(text).split(/\s+\/\s+/);
  return { id: firstLongNumber(parts[0]), name: parts[1] || '' };
}

/** Яндекс Диск папка атауы: / \ : * ? " < > | таңбаларын бос орынмен ауыстыру. */
export function sanitizeFolderName(title) {
  let s = norm(String(title ?? '').replace(/[/\\:*?"<>|\u0000-\u001f]+/g, ' '));
  s = s.replace(/[.\s]+$/, '');
  if (s.length > 150) s = s.slice(0, 150).replace(/[.\s]+$/, '');
  return s;
}

/**
 * Көшірілген уақыт/күн мәтіні → <input type=date|time> мәндері (v0.17.1, user: уақыт өрісіне басқа жерден көшірген
 * уақытты қою). «13:06:48», «13:06», «13:06:48:310», «13:06:48.31», «29.10.2026 13:06:48:310», «2026-10-29 13:06:48»,
 * «29.10.2026». → { date: 'YYYY-MM-DD' | null, time: 'HH:MM:SS' | null } (екеуі де жоқ болса — null).
 */
export function parseClipTime(text) {
  const s = String(text || '').trim();
  let date = null;
  let m = s.match(/(\d{2})\.(\d{2})\.(\d{4})/);
  if (m) date = `${m[3]}-${m[2]}-${m[1]}`;
  else if ((m = s.match(/(\d{4})-(\d{2})-(\d{2})/))) date = `${m[1]}-${m[2]}-${m[3]}`;
  let time = null;
  const rest = m ? s.replace(m[0], ' ') : s;
  const t = rest.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (t && +t[1] < 24 && +t[2] < 60 && (t[3] == null || +t[3] < 60)) time = `${t[1].padStart(2, '0')}:${t[2]}:${t[3] || '00'}`;
  return date || time ? { date, time } : null;
}

/** base — Дисктегі ішкі жол («01.12» немесе «Штраф/01.12», бос — түбір). Әр бөлігі бөлек кодталады, «/» сақталады. */
export const diskPath = (base, name) =>
  [...String(base || '').split('/'), ...(name == null ? [] : [String(name)])].filter(Boolean).map(encodeURIComponent).join('/');
export const folderUrl = (host, name, base = '') => {
  const p = diskPath(base, name);
  return `https://${host}/client/disk${p ? '/' + p : ''}`;
};

/** Папка атауында q (ШК / тара) бүтін сан ретінде бар ма («ШК 59115909259 Маски…» → 59115909259 бар, 5911590925 жоқ). */
export function folderHasNum(name, q) {
  const num = String(q || '').replace(/\D/g, '');
  return !!num && new RegExp('(^|[^0-9])' + num + '([^0-9]|$)').test(String(name || ''));
}

/**
 * v0.21.40 (user: «бұрын 01.10 папкамда ШК папкасы болуы мүмкін — 12 айда қайта запуск жасасам 01.12-ге жаңасын создать етеді»):
 * бұрынғы айлардың базалық папкалары (ағымдағысы кірмейді, жаңасы бірінші). Баптауда ай белгісі ({MM}/{YYYY}/{YY}) болса — сол
 * үлгімен; жоқ болса, соңғы бөлігі «ДД.ММ» («01.12») болса — айы азайтылады; әйтпесе — бос.
 */
export function prevBases(raw, n = 3, now = new Date()) {
  const cur = yaBasePath(raw, now);
  const out = [];
  const tmpl = /\{(MM|ММ|YYYY|ГГГГ|YY|ГГ)\}/i.test(String(raw || ''));
  for (let k = 1; k <= n; k++) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    let b = '';
    if (tmpl) b = yaBasePath(raw, d);
    else if (cur) {
      const parts = cur.split('/');
      const m = /^(\d{1,2})\.(\d{2})$/.exec(parts[parts.length - 1]);
      if (!m) break;
      parts[parts.length - 1] = `${m[1]}.${String(d.getMonth() + 1).padStart(2, '0')}`;
      b = parts.join('/');
    }
    if (b && b !== cur && !out.includes(b)) out.push(b);
  }
  return out;
}

/**
 * v0.19.58 (user: «әр ай басында 01.12 деген папка жасаймын — осы айдың папкалары тек соның ішінде ашылсын; тек менің баптауым»):
 * баптаудағы «папкалар қай жерде» мәні → Дисктегі ішкі жол. Қабылдайды: «01.12», «/01.12/», толық сілтеме
 * «https://disk.yandex.kz/client/disk/01.12», және ай / жыл белгілері: {MM} / {ММ} → ағымдағы ай (12), {YYYY} / {ГГГГ} → жыл,
 * {YY} → жылдың соңғы 2 цифры, {DD} → күн. Мыс. «01.{MM}» — әр айда өзі «01.12», «01.01»…
 */
export function yaBasePath(raw, now = new Date()) {
  let s = String(raw || '').trim();
  if (!s) return '';
  const m = s.match(/\/client\/disk\/?([^?#]*)/i);
  if (m) s = m[1];
  else if (/^https?:\/\//i.test(s)) return '';
  try {
    s = decodeURIComponent(s);
  } catch (e) {
    /* кодталмаған */
  }
  const p2 = (n) => String(n).padStart(2, '0');
  s = s
    .replace(/\{(MM|ММ)\}/gi, p2(now.getMonth() + 1))
    .replace(/\{(YYYY|ГГГГ)\}/gi, String(now.getFullYear()))
    .replace(/\{(YY|ГГ)\}/gi, String(now.getFullYear()).slice(-2))
    .replace(/\{(DD|ДД)\}/gi, p2(now.getDate()));
  return s
    .split('/')
    .map((x) => sanitizeFolderName(x))
    .filter(Boolean)
    .join('/');
}

/** «Яндекс Диск домені» өрісіне толық сілтеме қойылса: хост пен ішкі жолды бөледі. → { host, base } */
export function splitYaHost(raw) {
  const s = String(raw || '').trim();
  const host = s.replace(/^https?:\/\//i, '').replace(/[/?#].*$/, '');
  const m = s.match(/\/client\/disk\/([^?#]+)/i);
  return { host, base: m ? yaBasePath(m[0]) : '' };
}

// ---------- Диагностика: құпия мәндерді жасыру ----------

const SECRET_KEY = /pass(word)?|token|secret|authori[sz]ation|cookie|csrf|xsrf|jwt|bearer|api[-_]?key|signature|^sk$|^session(id)?$/i;
const JWT = /eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]{8,}/g;

function redactValue(v, depth = 0) {
  if (depth > 40) return v;
  if (typeof v === 'string') return v.replace(JWT, '[JWT]');
  if (Array.isArray(v)) return v.map((x) => redactValue(x, depth + 1));
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) o[k] = SECRET_KEY.test(k) ? '[REDACTED]' : redactValue(x, depth + 1);
    return o;
  }
  return v;
}

export function redactText(text) {
  if (typeof text !== 'string' || !text) return text;
  const t = text.trim();
  if (t.startsWith('{') || t.startsWith('[')) {
    try {
      return JSON.stringify(redactValue(JSON.parse(t)));
    } catch (e) {
      /* JSON емес — төмендегідей */
    }
  }
  return text
    .replace(JWT, '[JWT]')
    .replace(/((?:access_?token|refresh_?token|token|sk|password|secret)["']?\s*[:=]\s*["']?)[^"'&\s,;}]+/gi, '$1[REDACTED]');
}

export function redactUrl(url) {
  try {
    const u = new URL(url);
    for (const k of [...u.searchParams.keys()]) if (SECRET_KEY.test(k)) u.searchParams.set(k, '[REDACTED]');
    return u.toString().replace(JWT, '[JWT]');
  } catch (e) {
    return String(url).replace(JWT, '[JWT]');
  }
}

export const redactHtml = (html) => String(html ?? '').replace(JWT, '[JWT]');

// ---------- 8-түр «Ожидает сортировки» (GWS) — v0.19.15 ----------
//
// Пайдаланушы (2026-11-23, ШК 51418269749): соңғы пик GWS «Ожидает сортировки», МХ «Сортировка в коробки МНПРВ.54»,
// CON 1000979759 (+ 1 с кейінгі тарасыз жұп жолы) → WOG. Сотрудник товарды ТАРАДАН (CON) алып пикать етті, бірақ әлі КОРОБКАҒА
// САЛМАҒАН — «Ожидает сортировки» күйінде қалып кеткен. Камерадан сол сотрудник товармен не істегенін іздеу керек.
// Wiki (Miro «Сортировка активного заказа»): соседний короб → видео + фактическая тараның пример ШК → ПВЗ; слепая зона / полка →
// EMP «Не обработан товар, пример обработанного товара <стикер>». Пример = сол сотрудник СОЛ ТАРАДАН алып коробкаға салған товар.

export const isGwsPick = (p) => !!p && (p.status === 'GWS' || /ожидает сортировки/i.test(p.desc || ''));

/** Пиктер кестесінің жолы (parseNear) → rowInfo пішімі (панель тақырыбы, тайлдар үшін). */
export function nearInfo(x, fio = '') {
  const dt = parseDT(x?.datetime);
  if (!dt) return null;
  return rowInfo({ ...x, dt, resp: x.emp || '', fio: fio || x.fio || '' });
}

/**
 * Сотрудниктің пиктерінен (preventing-goods-losses): сол тарадан (pick.tare) GWS етіп, кейін коробкаға салған (келесі жолы —
 * GWS емес, тарасы басқа) товарлар → [{ id, sticker, gws, sorted, box, boxType, d, after }], списан пикке уақыты жақыны бірінші
 * (кейінгілері тең болса бірінші). unsorted — сол тарадан алынып, аралықта коробкаға салынбағандары (олар да жоғалуы мүмкін).
 * next — списан пиктен кейінгі алғашқы басқа пигі (сотрудник келесі не істеді).
 */
export function gwsExamples(rows, pick, shk) {
  const ours = new Set([].concat(shk ?? []).filter(Boolean).map(String));
  const isOur = (r) => r.own || ours.has(String(r.id)) || (r.sticker && ours.has(String(r.sticker)));
  const list = (rows || []).filter((r) => !isOur(r) && r.id && Number.isFinite(r.ms)).sort((a, b) => a.ms - b.ms);
  const byId = new Map();
  for (const r of list) byId.set(r.id, [...(byId.get(r.id) || []), r]);
  const sorted = [];
  const unsorted = [];
  for (const [id, rs] of byId) {
    const g = rs.find((r) => (pick?.tare ? r.tare === pick.tare : true) && isGwsPick(r));
    if (!g) continue;
    const s = rs.find((r) => r.ms > g.ms && r.status && !isGwsPick(r) && (!pick?.tare || r.tare !== pick.tare));
    const d = Math.abs(g.ms - (pick?.ms ?? g.ms));
    const item = { id, sticker: g.sticker || '', gws: g, sorted: s || null, box: s?.tare || '', boxType: s?.tareType || '', mx: s?.mx || g.mx, d, after: g.ms >= (pick?.ms ?? 0) };
    (s ? sorted : unsorted).push(item);
  }
  const ord = (a, b) => a.d - b.d || Number(b.after) - Number(a.after);
  sorted.sort(ord);
  unsorted.sort(ord);
  const next = list.find((r) => r.ms > (pick?.ms ?? Infinity)) || null;
  return { sorted, unsorted, next };
}

/** Wiki комменті (EMP, Miro «Сортировка активного заказа»): «Не обработан товар, пример обработанного товара <стикер>». */
/** 10-түр «Обновлена ГР» (v0.19.22, ұсыныс — wiki / Miro «Межсклад активный заказ» бойынша): товар тарада болып, өңделмесе (EMP)
 *  және тарада болмаса (разборда товар жоқ — этап утери анықталады). */
export const grComment = (tare, ex) => plainComment(`Не обработан товар из сетки ${tare || '<тара>'}, пример обработанного товара ${ex || '<стикер>'}.`);
export const grNoComment = (tare, ex) =>
  plainComment(`При выгрузке и разборе сетки ${tare || '<тара>'} товар не обнаружен, пример обработанного товара ${ex || '<стикер>'}.`);
export const gwsComment = (ex) => plainComment(`Не обработан товар, пример обработанного товара ${ex || '<стикер>'}`);

// ---------- 9-түр «Заказсыз (WMI Телепорт)» — v0.19.17 ----------
//
// Пайдаланушы (2026-11-23, ШК 51442386937: 11.11 WMI «Перемещён без фиксации - Телепорт» Владимир Б1 «Пред сортировка ВЛАД1.4»,
// 12.11 WMI Минск Хатежино 1 «Сортировка в коробки МНСКХ.2», екеуінде тара жоқ → WOG): товар біздің складқа заказсыз келеді —
// стикері басқа товарға жабысып келеді, не товардың өзі алдыңғы складта қалып, ШК-сы басқа заказ товарымен бірге келеді.
// Wiki 13 «Разбор списаний после статуса WMI» + 35 «2 ШК на товаре»: алдымен сату / жаңа ШК-мен оприходование; сосын задвоение —
// исполнитель қате стикерді сканерлеп қате алады (WMI), сосын сол товардың дұрыс стикерін сканерлейді → екінші ШК («ШК на МХ»);
// стикер қай кезеңде жабысқанын анықта: адам кінәлі → EMP / WBD, адамсыз (тасымал) → сол блоктың AWH; екінші ШК сатылған → аннулирование.
// Товар былай қойылса — тағдыры: старшийға берілді, қозғалыс жоқ → AWH «Вина старшего отдела»; жоғалды / слепая зона → EMP.

/** Тарихтағы барлық WMI Телепорт жолдары (уақыт ретімен) → rowInfo. */
export const wmiRows = (rowsIn) => sortByTime(rowsIn).filter((r) => isTeleportPick(r)).map(rowInfo);

/** Алғашқы WMI-ге дейінгі соңғы ДҰРЫС қозғалыс (статусы бар, Телепорт емес, WOG емес) — товар физикалық тұрған соңғы жер. */
export function lastBeforeWmi(rowsIn) {
  const rows = sortByTime(rowsIn);
  const fi = rows.findIndex((r) => isTeleportPick(r));
  if (fi <= 0) return null;
  for (let i = fi - 1; i >= 0; i--) if (rows[i].status && !isTeleportPick(rows[i]) && !isWriteOff(rows[i])) return rowInfo(rows[i]);
  return null;
}

/**
 * WMI сәтіндегі «екінші ШК» кандидаттары: сол сотрудниктің пиктерінен (preventing-goods-losses) WMI-ден ±60 с ішіндегі басқа товарлар —
 * сол МХ бірінші, сосын уақыты жақыны (кейінгісі тең болса бірінші: қатеден кейін дұрыс стикер сканерленеді). → [{ ...row, dSec, sameMx }]
 */
export function wmiSeconds(rows, w, shk, spanMs = 60000) {
  if (!w?.ms) return [];
  const ours = new Set([].concat(shk ?? []).filter(Boolean).map(String));
  const seen = new Set();
  return (rows || [])
    .filter((r) => r.id && !r.own && !ours.has(String(r.id)) && !(r.sticker && ours.has(String(r.sticker))) && Math.abs(r.ms - w.ms) <= spanMs)
    .map((r) => ({ ...r, dSec: Math.round((r.ms - w.ms) / 1000), sameMx: !!w.mx && norm(r.mx) === norm(w.mx) }))
    .sort((a, b) => Number(b.sameMx) - Number(a.sameMx) || Math.abs(a.dSec) - Math.abs(b.dSec) || b.dSec - a.dSec)
    .filter((r) => (seen.has(r.id) ? false : seen.add(r.id)));
}

/**
 * 9-түр «Заказсыз (WMI)»: Телепорт сәттерінің айналасында (әр WMI ±5 мин) сол сотрудниктің ӨЗ пиктерінің ең үлкендері (мл) —
 * камерадан адамды тауып, не істеп жатқанын көру үшін (v0.19.27, user: «сол адамның пикать еткен үлкен товары қайда»).
 * checks: [{ wmi, own: [near жолдары] }], vols: { id: { volume, weight, name } }. Бір товар бірнеше терезеде болса — бір рет.
 * → [{ id, sticker, name, volume, time, datetime, ms, mx, tare, block, status, desc, emp, dSec, wmiTime }] (көлемі бойынша кемуі)
 */
export function wmiTopPicks(checks, vols, n = 8) {
  const ws = (checks || []).map((c) => c.wmi).filter((w) => w?.ms);
  const byId = new Map();
  for (const c of checks || []) for (const r of c.own || []) if (r.id && !byId.has(r.id)) byId.set(r.id, r);
  const nearest = (ms) => ws.reduce((a, w) => (!a || Math.abs(w.ms - ms) < Math.abs(a.ms - ms) ? w : a), null);
  return topByVolume([...byId.values()], vols, n).map((c) => {
    const w = nearest(c.ms);
    return { ...c, dSec: w ? Math.round((c.ms - w.ms) / 1000) : 0, wmiTime: w?.time || '' };
  });
}

/** Екінші ШК-ның тарихы → қысқаша: сатылған ба (ORS), алғашқы және соңғы жолы, списан ба. */
export function secondInfo(rowsIn) {
  const rows = sortByTime(rowsIn);
  const sold = rows.find((r) => isSoldRow(r));
  const st = rows.filter((r) => r.status);
  const last = st[st.length - 1];
  return {
    sold: sold ? rowInfo(sold) : null,
    first: rows[0] ? rowInfo(rows[0]) : null,
    last: last ? rowInfo(last) : null,
    writtenOff: !!rows.find((r) => isWriteOff(r)),
  };
}

/**
 * Wiki бойынша шешім ұсынысы (тек мәтін — пайдаланушы камерамен растайды). w — wmiRows, before — lastBeforeWmi,
 * checks — [{ wmi, seconds: [{ id, dSec, sameMx, info }] }]. → [{ lvl: 'warn'|'info', text }]
 */
export function wmiAdvice({ wmis = [], before = null, checks = [] } = {}) {
  const out = [];
  const blocks = [...new Set(wmis.map((w) => blockName(w.block)).filter(Boolean))];
  if (blocks.length > 1) out.push({ lvl: 'warn', text: `Стикер бірнеше складта (${blocks.join(' → ')}) заказсыз сканерленген — тара жоқ, яғни товармен емес, БАСҚА товарға жабысып жүрген. Товардың өзі ертерек қалған болуы мүмкін${before ? `: соңғы дұрыс қозғалысы — ${blockName(before.block) || before.block} · «${before.mx}» · ${before.datetime}` : ''}.` });
  else if (before) out.push({ lvl: 'info', text: `Соңғы дұрыс қозғалыс (WMI-ге дейін): ${blockName(before.block) || before.block} · «${before.mx}» · ${[before.status, before.desc].filter(Boolean).join(' ')} · ${before.datetime}.` });
  for (const c of checks) {
    const top = c.seconds?.[0];
    const at = `${blockName(c.wmi.block) || c.wmi.block} ${c.wmi.time || ''}`.trim();
    if (!top) {
      out.push({ lvl: 'info', text: `${at}: екінші ШК сотрудник пиктерінен (±60 с) табылмады — «ШК на МХ» отчетын қара; товар былай қойылса → тағдырын қадағала (старшийға берілді, қозғалыс жоқ → AWH «Вина старшего отдела»; жоғалды / слепая зона → EMP).` });
      continue;
    }
    if (top.info?.sold) out.push({ lvl: 'warn', text: `${at}: екінші ШК ${top.id} САТЫЛҒАН (${top.info.sold.datetime}) — wiki: тикет «На аннулирование», «Товар поступил под проданным стикером. Верный идентификатор товара …».` });
    else out.push({ lvl: 'warn', text: `${at}: ${top.dSec >= 0 ? '+' : ''}${top.dSec} с — сол сотрудник ${top.id} сканерлеген${top.sameMx ? ' (сол МХ)' : ''} → задвоение болуы мүмкін: камерадан бір товарда екі стикер ме, қара («2 ШК на товаре»). Стикер қай жерде жабысқанын анықта: адам кінәлі → EMP / WBD, адамсыз (тасымал) → сол блоктың AWH «Переоклейка стикера …».` });
  }
  out.push({ lvl: 'info', text: 'Алдымен: сатылған ба (ORS / КЦ) және сол НМ жаңа ШК-мен оприходован ба (Списания/оприходования по НМ) — болса, тикет «На аннулирование». WMI негізгі МХ-та фиксациядан кейін болса — сол МХ-қа инвентаризация сұрат.' });
  return out;
}

/** WMS «ШК на МХ» отчеті (wiki 5 / 13) — екінші ШК-ны іздеу үшін (параметрлері бетте толтырылады). */
export const shkOnMxUrl = () => "https://wms.wbwh.tech/external-integration-reports/shk-on-basic-wplaces";

// ---------- 11-түр «Свой ЛО» — басқа склад «разбор на своём ЛО» деп қайтарған (v0.19.35) ----------
//
// Пайдаланушы 2026-11-27 (тикет 9481042, статус «Новый (обновлена ГР)», группа разбора «Склад Астана», тара CON 1002103740):
// СЦ Иркутск жазған «На СЦ Иркутск поступила пустая упаковка. Просьба провести разбор на своем ЛО». Соңғы пик — Иркутскта
// (ANV «Автоотправлен с переупаковки - НВ»), ал бізге керегі — товар Иркутскке дейін БІЗДІҢ складта (Астана 2) не болды:
// MVC «На контрольный обмер» → PAP «Предсортирован после сборки» (бірінші пик) → SMC «Сортировка в сетки» → Отгрузка.
// Miro «Межсклад активный заказ» → «Пустая упаковка»: товар тараға вложен ба (камера) → пустая упаковка от поставщика → SEL;
// бірнеше реализацияда пустая собрана → EMP сборка; ПВЗ-да вскрытие болса → EMP переупаковка; болмаса → PPV / FPV.

/** Блок кілті: «Астана 2 ID: 4513» → 'id4513'; «ID: 0» (ПВЗ) / бос → '' (склад емес). */
export function whKey(block) {
  const b = norm(block);
  const m = b.match(/ID:\s*(\d+)/i);
  if (m) return m[1] === '0' ? '' : `id${m[1]}`;
  const n = blockName(b).toLowerCase();
  return n ? `n${n}` : '';
}

/** Тикеттің «Группа разбора» мәтінінен склад атауының түбірі: «Склад Астана» → 'астана'. */
export function groupHint(group) {
  return norm(group)
    .toLowerCase()
    .replace(/[«»"]/g, '')
    .replace(/^(склад|сц|сортировочный центр|ло)\s+/i, '')
    .trim();
}

/** Блок тикеттің тобына сай ма: «Астана 2 ID: 4513» ~ «Склад Астана» (атауының бір сөзі сол сөзбен басталады). */
export function blockMatchesHint(block, hint) {
  const h = groupHint(hint);
  if (h.length < 3) return false;
  const n = blockName(block).toLowerCase();
  if (!n) return false;
  return n.startsWith(h) || n.split(/[\s(«"_-]+/).some((w) => w && w.startsWith(h));
}

/** Тарих жолының кезеңі (видео атауы мен тізім үшін). */
export function loStage(r) {
  const mx = norm(r?.mx).toLowerCase();
  const d = `${r?.status || ''} ${r?.desc || ''}`.toLowerCase();
  if (/^выход/.test(mx)) return 'выход';
  if (/отгрузка/.test(mx)) return 'отгрузка';
  if (/принято на ворота/.test(mx)) return 'выгрузка';
  if (!r?.status) return '';
  if (/обмер/.test(d) || /^mvc\b/.test(d)) return 'обмер';
  if (/пред\s*сортировк/.test(mx)) return 'предсорт';
  if (/сортировка в сетки|сортировка в коробки/.test(mx)) return 'вложение';
  if (/переупак|упак/.test(mx) || /упаков/.test(d)) return 'упаковка';
  if (/сборк/.test(d) || /^(apg|asi)\b/.test(d)) return 'сборка';
  return 'пикать';
}

/**
 * Біздің складтағы бөлік. rows — списан ШК тарихы, pick — соңғы пик (басқа складта), hint — тикеттің «Группа разбора».
 * Склад «сапарлары» (қатар келген бір склад жолдары; ПВЗ «ID: 0» жолдары аралап өтеді) құрылады; біздікі —
 *  hint берілсе: соңғы пикке дейінгі, тобына сай ЕҢ СОҢҒЫ сапар (статусы бар жолы болса);
 *  әйтпесе: соңғы пиктің складынан бұрынғы, статусы бар ең соңғы басқа склад сапары.
 * → { block, key, byHint, rows, picks, first, last, arrival, gate, exits, shipment, next, prev, sales, pvzOpened } | null
 */
export function loSegment(rowsIn, { pick, hint = '' } = {}) {
  const all = sortByTime(rowsIn || []);
  const end = pick ? all.findIndex((r) => r.dt.ms === pick.ms && norm(r.mx) === norm(pick.mx)) : -1;
  const rows = end >= 0 ? all.slice(0, end + 1) : all.filter((r) => !isWriteOff(r));
  const visits = [];
  rows.forEach((r, i) => {
    const k = whKey(r.block);
    if (!k) return;
    const v = visits[visits.length - 1];
    if (v && v.key === k) v.idx.push(i);
    else visits.push({ key: k, block: r.block, idx: [i] });
  });
  const pickKey = pick ? whKey(pick.block) : '';
  const hasStatus = (v) => v.idx.some((i) => rows[i].status && !isWriteOff(rows[i]));
  let vi = -1;
  let byHint = false;
  if (groupHint(hint).length >= 3) {
    for (let i = visits.length - 1; i >= 0; i--) {
      if (blockMatchesHint(visits[i].block, hint) && hasStatus(visits[i])) {
        vi = i;
        byHint = true;
        break;
      }
    }
  }
  if (vi < 0) {
    for (let i = visits.length - 1; i >= 0; i--) {
      if (visits[i].key !== pickKey && hasStatus(visits[i])) {
        vi = i;
        break;
      }
    }
  }
  if (vi < 0) return null;
  const v = visits[vi];
  const seg = v.idx.map((i) => rows[i]);
  const info = seg.map((r) => ({ ...rowInfo(r), stage: loStage(r) }));
  // Пиктер (статусы бар жолдар); WMS жұп жолдары (сол статус, МХ, сотрудник, ≤ 3 с) — dup
  const picks = [];
  for (const x of info) {
    if (!x.status || x.status === 'WOG') continue;
    const prev = picks[picks.length - 1];
    if (prev && prev.status === x.status && norm(prev.mx) === norm(x.mx) && (prev.resp || '') === (x.resp || '') && x.ms - prev.ms <= 3000) x.dup = true;
    picks.push(x);
  }
  const real = picks.filter((x) => !x.dup);
  const t0 = seg[0].dt.ms;
  const t1 = seg[seg.length - 1].dt.ms;
  const after = all.find((r) => r.dt.ms > t1 && whKey(r.block) && whKey(r.block) !== v.key);
  const before = [...all].reverse().find((r) => r.dt.ms < t0 && whKey(r.block) && whKey(r.block) !== v.key);
  return {
    block: v.block,
    key: v.key,
    byHint,
    rows: info,
    picks,
    first: real[0] || null,
    last: real[real.length - 1] || null,
    arrival: info[0] || null,
    gate: info.find((x) => x.stage === 'выгрузка') || null,
    exits: info.filter((x) => x.stage === 'выход'),
    shipment: [...info].reverse().find((x) => x.stage === 'отгрузка') || null,
    next: after ? rowInfo(after) : null,
    prev: before ? rowInfo(before) : null,
    // Miro: «Собрана пустая упаковка (2+ реализаций)? → EMP сборка»; «Было ли вскрытие на ПВЗ?» (кейін переупаковка болды ма)
    sales: all.filter((r) => r.status === 'ORG' || /готов к выдаче/i.test(r.desc || '')).length,
    pvzOpened: all.some((r) => r.dt.ms > t1 && (r.status === 'ORG' || /готов к выдаче/i.test(r.desc || ''))) && all.some((r) => r.dt.ms > t1 && /переупак/i.test(`${r.mx} ${r.desc}`)),
  };
}

/** Видео / скрин атауы — кезеңі + ШК («предсорт 58422936269»). */
export const loVideoName = (x, shk) => `${x?.stage && !['выход', 'отгрузка', 'выгрузка', ''].includes(x.stage) ? x.stage : 'пикать'} ${shk}`;

/** Тикетке комментарий ұсыныстары (wiki үлгісімен, « — » жоқ). seg — loSegment. → [{ label, text }] */
export function loComments(seg, { shk = '' } = {}) {
  if (!seg) return [];
  const wh = blockName(seg.block) || seg.block;
  const f = seg.first;
  const l = seg.last;
  const s = seg.shipment;
  const tare = l?.tare ? `${l.tareType ? `${l.tareType} ` : ''}${l.tare}` : '';
  const at = (x) => (x ? `${x.date || ''} ${String(x.time || '').slice(0, 8)}`.trim() : '');
  const step = (x) => `${x.desc || x.status} ${at(x)} (сотрудник ${x.resp || '-'})`;
  const parts = [f ? step(f) : '', l && l !== f ? `${tare ? `вложен в тару ${tare} ` : ''}${step(l)}` : '', s ? `тара отгружена ${at(s)}` : ''].filter(Boolean);
  return [
    { label: 'Біздің ЛО-да товар бүтін болды', text: plainComment(`На ЛО ${wh} товар ${shk} обработан в целой упаковке: ${parts.join(', ')}. Видео во вложении.`) },
    { label: 'Біздің ЛО-ға пустая упаковка келді', text: plainComment(`Товар ${shk} поступил на ЛО ${wh} уже в пустой упаковке${seg.arrival ? ` (${seg.arrival.desc || seg.arrival.mx} ${at(seg.arrival)})` : ''}. Видео во вложении.`) },
    ...(l ? [{ label: 'Біздің ЛО-да жоғалды (EMP)', text: plainComment(`Выпадение товара из упаковки на ЛО ${wh}: ${l.mx} ${at(l)}, сотрудник ${l.resp || '<id>'}. Видео во вложении.`) }] : []),
  ];
}

// ---------- 12-түр «Возвратная коробка — недостача» (v0.19.36) ----------
//
// Пайдаланушы 2026-11-27 (ШК 58921993811): ПВЗ 50099274 «Готов к выдаче» → возвратная коробка TBX 4737285849 (ПВЗ-да OSS
// «Переупакован на ПВЗ для продажи», стикер 56356153751) → Гродно «Принято на ворота 2 ГРД 1» 01:44:34 → «ГрдСтолУ21_ПарковкаПереупаковки»
// 01:47:26 (короб открыт) → RWP «Ожидает упаковки на столе переупаковки» ГрдСтолУ21 01:49:23 (жұп жол тарасыз) → WOG. Товар коробкада
// КЕЛМЕГЕН: сотрудник оны планшеттен басқан, бірақ физикалық жоқ → списание ПВЗ-ға (Miro «Внутритарная недостача из возвратной коробки»:
// товар коробкаға вложен емес → склад тикеті → PPV / EMF; партнёрский ПВЗ → «Зависшие. Партнер»). Керегі: «Короб открыт» уақыты,
// списан ШК, сол коробкадан өңделген пример ШК.

/** Возвратная коробка ма: соңғы пик RWP «Ожидает упаковки …» (упаковкасыз), тарасы бұрын ПВЗ-да (Офис …) болған, кейін упаковка жоқ. */
export function findReturnBox(rowsIn, pick) {
  if (!pick?.tare) return null;
  if (!(pick.status === 'RWP' || /ожидает упаковки/i.test(pick.desc || ''))) return null;
  const rows = sortByTime(rowsIn);
  const before = rows.filter((r) => r.dt.ms <= pick.ms);
  const offRows = before.filter((r) => r.tare === pick.tare && officeId(r.mx));
  // v0.19.60 (user, ШК 59229061444): списан ШК-ның өз тарихында ПВЗ жолы болмауы мүмкін (тек RWP столда, TBX) — RWP + TBX + кейін
  // упаковка жоқ болса да возвратная коробка; ПВЗ деректері примердің тарихынан толтырылады (retFlow, `pvzFrom: 'example'`)
  if (!offRows.length && !/^TBX$/i.test(pick.tareType || '')) return null;
  if (rows.some((r) => r.dt.ms > pick.ms && (isRepacked(r) || isLayout(r)))) return null;
  const pv = retPvzInfo(before, pick.tare, pick.sticker);
  const gate = [...before].reverse().find((r) => r.tare === pick.tare && /принято на ворота/i.test(r.mx || '') && (!pv.officeMs || r.dt.ms >= pv.officeMs)) || null;
  return {
    tare: pick.tare,
    tareType: pick.tareType || 'TBX',
    ...pv.info,
    gate: gate ? rowInfo(gate) : null,
    open: findStationOpen(rows, pick),
  };
}

/** Тара ПВЗ-да (Офис МХ) жүрген жолдарынан: ПВЗ, коробкаға алғаш түскен сәт, соңғы жол, «Готов к выдаче», басқа стикер. */
export function retPvzInfo(rows, tare, ownSticker = '') {
  const offRows = rows.filter((r) => r.tare === tare && officeId(r.mx));
  if (!offRows.length) return { officeMs: 0, info: { pvz: null, office: null, first: null, ready: null, sticker: '' } };
  const office = offRows[offRows.length - 1];
  const ready = [...rows].reverse().find((r) => r.dt.ms <= offRows[0].dt.ms && (r.status === 'ORG' || /готов к выдаче/i.test(r.desc || ''))) || null;
  const pvzRow = offRows.find((r) => r.status) || offRows[0];
  return {
    officeMs: office.dt.ms,
    info: {
      pvz: pvzInfo(rowInfo(pvzRow), tare),
      office: rowInfo(office), // ПВЗ-дағы соңғы жол (коробка жөнелтілді)
      first: rowInfo(offRows[0]), // ПВЗ-да коробкаға алғаш түскен сәт
      ready: ready ? rowInfo(ready) : null,
      sticker: offRows.map((r) => r.sticker).find((s) => s && s !== ownSticker) || '', // ПВЗ-да басқа стикермен жүрген (OSS)
    },
  };
}

/**
 * Возвратная коробканың примері: сол коробкадан (тара) столда өңделген басқа товар — тарихында сол тарамен столдағы жолы
 * (ворота / офис емес) коробка ашылған сәттен (from) бастап, кейін списан ЕМЕС және қозғалысы бар.
 * → { ok, reason, pick, packed, warnings }
 */
export function validateRetExample(rowsIn, tare, ref, fromMs) {
  const rows = sortByTime(rowsIn);
  const lo = (fromMs || ref.ms) - 15 * 60000;
  const hi = ref.ms + 3 * 3600e3;
  const inBox = rows.filter((r) => r.tare === tare && r.dt.ms >= lo && r.dt.ms <= hi && !officeId(r.mx) && !/принято на ворота|^выход|отгрузка/i.test(norm(r.mx)));
  const row = inBox.find((r) => r.status) || inBox[0];
  if (!row) return { ok: false, reason: `${tare} коробкасынан столда өңделген жолы жоқ` };
  const after = rows.filter((r) => r.dt.ms > row.dt.ms);
  const wo = after.find((r) => isWriteOff(r));
  if (wo) return { ok: false, reason: `кейін списан (${wo.dt.raw})`, pick: rowInfo(row) };
  if (!after.length) return { ok: false, reason: 'кейін қозғалыс жоқ', pick: rowInfo(row) };
  const packed = after.find((r) => (isRepacked(r) || isLayout(r)) && !officeId(r.mx)) || null;
  // Сол коробканың ПВЗ-дағы жолдары примердің тарихынан (списан ШК-ның өз тарихында болмаса — retFlow соны алады)
  const box = retPvzInfo(rows.filter((r) => r.dt.ms <= row.dt.ms), tare).info;
  return { ok: true, reason: '', pick: rowInfo(row), packed: packed ? rowInfo(packed) : null, box: box.pvz ? box : null, warnings: packed ? [] : ['примердің упаковка жолы жоқ — кейінгі қозғалысы бар, өзің қара'] };
}

/** Тикетке комментарий ұсынысы (« — » жоқ). */
export function retComment(rb, { shk = '', example = '' } = {}) {
  if (!rb) return '';
  const at = (x) => (x ? `${x.date} ${x.time}` : '');
  return plainComment(
    `Товар ${shk} не поступил в возвратной коробке ${rb.tare} с ПВЗ ${rb.pvz?.pvzId || '<id ПВЗ>'}. Короб вскрыт на столе переупаковки ${at(rb.open || rb.gate)}${example ? `, пример обработанного товара из коробки ${example}` : ''}. Просьба предоставить видео формирования возвратной коробки.`,
  );
}

// ---------- 13-түр «Приемка» (v0.19.81) ----------
//
// Пайдаланушы 2026-12-03 (ШК 57278440462): Minsk 4 «Стол Приемки MNS4 48» WIJ «Приемка по предраспечатанным ШК» 14.11 18:20:14
// CON 1002653473 (+1 с тарасыз жұп жол) → 28.11 WOG Списан. Пример 57278440310 — сол столда, сол тараға 18:12:10 (WIJ), сосын
// Minsk 3 WLI «Разложен с приёмки» 15.11 08:17:07 BOX 409202968. Шешім: приемка сотрудникі товарды тараға ДҰРЫС салса (камера) —
// примерді раскладка жасаған адам списан ШК-ны раскладка жасамаған → штраф раскладка сотрудникіне; салмаған болса — қате
// приемканың өзінде → штраф приемка сотрудникіне. Керегі: екеуінің салынған уақыты (от–до, ⬇), тараның отгрузкасы мен
// выгрузкасы (Minsk 3 / 4 / 6 — shk-discard, болмаса boxreport).

/** Соңғы пик — приемка ма (WIJ, «Приемка …», «Стол приемки …»). */
export const isAccPick = (p) => !!p && (p.status === 'WIJ' || /при[её]мк/i.test(p.desc || '') || /стол\s+при[её]мки/i.test(p.mx || ''));

/**
 * «Приемка» примері: сол тараға (приемкада) статусы бар жолы списан пиктен −12 сағ … +6 сағ, ол жолдан кейін раскладка
 * («Разложен …», WLI / WLR) бар, раскладкаға дейін списан емес. → { ok, reason, pick, layout, moves, warnings }
 */
export function validateAccExample(rowsIn, tare, ref) {
  const rows = sortByTime(rowsIn);
  const lo = ref.ms - 12 * 3600e3;
  const hi = ref.ms + 6 * 3600e3;
  const ins = rows.filter((r) => r.tare === tare && r.status && r.dt.ms >= lo && r.dt.ms <= hi && !isWriteOff(r) && !/принято на ворота|^выход|^отгрузка/i.test(norm(r.mx)));
  if (!ins.length) return { ok: false, reason: `${tare} тарасына приемкада салынған жолы жоқ` };
  const near = (r) => Math.abs(r.dt.ms - ref.ms);
  const p = ins.reduce((a, b) => (near(b) < near(a) ? b : a));
  const pick = rowInfo(p);
  const after = rows.slice(rows.indexOf(p) + 1);
  const li = after.findIndex(isLayout);
  const wo = after.findIndex(isWriteOff);
  if (wo >= 0 && (li < 0 || wo < li)) return { ok: false, pick, reason: `Пример де раскладкаға дейін списан болған (${after[wo].dt.raw})` };
  if (li < 0) return { ok: false, pick, reason: after.length ? 'Примердің раскладкасы («Разложен с приёмки») жоқ' : 'Кейін қозғалысы жоқ' };
  const layout = rowInfo(after[li]);
  const moves = [p, ...after.slice(0, li + 1)].slice(0, 30).map(rowInfo);
  const warnings = [];
  if (norm(pick.mx) !== norm(ref.mx) || norm(pick.block) !== norm(ref.block)) warnings.push(`Пример басқа жерде тараға салынған: ${[pick.block, pick.mx].filter(Boolean).join(' · ')}`);
  if (wo >= 0) warnings.push(`Пример раскладкадан кейін списан болған (${after[wo].dt.raw})`);
  return { ok: true, pick, layout, moves, warnings };
}

/** boxreport (Tare Tracking) жолдарынан отгрузка: fromMs-тен кейінгі «Отгрузка …» жолы (сол тара; склад берілсе — сол складтікі). */
export function trackShipment(rows, fromMs, tare, homeWh = '') {
  const hit = (rows || [])
    .filter((r) => r.dt && r.dt.ms > fromMs && (!tare || !r.sticker || r.sticker.includes(tare)) && /^отгрузка/i.test(norm(r.placeName)) && (!homeWh || String(r.whId) === String(homeWh)))
    .sort((a, b) => a.dt.ms - b.dt.ms)[0];
  return hit ? { datetime: `${hit.dt.date} ${hit.dt.time}`, date: hit.dt.date, time: hit.dt.time, ms: hit.dt.ms, mx: norm(hit.placeName), block: hit.whId ? `ID: ${hit.whId}` : '', src: 'boxreport' } : null;
}

/** «Приемка» тикетіне комментарий ұсыныстары (« — » жоқ). */
export function accComments({ tare = '', example = '', shk = '' } = {}) {
  return [
    { key: 'layout', label: 'Раскладка жасамаған (EMP)', text: plainComment(`Стикер не разложен из тары ${tare || '<tare_id>'}, пример разложенного ${example || '<ШК>'}.`) },
    { key: 'accept', label: 'Приемкада тараға салынбаған (EMP)', text: plainComment(`При приемке товар ${shk || '<ШК>'} не вложен в тару ${tare || '<tare_id>'}, пример вложенного товара ${example || '<ШК>'}.`) },
  ];
}
