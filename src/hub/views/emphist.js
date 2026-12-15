// «История сотрудника» (ТЗ стр. 5-10): вход / выход на ЛО, выработка, удержания, ШК сотрудника. Демо-данные из empId.
import { attachCalendar, copyBtn, emptyState, h, icon, shkLink, tabs, table, toast } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import { avatar, denyModal, infoModal, personBadge, roleChip } from '../people.js';

const p2 = (n) => String(n).padStart(2, '0');
const hashStr = (s) => [...String(s)].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) | 0, 7);
const dmy = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const hms = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};
const dayStart = (ms) => {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const parseDmy = (s) => {
  const m = String(s).match(/(\d{2})\.(\d{2})\.(\d{4})/);
  return m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : NaN;
};
const dur = (ms) => `${Math.floor(ms / 3600e3)} ч ${p2(Math.round((ms % 3600e3) / 60e3))} мин`;
const CUR = { by: 'BYN', ru: 'RUB', kz: 'KZT', uz: 'UZS', tj: 'TJS', ge: 'GEL', am: 'AMD', kg: 'KGS' };
const RATE = { by: 0.03, ru: 1, kz: 5.5, uz: 140, tj: 0.11, ge: 0.03, am: 4.5, kg: 0.9 };
const money = (v, cc) => `${(Math.abs(v) < 100 ? Math.round(v * 100) / 100 : Math.round(v)).toLocaleString('ru-RU')} ${CUR[cc] || ''}`.trim();

// ---------- демо-деректер (empId бойынша тұрақты) ----------
const OPS = [
  ['Сортировка в коробки', 4.2],
  ['Предсортировка в СЦ', 3.6],
  ['Приёмка по предраспечатанным ШК', 5.1],
  ['Сборка упакованного товара', 4.8],
  ['Переупаковка', 6.3],
  ['Раскладка с переупаковки', 5.4],
  ['Отгрузка сторонним перевозчиком', 7.2],
];
function payRows(emp, cc, now) {
  const r = D.rng(hashStr('pay' + emp));
  const rows = [];
  for (let d = 0; d < 90; d++) {
    if (r() < 0.28) continue;
    const day = dayStart(now) - d * 864e5;
    const n = 1 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) {
      const [op, tar] = OPS[Math.floor(r() * OPS.length)];
      const qty = 40 + Math.floor(r() * 260);
      const tariff = +(tar * RATE[cc] * (0.9 + r() * 0.2)).toFixed(3);
      rows.push({ day, op, qty, tariff, sum: qty * tariff });
    }
  }
  return rows;
}
const WO_TYPES = ['Недостача при сортировке', 'Потеря в коробке', 'Заказ не доставлен в ПВЗ', 'Подмена товара', 'Утрата при переупаковке'];
const WO_COMM = ['Товар был вложен без фиксации, пример ШК приложен', 'Не произведена оклейка', 'Товар не передан в дальнейшую реализацию', 'Тара закрыта с недовложением', 'Пикнут не в ту коробку'];
const KO_TYPES = ['Коллективная ответственность: сетка', 'Коллективная ответственность: участок', 'Брак КО: упаковка', 'Брак КО: сортировка'];
function debits(emp, cc, now, ko) {
  const r = D.rng(hashStr((ko ? 'ko' : 'wo') + emp));
  const n = ko ? 6 : 9;
  const all = D.team().all;
  return Array.from({ length: n }, (_, i) => {
    const at = now - Math.floor(r() * 88 * 864e5);
    const st = r() < 0.2 ? 'rewrite' : r() < 0.3 ? 'annul' : 'active';
    const done = at + (1 + Math.floor(r() * 9)) * 864e5;
    // неоспоримое: ДС удержаны, срок оспаривания (30 дней) истёк
    const final = st === 'active' && now - at > 30 * 864e5;
    const other = D.person(7000 + Math.floor(r() * 900), D.OFFICES.find((o) => o.cc === cc));
    return {
      id: i,
      shk: String(50000000000 + Math.floor(r() * 9e9)),
      type: ko ? KO_TYPES[Math.floor(r() * KO_TYPES.length)] : WO_TYPES[Math.floor(r() * WO_TYPES.length)],
      comment: WO_COMM[Math.floor(r() * WO_COMM.length)],
      at,
      sum: (ko ? 8 : 20 + r() * 90) * RATE[cc] * (ko ? 1 + r() * 4 : 1),
      st,
      final,
      done,
      resp: st === 'rewrite' ? other.id : String(emp),
      cc: st === 'rewrite' ? other.cc : cc,
      who: st === 'rewrite' && all.length ? all[Math.floor(r() * all.length)].name : '',
    };
  }).sort((a, b) => b.at - a.at);
}
function shkRows(emp, now) {
  const r = D.rng(hashStr('shk' + emp));
  return Array.from({ length: 28 }, (_, i) => ({
    at: now - i * 17 * 60e3 - Math.floor(r() * 12 * 60e3),
    shk: String(50000000000 + Math.floor(r() * 9e9)),
    op: OPS[Math.floor(r() * OPS.length)][0],
    mx: `${['АСТ2', 'MNS6', 'ГРД', 'БРТ'][Math.floor(r() * 4)]}.${1 + Math.floor(r() * 30)}.${1 + Math.floor(r() * 9)}`,
  }));
}

// контекст ±10 минут вокруг операции (демо): что ещё сотрудник обрабатывал рядом по времени
function ctxRows(emp, row) {
  const r = D.rng(hashStr('ctx' + emp + row.shk));
  const n = 5 + Math.floor(r() * 4);
  const list = [{ at: row.at, shk: row.shk, op: row.op, mx: row.mx, self: true }];
  for (let i = 0; i < n; i++) {
    const off = Math.floor((r() * 2 - 1) * 600e3);
    list.push({ at: row.at + off, shk: String(50000000000 + Math.floor(r() * 9e9)), op: OPS[Math.floor(r() * OPS.length)][0], mx: row.mx.replace(/\d+$/, String(1 + Math.floor(r() * 9))), self: false });
  }
  return list.sort((a, b) => a.at - b.at);
}

// Excel (.xls): HTML-таблица с Excel-mime — открывается в Excel без конвертации
function xls(name, title, head, rows, total) {
  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const tr = (cells, tag = 'td') => `<tr>${cells.map((c) => `<${tag}${typeof c === 'number' ? ' style="mso-number-format:0.00"' : ''}>${esc(c)}</${tag}>`).join('')}</tr>`;
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${esc(title)}</x:Name></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table border="1">${tr(head, 'th')}${rows.map((r) => tr(r)).join('')}${total ? tr(total) : ''}</table></body></html>`;
  const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel;charset=utf-8' })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 500);
  toast('Файл ' + name + ' сохранён', 'ok');
}

// ---------- СКУД: пары вход / выход ----------
function skudPairs(emp, from, to, lo) {
  const seen = new Set();
  const ev = [];
  for (let t = dayStart(from); t <= dayStart(to); t += 864e5) {
    for (const e of D.skud(emp, t + 12 * 3600e3).events) {
      const k = e.at + e.dir;
      if (!seen.has(k)) (seen.add(k), ev.push(e));
    }
  }
  ev.sort((a, b) => a.at - b.at);
  const lim0 = dayStart(from);
  const lim1 = dayStart(to) + 864e5;
  const pairs = [];
  let open = null;
  for (const e of ev) {
    if (e.dir === 'in') {
      if (open) pairs.push({ in: open, out: null, lo });
      open = e;
    } else {
      pairs.push({ in: open, out: e, lo });
      open = null;
    }
  }
  if (open) pairs.push({ in: open, out: null, lo });
  return pairs.filter((p) => (p.in?.at ?? p.out.at) < lim1 && (p.out?.at ?? p.in.at) >= lim0).reverse();
}

function csv(name, head, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const body = [head, ...rows].map((r) => r.map(esc).join(';')).join('\r\n');
  const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + body], { type: 'text/csv;charset=utf-8' })), download: name });
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 500);
  toast('Файл ' + name + ' сохранён', 'ok');
}

function rewriteModal(rows) {
  const back = h('div.tkd-back');
  const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
  const sel = h('select.select', D.team().all.slice(0, 40).map((p) => h('option', { value: p.id }, `${p.name} · ${p.id}`)));
  back.append(
    h(
      'div.tkd.pmodal',
      { role: 'dialog' },
      h('h3', 'Массовое пересписание'),
      h('p', `Выбрано удержаний: ${rows.length}. Укажите нового ответственного.`),
      sel,
      h('p.muted.small', 'Демо: изменения никуда не отправляются.'),
      h('div.tkd-f', h('button.btn', { type: 'button', on: { click: close } }, 'Отмена'), h('button.btn.btn-primary', { type: 'button', on: { click: () => (close(), toast('Демо: пересписание не выполнено (' + rows.length + ')', 'ok')) } }, 'Пересписать')),
    ),
  );
  back.addEventListener('pointerdown', (e) => e.target === back && close());
  document.body.append(back);
}

// ---------- ТАБТАР ----------
function entriesTab(S) {
  const now = S.at || Date.now();
  let from = dayStart(now) - 2 * 864e5;
  let to = dayStart(now);
  const inF = h('input.input.input-sm', { type: 'text', value: dmy(from), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'Период от' });
  const inT = h('input.input.input-sm', { type: 'text', value: dmy(to), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'Период до' });
  const out = h('div.eh-out');
  const apply = () => {
    const a = parseDmy(inF.value);
    const b = parseDmy(inT.value);
    if (isNaN(a) || isNaN(b) || a > b) return toast('Проверьте период', 'alarm');
    if (b - a > 31 * 864e5) return toast('Период не больше 31 дня', 'alarm');
    ((from = a), (to = b), paint());
  };
  const set = (f, t) => ((inF.value = dmy(f)), (inT.value = dmy(t)), apply());
  attachCalendar(inF, { time: false, onPick: apply });
  attachCalendar(inT, { time: false, onPick: apply });
  const today = dayStart(Date.now());
  const quick = (label, f, t) => h('button.gchip', { type: 'button', on: { click: () => set(f, t) } }, label);
  const tz = D.COUNTRY_TZ[S.cc] || '';
  function paint() {
    const pairs = skudPairs(S.emp, from, to, S.lo);
    S.csv = { head: ['Вход (дата)', 'Вход (время)', 'Выход (дата)', 'Выход (время)', 'ЛО', 'Пояс'], rows: pairs.map((p) => [p.in ? dmy(p.in.at) : '', p.in ? hms(p.in.at) : '', p.out ? dmy(p.out.at) : '', p.out ? hms(p.out.at) : '', S.lo, tz]) };
    const cam = (e) => (e?.cam ? h('button.eh-cam', { type: 'button', title: 'Камера турникета (демо)', on: { click: () => toast(`Камера турникета: ${e.gate}, ${hms(e.at)} (демо)`, 'ok') } }, icon('camera', 13)) : null);
    const cell = (e, dir) => (e ? h('div.eh-ev.' + dir, h('b', hms(e.at)), h('small', dmy(e.at)), cam(e)) : h('span.muted', dir === 'out' ? 'на территории' : '-'));
    const tbl = table({
      cols: [
        { label: 'Вход', render: (p) => cell(p.in, 'in') },
        { label: 'Выход', render: (p) => cell(p.out, 'out') },
        { label: 'На объекте', render: (p) => (p.in && p.out ? dur(p.out.at - p.in.at) : h('span.muted', '...')) },
        { label: 'ЛО', filter: true, render: (p) => h('span', p.lo, h('small.muted', ' · ' + (p.in?.gate || p.out?.gate || ''))) },
      ],
      rows: pairs,
      empty: 'За выбранный период событий нет',
      max: '360px',
    });
    out.replaceChildren(timeline(pairs, from, to), tbl);
  }
  function timeline(pairs, f, t) {
    const days = [];
    for (let d = Math.max(dayStart(f), dayStart(t) - 6 * 864e5); d <= dayStart(t); d += 864e5) days.push(d);
    const rows = days.map((d, i) => {
      const segs = pairs
        .map((p) => ({ a: p.in?.at ?? p.out.at, b: p.out?.at ?? Math.min(Date.now(), d + 864e5) }))
        .filter((s) => s.a < d + 864e5 && s.b > d)
        .map((s, j) => {
          const a = Math.max(s.a, d);
          const b = Math.min(s.b, d + 864e5);
          return h('i', { style: { left: ((a - d) / 864e5) * 100 + '%', width: Math.max(0.5, ((b - a) / 864e5) * 100) + '%', '--i': j }, title: `${hms(a)} - ${hms(b)}` });
        });
      return h('div.eh-tl-r', { style: { '--i': i } }, h('span', dmy(d).slice(0, 5)), h('div.eh-tl-t', segs));
    });
    return h('div.eh-tl', h('div.eh-tl-hd', h('span'), h('div', ['00', '06', '12', '18', '24'].map((x) => h('span', x)))), rows);
  }
  paint();
  return h(
    'div',
    h('div.eh-bar', h('label', 'Период', inF, h('span.muted', '-'), inT), quick('Сегодня', today, today), quick('Вчера + сегодня (ночная смена)', today - 864e5, today), quick('7 дней', today - 6 * 864e5, today), h('span.eh-tz', icon('clock', 13), `Часовой пояс: ${tz}`)),
    out,
    S.local ? null : h('p.muted.small', 'Время событий показано по часовому поясу страны сотрудника.'),
  );
}

function payTab(S) {
  const rows = payRows(S.emp, S.cc, S.at || Date.now());
  const total = rows.reduce((a, r) => a + r.sum, 0);
  const weeks = Array.from({ length: 13 }, () => 0);
  const t0 = dayStart(S.at || Date.now());
  for (const r of rows) weeks[Math.min(12, Math.floor((t0 - r.day) / (7 * 864e5)))] += r.sum;
  weeks.reverse();
  const mx = Math.max(...weeks, 1);
  const totEl = h('b.eh-total', '0');
  countUp(totEl, total, { dur: 900, format: (v) => money(v, S.cc) });
  S.csv = null;
  const scope = h('select.select.input-sm', { 'aria-label': 'Объём выгрузки' }, h('option', { value: 'emp' }, 'По сотруднику'), h('option', { value: 'lo' }, 'По локации (ЛО)'), h('option', { value: 'cc' }, 'По стране'));
  const doExport = () => {
    if (!D.can('emp_export')) return denyModal();
    const mode = scope.value;
    const who = mode === 'emp' ? [{ id: S.emp, cc: S.cc }] : D.team().all.filter((p) => p.cc === S.cc && (mode === 'cc' || (D.empInfo(p.id, { cc: p.cc, name: p.name }).office?.name || '') === S.lo)).slice(0, 12);
    if (!who.some((p) => String(p.id) === S.emp)) who.unshift({ id: S.emp, cc: S.cc });
    const out = [];
    let sum = 0;
    for (const p of who) for (const r of payRows(String(p.id), p.cc || S.cc, S.at || Date.now())) (out.push([String(p.id), dmy(r.day), r.op, r.qty, +r.tariff.toFixed(3), +r.sum.toFixed(2)]), (sum += r.sum));
    xls(`vyrabotka-${mode}-${S.emp}.xls`, 'Выработка', ['ID сотрудника', 'Дата', 'Операция', 'Кол-во', 'Тариф', 'Сумма (' + (CUR[S.cc] || '') + ')'], out, ['', '', '', '', 'Итого', +sum.toFixed(2)]);
  };
  const exportBar = D.can('emp_export') ? h('div.eh-bar', h('span.eh-tz', icon('info', 13), 'Excel: дата, операция, тариф, сумма, итог (данные тарификатора)'), scope, h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: doExport } }, icon('external', 13), 'Экспорт в Excel')) : null;
  return h(
    'div',
    exportBar,
    h('div.eh-sum', h('div.t-arrive', h('small', 'Выработка за 3 месяца'), totEl), h('div', h('small', 'Операций'), h('b', String(rows.length))), h('div', h('small', 'Источник'), h('b', 'Тарификатор операций'))),
    h('div.eh-chart', weeks.map((v, i) => h('div.eh-bar-c', { style: { '--i': i }, title: `Неделя ${i + 1}: ${money(v, S.cc)}` }, h('i', { style: { '--h': (v / mx) * 100 + '%' } }), h('small', String(i + 1))))),
    table({
      cols: [
        { label: 'Дата', render: (r) => dmy(r.day) },
        { label: 'Операция', key: 'op', filter: true },
        { label: 'Кол-во', num: true, key: 'qty' },
        { label: 'Тариф', num: true, render: (r) => r.tariff.toFixed(2) },
        { label: 'Сумма', num: true, render: (r) => h('b', money(r.sum, S.cc)) },
      ],
      rows,
      max: '340px',
    }),
    h('div.eh-foot', 'Итого за операции: ', h('b', money(total, S.cc))),
  );
}

function debitTab(S, ko) {
  const rows = debits(S.emp, S.cc, S.at || Date.now(), ko);
  const picked = new Set();
  const bulk = h('button.btn.btn-sm.btn-primary', { type: 'button', disabled: true, on: { click: () => rewriteModal([...picked]) } }, 'Массово пересписать');
  const upd = () => ((bulk.disabled = !picked.size), (bulk.textContent = picked.size ? `Массово пересписать (${picked.size})` : 'Массово пересписать'));
  const canSel = D.can('rewrite');
  const sum = rows.filter((r) => r.st === 'active').reduce((a, r) => a + r.sum, 0);
  S.csv = { head: ['ШК', 'Тип', 'Комментарий', 'Дата', 'Сумма', 'Статус'], rows: rows.map((r) => [r.shk, r.type, r.comment, dmy(r.at), r.sum.toFixed(2), r.st === 'active' ? 'удержано' : r.st === 'rewrite' ? 'пересписано' : 'аннулировано ' + dmy(r.done)]) };
  const cols = [
    canSel ? { label: '', width: '34px', render: (r) => h('input', { type: 'checkbox', 'aria-label': 'Выбрать', on: { change: (e) => (e.target.checked ? picked.add(r) : picked.delete(r), upd()) } }) } : null,
    { label: 'ШК', render: (r) => h('span', shkLink(r.shk), copyBtn(r.shk)) },
    { label: 'Тип', key: 'type', filter: true },
    { label: 'Комментарий', prio: 3, render: (r) => h('span.muted', r.comment) },
    { label: 'Дата', render: (r) => dmy(r.at) },
    { label: 'Ответственный', render: (r) => personBadge(r.resp, { cc: r.cc, name: r.who || undefined }) },
    { label: 'Сумма', num: true, render: (r) => h('b', money(r.sum, S.cc)) },
    { label: 'Статус', filter: true, render: (r) => h('span.eh-stc', r.st === 'rewrite' ? h('span.eh-st.rw', 'Пересписано') : r.st === 'annul' ? h('span.eh-st.an', 'Аннулировано ' + dmy(r.done)) : h('span.eh-st', 'Удержано'), r.final ? h('span.eh-final', { title: 'Средства удержаны, срок оспаривания истёк' }, icon('lock', 12), 'Неоспоримое') : null) },
  ].filter(Boolean);
  return h(
    'div',
    h('div.eh-bar', h('span.eh-tz', icon('info', 13), S.local && !D.can('emp_all') ? 'Локальный срез' : 'Все страны'), h('span.eh-legend', icon('lock', 12), 'Подсвечены удержания, которые уже нельзя оспорить: ', h('b', String(rows.filter((r) => r.final).length))), h('span.eh-tz.r', 'Удержано сейчас: ', h('b', money(sum, S.cc))), canSel ? bulk : h('span.muted.small', 'Пересписание доступно старшим специалистам')),
    table({ cols, rows, rowClass: (r) => (r.final ? 'eh-r-fin' : r.st === 'rewrite' ? 'eh-r-rw' : r.st === 'annul' ? 'eh-r-an' : ''), max: '360px' }),
  );
}

function shkTab(S) {
  const rows = shkRows(S.emp, S.at || Date.now());
  S.csv = { head: ['Дата', 'Время', 'ШК', 'Операция', 'МХ'], rows: rows.map((r) => [dmy(r.at), hms(r.at), r.shk, r.op, r.mx]) };
  const toggle = (row, btn, e) => {
    const tr = btn.closest('tr');
    const nx = tr.nextElementSibling;
    if (nx?.classList.contains('eh-ctxrow')) return (nx.remove(), btn.classList.remove('on'));
    const ctx = ctxRows(S.emp, row);
    const inner = h(
      'div.eh-ctx',
      { 'data-nofilter': '' },
      h('div.eh-ctx-h', icon('clock', 13), `Операции сотрудника в окне ±10 минут от ${hms(row.at)}: ${ctx.length}`),
      table({
        cols: [
          { label: 'Время', render: (c) => h('span', hms(c.at), h('small.muted', ` ${c.at >= row.at ? '+' : '-'}${Math.round(Math.abs(c.at - row.at) / 60e3)} мин`)) },
          { label: 'ШК', render: (c) => (c.self ? h('span', shkLink(c.shk), h('span.eh-self', 'выбранная')) : h('span', shkLink(c.shk), copyBtn(c.shk))) },
          { label: 'Операция', key: 'op', filter: true },
          { label: 'МХ', filter: true, render: (c) => h('span.code', c.mx) },
        ],
        rows: ctx,
        rowClass: (c) => (c.self ? 'eh-r-self' : ''),
        max: '9999px',
      }),
    );
    tr.after(h('tr.eh-ctxrow', { 'data-sub': '' }, h('td', { colspan: 5 }, inner)));
    btn.classList.add('on');
  };
  return table({
    cols: [
      { label: 'Когда', render: (r) => h('span', hms(r.at), h('small.muted', ' ' + dmy(r.at))) },
      { label: 'ШК', render: (r) => h('span', shkLink(r.shk), copyBtn(r.shk)) },
      { label: 'Операция', key: 'op', filter: true },
      { label: 'МХ', filter: true, render: (r) => h('span.code', r.mx) },
      { label: 'Контекст', render: (r) => { const b = h('button.eh-ctxbtn', { type: 'button', on: { click: (e) => toggle(r, b, e) } }, icon('clock', 12), '±10 мин'); return b; } },
    ],
    rows,
    max: '420px',
  });
}

// ---------- негізгі ----------
export function empHistory(empId, { at, cc, name } = {}) {
  const emp = String(empId);
  const info = D.empInfo(emp, { cc, name });
  const ecc = cc || info.cc;
  const local = ecc === D.contour();
  const linear = !D.can('emp_all');
  const firedBlock = info.fired && !D.can('emp_fired');
  const office = info.office?.name || D.OFFICES.find((o) => o.cc === ecc)?.name || D.COUNTRIES[ecc] || '';
  const S = { emp, cc: ecc, at, local, lo: office, csv: null };
  const lastEv = D.skud(emp, Date.now()).events.filter((e) => e.at <= Date.now()).pop() || D.skud(emp, Date.now() - 864e5).events.pop();
  const masked = D.isMasked(emp, ecc);

  const head = h(
    'div.eh-head',
    avatar({ ...info, name: masked ? '?' : info.name }, 56),
    h(
      'div.eh-who',
      h('h3', masked ? 'Сотрудник другой страны' : info.name, info.fired ? h('span.eh-fired', 'Уволен') : null),
      h('div.eh-id', personBadge(emp, { cc: ecc, link: false }), masked ? null : copyBtn(emp), roleChip(info.role || 'lin')),
    ),
    h(
      'dl.eh-kv',
      h('dt', 'Должность'),
      h('dd', info.position),
      h('dt', 'Департамент'),
      h('dd', info.department),
      h('dt', 'Договор'),
      h('dd', h('span.pc-st' + (info.fired ? '.bad' : '.ok'), info.contract)),
      h('dt', 'Последний ЛО'),
      h('dd', office, lastEv ? h('small.muted', ` · ${dmy(lastEv.at)} ${hms(lastEv.at).slice(0, 5)}`) : null),
    ),
  );
  const el = h('section.card.spot.eh', h('header.card-h', h('h3', icon('history', 16), h('span', 'История сотрудника'))), h('div.card-b', head));
  const bodyWrap = h('div.eh-body');
  el.querySelector('.card-b').append(bodyWrap);

  if (firedBlock) {
    const show = () => infoModal('Сотрудник уволен', 'Сотрудник уволен. История недоступна.', 'alarm');
    bodyWrap.append(emptyState('Сотрудник уволен. История недоступна', { icon: 'lock', title: 'Доступен только базовый тултип' }), h('button.btn.btn-sm', { type: 'button', on: { click: show } }, 'Подробнее'));
    el.addEventListener('click', (e) => e.target.closest('.eh-head') && show());
    return el;
  }
  if (linear && !local) {
    bodyWrap.append(emptyState('История сотрудников других стран доступна только руководителю', { icon: 'lock', title: 'Данная информация недоступна' }));
    el.querySelector('.eh-body').append(h('button.btn.btn-sm', { type: 'button', on: { click: () => denyModal() } }, 'Подробнее'));
    return el;
  }

  const items = [
    { id: 'in', label: 'Вход / выход на ЛО' },
    { id: 'pay', label: 'Выработка', lock: !D.can('emp_pay') },
    { id: 'wo', label: 'Удержания по списаниям' },
    { id: 'ko', label: 'Удержания по КО (брак КО)' },
    { id: 'shk', label: 'ШК сотрудника' },
  ];
  const view = h('div.eh-view');
  let cur = 'in';
  const build = { in: () => entriesTab(S), pay: () => payTab(S), wo: () => debitTab(S, false), ko: () => debitTab(S, true), shk: () => shkTab(S) };
  const tb = tabs({
    items: items.map(({ id, label }) => ({ id, label })),
    value: 'in',
    onChange: (id) => {
      if (items.find((i) => i.id === id)?.lock) {
        tb.set(cur);
        return denyModal();
      }
      cur = id;
      show();
    },
  });
  [...tb.children].forEach((b, i) => items[i].lock && (b.classList.add('eh-locked'), b.prepend(icon('lock', 12))));
  const show = () => {
    S.csv = null;
    const v = build[cur]();
    view.replaceChildren(v);
    expHost.hidden = cur === 'pay'; // выработка выгружается только в Excel и только по праву emp_export
  };
  const wide = D.access() === 'head' || D.access() === 'curator';
  const expHost = h('span.eh-exp');
  const exp = h(
    'button.btn.btn-sm',
    {
      type: 'button',
      on: {
        click: () => {
          if (!S.csv) return toast('Нет данных для экспорта', 'alarm');
          xls(`istoriya-${emp}-${cur}.xls`, 'История сотрудника', S.csv.head, S.csv.rows);
        },
      },
    },
    icon('external', 13),
    wide ? 'Экспорт в Excel (все страны)' : 'Экспорт в Excel',
  );
  if (D.can('emp_export')) expHost.append(exp);
  bodyWrap.append(h('div.eh-tabs', tb, expHost), view);
  show();
  return el;
}
