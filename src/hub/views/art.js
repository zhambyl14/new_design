// «Списания / оприходования по НМ и товару» (user 2026-12-15: артикулды басқанда reports.wbwh.tech
// write-offs-shk-by-articles-kontur сияқты кесте). Демо: деректер ойдан шығарылған, артикул бойынша тұрақты.
import { copyBtn, emptyState, fill, h, icon, personLink, segmented, shkLink, table } from '../core.js';
import * as D from '../demo.js';

const p2 = (n) => String(n).padStart(2, '0');
const hash = (s) => [...String(s)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const pick = (r, a) => a[Math.floor(r() * a.length)];
const dt = (ms) => {
  const d = new Date(ms);
  return [`${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`, `${p2(d.getHours())}:${p2(d.getMinutes())}`];
};

const OPS = [
  { op: 'Автосписание МФЦ', resp: 'wbjobs_writeoffs_26lost', cm: 'Отсутствует движение ШК', wh: 'office' },
  { op: 'Автосписание складом по товару без движения', resp: 'uploader', cm: 'Списание вещи без движения после статуса WMI', wh: 'sc' },
  { op: 'Списание на переупаковке', resp: 'uploader', cm: 'Списание на переупаковке', wh: 'office' },
  { op: 'IPS', resp: 'emp', cm: '', wh: 'sc' },
  { op: 'Автосписание WB drive', resp: 'uploader', cm: 'ws', wh: 'sc' },
  { op: 'Списание по курьерским', resp: 'shared', cm: 'Списание франшизой BY', wh: 'office' },
  { op: 'Списание подмены', resp: 'emp', cm: 'Подтверждена подмена', wh: 'sc', newId: true },
  { op: 'Оприходование', resp: 'emp', cm: 'Найден на инвентаризации', wh: 'sc', income: true },
  { op: 'Списание утери', resp: 'emp', cm: 'Утеря при сортировке', wh: 'sc', to: true },
];
const SC = ['СЦ Щеглово(Холмогоры)', 'СЦ Домодедово Промышленная', 'СЦ Иркутск', 'Минск Щомыслицкий', 'Минск Привольный', 'Астана 2', 'Алматы Атакент 1', 'Гродно'];
const SIZES = ['', '', '', 'S', 'M', 'L', '42', '44'];

/** Детерминированные строки по артикулу */
export function artRows(nm) {
  const r = D.rng(hash('art' + nm));
  const n = 9 + Math.floor(r() * 18);
  const now = Date.now();
  const rows = [];
  for (let i = 0; i < n; i++) {
    const o = OPS[Math.floor(r() * (r() < 0.5 ? 6 : OPS.length))];
    const ms = now - Math.floor(r() * 75 * 864e5);
    const id = String(57000000000 + Math.floor(r() * 3999999999));
    const empId = String(1000000 + Math.floor(r() * 8999999));
    const cc = pick(r, ['by', 'by', 'kz', 'ru']);
    const wh = o.wh === 'office' ? String(50000000 + Math.floor(r() * 9999)) : pick(r, SC);
    const respName = o.resp === 'emp' ? D.empInfo(empId, { cc }).name : o.resp === 'shared' ? 'WBWH WORLD BLR' : o.resp;
    let cm = o.cm;
    if (cm === 'ws') cm = `Недоставленные коробки / Путевой лист: ${31000000 + Math.floor(r() * 2999999)} / Дата отгрузки: ${new Date(ms - 5 * 864e5).toISOString().slice(0, 10)} / Возвратная коробка: Нет`;
    rows.push({
      id, ms, op: o.op, size: pick(r, SIZES), wh, cc,
      newId: o.newId ? String(57000000000 + Math.floor(r() * 3999999999)) : '0',
      newArt: o.newId && r() < 0.4 ? String(Number(nm) + 1 + Math.floor(r() * 90)) : '0',
      newSize: '',
      resp: o.resp === 'emp' ? empId : '',
      respName,
      to: o.to ? String(1000000 + Math.floor(r() * 8999999)) : '-',
      cm, income: !!o.income,
    });
  }
  return rows.sort((a, b) => b.ms - a.ms);
}

const cols = () => [
  { key: 'id', label: 'ID товара', nw: true, render: (x) => h('span.cell-cp', shkLink(x.id), copyBtn(x.id)) },
  { key: 'ms', label: 'Время', nw: true, render: (x) => { const [d, t] = dt(x.ms); return h('div.date', h('b', d), ' ', h('span.t', t)); } },
  { key: 'op', label: 'Операция', filter: true, render: (x) => h('span.art-op' + (x.income ? '.is-in' : ''), x.op) },
  { key: 'size', label: 'Размер', prio: 3, render: (x) => x.size },
  { key: 'wh', label: 'Склад', filter: true, render: (x) => x.wh },
  { key: 'newId', label: 'Новый ID товара', prio: 2, nw: true, render: (x) => (x.newId !== '0' ? shkLink(x.newId) : '0') },
  { key: 'newArt', label: 'Новый артикул', prio: 3, nw: true, render: (x) => x.newArt },
  { key: 'newSize', label: 'Новый размер', prio: 3, render: (x) => x.newSize },
  { key: 'resp', label: 'ID ответственного', render: (x) => (x.resp ? h('span.cell-cp', personLink(x.resp, x.respName), copyBtn(x.resp)) : h('span', x.respName)) },
  { key: 'to', label: 'На кого списали', nw: true, render: (x) => (x.to !== '-' ? h('span.cell-cp', personLink(x.to, D.empInfo(x.to, { cc: x.cc }).short), copyBtn(x.to)) : '-') },
  { key: 'cm', label: 'Комментарий', render: (x) => x.cm },
];

export function render(outlet, params, query, ctx) {
  let nm = String(params[0] || query?.get('art') || '').replace(/\D/g, '');
  let mode = 'art';
  ctx?.title?.('Списания / оприходования' + (nm ? ' · ' + nm : ''));
  const tabs = segmented({ items: [{ id: 'art', label: 'Поиск по артикулу' }, { id: 'goods', label: 'Поиск по товару, ЛО' }], value: mode, onChange: (v) => ((mode = v), paintForm()) });
  const form = h('div.art-form');
  const res = h('div.art-res');
  const root = h(
    'div.art',
    h('section.card.spot.art-hero', h('div.art-ht', h('span.eyebrow', icon('layers', 14), 'Отчёт'), h('h1', 'Списания / оприходования ', h('span.grad', 'по НМ и товару'))), tabs),
    h('section.card.art-card', form, res),
    h('div.demo-note', icon('info', 14), 'Демо-режим: данные условные, для визуализации.'),
  );
  outlet.append(root);

  const show = (rows, title) => {
    if (!rows.length) return fill(res, emptyState('Ничего не найдено', { icon: 'search' }));
    const inc = rows.filter((x) => x.income).length;
    const tbl = table({ cols: cols(), rows, rowClass: (x) => (x.income ? 'art-in' : ''), max: '70vh' });
    tbl.querySelector('table').dataset.key = 'art';
    fill(res, h('div.art-sum', h('b', title), h('span', `${rows.length} операций`), h('span.art-pill.wo', `Списаний: ${rows.length - inc}`), h('span.art-pill.in', `Оприходований: ${inc}`)), tbl);
  };

  function paintForm() {
    if (mode === 'art') {
      const inp = h('input.input.art-in', { type: 'text', inputmode: 'numeric', value: nm, placeholder: 'Например 526565086', 'aria-label': 'Артикул' });
      const go = () => {
        nm = inp.value.replace(/\D/g, '');
        if (!nm) return fill(res, emptyState('Введите артикул', { icon: 'tag' }));
        history.replaceState(null, '', '#/art/' + nm);
        show(artRows(nm), 'Артикул ' + nm);
      };
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && go());
      fill(form, h('label.art-fld', h('span', 'Артикул*'), inp), h('button.btn.btn-primary.art-go', { type: 'button', on: { click: go } }, icon('refresh', 15), 'Обновить'));
      if (nm) go();
      else fill(res, emptyState('Введите артикул и нажмите «Обновить»', { icon: 'tag' }));
    } else {
      const id = h('input.input.art-in', { type: 'text', inputmode: 'numeric', placeholder: 'ID товара (ШК)', 'aria-label': 'ID товара' });
      const lo = h('select.input.art-in', h('option', { value: '' }, 'Все ЛО'), SC.map((s) => h('option', { value: s }, s)));
      const go = () => {
        const v = id.value.replace(/\D/g, '');
        if (!v) return fill(res, emptyState('Введите ID товара', { icon: 'hash' }));
        const rows = artRows(String(hash(v) % 499999999)).slice(0, 6).map((x, i) => ({ ...x, id: i ? x.id : v, wh: lo.value || x.wh }));
        rows.forEach((x) => (x.id = v));
        show(rows, 'Товар ' + v + (lo.value ? ' · ' + lo.value : ''));
      };
      id.addEventListener('keydown', (e) => e.key === 'Enter' && go());
      fill(form, h('label.art-fld', h('span', 'ID товара*'), id), h('label.art-fld', h('span', 'ЛО'), lo), h('button.btn.btn-primary.art-go', { type: 'button', on: { click: go } }, icon('refresh', 15), 'Обновить'));
      fill(res, emptyState('Введите ID товара и нажмите «Обновить»', { icon: 'hash' }));
    }
  }
  paintForm();
}
