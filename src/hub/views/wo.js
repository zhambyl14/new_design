// «Списания и поиск» (ТЗ 1, п. 2.1-2.6, 8.5): панель фильтров, история товара, таблицы списаний. Демо: данные условные,
// ничего не уходит в wbjob / WMS. Кнопки действий только отмечают строки локально.
import { attachCalendar, chip, copyBtn, emptyState, fill, flag, h, icon, motionOn, shkLink, statusPill, table, toast } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import { countryBlock, denyModal, infoModal, money as pmoney, personBadge, tareBadge, woChain } from '../people.js';

const role = () => D.access();
const p2 = (n) => String(n).padStart(2, '0');
const fmtDT = (ms, sec = true) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}${sec ? ':' + p2(d.getSeconds()) : ''}`;
};
const fmtD = (ms) => fmtDT(ms).slice(0, 10);
function parseDT(s) {
  const m = String(s || '').trim().match(/^(\d\d)\.(\d\d)\.(\d{4})(?:\s+(\d\d):(\d\d)(?::(\d\d))?)?$/);
  if (!m) return NaN;
  return new Date(+m[3], +m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
}
const hash = (s) => [...String(s)].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7) >>> 0;
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const CUR = { by: 'BYN', kz: 'KZT', ru: 'RUB', uz: 'UZS', kg: 'KGS', am: 'AMD', ge: 'GEL', tj: 'TJS' };
const cur = () => CUR[D.contour()] || 'RUB';
const RATE = { by: 0.035, kz: 5.2, ru: 1, kg: 1.05, am: 4.6, tj: 0.12, uz: 135, ge: 0.033 }; // базалық сома - RUB
const conv = (n, cc) => (RATE[cc] ? n * RATE[cc] : n);
const money = (n) => Math.round(conv(n, D.contour())).toLocaleString('ru-RU').replace(/\s/g, '\u00a0') + '\u00a0' + cur();
/** сома + жалауша + валюта коды, ел бойынша (демо: базалық сома BYN, курс бойынша ауысады) */
const mcc = (n, cc) => {
  const small = conv(1, cc) < 1;
  return pmoney(Math.round(conv(n, cc) * (small ? 100 : 1)) / (small ? 100 : 1), cc);
};
const DAY = 86400e3;

const TYPES = [
  { id: 'shk', label: 'По ШК', ic: 'hash', desc: 'История товара по ШК', need: null },
  { id: 'sticker', label: 'По стикеру', ic: 'tag', desc: 'Стикер ВБ может отличаться от ШК', need: null },
  { id: 'emp', label: 'По сотруднику', ic: 'user', desc: 'Операции сотрудника, период до 2 недель', need: 'filters' },
  { id: 'office', label: 'По офису', ic: 'warehouse', desc: 'Списания и оприходования склада, период 1 день', need: 'filters' },
  { id: 'tare', label: 'По таре', ic: 'tare', desc: 'Жизненный цикл и ШК внутри тары', need: 'filters' },
  { id: 'file', label: 'По файлу', ic: 'table', desc: 'Массовое списание из Excel / CSV / TXT', need: 'file' },
];
const KINDS_WO = ['Все виды', 'Утеря', 'Брак', 'Недостача', 'Подмена', 'Пересорт', 'Оприходование'];
const TARE_TYPES = [
  { id: 'TBX', label: 'TBX · Передача' },
  { id: 'CON', label: 'CON · Контейнер' },
  { id: 'BOX', label: 'BOX · Коробка' },
  { id: 'MPB', label: 'MPB' },
  { id: 'PLT', label: 'PLT · Паллета' },
];
const ACTIONS = [
  { id: 'writeoff', k: 'writeoff', label: 'Списать', ic: 'cross', emp: true, mark: 'wo', text: 'списано' },
  { id: 'resp', k: 'resp', label: 'Сменить ответственного', ic: 'user', emp: true, mark: 'rs', text: 'ответственный изменён' },
  { id: 'confirm', k: 'resp', label: 'Подтвердить комментарий', ic: 'msg', mark: 'cf', text: 'комментарий подтверждён' },
  { id: 'income', k: 'income', label: 'Оприходовать', ic: 'package', mark: 'in', text: 'оприходовано' },
  { id: 'rewrite', k: 'writeoff', label: 'Пересписать', ic: 'refresh', emp: true, mark: 're', text: 'пересписано' },
  { id: 'annul', k: 'writeoff', label: 'Аннулировать', ic: 'x', mark: 'an', text: 'аннулировано' },
  { id: 'release', k: ['income', 'dorelease'], label: 'Провести релиз', ic: 'check', mark: 'rl', text: 'релиз проведён' },
];
const canAct = (a) => [].concat(a.k).every((k) => D.can(k));
const MARK_LABEL = Object.fromEntries(ACTIONS.map((a) => [a.mark, a.text]));

// ---------- демо-данные ----------
const ITEMS = ['Сумка через плечо тканевая', 'Коврик придверный резиновый', 'Лампа настольная LED', 'Шторы блэкаут 2 шт', 'Подушка ортопедическая', 'Наушники беспроводные', 'Кроссовки мужские', 'Термос 1 л', 'Чехол для телефона', 'Набор кастрюль 6 предметов', 'Пуховик женский', 'Игрушка мягкая медведь'];
const HIST = [
  ['MVC', 'Обмер товара', 'Приёмка.01.02.01', null],
  ['SMS', 'Отсортирован в СЦ', 'Сортировка в коробки .6', 'tare'],
  ['PAP', 'Предсортирован после сборки', 'Пред сортировка МП .4', 'tare'],
  ['', 'Выход с КС', 'Сортировка в коробки .6', 'tare'],
  ['', 'Отгрузка сторонним перевозчиком', 'Отгрузка .3', 'tare'],
  ['WMI', 'Перемещён без фиксации - Телепорт', 'Перемещение .2', null],
  ['ORG', 'Готов к выдаче', 'Офис 50138099.перемещение', 'pvz'],
  ['WOG', 'Списан', 'Списание вещей', null],
];
const people = (r, n) => {
  const T = D.team();
  return Array.from({ length: n }, () => (T.all.length && r() < 0.6 ? pick(r, T.all) : D.person(1000000 + Math.floor(r() * 9000), pick(r, D.OFFICES))));
};
function genProduct(shk) {
  const r = D.rng(hash('pr' + shk));
  const price = 400 + Math.floor(r() * 5200);
  return {
    shk,
    name: pick(r, ITEMS),
    nm: 100000000 + Math.floor(r() * 99999999),
    seller: pick(r, ['ИП Кузнецов А.В.', 'ООО «Домовой»', 'ИП Ахметова Д.', 'ООО «Комфорт-Трейд»']),
    sellerId: 100000 + Math.floor(r() * 899999),
    avg: price * 0.93,
    order: price * 0.88,
    site: price,
    hue: Math.floor(r() * 360),
  };
}
function genHistory(shk) {
  const r = D.rng(hash('h' + shk));
  const emps = people(r, 4);
  let t = Date.now() - (9 + Math.floor(r() * 16)) * DAY;
  const tare = pick(r, ['TBX', 'CON', 'BOX']);
  const tareNo = String(5000000000 + Math.floor(r() * 999999999));
  return HIST.map((x, i) => {
    t += (1 + Math.floor(r() * 9)) * 3600e3 + Math.floor(r() * 3500) * 1000;
    const e = emps[i % emps.length];
    const o = e.office || pick(r, D.OFFICES);
    const contr = x[3] === 'pvz';
    return {
      id: 'h' + i, ms: t, code: x[0], desc: x[1], mx: x[2],
      office: `${o.short || o.name} ID: ${o.id || 4513}`, cc: o.cc,
      tt: contr ? 'FPV' : x[3] === 'tare' ? tare : '', tn: contr ? '50138099' : x[3] === 'tare' ? tareNo : '',
      emp: e.id, fio: e.name, ecc: e.cc,
    };
  });
}
function genOps(seed, n, { kind, emp, office, from, to }) {
  const r = D.rng(hash('o' + seed));
  const span = Math.max(3600e3, to - from);
  const pool = emp ? [emp] : people(r, 6);
  const kinds = KINDS_WO.slice(1);
  return Array.from({ length: n }, (_, i) => {
    const e = pool[i % pool.length];
    const k = kind && kind !== KINDS_WO[0] ? kind : pick(r, kinds);
    const ms = from + Math.floor(r() * span);
    const shk = String(40000000000 + Math.floor(r() * 19999999999));
    return {
      inOrder: r() < 0.14,
      id: 'o' + i + '-' + shk, ms, shk, name: pick(r, ITEMS), cost: 250 + Math.floor(r() * 4800), kind: k,
      comment: pick(r, ['Не найден при инвентаризации', 'Утерян в транзите', 'Брак: повреждена упаковка', 'Подмена стикера подтверждена', 'Не выявлена вина исполнителя']),
      emp: e.id, fio: e.name, ecc: e.cc,
    };
  }).sort((a, b) => b.ms - a.ms);
}
function genTare(tare, type, from, to) {
  const r = D.rng(hash('t' + tare + type));
  const emps = people(r, 3);
  const o = pick(r, D.OFFICES);
  const sum = Array.from({ length: 3 + Math.floor(r() * 2) }, (_, i) => {
    const e = emps[i % emps.length];
    const life = from + Math.floor(r() * (to - from));
    return {
      id: 's' + i, life, load: life + 3600e3 * (1 + Math.floor(r() * 6)), decl: life + 3600e3 * (7 + Math.floor(r() * 12)),
      n: 4 + Math.floor(r() * 30), emp: e.id, fio: e.name, ecc: e.cc, block: `${o.short} ID: ${o.id}`,
      mx: pick(r, ['Сортировка в коробки .6', 'Пред сортировка МП .4', 'Сортировка в сетки .8']),
      cycle: pick(r, ['Передача', 'Возврат', 'Транзит']), grid: pick(r, ['Низ сетки', 'Середина сетки', 'Верх сетки', '—']),
      clean: r() < 0.6, dept: pick(r, ['Сортировка', 'Приёмка', 'Хранение', 'Отгрузка']),
    };
  }).sort((a, b) => b.life - a.life);
  const det = genOps('td' + tare, 8 + Math.floor(r() * 7), { from, to });
  return { sum, det };
}
function genFile(shks) {
  return shks.map((shk, i) => {
    const r = D.rng(hash('f' + shk));
    const skip = r() < 0.2;
    const e = people(r, 1)[0];
    return {
      id: 'f' + i + '-' + shk, shk, contr: pick(r, ['FPV', 'PPV', 'EMP']) + '-' + (1000 + Math.floor(r() * 8999)), courier: String(7000000 + Math.floor(r() * 999999)),
      uid: 'ru-' + Math.floor(r() * 1e9).toString(36), ms: Date.now() - Math.floor(r() * 20) * DAY - Math.floor(r() * 80000) * 1000,
      code: skip ? 'WOG' : pick(r, ['ORG', 'WMI', 'SMS']), desc: skip ? 'Списан' : pick(r, ['Готов к выдаче', 'Перемещён без фиксации - Телепорт', 'Отсортирован в СЦ']),
      reason: skip ? '—' : pick(r, ['Утеря', 'Брак', 'Недостача']), details: skip ? 'Уже списан ранее' : `на ${e.short || e.name}`, skip,
    };
  });
}

// ---------- мелкие компоненты ----------
const req = (t) => h('span.wo-lbl', t, h('i', ' *'));
const field = (label, el, cls = '') => h('label.wo-f' + (cls ? '.' + cls : ''), h('span', label), el);

// combo: поле с поиском и выпадающим списком
function combo({ items, placeholder, onPick, icon: ic = 'search' }) {
  const inp = h('input.input', { placeholder, autocomplete: 'off' });
  const list = h('div.wo-sug');
  const box = h('div.wo-combo', h('span.wo-ci', icon(ic, 15)), inp, list);
  box.picked = null;
  const pickIt = (x) => {
    box.picked = x;
    inp.value = x.label + ' · ' + x.sub;
    box.classList.remove('open');
    onPick?.(x);
  };
  const paint = () => {
    const q = inp.value.trim().toLowerCase();
    const hit = items.filter((x) => !q || (x.label + ' ' + x.sub).toLowerCase().includes(q)).slice(0, 8);
    list.replaceChildren(...(hit.length ? hit.map((x) => h('button.wo-sug-i', { type: 'button', on: { mousedown: (e) => (e.preventDefault(), pickIt(x)) } }, flag(x.cc), h('b', x.label), h('small', x.sub))) : [h('div.wo-sug-e', 'Ничего не найдено')]));
  };
  inp.addEventListener('focus', () => (paint(), box.classList.add('open')));
  inp.addEventListener('input', () => ((box.picked = null), paint(), box.classList.add('open')));
  inp.addEventListener('blur', () => setTimeout(() => box.classList.remove('open'), 120));
  return box;
}
const empItems = () => {
  const T = D.team();
  const fake = [3, 4, 6, 7].map((i) => D.person(2000000 + i, D.OFFICES[i]));
  const seen = new Set();
  return [...T.all, ...fake].filter((p) => !seen.has(p.id) && seen.add(p.id)).map((p) => {
    const m = D.isMasked(p.id, p.cc);
    return { id: p.id, label: m ? 'Сотрудник другой страны' : p.name, name: p.name, sub: 'ID ' + D.maskId(p.id, p.cc), cc: p.cc };
  });
};

// период: два поля от / до с календарём
function period(spanMs) {
  const to = h('input.input.mono', { value: fmtDT(Date.now()), placeholder: 'ДД.ММ.ГГГГ ЧЧ:ММ:СС' });
  const from = h('input.input.mono', { value: fmtDT(Date.now() - spanMs), placeholder: 'ДД.ММ.ГГГГ ЧЧ:ММ:СС' });
  attachCalendar(from, { time: true });
  attachCalendar(to, { time: true });
  return {
    el: h('div.wo-per', h('span.wo-pl', 'от'), h('div.wo-pi', icon('calendar', 14), from), h('span.wo-pl', 'до'), h('div.wo-pi', icon('calendar', 14), to)),
    get: () => ({ a: parseDT(from.value), b: parseDT(to.value) }),
  };
}
function checkPeriod(p, maxDays) {
  const { a, b } = p.get();
  const wide = role() === 'curator' || role() === 'head';
  const lim = maxDays * (wide ? 2 : 1);
  if (isNaN(a) || isNaN(b)) return { err: 'Укажите период в формате ДД.ММ.ГГГГ ЧЧ:ММ:СС' };
  if (b < a) return { err: 'Начало периода позже конца' };
  if (b - a > lim * DAY) return { err: lim === 1 ? 'Период не более 1 дня' : lim === 14 ? 'Период не более 2 недель' : lim === 2 ? 'Период не более 2 дней (расширено для вашей роли)' : 'Период не более 4 недель (расширено для вашей роли)' };
  return { a, b };
}

// выбор типа фильтра
function typeMenu(state, onChange) {
  const btn = h('button.wo-type', { type: 'button', 'aria-haspopup': 'listbox' });
  const menu = h('div.wo-menu', { role: 'listbox' });
  const root = h('div.wo-tm', btn, menu);
  const paint = () => {
    const cur0 = TYPES.find((t) => t.id === state.type);
    btn.replaceChildren(h('span.wo-ti', icon(cur0.ic, 16)), h('span.wo-tt', h('small', 'Тип фильтра'), h('b', cur0.label)), icon('chevron', 14));
    menu.replaceChildren(
      ...TYPES.map((t) => {
        const lock = t.need && !D.can(t.need);
        return h('button.wo-mi' + (t.id === state.type ? '.on' : '') + (lock ? '.lock' : ''), {
          type: 'button', role: 'option',
          on: { click: () => (root.classList.remove('open'), lock ? denyModal() : ((state.type = t.id), paint(), onChange())) },
        }, h('span.wo-ti', icon(t.ic, 16)), h('span.wo-mt', h('b', t.label), h('small', t.desc)), lock ? icon('lock', 14) : t.id === state.type ? icon('check', 14) : null);
      }),
    );
  };
  btn.addEventListener('click', () => root.classList.toggle('open'));
  const away = (e) => (root.isConnected ? !root.contains(e.target) && root.classList.remove('open') : document.removeEventListener('pointerdown', away));
  document.addEventListener('pointerdown', away);
  paint();
  return root;
}

// ---------- модал действия ----------
function actionModal(act, targets, done) {
  const back = h('div.tkd-back');
  const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
  const picker = act.emp ? combo({ items: empItems(), placeholder: 'Сотрудник: ФИО или ID', icon: 'user' }) : null;
  const canDict = D.can('dict');
  const note = h('textarea.input.wo-ta', { rows: 3, placeholder: canDict ? 'Комментарий (необязательно)' : 'Создание и изменение комментариев недоступно вашей роли' });
  note.disabled = !canDict;
  const ok = h('button.btn.btn-primary', {
    type: 'button',
    on: {
      click: () => {
        if (act.emp) {
          const p = picker.picked;
          if (!p) return toast('Выберите сотрудника из списка', 'alarm');
          if (p.cc !== D.contour() && !D.can('cp_wo_all')) return close(), countryBlock(D.isMasked(p.id, p.cc) ? 'другой страны' : p.name, 'emp');
        }
        close();
        done(act, note.value.trim());
      },
    },
  }, icon('check', 15), 'Подтвердить');
  const ids = targets.slice(0, 4).map((x) => x.shk || x.id);
  back.append(
    h('div.tkd.wo-modal', { role: 'dialog' },
      h('h3', icon(act.ic, 18), act.label),
      h('p.wo-mp', `Выбрано позиций: ${targets.length}`, ids.length ? h('span.wo-mids', ids.map((i) => chip(i))) : null),
      picker ? field('Сотрудник', picker) : null,
      field('Комментарий', note),
      h('div.demo-note', icon('info', 14), 'Демо-режим: действие только отмечает строки в таблице и никуда не отправляется.'),
      h('div.tkd-f', h('button.btn', { type: 'button', on: { click: close } }, 'Отмена'), ok)),
  );
  back.addEventListener('pointerdown', (e) => e.target === back && close());
  document.body.append(back);
}

// ---------- вид ----------
export function render(outlet, params, query, ctx) {
  ctx.title('Списания и поиск');
  const S = { type: TYPES.some((x) => x.id === query?.get?.('mode') && (!x.need || D.can(x.need))) ? query.get('mode') : 'shk', sel: new Set(), marks: new Map(), comments: new Map(), rows: [], mode: null };
  let idleTimer;
  const r0 = role();
  const tables = [];

  // hero + статистика
  const statEls = {};
  const mkStat = (id, tone, ic, label) => {
    const b = h('b', '0');
    statEls[id] = b;
    return h('div.tk-stat.t-' + tone, { style: { '--i': Object.keys(statEls).length } }, h('span.ic', icon(ic, 18)), h('span', h('small', label), b));
  };
  const statsEl = h('div.tk-stats', mkStat('found', 'route', 'search', 'Найдено'), mkStat('sum', 'alarm', 'cart', 'Сумма списаний'), mkStat('sel', 'beacon', 'check', 'Выбрано'), mkStat('done', 'arrive', 'refresh', 'Обработано'));
  const setStat = (id, v, f) => countUp(statEls[id], v, { dur: 600, format: f || ((n) => String(Math.round(n))) });
  const hero = h('section.tk-hero',
    h('div.tk-hero-l', h('span.eyebrow', icon('layers', 14), 'Информация по ШК'), h('h1', 'Списания ', h('span.grad', 'и поиск')),
      h('p', 'Шесть типов фильтров: ШК, стикер, сотрудник, офис, тара и файл. История товара, списания и массовые операции в одном окне.')),
    h('div.tk-hero-r', h('span.role-pill', { style: { '--c': D.ROLES[r0].color } }, icon('shield', 14), D.ROLES[r0].label)));

  // панель фильтрации
  const fieldsEl = h('div.wo-fields');
  const errEl = h('div.wo-err', { role: 'alert' });
  const resultEl = h('div.wo-res');
  const go = h('button.btn.btn-primary.wo-go', { type: 'button', title: 'Обновить', on: { click: () => run() } }, icon('refresh', 16), 'Обновить');
  const HINTS = { shk: 'Введите ШК и нажмите «Обновить»', sticker: 'Введите стикер и нажмите «Обновить»', emp: 'Выберите сотрудника и период', office: 'Выберите склад и период (не более 1 дня)', tare: 'Введите номер тары и период', file: 'Загрузите файл со списком ШК' };
  const menu = typeMenu(S, () => {
    buildFields();
    tables.length = 0;
    S.sel.clear();
    S.marks.clear();
    S.rows = [];
    S.mode = null;
    resultEl.replaceChildren(emptyState(HINTS[S.type], { icon: 'search' }));
    ['found', 'sum', 'sel', 'done'].forEach((k) => setStat(k, 0, k === 'sum' ? money : null));
    updBar();
  });
  const panel = h('section.card.spot.wo-panel', h('div.wo-row', menu, fieldsEl, go), errEl);

  let F = {};
  function buildFields() {
    F = {};
    errEl.textContent = '';
    const t = S.type;
    const kindSel = () => h('select.select', KINDS_WO.map((k) => h('option', k)));
    if (t === 'shk' || t === 'sticker') {
      F.q = h('input.input.mono', { placeholder: t === 'shk' ? 'Например 56790516772' : 'Стикер ВБ', inputmode: 'numeric', value: t === 'shk' ? '56790516772' : '' });
      F.q.addEventListener('keydown', (e) => e.key === 'Enter' && run());
      fill(fieldsEl, field(req(t === 'shk' ? 'Введите ШК' : 'Введите стикер'), h('div.wo-in', icon('search', 15), F.q), 'grow'));
    } else if (t === 'emp') {
      F.kind = kindSel();
      F.emp = combo({ items: empItems(), placeholder: 'ФИО или ID сотрудника', icon: 'user' });
      F.per = period(7 * DAY);
      fill(fieldsEl, field('Вид списания', F.kind), field(req('Сотрудник'), F.emp, 'grow'), field(req('Период (до 2 недель)'), F.per.el, 'per'));
    } else if (t === 'office') {
      F.kind = kindSel();
      F.off = combo({ items: D.OFFICES.map((o) => ({ id: o.id, label: o.name, sub: 'ID ' + o.id, cc: o.cc, o })), placeholder: 'Склад: название или ID', icon: 'warehouse' });
      F.per = period(DAY - 60e3);
      fill(fieldsEl, field('Вид списания', F.kind), field(req('Склад'), F.off, 'grow'), field(req('Период (1 день)'), F.per.el, 'per'));
    } else if (t === 'tare') {
      F.tt = h('select.select', TARE_TYPES.map((x) => h('option', { value: x.id }, x.label)));
      F.q = h('input.input.mono', { placeholder: 'Номер тары', inputmode: 'numeric', value: '5430894738' });
      F.q.addEventListener('keydown', (e) => e.key === 'Enter' && run());
      F.per = period(7 * DAY);
      fill(fieldsEl, field('Тип тары', F.tt), field(req('Введите тару'), F.q, 'grow'), field(req('Период (до 2 недель)'), F.per.el, 'per'));
    } else {
      F.fi = h('input', { type: 'file', accept: '.xlsx,.xls,.csv,.txt', hidden: true, on: { change: () => F.fi.files[0] && readFile(F.fi.files[0]) } });
      fill(fieldsEl, h('div.wo-file', h('button.btn.wo-up', { type: 'button', on: { click: () => F.fi.click() } }, icon('plus', 16), 'Загрузить список товаров'), h('button.btn.btn-ghost', { type: 'button', on: { click: () => loadFile(null) } }, 'Демо-список'), h('span.wo-hint', 'Excel, CSV, TXT: один ШК в строке'), F.fi));
    }
    go.style.display = t === 'file' ? 'none' : '';
  }

  // панель действий
  const bar = h('div.wo-bar');
  const barInfo = h('span.wo-bi');
  const barBtns = ACTIONS.map((a) => h('button.btn.btn-sm.wo-act.a-' + a.id, { type: 'button', on: { click: () => (canAct(a) ? start(a) : denyModal()) } }, icon(canAct(a) ? a.ic : 'lock', 14), a.label));
  bar.append(barInfo, h('div.wo-ab', barBtns));
  const targets = () => (S.mode === 'shk' ? [{ id: S.shk, shk: S.shk }] : S.rows.filter((x) => S.sel.has(x.id)));
  function updBar() {
    const n = targets().length;
    bar.classList.toggle('show', !!S.mode);
    barInfo.replaceChildren(icon('check', 14), S.mode === 'shk' ? 'Действия с товаром' : `Выбрано: ${n}`);
    ACTIONS.forEach((a, i) => {
      const lock = !canAct(a);
      barBtns[i].classList.toggle('lock', lock);
      barBtns[i].disabled = !lock && n === 0;
    });
    if (S.mode && S.mode !== 'shk') countUp(statEls.sel, n, { dur: 300 });
  }
  function start(a) {
    const t = targets();
    if (!t.length) return toast('Отметьте строки в таблице', 'alarm');
    if (t.length > 1 && !D.can('file')) return infoModal('Массовая операция недоступна', 'Операции сразу с несколькими ШК (по таре, файлу или сотруднику) доступны старшему специалисту и выше. Выберите одну позицию.');
    if (t.some((x) => x.inOrder) && !D.can('file')) return infoModal('Списание ШК в заказе недоступно', 'Товары, находящиеся в заказе, списывает старший специалист или куратор. Снимите отметку со строк «в заказе».');
    actionModal(a, t, (act) => {
      const stamp = Date.now();
      t.forEach((x) => S.marks.set(x.id, { mark: act.mark, ms: stamp }));
      toast(`${act.label}: ${t.length} поз.`, 'ok');
      if (S.mode !== 'shk') S.sel.clear();
      repaintTables();
      updBar();
      setStat('done', S.marks.size);
    });
  }
  const repaintTables = () => tables.forEach((t) => t.setRows(t.rows));
  const markChip = (id) => {
    const m = S.marks.get(id);
    return m ? h('span.wo-mk.m-' + m.mark, MARK_LABEL[m.mark], m.mark === 'an' ? h('small', ' ' + fmtD(m.ms)) : null) : h('span.muted', '·');
  };
  const rowCls = (x) => {
    const m = S.marks.get(x.id)?.mark;
    return m === 're' ? 'wo-re' : m === 'an' ? 'wo-an' : S.sel.has(x.id) ? 'wo-sel' : '';
  };
  const chk = (x) => h('input.wo-chk', { type: 'checkbox', checked: S.sel.has(x.id), on: { change: (e) => { e.target.checked ? S.sel.add(x.id) : S.sel.delete(x.id); e.target.closest('tr')?.classList.toggle('wo-sel', e.target.checked); updBar(); } } });
  const headChk = () => h('input.wo-chk', { type: 'checkbox', title: 'Выбрать все', on: { change: (e) => { S.rows.forEach((x) => (e.target.checked ? S.sel.add(x.id) : S.sel.delete(x.id))); repaintTables(); updBar(); } } });
  const checkCol = () => ({ key: 'chk', label: headChk(), width: '36px', render: chk });
  const markCol = { key: 'mk', label: 'Операция', render: (x) => markChip(x.id) };
  const tbl = (o) => {
    const t = table({ rowClass: rowCls, ...o });
    t.classList.add('wo-tbl');
    tables.push(t);
    return t;
  };
  const commentCell = (x) => h('span.wo-cm', h('span.wo-cmt', S.comments.get(x.id) ?? x.comment), h('button.wo-ced', { type: 'button', title: D.can('dict') ? 'Изменить комментарий' : 'Недоступно вашей роли', on: { click: () => editComment(x) } }, icon(D.can('dict') ? 'msg' : 'lock', 13)));
  function editComment(x) {
    if (!D.can('dict')) return denyModal();
    const back = h('div.tkd-back');
    const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
    const ta = h('textarea.input.wo-ta', { rows: 3 });
    ta.value = S.comments.get(x.id) ?? x.comment;
    back.append(h('div.tkd.wo-modal', { role: 'dialog' }, h('h3', icon('msg', 18), 'Комментарий к списанию'), h('p.wo-mp', 'ШК ', h('b.code', x.shk)), field('Комментарий', ta), h('div.demo-note', icon('info', 14), 'Демо-режим: изменение хранится только в этой таблице.'), h('div.tkd-f', h('button.btn', { type: 'button', on: { click: close } }, 'Отмена'), h('button.btn.btn-primary', { type: 'button', on: { click: () => (S.comments.set(x.id, ta.value.trim()), close(), repaintTables(), toast('Комментарий сохранён', 'ok')) } }, icon('check', 15), 'Сохранить'))));
    back.addEventListener('pointerdown', (e) => e.target === back && close());
    document.body.append(back);
    setTimeout(() => ta.focus(), 30);
  }
  const fioCell = (x) => (D.canSeePerson(x.ecc) ? h('span.wo-fio', x.fio) : h('span.wo-fio.bl', { title: 'Полный ID доступен только руководителю', 'aria-label': 'Скрыто', on: { copy: (e) => e.preventDefault(), contextmenu: (e) => e.preventDefault() } }, D.decoyName(String(x.emp))));
  const chainOf = (x) => D.woEvents(x.shk || x.id, x.ecc);
  const chainCell = (x) => {
    const ev = chainOf(x);
    const k = { wo: 'Списан', rewo: 'Пересписан', annul: 'Аннулирован', income: 'Оприходован' };
    return h('button.wo-chaincell', { type: 'button', title: 'Показать всю цепочку', on: { click: (e) => (e.stopPropagation(), chainModal(x, ev)) } }, ev.map((e, i) => [i ? h('i.wo-ar', '›') : null, h('span.wo-ck.k-' + e.kind, k[e.kind])]));
  };
  function chainModal(x, ev) {
    const back = h('div.tkd-back');
    const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
    back.append(h('div.tkd.wo-modal.wo-chainm', { role: 'dialog' }, h('h3', icon('refresh', 18), 'Цепочка списания'), h('p.wo-mp', 'ШК ', h('b.code', x.shk)), h('div.wo-chainc', woChain(ev, { cc: x.ecc })), h('div.tkd-f', h('button.btn.btn-primary', { type: 'button', on: { click: close } }, 'Понятно'))));
    back.addEventListener('pointerdown', (e) => e.target === back && close());
    document.body.append(back);
  }
  const dtc = (x) => h('span.wo-dt', fmtD(x.ms), h('small', fmtDT(x.ms).slice(11)));
  const shkc = (x) => h('span.wo-cp', shkLink(x.shk), copyBtn(x.shk));
  const empc = (x) => personBadge(x.emp, { name: x.fio, cc: x.ecc });
  const section = (title, ic, body, actions) => h('section.card.flush.wo-card', h('header.card-h', h('h3', icon(ic, 16), h('span', title)), actions ? h('div.acts', actions) : null), h('div.card-b', body));

  // --- 2.1 / 2.2
  function showHistory(shk, stickerNote) {
    S.mode = 'shk';
    S.shk = shk;
    S.rows = [];
    const pr = genProduct(shk);
    const rows = genHistory(shk);
    const img = h('button.wo-img', { type: 'button', title: 'Увеличить', style: { '--h': pr.hue }, on: { click: () => zoomImg(pr) } }, icon('image', 34), h('span.wo-zoom', icon('zoom', 14)));
    const art = h('span.wo-cp', h('a.code.wo-art', { href: '#', title: 'Отчёт «Списание / оприходование»', on: { click: (e) => (e.preventDefault(), infoModal('Артикул ' + pr.nm, 'Откроется отчёт «Списание / оприходование» и отчёт «Неопознанный товар на инвенте / раскладке» по артикулу. В демо-режиме отчёты не подключены.', 'info')) } }, pr.nm), copyBtn(pr.nm));
    const head = h('section.card.spot.wo-prod',
      img,
      h('div.wo-pm',
        h('h2', pr.name),
        h('div.wo-pgrid',
          h('div', h('small', 'Артикул'), art),
          h('div', h('small', 'ШК'), h('span.wo-cp', h('b.code', shk), copyBtn(shk))),
          h('div', h('small', 'Продавец'), h('span.wo-cp', h('b', pr.seller), copyBtn(pr.sellerId, 'Копировать ID продавца')), h('em', 'ID ' + pr.sellerId)),
          h('div', h('small', 'Валюта'), h('b', cur()))),
        h('div.wo-prices', [['Средняя цена', pr.avg], ['Цена заказа', pr.order], ['Цена на сайте', pr.site]].map(([l, v]) => h('div.wo-price', h('small', l), h('b', mcc(v, D.contour())))))),
      h('div.wo-pa',
        h('a.btn.btn-primary', { href: `#/shk/${shk}` }, icon('route', 15), 'Открыть полную историю'),
        h('a.btn', { href: `https://www.wildberries.ru/catalog/${pr.nm}/detail.aspx`, target: '_blank', rel: 'noopener' }, icon('external', 15), 'Перейти в магазин')));
    const t = tbl({
      cols: [
        { key: 'ms', label: 'Дата, время', render: dtc },
        { key: 'st', label: 'Статус', filter: true, render: (x) => statusPill(x.code, '') },
        { key: 'desc', label: 'Описание', prio: 2 },
        { key: 'mx', label: 'Код МХ', cls: 'mono', filter: true, prio: 2 },
        { key: 'off', label: 'Офис и блок с ID', filter: true, prio: 3, render: (x) => h('span.wo-cp', flag(x.cc), ' ', x.office) },
        { key: 'tt', label: 'Тип тары / контрагента', filter: true, prio: 3, render: (x) => (x.tt ? chip(x.tt, { tone: x.tt === 'FPV' ? 'warn' : '' }) : h('span.muted', '·')) },
        { key: 'tn', label: 'Номер тары / контрагента', prio: 2, render: (x) => (!x.tn ? h('span.muted', '·') : x.tt === 'FPV' ? h('span.code', x.tn) : tareBadge(x.tn, { at: x.ms })) },
        { key: 'emp', label: 'ID ответственного', filter: true, render: (x) => personBadge(x.emp, { cc: x.ecc, at: x.ms }) },
        { key: 'fio', label: 'ФИО', prio: 3, render: (x) => fioCell(x) },
      ],
      rows,
      max: '520px',
    });
    const ev = D.woEvents(shk, D.contour());
    fill(resultEl, ...(stickerNote ? [h('div.demo-note', icon('info', 14), stickerNote)] : []), head, section('Цепочка списаний', 'refresh', h('div.wo-chainc', woChain(ev, { cc: D.contour() })), [h('span.wo-cnt', ev.length + ' записи')]), section('История товара', 'history', t, [h('span.wo-cnt', rows.length + ' событий')]));
    setStat('found', rows.length);
    setStat('sum', D.can('sum') ? pr.order : 0, money);
    updBar();
  }
  function zoomImg(pr) {
    const back = h('div.tkd-back');
    const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
    back.append(h('div.wo-zimg', { style: { '--h': pr.hue } }, icon('image', 96), h('span', pr.name)));
    back.addEventListener('pointerdown', close);
    document.body.append(back);
  }

  const sumByCc = (rows) => {
    const m = new Map();
    rows.forEach((x) => x.kind !== 'Оприходование' && m.set(x.ecc, (m.get(x.ecc) || 0) + x.cost));
    return [...m].map(([cc, v]) => mcc(v, cc));
  };
  // --- 2.3 / 2.4
  function showOps(kind) {
    S.mode = 'ops';
    const cols = [checkCol(), { key: 'ms', label: 'Дата', prio: 3, render: dtc }, { key: 'shk', label: 'ШК', render: shkc }, { key: 'name', label: 'Наименование', prio: 2 }];
    if (kind === 'office') cols.push({ key: 'emp', label: 'Ответственный', filter: true, render: empc });
    cols.push({ key: 'cost', label: 'Стоимость', num: true, render: (x) => mcc(x.cost, x.ecc) }, { key: 'kind', label: 'Вид списания', filter: true, render: (x) => h('span.wo-kc', chip(x.kind, { tone: x.kind === 'Оприходование' ? 'ok' : '' }), x.inOrder ? h('em.wo-inord', { title: 'Товар находится в заказе' }, 'в заказе') : null) }, { key: 'chain', label: 'Цепочка списания', prio: 3, render: chainCell }, { key: 'comment', label: 'Комментарий', prio: 2, render: commentCell }, markCol);
    const t = tbl({ cols, rows: S.rows, empty: 'Операций за период нет', max: '520px' });
    const sum = S.rows.reduce((a, x) => a + (x.kind === 'Оприходование' ? 0 : x.cost), 0);
    const foot = D.can('sum')
      ? h('div.wo-sum', icon('cart', 16), h('span', 'Общая сумма списаний'), h('div.wo-sums', ...sumByCc(S.rows)))
      : h('div.wo-sum.lock', icon('lock', 16), h('span', 'Общая сумма списаний недоступна для вашей роли'));
    fill(resultEl, section(kind === 'emp' ? 'Операции сотрудника' : 'Списания и оприходования склада', kind === 'emp' ? 'user' : 'warehouse', [t, foot], [h('span.wo-cnt', S.rows.length + ' операций')]));
    setStat('found', S.rows.length);
    setStat('sum', D.can('sum') ? sum : 0, money);
    updBar();
  }

  // --- 2.5
  function showTare(tare, type, from, to) {
    S.mode = 'tare';
    const g = genTare(tare, type, from, to);
    S.rows = g.det;
    const sum = tbl({
      cols: [
        { key: 'life', label: 'Дата жизненного цикла', render: (x) => fmtDT(x.life, false) },
        { key: 'load', label: 'Дата загрузки', render: (x) => fmtDT(x.load, false) },
        { key: 'decl', label: 'Дата декларации', render: (x) => fmtDT(x.decl, false) },
        { key: 'n', label: 'Кол-во ШК', num: true },
        { key: 'emp', label: 'Ответственный', render: empc },
        { key: 'block', label: 'Блок' },
        { key: 'mx', label: 'МХ' },
        { key: 'cycle', label: 'Тип цикла' },
        { key: 'grid', label: 'Тип назначения сетки' },
        { key: 'clean', label: 'Прошла очистку', render: (x) => chip(x.clean ? 'Да' : 'Нет', { tone: x.clean ? 'ok' : 'warn' }) },
        { key: 'dept', label: 'Отдел декларации' },
      ],
      rows: g.sum, max: '300px',
    });
    const det = tbl({ cols: [checkCol(), { key: 'ms', label: 'Дата', render: dtc }, { key: 'shk', label: 'ШК', render: shkc }, { key: 'name', label: 'Наименование' }, { key: 'cost', label: 'Стоимость', num: true, render: (x) => mcc(x.cost, x.ecc) }, markCol], rows: g.det, max: '420px' });
    fill(resultEl,
      section(`Тара ${tare} (${type})`, 'tare', sum, [h('span.wo-cnt', g.sum.length + ' циклов')]),
      section('ШК в таре', 'package', det, [h('span.wo-cnt', g.det.length + ' ШК')]));
    setStat('found', g.det.length);
    setStat('sum', D.can('sum') ? g.det.reduce((a, x) => a + x.cost, 0) : 0, money);
    updBar();
  }

  // --- 2.6
  function readFile(f) {
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if (ext === 'xlsx' || ext === 'xls') return loadFile(null, `Файл «${f.name}»: Excel в демо-режиме не разбирается, показан условный список.`);
    const fr = new FileReader();
    fr.onload = () => loadFile([...new Set(String(fr.result).match(/\b\d{8,13}\b/g) || [])], `Файл «${f.name}»`);
    fr.readAsText(f);
  }
  function loadFile(list, note) {
    if (!D.can('file')) return denyModal();
    if (list && !list.length) return toast('В файле нет ШК (8-13 цифр)', 'alarm');
    if (!list) list = Array.from({ length: 14 }, (_, i) => String(40000000000 + (hash('seed' + i) % 19999999999)));
    list = list.slice(0, 300);
    tables.length = 0;
    S.mode = 'file';
    S.rows = genFile(list);
    S.sel = new Set(S.rows.filter((x) => !x.skip).map((x) => x.id));
    const skipped = S.rows.filter((x) => x.skip).length;
    const t = tbl({
      cols: [
        checkCol(),
        { key: 'shk', label: 'ШК', render: shkc },
        { key: 'contr', label: 'ID / код контрагента', cls: 'mono' },
        { key: 'courier', label: 'ID курьера', cls: 'mono' },
        { key: 'uid', label: 'UID доставки', cls: 'mono' },
        { key: 'ms', label: 'Дата последнего движения', render: (x) => fmtDT(x.ms, false) },
        { key: 'st', label: 'Последний статус', render: (x) => statusPill(x.code, x.desc) },
        { key: 'reason', label: 'Причина списания' },
        { key: 'details', label: 'Списание (детали)' },
        { key: 'chk2', label: 'Проверка', render: (x) => chip(x.skip ? 'Пропущен' : 'Можно списать', { tone: x.skip ? 'warn' : 'ok' }) },
        markCol,
      ],
      rows: S.rows, max: '480px',
    });
    const cnt = h('div.wo-cnts',
      h('div.wo-c.ok', icon('check', 18), h('span', h('small', 'Кол-во товаров для списания'), h('b', '0'))),
      h('div.wo-c.warn', icon('alert', 18), h('span', h('small', 'Кол-во пропущенных товаров'), h('b', '0'))));
    fill(resultEl, ...(note ? [h('div.demo-note', icon('info', 14), note)] : []), cnt, section('Загруженные позиции', 'table', t, [h('span.wo-cnt', S.rows.length + ' строк')]));
    countUp(cnt.querySelector('.ok b'), S.rows.length - skipped, { dur: 700 });
    countUp(cnt.querySelector('.warn b'), skipped, { dur: 700 });
    setStat('found', S.rows.length);
    setStat('sum', 0, money);
    updBar();
  }

  // ---------- запуск ----------
  function fail(msg) {
    errEl.textContent = msg;
    errEl.classList.remove('shake');
    void errEl.offsetWidth;
    errEl.classList.add('shake');
  }
  function run() {
    errEl.textContent = '';
    const t = S.type;
    S.sel = new Set();
    let job;
    if (t === 'shk' || t === 'sticker') {
      const v = F.q.value.trim();
      if (!v) return fail(t === 'shk' ? 'Введите ШК: поле обязательное' : 'Введите стикер: поле обязательное');
      if (!/^\d+$/.test(v)) return fail('Допустимы только цифры');
      const shk = t === 'sticker' ? String(40000000000 + (hash('st' + v) % 19999999999)) : v;
      job = () => showHistory(shk, t === 'sticker' ? `Стикер ${v} найден: ШК ${shk}` : null);
    } else if (t === 'emp') {
      if (!F.emp.picked) return fail('Выберите сотрудника из списка');
      const p = checkPeriod(F.per, 14);
      if (p.err) return fail(p.err);
      const e = F.emp.picked;
      job = () => ((S.rows = genOps('e' + e.id + p.a, 14, { kind: F.kind.value, emp: { id: e.id, name: e.label, cc: e.cc }, from: p.a, to: p.b })), showOps('emp'));
    } else if (t === 'office') {
      if (!F.off.picked) return fail('Выберите склад из списка');
      const p = checkPeriod(F.per, 1);
      if (p.err) return fail(p.err);
      const o = F.off.picked.o;
      job = () => ((S.rows = genOps('of' + o.id + p.a, 16, { kind: F.kind.value, from: p.a, to: p.b })), showOps('office'));
    } else {
      const v = F.q.value.trim();
      if (!v) return fail('Введите тару: поле обязательное');
      if (!/^\d+$/.test(v)) return fail('Допустимы только цифры');
      const p = checkPeriod(F.per, 14);
      if (p.err) return fail(p.err);
      job = () => showTare(v, F.tt.value, p.a, p.b);
    }
    go.classList.add('is-busy');
    resultEl.classList.add('busy');
    tables.length = 0;
    setTimeout(() => (go.classList.remove('is-busy'), resultEl.classList.remove('busy'), job()), motionOn() ? 380 : 0);
  }

  buildFields();
  outlet.append(h('div.wo', hero, statsEl, panel, bar, resultEl, h('div.demo-note', icon('info', 14), 'Демо-режим: данные условные, для визуализации. Кнопки действий только отмечают строки и ничего не отправляют в WMS или wbjob.')));
  resultEl.append(emptyState('Введите ШК и нажмите «Обновить»', { icon: 'search' }));
  idleTimer = setTimeout(() => {
    if (S.mode) return;
    if (S.type === 'emp') F.emp.picked = empItems()[0];
    else if (S.type === 'office') F.off.picked = { o: D.OFFICES.find((o) => o.cc === D.contour()) || D.OFFICES[0] };
    if (S.type === 'file') loadFile(null, 'Демо-список ШК');
    else run();
  }, 60);
  updBar();
  return () => clearTimeout(idleTimer);
}
