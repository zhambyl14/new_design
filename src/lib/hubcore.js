// «iMag Платформа» (hub) таза логикасы: іздеу түрін анықтау, ШК маршруты (станциялар), коробкадағы товар күйі.
// Тек ./logic.js импортталады — бет те, фон скрипті де қолдана алады. Ешқандай chrome.* жоқ.
// Кіріс жолдары екі түрлі болуы мүмкін: view Row ({datetime, ms, …}) немесе logic жолы ({dt:{raw,ms}, …}).

import * as L from './logic.js';

const norm = L.norm;

// ---------- Іздеу жолын тану ----------

// v0.22.0: Superset 050-дағы RID-тер «ecb.i<hex>.0.0» түрінде де болады
const RID_RE = /^(?:(?:mp|eAF)\.[\w.-]{6,}|[a-z]{2,4}\.[a-z]?[0-9a-f]{20,}[\w.-]*)$/i;

/**
 * Іздеу жолы → { kind: 'shk'|'tare'|'emp'|'rid'|'mx'|'ws'|'', value, alts: [kind], from? }
 * (сандар: ≤ 8 сан — сотрудник, 9–10 — тара, ≥ 11 — ШК; *код — декодталған ШК; WMS жолы — ішіндегі бірінші ШК)
 */
export function classifyQuery(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return { kind: '', value: '', alts: [] };

  // WMS тарихының қойылған жолы: таб-пен бөлінген / күн + көп өріс → ішіндегі бірінші ≥ 11 таңбалы сан
  const looksRow = /\t/.test(raw) || (/\d{1,2}\.\d{1,2}\.\d{4}[\s:]+\d{1,2}:\d{2}/.test(raw) && raw.split(/\s{2,}/).length >= 3);
  if (looksRow) {
    const m = raw.match(/\d{11,}/);
    if (m) return { kind: 'shk', value: m[0], alts: [], from: 'row' };
  }

  if (RID_RE.test(raw)) return { kind: 'rid', value: raw, alts: [] };

  // таза сан (бос орындармен жазылса да: «56 790 516 772»)
  if (/^[\d\s]+$/.test(raw)) {
    const d = raw.replace(/\s+/g, '');
    // v0.22.0: 8 цифр — путевой лист та болуы мүмкін (32862563)
    // v0.22.6 (user: «путевой жазсам — сотрудник деп ойлап қаласың»): 8 цифр — алдымен путевой лист, бірақ хаб міндетті түрде сұрайды (ambig)
    if (d.length === 8) return { kind: 'ws', value: d, alts: ['emp', 'tare'], ambig: true };
    if (d.length <= 7) return { kind: 'emp', value: d, alts: d.length >= 6 ? ['tare'] : [], ambig: d.length >= 6 };
    if (d.length <= 10) return { kind: 'tare', value: d, alts: ['shk'] };
    return { kind: 'shk', value: d, alts: [] };
  }

  // әріптері бар мәтін — МХ («Сортировка в коробки МИН.2», «Office 50138099.movement»)
  const s = norm(raw);
  if (/[A-Za-zА-Яа-яЁё]/.test(s)) return { kind: 'mx', value: s, alts: [] };
  return { kind: '', value: s, alts: [] };
}

// ---------- Жолдарды дайындау ----------

/** view Row / logic жолы → ішкі жол (dt міндетті). Уақытсыз жол алынады. */
function prep(rows) {
  const out = [];
  for (const o of rows || []) {
    if (!o) continue;
    let dt = o.dt && Number.isFinite(o.dt.ms) ? o.dt : null;
    if (!dt) {
      const raw = o.datetime || '';
      const p = L.parseDT(raw);
      const ms = Number.isFinite(o.ms) ? o.ms : p?.ms;
      if (!Number.isFinite(ms)) continue;
      dt = { raw: raw || p?.raw || '', date: p?.date || '', time: p?.time || '', ms };
    }
    out.push({ ...o, status: String(o.status || '').toUpperCase(), desc: o.desc || '', mx: o.mx || '', block: o.block || '', tare: o.tare || '', dt, _o: o });
  }
  return L.sortByTime(out);
}

const isSold = (r) => r.status === 'ORS' || /релиз\s*-?\s*продан/i.test(r.desc);

/** Жолдың түрі: wog | sold | pvz | gate | ship | exit | pick | move */
function evOf(r) {
  if (L.isWriteOff(r)) return 'wog';
  if (isSold(r)) return 'sold';
  if (L.officeId(r.mx)) return 'pvz';
  if (/принято на ворота/i.test(`${r.mx} ${r.desc}`)) return 'gate';
  if (/отгрузк/i.test(norm(r.mx))) return 'ship';
  if (/^выход/i.test(norm(r.mx))) return 'exit';
  if (r.status) return 'pick';
  return 'move';
}

/** Жолдың тұрағы: pvz (Office МХ) | sys (блок «ID: 0» / бос) | wh (қойма) + кілті */
function placeOf(r) {
  const off = L.officeId(r.mx);
  if (off) return { kind: 'pvz', key: `pvz:${off}`, whId: off };
  const id = L.blockWhId(r.block);
  const name = L.blockName(r.block);
  if (!norm(r.block) || id === '0' || (!id && !name)) return { kind: 'sys', key: 'sys', whId: '' };
  return { kind: 'wh', key: id ? `wh:${id}` : `wh:${name.toLowerCase()}`, whId: id };
}

const outRow = (r, ev) => ({ ...r._o, datetime: r.dt.raw, ms: r.dt.ms, ev });

// ---------- ШК маршруты ----------

/**
 * Тарих жолдары → маршрут: { stops, lastPick, writeOff, sold, pvz }.
 * stop = қатар тұрған жолдар (бір қойма / бір ПВЗ / жүйе): { id, kind, name, whId, from, to, rows:[Row & {ev}], tares:[{tare, type}],
 *   flags: { pick (соңғы пик осы жерде), wog, sold, pvz } }
 */
export function journeyOf(rowsIn) {
  const rows = prep(rowsIn);
  if (!rows.length) return { stops: [], lastPick: null, writeOff: null, sold: null, pvz: null };

  const lp = L.findLastPick(rows);
  const same = (r, i) => !!i && r.dt.ms === i.ms && r.status === i.status && norm(r.mx) === norm(i.mx);
  const pickR = lp.pick ? rows.find((r) => same(r, lp.pick)) : null;

  const stops = [];
  let cur = null;
  let firstSold = null;
  let firstPvz = null;
  let lastWog = null;
  for (const r of rows) {
    const ev = evOf(r);
    const pl = placeOf(r);
    const row = outRow(r, ev);
    if (!cur || cur.key !== pl.key) {
      const name = pl.kind === 'pvz' ? L.blockName(r.block) || `ПВЗ ${pl.whId}` : pl.kind === 'sys' ? '' : L.blockName(r.block);
      cur = { key: pl.key, id: `s${stops.length}`, kind: pl.kind, name, whId: pl.whId, from: r.dt.ms, to: r.dt.ms, rows: [], tares: [], flags: { pick: false, wog: false, sold: false, pvz: pl.kind === 'pvz' } };
      stops.push(cur);
    }
    cur.rows.push(row);
    cur.to = r.dt.ms;
    if (r.tare && !cur.tares.some((t) => t.tare === r.tare)) cur.tares.push({ tare: r.tare, type: r.tareType || '' });
    if (ev === 'wog') {
      cur.flags.wog = true;
      lastWog = row;
    }
    if (ev === 'sold') {
      cur.flags.sold = true;
      firstSold = firstSold || row;
    }
    if (pl.kind === 'pvz') firstPvz = firstPvz || row;
    if (pickR === r) cur.flags.pick = true;
  }
  for (const s of stops) delete s.key;
  return { stops, lastPick: pickR ? outRow(pickR, 'pick') : null, writeOff: lastWog, sold: firstSold, pvz: firstPvz };
}

// ---------- Коробкадағы товар күйі ----------

const plainRow = (r) => (r ? { datetime: r.dt.raw, ms: r.dt.ms, status: r.status, desc: r.desc, block: r.block, mx: r.mx, tare: r.tare } : null);
const arrivalOf = (r) => (r ? { datetime: r.dt.raw, ms: r.dt.ms, pvzId: L.officeId(r.mx) || '', block: r.block, mx: r.mx, status: r.status, desc: r.desc } : null);

/**
 * Товардың тарихы + тара → күйі (L.validateExample-мен бірдей ереже, толық нәтиже):
 * { state: 'pvz'|'sold'|'lost'|'moved'|'transit'|'nohist', arrival, last, reason }
 *  pvz — осы тарамен ПВЗ-ға (Office МХ) жетті; sold — жетті, кейін «Релиз - Продан»; lost — ПВЗ-ға жеткенше списан (WOG);
 *  moved — ПВЗ-ға жеткенше басқа тараға ауысты; transit — әлі жолда; nohist — тарих жоқ.
 * refMs — тараның осы толуының уақыты: тара басқа күндері қайта қолданылса, ±2 тәулік ішіндегі жол ғана алынады.
 */
export function boxItemState(rowsIn, tare, refMs) {
  const all = prep(rowsIn);
  if (!all.length) return { state: 'nohist', arrival: null, last: null, reason: 'Тарих жоқ' };
  const st = all.filter((r) => r.status);
  const t = String(tare || '');
  const win = 2 * 864e5;
  const i = st.findIndex((r) => r.tare === t && (!refMs || Math.abs(r.dt.ms - refMs) <= win));
  if (i < 0) return { state: 'transit', arrival: null, last: plainRow(all[all.length - 1]), reason: `${t} тарасына пикать етілгені тарихта көрінбейді` };

  const after = st.slice(i + 1);
  const j = after.findIndex((r) => L.officeId(r.mx));
  const before = j < 0 ? after : after.slice(0, j);
  const moved = before.find((r) => r.tare && r.tare !== t && !L.isWriteOff(r));
  const wog = before.find((r) => L.isWriteOff(r));
  if (wog && (!moved || wog.dt.ms <= moved.dt.ms)) return { state: 'lost', arrival: null, last: plainRow(wog), reason: `ПВЗ-ға жеткенше списан: ${wog.dt.raw}` };
  if (moved) return { state: 'moved', arrival: null, last: plainRow(moved), reason: `Басқа тараға ауысқан: ${moved.tare} (${moved.dt.raw})` };
  if (j < 0) return { state: 'transit', arrival: null, last: plainRow(st[st.length - 1]), reason: 'ПВЗ-ға жеткені (Готов к выдаче) көрінбейді' };

  const arr = after[j];
  if (arr.tare && arr.tare !== t) return { state: 'moved', arrival: arrivalOf(arr), last: plainRow(arr), reason: `ПВЗ-ға басқа тарамен жеткен: ${arr.tare}` };
  const sold = after.slice(j + 1).find(isSold);
  if (sold) return { state: 'sold', arrival: arrivalOf(arr), last: plainRow(sold), reason: '' };
  return { state: 'pvz', arrival: arrivalOf(arr), last: plainRow(st[st.length - 1]), reason: '' };
}

/** Товарлар тізімі (item.state) → санауыштар. reached = pvz + sold (ПВЗ-ға жеткендердің бәрі). */
export function boxCounts(items) {
  const c = { total: 0, pvz: 0, sold: 0, lost: 0, moved: 0, transit: 0, nohist: 0, checking: 0, reached: 0 };
  for (const it of items || []) {
    c.total++;
    const s = it?.state || 'checking';
    c[s] = (c[s] || 0) + 1;
  }
  c.reached = c.pvz + c.sold;
  return c;
}

// ---------- v0.22.0: Superset «050. Информация о ШК» ----------

const SS_MAP = [
  // v0.22.5: нақты 050 чарты (2026-12-14 тексерілді) бағандарды техникалық атпен береді: ts3, shk_id, action_id,
  // action_description, place_name, transfer_box_id, waysheet_id, employee_id, office_id, office_name, dst_office_id,
  // dst_office_name, srid, rid, place_cod (датасеттің verbose атауларына рұқсат жоқ — 404)
  ['datetime', /время события|^dt$|event_dt|^date|^ts\d*$/i],
  ['shk', /^шк$|shk_id|^shk$/i],
  ['code', /код статуса|status_id|state_id|^action_id$/i],
  ['status', /^статус$|status_name|state_name|state_descr|^action_desc|^action_name/i],
  ['placeId', /код мх|place_id|^place_cod/i],
  ['mx', /^мх$|place_name/i],
  ['tare', /transfer_box|^тара$|tare_id/i],
  ['waysheet', /путев|waysheet|way_?bill/i],
  ['emp', /employee/i],
  ['dstId', /код офиса назначения|dst_office_id|office_dst_id|dst_office/i],
  ['dst', /офис назначения|dst_office_name/i],
  ['officeId', /код офиса|office_id/i],
  ['office', /^офис$|office_name/i],
  ['srid', /^srid$/i],
  ['rid', /^rid$/i],
];
const nil = (v) => {
  const x = String(v ?? '').trim();
  return x === 'N/A' || x === 'null' || x === 'None' || x === '0' ? '' : x;
};

/**
 * Superset жауабы { cols, labels, rows } → [{ datetime 'ДД.ММ.ГГГГ сс:мм:сс', ms, shk, code, status, mx, tare, waysheet, emp,
 * officeId, office, dstId, dst, rid, srid, placeId }] ескіден жаңаға. Баған аты көрінетін атауы, болмаса шын аты бойынша.
 */
export function ssRows(d) {
  const cols = d?.cols || [];
  const labels = d?.labels || cols;
  const idx = {};
  for (const [key, re] of SS_MAP) {
    let i = labels.findIndex((x, k) => re.test(String(x || '')) && !Object.values(idx).includes(k));
    if (i < 0) i = cols.findIndex((x, k) => re.test(String(x || '')) && !Object.values(idx).includes(k));
    if (i >= 0) idx[key] = i;
  }
  const out = [];
  for (const r of d?.rows || []) {
    const g = (k) => (idx[k] == null ? '' : nil(r[idx[k]]));
    const raw = String(idx.datetime == null ? '' : r[idx.datetime] || '').trim();
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (!m) continue;
    const ms = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]).getTime(); // WMS жолдарымен бірдей (жергілікті «қабырға сағаты»)
    const o = { datetime: `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}:${m[6]}`, ms };
    for (const [key] of SS_MAP) if (key !== 'datetime') o[key] = g(key);
    o.code = String(r[idx.code] ?? '').trim() === 'N/A' ? '' : String(r[idx.code] ?? '').trim();
    out.push(o);
  }
  return out.sort((a, b) => a.ms - b.ms);
}

const wallMs = (r) => {
  if (r?.ms != null && Number.isFinite(r.ms)) return r.ms;
  const dt = L.parseDT(r?.datetime || r?.dt?.raw || '');
  return dt ? dt.ms : 0;
};
const sameMs = (a, b) => Math.abs(a - b);

/**
 * WMS тарих жолына (немесе маршрут сегментіне) сай путевой лист: Superset жолдары ішінен сол тарамен (transfer_box_id) және
 * путевой листі бар, уақыты [from − before, to + after] аралығындағы ең жақыны. → { waysheet, row } | null
 */
export function waysheetFor(ss, { from, to = from, tares = [], before = 3 * 36e5, after = 12 * 36e5 } = {}) {
  const set = new Set((tares || []).map((x) => String(x || '').replace(/\D/g, '')).filter(Boolean));
  let best = null;
  for (const r of ss || []) {
    if (!r.waysheet) continue;
    if (set.size && !set.has(String(r.tare || '').replace(/\D/g, ''))) continue;
    if (r.ms < from - before || r.ms > to + after) continue;
    const d = r.ms < from ? from - r.ms : r.ms > to ? r.ms - to : 0;
    if (!best || d < best.d) best = { d, r };
  }
  return best ? { waysheet: best.r.waysheet, row: best.r } : null;
}

/** Путевой листтің Superset жолдары (бір ШК ішінде): алғашқысы — погрузка, соңғысы — доставлен / прибыл */
export function waysheetRows(ss, ws) {
  return (ss || []).filter((r) => r.waysheet && r.waysheet === String(ws));
}

// ---------- v0.22.0: ел (жалауша) — блок / офис атауынан ----------

const COUNTRY = [
  ['by', /минск|minsk|гродно|grodno|брест|brest|бобруйск|гомел|gomel|орша|могил|витеб|привольн|щомыслиц|хатежин|великий камень|mns\d|\bblr\b|беларус/i],
  ['kz', /астана|алмат|атакент|караганд|шымкент|актоб|актау|атырау|павлодар|костанай|кокшетау|семей|оскемен|усть-каменогорск|тараз|кызылорд|туркестан|уральск|петропавл|казахстан|\bast\d|\bkz\b/i],
  ['am', /ереван|ерев|гюмри|ванадзор|армени/i],
  ['kg', /бишкек|ош\b|кыргыз|киргиз/i],
  ['uz', /ташкент|самарканд|бухар|узбек/i],
  ['ge', /тбилиси|батуми|кутаиси|грузи/i],
  ['ru', /москв|подольск|коледино|электросталь|домодедов|санкт|петербург|казань|краснодар|екатеринбург|новосибирск|ростов|самар|нальчик|невинномыс|ногир|тула|рязан|воронеж|уфа|пермь|челябинск|омск|хабаровск|владимир|россия/i],
];
/** Атаудан ел коды (by / kz / ru / am / kg / uz / ge) немесе '' (белгісіз — жалауша көрсетілмейді) */
export function countryOf(name) {
  const s = String(name || '');
  if (!s.trim()) return '';
  for (const [c, re] of COUNTRY) if (re.test(s)) return c;
  return '';
}

// ---------- v0.22.0: тарих жолының түсі (WMS shk-discard бетіндегідей + ТЗ) ----------

// WMS shk-discard бетіндегі көк статустар (релиз / продажа / возврат) және сары (оклейка)
const BLUE = new Set(['DEL', 'ORS', 'ORU', 'RIP', 'SWI', 'REL', 'WRR', 'WUD', 'CIP', 'DSA', 'DSS', 'TIS', 'ORC', 'ORP', 'IRS', 'RWS', 'ORZ', 'ORХ', 'WEB', 'WFR', 'WSD', 'WTF']);
const YELLOW = new Set(['LGR', 'SSG']);
/** → 'wog' (списан) | 'release' (көк) | 'retape' (сары) | 'load' (погрузка / отгрузка) | 'unload' (выгрузка / ворота) | '' */
export function rowTone(r) {
  const st = String(r?.status || '').trim().toUpperCase().slice(0, 3);
  if (st === 'WOG' || st === '5LR') return 'wog';
  if (BLUE.has(st)) return 'release';
  if (YELLOW.has(st) || isRetapeRow(r)) return 'retape';
  const mx = String(r?.mx || '');
  if (/^отгрузка|погруз/i.test(mx)) return 'load';
  if (/^принято на ворота|выгруз/i.test(mx)) return 'unload';
  return '';
}

// ---------- v0.22.0: сотрудниктің товарға дейінгі және кейінгі пиктері ----------

/**
 * Сотрудник пиктері (preventing-goods-losses жолдары, { ms, id, sticker }) → { before: [...], self, after: [...] }
 * (self — біздің ШК-ның пигі (id / стикер), болмаса уақыты ең жақын жол; before / after — жақыннан алысқа, ≤ n).
 */
export function picksAround(rows, { ms, ids = [], n = 6 } = {}) {
  const set = new Set((ids || []).map(String).filter(Boolean));
  const list = (rows || []).map((r) => ({ ...r, ms: wallMs(r) })).filter((r) => r.ms).sort((a, b) => a.ms - b.ms);
  let si = list.findIndex((r) => set.has(String(r.id)) || set.has(String(r.sticker)));
  if (si < 0 && ms) {
    let bd = Infinity;
    list.forEach((r, i) => {
      const d = sameMs(r.ms, ms);
      if (d < bd) (bd = d), (si = i);
    });
    if (bd > 5 * 60e3) si = -1;
  }
  const ref = si >= 0 ? list[si].ms : ms || 0;
  const before = (si >= 0 ? list.slice(0, si) : list.filter((r) => r.ms < ref)).reverse().slice(0, n);
  const after = (si >= 0 ? list.slice(si + 1) : list.filter((r) => r.ms > ref)).slice(0, n);
  return { before, self: si >= 0 ? list[si] : null, after, ref, total: list.length };
}

// ---------- v0.22.0: Superset «015.6. Детализация отгрузки» (путевой лист) ----------

const WS_MAP = [
  // v0.22.5: нақты 015.6 бағандары: rn, tare_id, shipping_id, ttn_id, waysheet_id, supplier_id, supplier_name, supplier_inn,
  // office_id_load, office_load, load_type_point_name, office_id_unload, office_unload, unload_type_point_name, loaded_dt,
  // returnway, shipment_type, unloaded_dt
  ['box', /^коробка$|transfer_box|box_id|^тара$|^tare_id$/i],
  ['shipment', /^отгрузка$|shipment_id|^shipping_id$/i],
  ['ttn', /^ттн$|ttn/i],
  ['ws', /^пл$|путев|waysheet|way_?bill/i],
  ['carrierId', /поставщика id|supplier_id|carrier_id/i],
  ['carrier', /^поставщик$|supplier_name|carrier_name/i],
  ['inn', /^инн$|inn/i],
  ['fromId', /офис id погрузки|src_office_id|office_id_load/i],
  ['fromType', /тип офиса погрузки|^load_type/i],
  ['from', /^офис погрузки$|src_office_name|^office_load$/i],
  ['toId', /офис id разгрузки|dst_office_id|office_id_unload/i],
  ['toType', /тип офиса разгрузки|^unload_type/i],
  ['to', /^офис разгрузки$|dst_office_name|^office_unload$/i],
  ['loadDt', /дата погрузки|load_dt|^loaded_dt$/i],
  ['unloadDt', /дата разгрузки|unload_dt|^unloaded_dt$/i],
  ['dir', /направление|direction|^returnway$/i],
  ['type', /тип отгрузки|shipment_type/i],
];
const isoDt = (v) => {
  const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/);
  return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}:${m[6] || '00'}` : nil(v);
};

/**
 * 015.6 жауабы → { rows: [{ box, shipment, ttn, ws, carrierId, carrier, inn, fromId, from, fromType, toId, to, toType,
 * loadDt, unloadDt, dir, type }], sum: { boxes, carriers: [{ id, name, inn }], from, to, loadDt, unloadDt, type, dir, ttn: [...] } }
 */
export function wsRows(d) {
  const cols = d?.cols || [];
  const labels = d?.labels || cols;
  const idx = {};
  for (const [key, re] of WS_MAP) {
    let i = labels.findIndex((x, k) => re.test(String(x || '').trim()) && !Object.values(idx).includes(k));
    if (i < 0) i = cols.findIndex((x, k) => re.test(String(x || '').trim()) && !Object.values(idx).includes(k));
    if (i >= 0) idx[key] = i;
  }
  const rows = (d?.rows || []).map((r) => {
    const o = {};
    for (const [key] of WS_MAP) o[key] = idx[key] == null ? '' : /dt$/i.test(key) ? isoDt(r[idx[key]]) : nil(r[idx[key]]);
    return o;
  });
  const uniqBy = (k) => [...new Set(rows.map((r) => r[k]).filter(Boolean))];
  const carriers = [...new Map(rows.filter((r) => r.carrierId || r.carrier).map((r) => [r.carrierId || r.carrier, { id: r.carrierId, name: r.carrier, inn: r.inn }])).values()];
  return {
    rows,
    sum: { boxes: uniqBy('box').length, carriers, from: uniqBy('from'), to: uniqBy('to'), loadDt: uniqBy('loadDt')[0] || '', unloadDt: uniqBy('unloadDt')[0] || '', type: uniqBy('type'), dir: uniqBy('dir'), ttn: uniqBy('ttn'), shipment: uniqBy('shipment') },
  };
}

// ---------- v0.22.0: WB товар суреті (WMS бетінің өз ережесі: nm_id → basket-NN.wbbasket.ru) ----------

const BASKETS = [[144e5, 2], [288e5, 3], [432e5, 4], [72e6, 5], [1008e5, 6], [1062e5, 7], [1116e5, 8], [117e6, 9], [1314e5, 10], [1602e5, 11], [1656e5, 12], [192e6, 13], [2046e5, 14], [219e6, 15], [2406e5, 16], [2622e5, 17], [2838e5, 18], [3054e5, 19], [327e6, 20], [3486e5, 21], [3702e5, 22], [3918e5, 23], [4134e5, 24], [435e6, 25], [4566e5, 26], [4878e5, 27], [519e6, 28], [5502e5, 29], [5814e5, 30], [6126e5, 31], [6438e5, 32], [675e6, 33], [7062e5, 34], [7374e5, 35], [7686e5, 36], [7998e5, 37], [831e6, 38], [8742e5, 39], [9174e5, 40], [9606e5, 41], [10374e5, 42], [11142e5, 43], [1191e6, 44], [12678e5, 45], [13446e5, 46], [14214e5, 47], [14982e5, 48], [1575e6, 49], [16518e5, 50], [17286e5, 51], [18054e5, 52], [18822e5, 53], [1959e6, 54], [20358e5, 55], [21126e5, 56], [21894e5, 57], [22662e5, 58], [2343e6, 59], [24198e5, 60], [24966e5, 61], [25734e5, 62], [26502e5, 63], [2727e6, 64], [28038e5, 65]];
/** nm_id → суреттің сілтемесі (size: 'c246x328' кіші, 'c516x688' үлкен). nm жоқ — '' */
export function wbImage(nmId, i = 1, size = 'c246x328') {
  const nm = Number(nmId);
  if (!nm) return '';
  let n = 1;
  for (const [lim, b] of BASKETS) if (nm >= lim) n = b;
  return `https://basket-${String(n).padStart(2, '0')}.wbbasket.ru/vol${Math.floor(nm / 1e5)}/part${Math.floor(nm / 1e3)}/${nm}/images/${size}/${i}.webp`;
}

// ---------- v0.23: оклейка (re-sticker), оприходование, валюта ----------

const RETAPE_ST = new Set(['LGR', 'ORA', 'SGP', 'SSG', 'OSG', 'WDC', 'SDI']);
const RETAPE_RE = /оклеен|перестикер|подмен|смена\s*шк/i;
/** Жол — оклейка / подмена (WMS: LGR, ORA, SGP …) */
export const isRetapeRow = (r) => RETAPE_ST.has(String(r?.status || '').trim().toUpperCase().slice(0, 3)) || RETAPE_RE.test(String(r?.desc || ''));
/** Жол — оприходование (товар қайта қоймаға) */
export const isIncomeRow = (r) => /^(OPR|ROP|WIN)$/i.test(String(r?.status || '').trim()) || /оприходован/i.test(String(r?.desc || ''));

/**
 * Оклейка оқиғалары (уақыт бойынша өсу): { ms, datetime, old, nw, status, desc, resp, fio, block }.
 * old - алдыңғы стикер (жолда oldSticker болса сол, әйтпесе алдыңғы жолдардағы соңғы стикер), nw - жаңа стикер.
 */
export function retapeEvents(rows) {
  const list = [...(rows || [])].filter((r) => Number.isFinite(r?.ms)).sort((a, b) => a.ms - b.ms);
  const out = [];
  let cur = '';
  for (const r of list) {
    const st = String(r.sticker || '').trim();
    if (isRetapeRow(r)) {
      const old = String(r.oldSticker || '').trim() || cur;
      if (st && old && st !== old) out.push({ ms: r.ms, datetime: r.datetime, old, nw: st, status: r.status, desc: r.desc, resp: r.resp, fio: r.fio, block: r.block });
    }
    if (st) cur = st;
  }
  return out;
}
/** Оклейка тізбегі: e-ге дейінгілер (back, ескісі алдымен) және одан кейінгілер (fwd) */
export function retapeChain(events, e) {
  const back = [];
  const fwd = [];
  let x = e;
  for (let i = 0; i < 12; i++) {
    const p = events.find((y) => y !== x && y.nw === x.old && y.ms <= x.ms && !back.includes(y));
    if (!p) break;
    back.unshift(p);
    x = p;
  }
  x = e;
  for (let i = 0; i < 12; i++) {
    const n = events.find((y) => y !== x && y.old === x.nw && y.ms >= x.ms && !fwd.includes(y));
    if (!n) break;
    fwd.push(n);
    x = n;
  }
  return { back, fwd };
}
/** Валюта коды → ел коды (money() үшін) */
export const ccOfCurrency = (cur) => ({ KZT: 'kz', RUB: 'ru', BYN: 'by', KGS: 'kg', AMD: 'am', UZS: 'uz', TJS: 'tj', GEL: 'ge' })[String(cur || '').toUpperCase()] || '';
/** Қарапайым детерминді хэш (демо ID-лер үшін) */
export const hash32 = (s) => [...String(s)].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
