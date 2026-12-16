// «Отгрузки» (ТЗ стр. 11-12): передача / ПЛ / офис. Демо-данные из номера (D.rng), ничего не отправляется.
import { h, fill, icon, flag, card, table, segmented, toast, attachCalendar, copyBtn, emptyState } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import { personBadge, countryBlock, denyModal, tareBadge, money } from '../people.js';

// ---------- справочники ----------
const HUBS = [
  { id: 324108, name: 'Астана Карагандинское шоссе', cc: 'kz' },
  { id: 117265, name: 'Алматы Атакент', cc: 'kz' },
  { id: 4513, name: 'Астана 2', cc: 'kz' },
  { id: 374, name: 'Минск Щомыслицкий', cc: 'by' },
  { id: 8112, name: 'Минск Привольный', cc: 'by' },
  { id: 7351, name: 'Гродно', cc: 'by' },
];
const PVZ = {
  kz: [[1465, 'Абая 9'], [3068, 'Победы 15'], [2217, 'Бараева 7'], [2218, 'Иманова 41'], [2230, 'Кенесары 12'], [2244, 'Достык 5'], [2251, 'Сарыарка 18'], [2263, 'Туркестан 22'], [2275, 'Богенбай батыра 30']],
  by: [[5101, 'Янушкевича 1'], [5108, 'Брусиловского 5'], [5119, 'Независимости 44'], [5127, 'Притыцкого 90'], [5133, 'Ленина 12'], [5140, 'Советская 3']],
};
const CARRIERS = {
  kz: ['ИП Газель', 'ТОО КазЛогистик', 'ИП Нурланов', 'ТОО Степной Экспресс', 'ИП Ахметов А.'],
  by: ['ООО БелТранс', 'ИП Козлов', 'ООО Автолайн', 'ЗАО МинскГруз'],
};
const KIND_L = { ret: 'возвратная', sale: 'продажная', inter: 'межсклад' };
const TYPE_L = { reg: 'обычная', sbor: 'сборная', kgt: 'КГТ' };
const COMMENTS = ['ПМ без отгрузки', 'Коробка не доехала до офиса', 'Расхождение при выгрузке', 'Повреждена упаковка при перевозке', 'Недостача внутри тары'];

const p2 = (n) => String(n).padStart(2, '0');
const fmtD = (ms) => { const d = new Date(ms); return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`; };
const fmtDT = (ms) => { const d = new Date(ms); return `${fmtD(ms)} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; };
const parseD = (s) => { const m = String(s).match(/^(\d{2})\.(\d{2})\.(\d{4})/); return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : NaN; };
const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const pk = (r, arr) => arr[Math.floor(r() * arr.length)];
const BASE = new Date(2026, 11, 10).getTime();

const plate = (r, cc) => (cc === 'by' ? `${ri(r, 1000, 9999)} ${pk(r, ['AB', 'KM', 'EH', 'PT'])}-${ri(r, 1, 7)}` : `${ri(r, 100, 999)} ${pk(r, ['AFI', 'KBA', 'ZHD', 'MTR'])} ${ri(r, 1, 18)}`);
const officeLabel = (o) => `${o.id} · ${o.name}`;

// ---------- генерация (детерминированно от номера) ----------
function genPl(no) {
  const r = D.rng(Number(String(no).slice(-9)) * 7 + 11);
  const origin = pk(r, HUBS);
  const cc = origin.cc;
  const carrier = { id: ri(r, 1000000, 1999999), name: pk(r, CARRIERS[cc]), cc, truck: plate(r, cc) };
  const dests = PVZ[cc].map(([id, name]) => ({ id, name, cc }));
  const t0 = BASE + ri(r, 4, 20) * 3600e3 + ri(r, 0, 59) * 60e3 + ri(r, 0, 59) * 1e3;
  const n = ri(r, 14, 36);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const w = r();
    const dest = dests[Math.min(dests.length - 1, Math.floor(w * w * dests.length))];
    const kr = r();
    const tr = r();
    const act = r() < 0.55 ? 'погрузка' : 'выгрузка';
    rows.push({
      tare: String(ri(r, 5000000000, 5999999999)),
      kind: kr < 0.4 ? 'ret' : kr < 0.8 ? 'sale' : 'inter',
      type: tr < 0.7 ? 'reg' : tr < 0.88 ? 'sbor' : 'kgt',
      act,
      at: t0 + (act === 'погрузка' ? 0 : ri(r, 2, 9) * 3600e3) + i * 37e3 + ri(r, 0, 30) * 1e3,
      load: origin,
      unload: dest,
    });
  }
  rows.sort((a, b) => a.at - b.at);
  return { pl: String(no), carrier, origin, rows, t0 };
}

function genWriteoffs(pl) {
  const r = D.rng(Number(pl.pl.slice(-9)) * 13 + 5);
  const out = [];
  for (const row of pl.rows) {
    if (r() > 0.22) continue;
    const link = r() < 0.7 ? ` https://disk.yandex.kz/d/${Math.floor(r() * 1e9).toString(36)}Hor${Math.floor(r() * 1e6).toString(36)}` : '';
    out.push({
      tare: row.tare,
      shk: String(ri(r, 50000000000, 59999999999)),
      at: row.at + ri(r, 1, 6) * 3600e3,
      comment: pk(r, COMMENTS) + link,
      contr: 'WBD',
      amount: ri(r, 8, 140) * 100,
      culprit: String(ri(r, 1000000, 1999999)),
      resp: String(ri(r, 700000, 999999)),
    });
  }
  return out;
}

function genTransfer(no) {
  const r = D.rng(Number(String(no).slice(-9)) * 3 + 1);
  const n = ri(r, 1, 3);
  const base = [];
  for (let i = 0; i < n; i++) {
    const pl = String(ri(r, 20000000, 29999999));
    const g = genPl(pl);
    const row = g.rows[ri(r, 0, g.rows.length - 1)];
    base.push({ pl, at: row.at, act: row.act, carrier: g.carrier, load: g.origin, unload: row.unload, kind: row.kind, type: row.type });
  }
  return base.sort((a, b) => a.at - b.at);
}

function genOffice(id, from, to) {
  const all = [...HUBS, ...Object.entries(PVZ).flatMap(([cc, l]) => l.map(([i, name]) => ({ id: i, name, cc })))];
  const me = all.find((o) => o.id === Number(id)) || { id: Number(id), name: 'Офис ' + id, cc: 'kz' };
  const r = D.rng(Number(id) * 31 + Math.floor(from / 864e5));
  const span = Math.max(864e5, to - from + 864e5);
  const n = Math.min(60, ri(r, 8, 18) + Math.round(span / 864e5) * 4);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const pl = genPl(ri(r, 20000000, 29999999));
    const act = r() < 0.5 ? 'выгрузка' : 'погрузка';
    const other = act === 'выгрузка' ? pl.origin : pl.rows[ri(r, 0, pl.rows.length - 1)].unload;
    const same = HUBS.filter((o) => o.cc === me.cc && o.id !== me.id);
    const carrier = { ...pl.carrier, cc: me.cc, name: pk(r, CARRIERS[me.cc] || CARRIERS.kz), truck: plate(r, me.cc) };
    rows.push({ at: from + Math.floor(r() * span), pl: pl.pl, carrier, act, office: other.id !== me.id && other.cc === me.cc ? other : pk(r, same.length ? same : HUBS) });
  }
  return { me, rows: rows.sort((a, b) => a.at - b.at) };
}

// ---------- CSV ----------
function downloadCsv(name, head, lines) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const body = [head, ...lines].map((l) => l.map(esc).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => (a.remove(), URL.revokeObjectURL(url)), 500);
  toast('Файл выгружен: ' + name, 'ok');
}

// ---------- мелкие виджеты ----------
const officeCell = (o) => h('span.sh-off', flag(o.cc), h('span.sh-oid', String(o.id)), h('b', o.name));
const actPill = (act) => h('span.sh-act.' + (act === 'погрузка' ? 'ld' : 'ul'), icon(act === 'погрузка' ? 'arrow' : 'door', 12), act);
const typeTag = (t) => (t === 'reg' ? h('span.sh-ty.reg', TYPE_L.reg) : h('span.sh-ty.' + t, t === 'kgt' ? 'КГТ' : 'Сборная'));
const planeLink = (pl) => h('a.code.ws-link', { href: '#/ws/' + pl }, icon('truck', 12), pl);
const tareLink = (t, at) => tareBadge(t, { at });
const commentCell = (txt) => {
  const m = txt.match(/^(.*?)\s*(https?:\/\/\S+)$/);
  return m ? h('span.sh-cm', m[1], ' ', h('a.sh-yd', { href: m[2], target: '_blank', rel: 'noopener' }, icon('link', 12), 'Диск')) : h('span.sh-cm', txt);
};

function carrierCard(pl, plNo) {
  const c = pl.carrier;
  const foreign = c.cc !== D.contour();
  const el = h('div.sh-carrier' + (foreign ? '.foreign' : ''));
  const tile = (ic, lbl, val) => h('div.sh-ct', h('span.ic', icon(ic, 16)), h('div', h('small', lbl), h('b', val)));
  el.append(
    tile('truck', 'ПЛ', h('span', plNo, copyBtn(plNo))),
    tile('hash', 'ID перевозчика', h('span', String(c.id), copyBtn(String(c.id)))),
    tile('user', 'Перевозчик', h('span.sh-cn', flag(c.cc), c.name)),
    tile('tag', 'Номер ТС', h('span.sh-plate', c.truck)),
  );
  if (foreign) el.append(h('button.sh-foreign', { type: 'button', title: 'Другой контур', on: { click: () => countryBlock(c.name, 'carrier') } }, icon('globe', 13), 'Перевозчик другой страны: ' + D.COUNTRIES[c.cc]));
  return el;
}

// ---------- render ----------
export function render(outlet, params, query, ctx) {
  ctx.title('Отгрузки');
  const root = h('div.sh-page');
  outlet.append(root);
  if (!D.can('ship')) {
    root.append(emptyState('Раздел «Отгрузки» недоступен для вашей роли', { icon: 'lock', title: 'Данная информация недоступна' }));
    return () => {};
  }

  const inTr = h('input.input', { placeholder: '5888741523', inputmode: 'numeric', 'aria-label': 'Номер передачи' });
  const inPl = h('input.input', { placeholder: '25896470', inputmode: 'numeric', 'aria-label': 'Номер ПЛ' });
  const out1 = h('div.sh-out');
  const goPl = (v) => { inPl.value = v; inTr.value = ''; openPl(v); };
  const goTr = (v) => { inTr.value = v; inPl.value = ''; openTransfer(v); };

  const hints = h('div.sh-hints', h('span.sh-hl', 'Примеры:'),
    ...[['ПЛ', '25896470'], ['ПЛ', '31002455'], ['ПЛ', '27118840'], ['Передача', '5888741523'], ['Передача', '5731209984']].map(([k, v], i) =>
      h('button.gchip', { type: 'button', style: { '--i': i }, on: { click: () => (k === 'ПЛ' ? goPl(v) : goTr(v)) } }, h('small', k), v)));

  const hero = h('div.tk-hero.sh-hero',
    h('div.tk-hero-l', h('span.eyebrow', icon('route', 14), 'Отгрузки'), h('h1', 'Передачи, ПЛ и ', h('span.grad', 'офисы')),
      h('p', 'Перевозчик, номер ТС, тары в путевом листе, группировка по офисам доставки и списанные ШК на WBD. Данные демонстрационные.')),
    h('div.tk-hero-r', h('span.sh-demo', icon('info', 14), 'Демо: списание никуда не отправляется')));

  const submit1 = () => (inTr.value.trim() ? openTransfer(inTr.value.trim()) : inPl.value.trim() ? openPl(inPl.value.trim()) : toast('Введите номер передачи или ПЛ'));
  const sec1 = card({
    title: '1. Поиск по передаче и ПЛ', icon: 'truck', cls: 'sh-card',
    body: h('div',
      h('div.sh-form',
        h('label.sh-f', h('span', 'Номер передачи'), inTr),
        h('span.sh-or', 'или'),
        h('label.sh-f', h('span', 'Номер ПЛ'), inPl),
        h('button.btn.btn-primary', { type: 'button', on: { click: submit1 } }, icon('search', 15), 'Найти')),
      hints, out1),
  });
  for (const i of [inTr, inPl]) i.addEventListener('keydown', (e) => e.key === 'Enter' && submit1());

  // --- по передаче ---
  function openTransfer(no) {
    if (!/^\d{6,12}$/.test(no)) return toast('Номер передачи: 6-12 цифр', 'alarm');
    inPl.value = '';
    const rows = genTransfer(no);
    const cols = [
      { label: 'Время статуса', prio: 2, render: (r) => h('span.code', fmtDT(r.at)) },
      { label: 'Номер передачи', render: () => h('span.code', { 'data-copy': no }, no) },
      { label: 'ПЛ', render: (r) => planeLink(r.pl) },
      { label: 'Тип передачи', filter: true, render: (r) => h('span', h('span.sh-kind.k-' + r.kind, KIND_L[r.kind]), ' ', typeTag(r.type)) },
      { label: 'Действие', filter: true, render: (r) => actPill(r.act) },
      { label: 'ID офиса погрузки', prio: 3, render: (r) => h('span.sh-oid', String(r.load.id)) },
      { label: 'Офис погрузки', filter: true, render: (r) => h('span.sh-off', flag(r.load.cc), h('b', r.load.name)) },
      { label: 'ID офиса разгрузки', prio: 3, render: (r) => h('span.sh-oid', String(r.unload.id)) },
      { label: 'Офис разгрузки', filter: true, render: (r) => h('span.sh-off', flag(r.unload.cc), h('b', r.unload.name)) },
    ];
    // под полем: перевозчик каждого ПЛ передачи (ПЛ, ID, наименование, флаг, номер ТС)
    const carriers = rows.map((r) => carrierCard({ carrier: r.carrier }, r.pl));
    fill(out1, h('div.sh-res',
      h('div.sh-sub', h('h4', 'Передача ', h('span.code', no), copyBtn(no)), h('span.sh-cnt', `ПЛ: ${rows.length}`),
        null),
      ...carriers,
      table({ cols, rows, rowClass: (r) => (r.type === 'kgt' ? 'sh-r-kgt' : r.type === 'sbor' ? 'sh-r-sbor' : '') })));
  }

  // --- по ПЛ ---
  function openPl(no) {
    if (!/^\d{5,9}$/.test(no)) return toast('Номер ПЛ: 5-9 цифр', 'alarm');
    inTr.value = '';
    const pl = genPl(no);
    const wo = genWriteoffs(pl);
    const st = { off: null, flt: 'all' };
    const cnt = (f) => pl.rows.filter(f).length;
    const stats = [
      ['Тар в ПЛ', pl.rows.length, 'box', 'route'], ['Сборных', cnt((r) => r.type === 'sbor'), 'layers', 'beacon'],
      ['КГТ', cnt((r) => r.type === 'kgt'), 'package', 'alarm'], ['Списано ШК (WBD)', D.can('ship_wbd') ? wo.length : 0, 'alert', 'sold'],
    ].map(([l, v, ic, tn], i) => {
      const b = h('b', '0');
      countUp(b, v);
      return h('div.tk-stat.t-' + tn, { style: { '--i': i } }, h('span.ic', icon(ic, 20)), h('div', h('small', l), b));
    });

    const times = h('div.sh-times',
      h('span', icon('clock', 13), 'Отгрузка: ', h('b', fmtDT(pl.t0))),
      h('span', icon('clock', 13), 'Выгрузка: ', h('b', fmtDT(Math.max(...pl.rows.map((r) => r.at)) + 3600e3))));

    const fSeg = segmented({
      items: [{ id: 'all', label: `Все ${pl.rows.length}` }, { id: 'sbor', label: `Сборные ${cnt((r) => r.type === 'sbor')}` }, { id: 'kgt', label: `КГТ ${cnt((r) => r.type === 'kgt')}` },
        { id: 'ret', label: `Возвратные ${cnt((r) => r.kind === 'ret')}` }, { id: 'sale', label: `Продажные ${cnt((r) => r.kind === 'sale')}` }, { id: 'inter', label: `Межсклад ${cnt((r) => r.kind === 'inter')}` }],
      value: 'all', onChange: (v) => ((st.flt = v), draw()),
    });

    const chart = h('div.sh-bars');
    const clearOff = h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => ((st.off = null), draw()) } }, icon('x', 13), 'Сбросить офис');
    clearOff.hidden = true;
    const chartHead = h('div.sh-sub', h('h4', 'Группировка по офисам доставки'), clearOff);

    const cols = [
      { label: 'Номер тары', render: (r) => tareLink(r.tare, r.at) },
      { label: 'Статус действия', filter: true, render: (r) => actPill(r.act) },
      { label: 'Время действия', prio: 2, render: (r) => h('span.code', fmtDT(r.at)) },
      { label: 'Тип передачи', filter: true, render: (r) => h('span', h('span.sh-kind.k-' + r.kind, KIND_L[r.kind]), ' ', typeTag(r.type)) },
      { label: 'ID офиса разгрузки', prio: 3, render: (r) => h('span.sh-oid', String(r.unload.id)) },
      { label: 'Офис разгрузки', filter: true, render: (r) => h('span.sh-off', flag(r.unload.cc), h('b', r.unload.name)) },
      { label: 'ID офиса погрузки', prio: 3, render: (r) => h('span.sh-oid', String(r.load.id)) },
      { label: 'Офис погрузки', filter: true, render: (r) => h('span.sh-off', flag(r.load.cc), h('b', r.load.name)) },
    ];
    const tbl = table({ cols, rows: [], rowClass: (r) => (r.type === 'kgt' ? 'sh-r-kgt' : r.type === 'sbor' ? 'sh-r-sbor' : ''), max: '440px' });
    const cntEl = h('span.sh-cnt');
    let shown = [];

    function draw() {
      let rs = pl.rows;
      if (st.flt === 'sbor' || st.flt === 'kgt') rs = rs.filter((r) => r.type === st.flt);
      else if (st.flt !== 'all') rs = rs.filter((r) => r.kind === st.flt);
      const groups = new Map();
      for (const r of rs) groups.set(r.unload.id, { o: r.unload, n: (groups.get(r.unload.id)?.n || 0) + 1 });
      const list = [...groups.values()].sort((a, b) => b.n - a.n);
      const max = list[0]?.n || 1;
      fill(chart, ...list.map(({ o, n }, i) => h('button.sh-bar' + (st.off === o.id ? '.on' : ''), { type: 'button', style: { '--i': i, '--w': (n / max) * 100 + '%' }, on: { click: () => ((st.off = st.off === o.id ? null : o.id), draw()) } },
        h('span.sh-bn', o.name), h('span.sh-bt', h('i')), h('b', n + ' шт'))));
      clearOff.hidden = st.off == null;
      shown = st.off == null ? rs : rs.filter((r) => r.unload.id === st.off);
      tbl.setRows(shown);
      cntEl.textContent = `Показано: ${shown.length} из ${pl.rows.length}`;
    }

    const exportBtn = null;

    const woCols = [
      { label: 'Передача', render: (r) => tareLink(r.tare, r.at) },
      { label: 'ШК', render: (r) => h('a.code', { href: '#/shk/' + r.shk }, r.shk) },
      { label: 'Время списания', prio: 2, render: (r) => h('span.code', fmtDT(r.at)) },
      { label: 'Комментарий', render: (r) => commentCell(r.comment) },
      { label: 'Сумма', num: true, render: (r) => money(r.amount, pl.carrier.cc) },
      { label: 'Контрагент', prio: 3, render: (r) => h('span.sh-wbd', r.contr) },
      { label: 'ID виновного', render: (r) => personBadge(r.culprit, { cc: pl.carrier.cc }) },
      { label: 'ID ответственного', render: (r) => personBadge(r.resp, { cc: pl.carrier.cc }) },
    ];
    const woCard = card({
      title: 'Списанные ШК из этого ПЛ (только WBD)', icon: 'alert', cls: 'sh-card sh-wo',
      actions: [
        h('button.btn.btn-sm', { type: 'button', on: { click: () => (!D.can('writeoff') ? denyModal() : pl.carrier.cc !== D.contour() ? countryBlock(pl.carrier.name, 'carrier') : toast('Демо: списание на перевозчика не выполняется', 'ok')) } }, icon('truck', 14), 'Списать на перевозчика'),
        null,
      ],
      body: !D.can('ship_wbd') ? emptyState('Списанные ШК на WBD доступны старшим специалистам и выше', { icon: 'lock', title: 'Данная информация недоступна' }) : wo.length ? table({ cols: woCols, rows: wo, max: '320px' }) : emptyState('Списаний на WBD по этому ПЛ нет', { icon: 'check' }),
    });

    fill(out1, h('div.sh-res',
      carrierCard(pl, no),
      times,
      h('div.tk-stats.sh-stats', ...stats),
      h('div.sh-grid',
        h('div.sh-box', chartHead, chart),
        h('div.sh-box', h('div.sh-sub', h('h4', 'Тары в ПЛ'), cntEl, exportBtn), fSeg, tbl)),
      woCard));
    draw();
  }

  // ---------- раздел 2: офис ----------
  const inOff = h('input.input', { placeholder: '324108 или 1465', inputmode: 'numeric', list: 'sh-off-list', 'aria-label': 'ID склада или ПВЗ' });
  const dl = h('datalist#sh-off-list', ...[...HUBS, ...Object.values(PVZ).flat().map(([id, name]) => ({ id, name }))].map((o) => h('option', { value: String(o.id) }, o.name)));
  const inFrom = h('input.input', { value: fmtD(BASE - 864e5), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'С' });
  const inTo = h('input.input', { value: fmtD(BASE), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'По' });
  attachCalendar(inFrom, { time: false });
  attachCalendar(inTo, { time: false });
  const out2 = h('div.sh-out');

  function openOffice() {
    const id = inOff.value.trim();
    const a = parseD(inFrom.value);
    const b = parseD(inTo.value);
    if (!/^\d{3,7}$/.test(id)) return toast('Введите ID склада или ПВЗ', 'alarm');
    if (isNaN(a) || isNaN(b) || b < a) return toast('Проверьте период: ДД.ММ.ГГГГ', 'alarm');
    if (b - a > 31 * 864e5) return toast('Период не более 31 дня', 'alarm');
    const { me, rows } = genOffice(id, a, b);
    const cols = [
      { label: 'Время действия', prio: 2, render: (r) => h('span.code', fmtDT(r.at)) },
      { label: 'ПЛ', render: (r) => planeLink(r.pl) },
      { label: 'ID перевозчика', prio: 3, render: (r) => h('span.code', String(r.carrier.id)) },
      { label: 'Наименование перевозчика', filter: true, render: (r) => h('span.sh-off', flag(r.carrier.cc), h('b', r.carrier.name)) },
      { label: 'Номер ТС', prio: 2, render: (r) => h('span.sh-plate', r.carrier.truck) },
      { label: 'Статус действия', filter: true, render: (r) => actPill(r.act) },
      { label: 'ID офиса погрузки / разгрузки', prio: 3, render: (r) => h('span.sh-oid', String(r.office.id)) },
      { label: 'Наименование офиса', filter: true, render: (r) => h('span.sh-off', flag(r.office.cc), h('b', r.office.name)) },
    ];
    const ul = rows.filter((r) => r.act === 'выгрузка').length;
    const oTbl = table({ cols, rows, max: '460px' });
    const oSeg = segmented({ items: [{ id: 'all', label: `Все ${rows.length}` }, { id: 'выгрузка', label: `Выгрузка ${ul}` }, { id: 'погрузка', label: `Погрузка ${rows.length - ul}` }], value: 'all', onChange: (v) => oTbl.setRows(v === 'all' ? rows : rows.filter((r) => r.act === v)) });
    const b1 = h('b', '0');
    const b2 = h('b', '0');
    countUp(b1, ul);
    countUp(b2, rows.length - ul);
    fill(out2, h('div.sh-res',
      h('div.sh-sub', h('h4', flag(me.cc), ' ', officeLabel(me)), h('span.sh-cnt', `${fmtD(a)} - ${fmtD(b)}`),
        null),
      h('div.tk-stats.sh-stats.two',
        h('div.tk-stat.t-arrive', { style: { '--i': 0 } }, h('span.ic', icon('door', 20)), h('div', h('small', 'Выгружено'), b1)),
        h('div.tk-stat.t-route', { style: { '--i': 1 } }, h('span.ic', icon('arrow', 20)), h('div', h('small', 'Отгружено'), b2))),
      oSeg,
      oTbl));
    oSeg.set?.('all');
    oTbl.setRows(rows);
  }
  inOff.addEventListener('keydown', (e) => e.key === 'Enter' && openOffice());

  const sec2 = card({
    title: '2. Поиск по офису', icon: 'warehouse', cls: 'sh-card',
    body: h('div',
      h('div.sh-form',
        h('label.sh-f', h('span', 'ID склада или ПВЗ'), inOff, dl),
        h('label.sh-f.sm', h('span', 'С'), inFrom),
        h('label.sh-f.sm', h('span', 'По'), inTo),
        h('button.btn.btn-primary', { type: 'button', on: { click: openOffice } }, icon('search', 15), 'Показать отчёт')),
      h('div.sh-hints', h('span.sh-hl', 'Примеры:'), ...[324108, 1465, 117265, 4513].map((v, i) => h('button.gchip', { type: 'button', style: { '--i': i }, on: { click: () => ((inOff.value = String(v)), openOffice()) } }, String(v)))),
      out2),
  });

  // ---------- раздел 3: поиск ПЛ по критериям (ТЗ: «как ICAD — Детализация путевых») ----------
  const allOff = [...HUBS, ...Object.entries(PVZ).flatMap(([cc, l]) => l.map(([i, name]) => ({ id: i, name, cc })))];
  const offSel = (lbl) => h('select.input', { 'aria-label': lbl }, h('option', { value: '' }, 'Любой'), allOff.map((o) => h('option', { value: String(o.id) }, `${o.id} · ${o.name}`)));
  const cFrom = h('input.input', { value: fmtD(BASE - 2 * 864e5), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'С' });
  const cTo = h('input.input', { value: fmtD(BASE), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'По' });
  attachCalendar(cFrom, { time: false });
  attachCalendar(cTo, { time: false });
  const cLoad = offSel('Офис погрузки');
  const cUnload = offSel('Офис разгрузки');
  const cCar = h('input.input', { placeholder: 'Название или ID', list: 'sh-car-list', 'aria-label': 'Перевозчик' });
  const carDl = h('datalist#sh-car-list', [...CARRIERS.kz, ...CARRIERS.by].map((n) => h('option', { value: n })));
  const cTs = h('input.input', { placeholder: 'Например 583 AFI 14', 'aria-label': 'Номер ТС' });
  const cKind = h('select.input', { 'aria-label': 'Тип' }, h('option', { value: '' }, 'Все'), Object.entries(KIND_L).map(([k, v]) => h('option', { value: k }, v)));
  const out3 = h('div.sh-out');
  function findPl() {
    const a = parseD(cFrom.value);
    const b = parseD(cTo.value);
    if (isNaN(a) || isNaN(b) || b < a) return toast('Проверьте период: ДД.ММ.ГГГГ', 'alarm');
    if (b - a > 31 * 864e5) return toast('Период не более 31 дня', 'alarm');
    const r = D.rng(Math.floor(a / 864e5) * 17 + Math.floor(b / 864e5));
    const list = [];
    for (let i = 0; i < 140; i++) {
      const pl = genPl(ri(r, 20000000, 31999999));
      const kinds = [...new Set(pl.rows.map((x) => x.kind))];
      const unloads = [...new Set(pl.rows.map((x) => x.unload.id))];
      list.push({ pl: pl.pl, at: a + Math.floor(r() * (b - a + 864e5)), carrier: pl.carrier, load: pl.origin, unloads, unloadFirst: pl.rows[0].unload, boxes: pl.rows.length, kinds });
    }
    const q = cCar.value.trim().toLowerCase();
    const ts = cTs.value.replace(/\s+/g, '').toLowerCase();
    const rows = list
      .filter((x) => !cLoad.value || String(x.load.id) === cLoad.value)
      .filter((x) => !cUnload.value || x.unloads.includes(Number(cUnload.value)))
      .filter((x) => !q || x.carrier.name.toLowerCase().includes(q) || String(x.carrier.id).includes(q))
      .filter((x) => !ts || x.carrier.truck.replace(/\s+/g, '').toLowerCase().includes(ts))
      .filter((x) => !cKind.value || x.kinds.includes(cKind.value))
      .sort((x, y) => y.at - x.at);
    const cols = [
      { label: 'ПЛ', render: (x) => h('span.cell-cp', planeLink(x.pl), copyBtn(x.pl)) },
      { label: 'Дата отгрузки', render: (x) => h('span.code', fmtDT(x.at)) },
      { label: 'Офис погрузки', filter: true, render: (x) => h('span.sh-off', flag(x.load.cc), h('b', x.load.name)) },
      { label: 'Офисов разгрузки', num: true, render: (x) => String(x.unloads.length) },
      { label: 'Перевозчик', filter: true, render: (x) => h('span.sh-off', flag(x.carrier.cc), h('b', x.carrier.name)) },
      { label: 'ID перевозчика', prio: 3, render: (x) => h('span.code', String(x.carrier.id)) },
      { label: 'Номер ТС', render: (x) => h('span.sh-plate', x.carrier.truck) },
      { label: 'Тары', num: true, render: (x) => String(x.boxes) },
      { label: 'Тип', filter: true, prio: 2, render: (x) => x.kinds.map((k) => KIND_L[k]).join(', ') },
    ];
    fill(out3, rows.length ? h('div.sh-res', h('div.sh-sub', h('h4', 'Найдено путевых листов'), h('span.sh-cnt', String(rows.length)), null), table({ cols, rows, max: '460px', onRow: (x) => goPl(x.pl) })) : emptyState('По этим критериям ПЛ не найдено', { icon: 'truck' }));
  }
  const sec3 = card({
    title: '3. Поиск ПЛ по критериям', icon: 'filter', cls: 'sh-card',
    body: h('div',
      h('div.sh-form.wrap',
        h('label.sh-f.sm', h('span', 'С'), cFrom),
        h('label.sh-f.sm', h('span', 'По'), cTo),
        h('label.sh-f', h('span', 'Офис погрузки'), cLoad),
        h('label.sh-f', h('span', 'Офис разгрузки'), cUnload),
        h('label.sh-f', h('span', 'Перевозчик'), cCar, carDl),
        h('label.sh-f.sm', h('span', 'Номер ТС'), cTs),
        h('label.sh-f.sm', h('span', 'Тип передачи'), cKind),
        h('button.btn.btn-primary', { type: 'button', on: { click: findPl } }, icon('search', 15), 'Найти ПЛ')),
      out3),
  });
  fill(out3, emptyState('Задайте период и любые критерии: офис, перевозчик, номер ТС, тип', { icon: 'filter', title: 'Детализация путевых' }));

  fill(out1, emptyState('Введите номер передачи или ПЛ, чтобы увидеть перевозчика и тары', { icon: 'truck', title: 'Ожидаем номер' }));
  fill(out2, emptyState('Укажите ID офиса и период, чтобы увидеть выгрузки и погрузки', { icon: 'warehouse', title: 'Выберите офис' }));
  root.append(hero, sec1, sec2, sec3);

  if (query?.office) { inOff.value = String(query.office); openOffice(); }
  if (query?.pl) goPl(query.pl);
  else if (query?.tr) goTr(query.tr);
  return () => {};
}
