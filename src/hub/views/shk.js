// «Информация по ШК» (ТЗ, раздел 1): карточка товара (шапка) + шесть табов:
// История по ШК | Маршрут товара | Статусы товара на ПВЗ | Информация об отметках брака | История RID | Посылка AliExpress.
// В «Истории по ШК» сначала таблица (без горизонтальной прокрутки: приоритеты колонок + «Столбцы»), ниже сжатый маршрут и «Пики сотрудника».
// Ссылки на тару / сотрудника / ШК / ПЛ / RID — обычные якоря #/..., новую вкладку браузера открывает глобальный обработчик (core.installLinks).
// Данные без API (ПВЗ, брак, AliExpress) — детерминированное демо (hub/demo.js rng), помечено «демо-данные».
import {
  cached, card, chip, copy, copyBtn, emptyState, errorState, fill, flag, fmt, h, hoverLens, icon, personLink, segmented, send, skeleton, stat, statusPill, tareLink, toast, uncache,
} from '../core.js';
import { countUp } from '../fx.js';
import { ccOfCurrency, countryOf, hash32, isIncomeRow, journeyOf, picksAround, retapeChain, retapeEvents, rowTone } from '../../lib/hubcore.js';
import * as D from '../demo.js';
import { closePop, denyModal, money, personBadge, popover, tabHref, tareBadge, woChain } from '../people.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const enc = encodeURIComponent;
const BI_FALLBACK = 'https://bi.wb.ru/env/all/dashboards/6364?sheetId=543';
const wbSite = (nm) => `https://www.wildberries.ru/catalog/${enc(nm)}/detail.aspx`;
const camUrl = (cam, ms) => `https://lbb.wb.ru/v2/cameras/player/${cam}?date=${ms}`;
const RUB_RATE = { kz: 0.19, by: 27.5, ru: 1, kg: 1.05, am: 0.24, uz: 0.0068 };
const rubPrice = (amount, cc) => {
  const v = Number(amount) * (RUB_RATE[String(cc || '').toLowerCase()] || 1);
  return h('span.rub-price', ` | ≈ ${Math.round(v).toLocaleString('ru-RU')} ₽`);
};

function openExternal(url) {
  try {
    chrome.tabs.create({ url });
  } catch (e) {
    window.open(url, '_blank', 'noopener');
  }
}

// ---------- Маленькие помощники ----------
const uniq = (a) => [...new Set(a.filter(Boolean))];
const blockName = (b) => String(b || '').replace(/\s*ID:\s*\d+\s*$/i, '').trim();
const blockId = (b) => (String(b || '').match(/ID:\s*(\d+)/i) || [])[1] || '';
const noBlock = (b) => !String(b || '').trim() || /ID:\s*0\s*$/i.test(String(b));
const p2 = (n) => String(n).padStart(2, '0');
const shortDt = (dt) => {
  const d = fmt.dt(dt);
  return d.time ? `${d.date.slice(0, 5)} ${d.time.slice(0, 5)}` : '';
};
const fullTime = (dt) => {
  const d = fmt.dt(dt);
  return d.time ? `${d.date} ${d.time}` : String(dt || '');
};
const hhmmss = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};
const winOf = (a, b) => {
  const x = new Date(a);
  const y = new Date(b);
  const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const hms = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  return { pbDate: ymd(x), pbTime: hms(x), peDate: ymd(y), peTime: hms(y) };
};
const dSec = (ms) => (ms < 0 ? '−' : '+') + fmt.dur(ms);
const num = (v) => (v == null ? '·' : new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 }).format(v).replace(/\s/g, ' '));
const blockFlag = (b) => flag(countryOf(b));
const isShared = (fio) => /wbwh/i.test(String(fio || ''));
const dtStr = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}:000`;
};
const dot = () => h('span.muted', '·');

/** Дата / время — две строки (клик копирует каждую часть) */
function dt2(s) {
  const d = fmt.dt(s);
  if (!d.time) return h('span', s || '');
  return h('div.dt2', h('b', { 'data-copy': d.date }, d.date), h('span.t', { 'data-copy': d.time }, d.time + (d.ms ? ':' + d.ms : '')));
}

// ---------- Сгенерированные картинки (без сети: файл должен работать офлайн) ----------
function productArt(seed, name = '', i = 0, big = false) {
  const hu = (hash32(seed) + i * 41) % 360;
  const ini = String(name || '').trim().slice(0, 1).toUpperCase();
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hu} 75% 66%)"/><stop offset="1" stop-color="hsl(${(hu + 48) % 360} 70% 38%)"/></linearGradient>` +
    `<radialGradient id="r" cx=".3" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="300" height="400" fill="url(#g)"/><rect width="300" height="400" fill="url(#r)"/>` +
    `<g transform="translate(150 190)"><path d="M-84-52 0-98 84-52V50L0 98-84 50z" fill="#fff" fill-opacity=".92"/><path d="M-84-52 0-6 84-52M0-6V98" fill="none" stroke="hsl(${hu} 60% 40%)" stroke-opacity=".35" stroke-width="3"/>` +
    `<path d="M-30-77 30-42v26l-30-17z" fill="hsl(${(hu + 180) % 360} 70% 55%)" fill-opacity=".85"/></g>` +
    `<text x="150" y="${big ? 330 : 342}" text-anchor="middle" font-family="Segoe UI,Arial" font-size="64" font-weight="700" fill="#fff" fill-opacity=".9">${ini}</text></svg>`;
  return 'data:image/svg+xml;utf8,' + enc(svg);
}
function mediaArt(i) {
  const hu = [28, 12, 200, 340][i % 4];
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 180"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e7ecf4"/><stop offset="1" stop-color="#c3ccdc"/></linearGradient></defs>` +
    `<rect width="240" height="180" fill="url(#b)"/><path d="M40 70 120 38l80 32v64l-80 32-80-32z" fill="hsl(${hu} 55% 62%)"/><path d="M40 70l80 32 80-32M120 102v64" fill="none" stroke="rgba(0,0,0,.18)" stroke-width="3"/>` +
    `<path d="M92 118l16-10 10 16 14-12 12 22" fill="none" stroke="#e5484d" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M150 84l24 10" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/></svg>`;
  return 'data:image/svg+xml;utf8,' + enc(svg);
}

/** Увеличенное изображение (клик по превью); листание ‹ › если картинок несколько */
function lightbox(list, i = 0) {
  const back = h('div.shk-lb');
  const img = h('img', { alt: '' });
  const cap = h('div.lb-cap');
  const show = (k) => {
    i = (k + list.length) % list.length;
    img.src = list[i].src;
    cap.textContent = list[i].cap || '';
  };
  const close = () => {
    back.classList.add('out');
    removeEventListener('keydown', onKey, true);
    setTimeout(() => back.remove(), 160);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') (e.stopPropagation(), close());
    else if (e.key === 'ArrowRight') show(i + 1);
    else if (e.key === 'ArrowLeft') show(i - 1);
  };
  back.append(
    h('button.lb-x', { type: 'button', 'aria-label': 'Закрыть', on: { click: close } }, icon('x', 20)),
    list.length > 1 ? h('button.lb-n.lb-p', { type: 'button', on: { click: (e) => (e.stopPropagation(), show(i - 1)) } }, icon('chevron', 22)) : null,
    h('div.lb-in', img, cap),
    list.length > 1 ? h('button.lb-n', { type: 'button', on: { click: (e) => (e.stopPropagation(), show(i + 1)) } }, icon('chevron', 22)) : null,
  );
  back.addEventListener('pointerdown', (e) => (e.target === back ? close() : null));
  addEventListener('keydown', onKey, true);
  document.body.append(back);
  show(i);
}

// ---------- Кодировка статуса / справочники ----------
const CONTRAGENT = { EMP: 'Сотрудник', EMF: 'Сотрудник фирмы', OFW: 'ПВЗ', PPV: 'Партнёр ПВЗ', FPV: 'Франшиза ПВЗ', SUP: 'Поставщик', SEL: 'Продавец', AWH: 'Блок', DRV: 'Перевозчик', WBD: 'WB Drive', WBG: 'WB Go', WBB: 'WB Box', PSC: 'Партнёр СЦ', PER: 'Физлицо', CRR: 'Курьер' };
const CARRIERS = ['ООО «ТрансЛогистик»', 'ИП Касымов А.Б.', 'ООО «Магистраль-Т»', 'ТОО «КазАвтоЛайн»'];
const statusNo = (code) => (code ? 10 + (hash32(code) % 90) : '');

// ---------- Таблица: приоритеты колонок вместо горизонтальной прокрутки ----------
/** my prio (1..9) -> core prio: none = never hidden, 2 = hidden second, 3 = hidden first (core enhanceTable fits the table) */
const corePrio = (p) => (!p || p <= 1 ? null : p === 2 ? '2' : '3');
/**
 * mkTable({key, cols:[{id,label,prio,min,nw,filter,num,render(row)}], rowEl(row, i)?, rowClass?, max, empty})
 * Приоритеты и фильтры отдаются ядру (core.enhanceTable): th[data-prio] прячутся при нехватке места (горизонтальной прокрутки нет),
 * th[data-filter] получают WMS-фильтр, «Столбцы» и «Очистить табличные фильтры» рисует ядро.
 */
function mkTable({ key, cols, rows = [], rowEl, rowClass, max = '72vh', empty = 'Нет данных' }) {
  const tbody = h('tbody');
  const table = h(
    'table.tbl.shk-t',
    { dataset: { key } },
    h(
      'thead',
      h(
        'tr',
        cols.map((c) =>
          h('th', { class: [c.num ? 'num' : '', c.nw ? 'nw' : ''].join(' ').trim(), dataset: { c: c.id, ...(corePrio(c.prio) ? { prio: corePrio(c.prio) } : {}), ...(c.filter ? { filter: '1' } : {}), ...(c.exportAlways ? { exportAlways: '1' } : {}) }, style: c.min ? { minWidth: c.min + 'px' } : null, title: c.title }, c.label),
        ),
      ),
    ),
    tbody,
  );
  const wrap = h('div.tbl-wrap.shk-tw', { style: { '--tbl-max': max } }, table);
  const api = { wrap, table, rows: [], cols: cols.length };
  api.setRows = (rs) => {
    api.rows = rs;
    tbody.replaceChildren();
    if (!rs.length) {
      tbody.append(h('tr', h('td.tbl-empty', { colspan: cols.length }, empty)));
      return;
    }
    const frag = document.createDocumentFragment();
    rs.forEach((row, i) => {
      const el =
        rowEl?.(row, i) ||
        h(
          'tr',
          { class: rowClass?.(row, i) || '' },
          cols.map((c) => h('td', { class: [c.num ? 'num' : '', c.nw ? 'nw' : ''].join(' ').trim() }, c.render ? c.render(row, i) : row[c.id] ?? '')),
        );
      frag.append(...(Array.isArray(el) ? el : [el]));
    });
    tbody.append(frag);
  };
  api.dispose = () => {};
  api.setRows(rows);
  return api;
}

// ---------- Маршрут: модель ----------
function railModel(j) {
  const out = [];
  for (const s of j.stops) {
    const income = s.rows.some((r) => isIncomeRow(r));
    const type = income ? 'inc' : s.kind === 'pvz' ? 'pvz' : s.kind === 'sys' ? (s.flags.wog ? 'wog' : 'sys') : 'wh';
    const label = type === 'inc' ? 'Оприходован' : type === 'pvz' ? s.name || `ПВЗ ${s.whId}` : type === 'wog' ? 'Списан' : type === 'sys' ? 'Система' : s.name || `ID ${s.whId}`;
    out.push({ type, stop: s, id: s.id, label, from: s.from, to: s.to, dt: s.rows[0]?.datetime });
  }
  const wogStop = j.stops.find((s) => s.flags.wog);
  if (j.writeOff && wogStop && wogStop.kind !== 'sys') {
    out.push({ type: 'wog', cap: true, stop: null, id: 'wog', label: 'Списан', from: j.writeOff.ms, to: j.writeOff.ms, dt: j.writeOff.datetime });
  }
  return out;
}

let gradN = 0;

// ---------- Основная функция ----------
export async function render(outlet, params, query, ctx) {
  const shk = String(params[0] || '').trim();
  if (!shk) {
    outlet.append(emptyState('ШК не указан', { icon: 'hash' }));
    return;
  }
  const biUrl = ctx.bi || BI_FALLBACK;
  const seed = Number(String(shk).replace(/\D/g, '').slice(-9)) || 1;

  const S = {
    state: 'loading', err: null, rows: [], header: null, name: '', journey: null,
    tab: 'hist', stop: null, q: '', historyMode: 'all', sort: localStorage.getItem('imag-hub:shk-sort') === 'desc' ? 'desc' : 'asc', limit: 400, tableRows: [], retape: [],
    card: { state: 'idle', r: null },
    near: { state: 'idle', r: null, vols: {}, around: null },
    cam: { key: '', hits: [] },
  };
  let dead = false;
  const alive = () => !dead && !ctx.signal?.aborted;
  const active = () => outlet.isConnected && !outlet.closest('[hidden]');
  const cleanups = [];
  const tables = [];
  const inlineDrill = h('section.hs-inline-detail', { hidden: true, 'aria-live': 'polite' });
  const showInlineDrill = (panel) => {
    inlineDrill.replaceChildren(panel);
    inlineDrill.hidden = false;
    requestAnimationFrame(() => inlineDrill.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  const closeInlineDrill = () => { inlineDrill.hidden = true; inlineDrill.replaceChildren(); };

  // ---------- Каркас ----------
  const root = h('div.shk-view');
  const hero = h('section.shk-hero');
  const errHost = h('div.shk-err', { hidden: true });
  const tabBar = h('div.shk-tabs', { role: 'tablist' });
  const tabPanels = h('div.shk-tabpanels');
  const histPanel = h('div.shk-tp.is-hist', { dataset: { tab: 'hist' } });
  const body = h('div.shk-body', tabBar, tabPanels);
  root.append(hero, errHost, body);
  outlet.append(root);

  // ---------- Данные карточки ----------
  const stickersOf = () => {
    const hd = S.header || {};
    const fromEv = S.retape.flatMap((e) => [e.old, e.nw]);
    const all = [...fromEv, ...S.rows.map((r) => r.sticker), hd.sticker, S.card.r?.sticker].map((x) => String(x || '').trim()).filter((x) => /^\d{6,}$/.test(x));
    return uniq(all).slice(0, 10);
  };
  const cardCur = () => S.card.r?.prices?.currency || '';
  const priceCc = () => ccOfCurrency(cardCur()) || countryOf(S.journey?.lastPick?.block) || D.contour() || 'kz';
  const writeOffPrice = () => {
    const r = S.card.r;
    const events = (r?.wo || []).filter((x) => x.kind === 'wo');
    const row = S.journey?.writeOff || [...S.rows].reverse().find((x) => x.ev === 'wog');
    const hasWriteOff = !!row || !!r?.lost?.codes?.length || events.length > 0;
    if (!hasWriteOff) return null;
    const qty = Math.max(1, Number(r?.lost?.qty || r?.lost?.codes?.length || events.length || 1));
    const eventTotal = events.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
    const amount = r?.lost?.price != null ? Number(r.lost.price) * qty
      : eventTotal || Number(row?.amount ?? row?.price ?? row?.sum) || (r?.prices?.order != null ? Number(r.prices.order) * qty : null);
    return amount == null ? { v: null, qty, est: true }
      : { v: amount, qty, est: r?.lost?.price == null && !eventTotal && row?.amount == null && row?.price == null && row?.sum == null };
  };

  // Demo-flow для пятничного превью: списание по ШК / файлу с понятной валидацией.
  function openWriteOffModal(initial = 'writeoff') {
    const back = h('div.shk-drawer-back');
    const box = h('aside.shk-drawer', { role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Операция с товаром' });
    const isWrittenOff = S.tableRows.some((x) => x.ev === 'wog');
    const st = { method: 'shk', type: '', comment: '', contractor: '', evidence: '', file: null, fileValid: false, fileMsg: '', mode: isWrittenOff ? 'responsible' : initial };
    const close = () => {
      document.removeEventListener('keydown', onKey);
      back.classList.add('out');
      setTimeout(() => back.remove(), 180);
    };
    const onKey = (e) => e.key === 'Escape' && close();
    const paint = () => {
      const valid = (st.mode === 'responsible' || st.mode === 'income' || !!st.type) && !!st.comment && !!st.contractor && (st.method !== 'file' || st.fileValid);
      const methods = [
        ['shk', 'По ШК', 'Один товар по текущему ШК'],
        ['file', 'По файлу', 'Массовое списание из файла'],
      ];
      const reasons = ['ЧП', 'Кража', 'Списание ревизии', 'Остатки', 'Разделение ответственности на нескольких сотрудников'];
      const contractors = ['Сотрудник (EMP)', 'ФПВЗ (FPV)', 'ППВЗ (PPV)', 'ПСЦ (PSC)', 'Офис ПВЗ (OFW)', 'Блок (AWH)', 'Продавец (SEL)', 'Перевозчик WB Drive (WBD)', 'Сотрудник фирменного ПВЗ (EMF)', 'Партнёр WB Курьер (CRR)', 'Самозанятые курьеры (DCC)'];
      const validation = !(valid && st.evidence.trim())
        ? h('div.shk-wo-validation', icon('alert', 15), h('b', 'Нельзя списать товар'), h('span', 'Выберите тип списания, готовый комментарий и контрагента.'))
        : h('div.shk-wo-validation.ok', icon('check', 15), h('b', 'Проверка пройдена'), h('span', 'Товар доступен для списания, обязательные данные заполнены.'));
      fill(
        box,
        h('div.shk-wo-head', h('div', h('span.eyebrow', icon('cross', 14), 'Операция с товаром'), h('h3', st.mode === 'income' ? 'Оприходовать' : st.mode === 'responsible' ? 'Сменить ответственного' : 'Списать товар'), h('p.muted', `ШК ${shk} · ${S.name || 'товар'}`)), h('button.btn.btn-icon.btn-ghost', { type: 'button', 'aria-label': 'Закрыть', on: { click: close } }, icon('x', 18))),
        h('div.shk-drawer-modes', h('button.btn' + (st.mode === 'writeoff' ? '.btn-primary' : ''), { type: 'button', disabled: isWrittenOff, on: { click: () => ((st.mode = 'writeoff'), paint()) } }, 'Списание'), h('button.btn' + (st.mode === 'responsible' ? '.btn-primary' : ''), { type: 'button', disabled: !isWrittenOff, on: { click: () => ((st.mode = 'responsible'), paint()) } }, 'Смена ответственного')),
        h('div.shk-wo-section', h('span.shk-wo-label', 'Способ выбора товара'), h('div.shk-wo-methods', methods.map(([id, title, desc]) => h('button.shk-wo-method' + (st.method === id ? '.on' : ''), { type: 'button', on: { click: () => ((st.method = id), paint()) } }, h('b', title), h('small', desc))))),
        h('div.shk-wo-grid',
          st.mode === 'responsible' ? null : h('label.field', h('span', 'Причина списания'), h('select.select', { value: st.type, on: { change: (e) => ((st.type = e.target.value), paint()) } }, h('option', { value: '' }, 'Выберите тип'), reasons.map((x) => h('option', { value: x, selected: x === st.type }, x)))),
          h('label.field', h('span', 'Контрагент'), h('select.select', { value: st.contractor, on: { change: (e) => ((st.contractor = e.target.value), paint()) } }, h('option', { value: '' }, 'Выберите контрагента'), contractors.map((x) => h('option', { value: x, selected: x === st.contractor }, x)))),
        ),
        h('label.field', h('span', 'Стандартизированный комментарий'), h('select.select', { value: st.comment, on: { change: (e) => ((st.comment = e.target.value), paint()) } }, h('option', { value: '' }, 'Выберите комментарий'), ['Товар не найден по результатам проверки', 'Зафиксировано повреждение при приемке', 'Подтверждено старшим специалистом'].map((x) => h('option', { value: x, selected: x === st.comment }, x)))),
        st.method === 'file' ? h('label.field', h('span', 'Файл со ШК (до 1000)'), h('input.input', { type: 'file', accept: '.csv,.xlsx', on: { change: async (e) => {
          st.file = e.target.files?.[0] || null; st.fileValid = false; st.fileMsg = '';
          if (st.file && !/\.(csv|xlsx)$/i.test(st.file.name)) st.fileMsg = 'Формат не поддерживается. Выберите CSV или XLSX.';
          else if (st.file && /\.xlsx$/i.test(st.file.name)) st.fileMsg = 'XLSX выбран. Проверка таблицы будет доступна после подключения импорта.';
          else if (st.file) {
            const content = await st.file.text(); const ids = [...content.matchAll(/\b\d{11,13}\b/g)].map((m) => m[0]);
            st.fileValid = ids.length > 0 && ids.length <= 1000;
            st.fileMsg = ids.length > 1000 ? `Найдено ${ids.length} ШК; лимит — 1000.` : ids.length ? `Найдено ${ids.length} ШК. Предпросмотр готов.` : 'Файл пуст или ШК не найдены.';
          }
          paint();
        } } }), h('small.muted', st.fileMsg || 'CSV / XLSX · максимум 1000 ШК')) : null,
        h('label.field', h('span', 'Ссылка на подтверждение'), h('input.input', { value: st.evidence, placeholder: 'Вставьте ссылку на файл подтверждения', on: { input: (e) => { st.evidence = e.target.value; const b = box.querySelector('.shk-drawer-foot .btn-primary'); if (b) b.disabled = !(valid && st.evidence.trim()); } } })),
        validation,
        h('div.shk-drawer-foot', h('button.btn', { type: 'button', on: { click: close } }, 'Закрыть'), h('button.btn.btn-primary', { type: 'button', disabled: !valid || !st.evidence.trim(), on: { click: () => toast('Макет заполнен. Для реальной операции требуется подключение WMS.', 'ok') } }, icon('check', 14), 'Проверить данные')),
      );
    };
    document.addEventListener('keydown', onKey);
    back.append(box);
    back.addEventListener('pointerdown', (e) => e.target === back && close());
    document.body.append(back);
    paint();
  }
  /** Цепочка списаний: из карточки (wo) или синтез из строки WOG */
  const woEvents = () => {
    const j = S.journey;
    const r = S.card.r || {};
    if (Array.isArray(r.wo) && r.wo.length) return r.wo;
    const w = j?.writeOff;
    if (!w) return [];
    const cc = priceCc();
    const wp = writeOffPrice();
    const amount = wp?.v ?? 3000 + (seed % 40) * 100;
    const code = r.lost?.codes?.[0];
    const first = code && code.id ? { id: code.id, cc } : code ? { code: code.code, name: CONTRAGENT[code.code] } : w.resp ? { id: w.resp, cc: countryOf(w.block) || cc } : { code: 'AWH', name: 'Блок' };
    const ev = [{ kind: 'wo', to: first, amount, cc, at: w.ms, by: w.fio ? w.fio.split(' ').slice(0, 2).join(' ') : 'Система' }];
    const k = seed % 3;
    const p = D.person(1000000 + ((seed * 7919) % 9000000), D.OFFICES.find((o) => o.cc === cc));
    if (k >= 1) ev.push({ kind: 'rewo', to: { id: p.id, cc }, amount, cc, at: w.ms + 2 * 864e5, by: 'Ахметова Д.' });
    if (k === 2) ev.push({ kind: 'annul', to: null, amount, cc, at: w.ms + 4 * 864e5, by: 'Касымов Б.' });
    return ev;
  };

  // ---------- Шапка: карточка товара ----------
  function heroPhoto() {
    const nm = S.card.r?.nmId;
    const name = S.card.r?.name || S.name;
    if (S.card.state !== 'ok' && !S.name) return h('div.shk-ph.is-empty', icon('image', 26));
    const art = productArt(nm || shk, name, 0);
    const el = h('button.shk-ph', { type: 'button', title: 'Увеличить фото', on: { click: () => lightbox(Array.from({ length: Math.min(S.card.r?.pics || 3, 6) }, (_, i) => ({ src: productArt(nm || shk, name, i, true), cap: `${name || shk} · фото ${i + 1}` })), 0) } }, h('img', { src: art, alt: '' }), h('span.ph-zoom', icon('zoom', 15)));
    return el;
  }
  function priceBlock() {
    const wp = writeOffPrice();
    const cc = priceCc();
    if (S.card.state === 'run' || S.card.state === 'idle') return h('div.shk-writeoff-summary', h('span', 'Списание'), h('span.sk', { style: 'width:150px;height:20px;border-radius:6px' }));
    if (!wp) return null;
    const row = S.journey?.writeOff || [...S.rows].reverse().find((x) => x.ev === 'wog');
    const event = (S.card.r?.wo || []).filter((x) => x.kind === 'wo' || x.kind === 'rewo').slice(-1)[0];
    const target = event?.to;
    return h(
      'div.shk-writeoff-summary',
      h('div.shk-writeoff-head', h('span.shk-writeoff-label', 'Списано'), wp.v == null ? h('b.muted', 'Цена не указана') : h('b', money(wp.v, cc), rubPrice(wp.v, cc))),
      h('div.shk-writeoff-meta',
        row?.datetime ? h('span', icon('clock', 12), fullTime(row.datetime)) : null,
        row?.desc ? h('span', row.desc) : null,
        target?.id || target?.code ? h('span', `${CONTRAGENT[target.code] || target.name || 'Контрагент'} · ID ${target.id || target.code}`) : row?.resp ? h('span', `Ответственный · ID ${row.resp}`) : null,
        row?.fio ? h('span', `Ответственный: ${row.fio}`) : null,
      ),
    );
  }
  function paintHero() {
    const j = S.journey;
    // ТЗ (коммент): списание по утере — карточка жёлтая + причина; подмена / кража / ЧП — красная (спокойные тона)
    const woReason = S.card.r?.lost?.reason || '';
    const hard = /подмен|краж|ЧП/i.test(woReason);
    hero.style.setProperty('--k', 'var(--route)');
    hero.classList.remove('wo-lost', 'wo-hard');
    const r = S.card.r;
    const hd = S.header || {};
    const name = r?.name || S.name;

    const badges = null;

    const chips = h('div.row-wrap.shk-chips');
    if (r?.nmId) {
      chips.append(
        h(
          'span.pc-nm',
          h('a.chip.t-route.pc-art', { href: wbSite(r.nmId), target: '_blank', rel: 'noopener', title: 'Открыть карточку товара в Wildberries' }, icon('tag', 13), h('small', 'Артикул'), h('b.code', String(r.nmId)), icon('external', 12)),
          copyBtn(String(r.nmId)),
        ),
      );
    }
    if (r?.size && r.size !== '0') chips.append(chip(r.size, { label: 'Размер' }));
    if (r?.volume) chips.append(chip(fmt.ml(r.volume), { label: 'Объём' }));

    const seller = h('div.row-wrap.shk-seller');
    if (r?.seller) seller.append(chip(r.seller, { copy: true, label: 'Продавец ID' }));
    if (r?.supplier?.id) seller.append(chip(r.supplier.portal || r.supplier.id, { copy: true, label: 'Поставщик', icon: 'package', title: `${r.supplier.name || ''} (ID: ${r.supplier.id})` }));

    const idLine = hd.id && String(hd.id) !== shk ? chip(String(hd.id), { copy: true, label: 'ID товара', icon: 'hash' }) : null;

    const acts = h('div.shk-acts',
      h('button.btn.btn-primary', { type: 'button', on: { click: () => openWriteOffModal('income') } }, icon('check', 14), 'Оприход'),
      h('button.btn.btn-danger', { type: 'button', on: { click: openWriteOffModal } }, icon('cross', 14), 'Списать'),
    );
    fill(
      hero,
      heroPhoto(),
      h(
        'div.shk-main',
        badges,
        h('button.shk-id.code', { type: 'button', 'data-copy': shk, title: 'Копировать' }, shk, icon('copy', 18)),
        name ? h('div.shk-name', name) : S.state === 'loading' ? h('div.sk', { style: 'width:46%;height:22px;margin-top:6px' }) : null,
        h('div.row-wrap.shk-chips', idLine, chips.childNodes.length ? chips : null),
        seller.childElementCount ? seller : null,
      ),
      h('div.shk-side', priceBlock(), acts),
    );
  }
  async function loadCard(force) {
    S.card = { state: 'run', r: null };
    paintHero();
    const key = 'hub-card:' + shk;
    if (force) uncache(key);
    const r = await cached(key, 300e3, () => send({ type: 'hub-card', shk }, 60000));
    if (!alive()) return;
    S.card = r?.ok ? { state: 'ok', r } : { state: 'err', r };
    if (r?.ok && r.name && !S.name) S.name = r.name;
    paintHero();
    paintOrder();
  }

  // ---------- Route Rail (ТЗ 3.2) ----------
  const rails = [];
  function makeRail({ compact }) {
    const railActs = h('span.rr-acts');
    const railCard = card({ title: 'Маршрут товара', icon: 'route', cls: 'rr-card' + (compact ? ' is-mini' : ' is-full'), actions: railActs });
    let scroller = null;
    function stopLens(n) {
      const wrap = h('div');
      wrap.append(h('h5', n.label));
      const kv = h('dl.kv');
      const add = (k, v) => v && kv.append(h('dt', k), h('dd', v));
      const s = n.stop;
      if (!s) {
        add('Время', fullTime(n.dt));
        wrap.append(kv);
        return wrap;
      }
      const rows = s.rows;
      const first = shortDt(rows[0].datetime);
      const last = shortDt(rows[rows.length - 1].datetime);
      add('Время', s.to > s.from ? `${first} → ${last} · ${fmt.dur(s.to - s.from)}` : fullTime(rows[0].datetime));
      add('Строк', String(rows.length));
      const mxs = uniq(rows.map((r) => r.mx));
      if (mxs.length) add('МХ', mxs.slice(0, 5).join(', ') + (mxs.length > 5 ? ` +${mxs.length - 5}` : ''));
      const sts = uniq(rows.map((r) => r.status));
      if (sts.length) add('Статус', h('span.row-wrap', sts.slice(0, 8).map((c) => statusPill(c, ''))));
      if (s.tares.length) add('Тара', s.tares.slice(0, 4).map((x) => x.tare).join(', '));
      const emps = uniq(rows.map((r) => r.fio || r.resp));
      if (emps.length) add('Сотрудник', emps.slice(0, 4).join(', '));
      wrap.append(kv, h('div.rr-lens-hint', 'Нажмите: отфильтровать историю по этой станции'));
      return wrap;
    }
    function segTares(a, b) {
      const ta = a.stop?.tares || [];
      const tb = b.stop?.tares || [];
      const carried = ta.filter((x) => tb.some((y) => y.tare === x.tare));
      if (carried.length) return { list: carried, dim: false };
      if (ta.length) return { list: [ta[ta.length - 1]], dim: true };
      if (tb.length) return { list: [tb[0]], dim: true };
      return { list: [], dim: false };
    }
    const wsOf = (a, b) => {
      const rr = [...(a.stop?.rows || [])].reverse().find((x) => x.ws) || (b.stop?.rows || []).find((x) => x.ws);
      return rr?.ws || '';
    };
    function segEl(a, b, i, nSeg, dur, endVar) {
      const ra = a.type === 'sys' ? 9 : 22;
      const rb = b.type === 'sys' ? 9 : 22;
      const p0 = Math.round((i / nSeg) * 100);
      const p1 = Math.round(((i + 1) / nSeg) * 100);
      const col = (p) => `color-mix(in oklab, var(--route) ${100 - p}%, var(${endVar}) ${p}%)`;
      const gid = `rrg${++gradN}`;
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('class', 'rr-line');
      svg.setAttribute('aria-hidden', 'true');
      svg.innerHTML =
        `<defs><linearGradient id="${gid}" x1="0" x2="1" y1="0" y2="0"><stop offset="0" style="stop-color:${col(p0)}"/><stop offset="1" style="stop-color:${col(p1)}"/></linearGradient></defs>` +
        `<line class="base" x1="0" y1="22" x2="100%" y2="22"/><rect class="draw" x="0" y="20.5" width="100%" height="3" rx="1.5" fill="url(#${gid})"/>`;
      const tr = segTares(a, b);
      const tares = h('div.rr-tares');
      tr.list.slice(0, 1).forEach((x) =>
        tares.append(h('a.rr-tare' + (tr.dim ? '.is-dim' : ''), { href: `#/box/${enc(x.tare)}?${new URLSearchParams({ ...(x.type ? { type: x.type } : {}), at: String(a.to || ''), shk }).toString()}`, title: `${x.type || ''} ${x.tare}`.trim() }, icon('box', 12), h('span', x.tare))),
      );
      if (tr.list.length > 1) tares.append(h('span.rr-more', `+${tr.list.length - 1}`));
      const gap = b.from - a.to;
      const el = gap > 0 ? fmt.dur(gap) : '';
      const ws = wsOf(a, b);
      return h(
        'li.rr-seg',
        { style: { '--el': 68 - ra + 'px', '--er': 68 - rb + 'px', '--c': col(p1), '--d': Math.round(i * dur + dur * 0.15) + 'ms', '--dur': Math.round(dur * 0.85) + 'ms' }, dataset: { from: String(a.to || ''), to: String(b.from || ''), tares: tr.list.map((x) => x.tare).join(',') } },
        svg,
        h('i.rr-arr'),
        ws ? h('a.rr-ws', { href: `#/ws/${enc(ws)}?${new URLSearchParams({ shk, ...(tr.list[0] ? { tare: tr.list[0].tare } : {}) })}`, title: 'Путевой лист' }, icon('truck', 11), 'ПЛ ' + ws) : null,
        tr.list.length ? tares : null,
        el ? h('span.rr-el', 'в пути ' + el) : null,
      );
    }
    function nodeEl(n, i, dur) {
      const ic = n.type === 'pvz' ? 'flag' : n.type === 'wog' ? 'x' : n.type === 'inc' ? 'check' : n.type === 'wh' ? 'warehouse' : null;
      const orb = h('span.rr-orb', ic ? icon(ic, n.type === 'wog' ? 22 : 20) : null);
      const f = n.stop?.flags || {};
      if (f.pick) orb.append(h('i.rr-b.b-pick', { title: 'Последний пик' }, icon('pin', 10)));
      if (f.sold) orb.append(h('i.rr-b.b-sold', { title: 'Продан' }, icon('cart', 10)));
      const btn = h('button.rr-dot', { type: 'button', 'aria-label': n.label, 'data-no-magnet': n.type === 'sys' ? '' : null, on: { click: () => toggleStop(n.id) } }, orb);
      hoverLens(btn, () => stopLens(n), { delay: 180, side: 'bottom' });
      const tags = [];
      if (f.pick) tags.push(h('span.rr-tag.t-pick', 'Последний пик'));
      if (f.sold) tags.push(h('span.rr-tag.t-sold', 'Продан'));
      if (n.type === 'wog') tags.push(h('span.rr-tag.t-wog', 'WOG'));
      if (n.type === 'inc') tags.push(h('span.rr-tag.t-inc', 'Оприходован'));
      if (n.type === 'pvz') tags.push(h('span.rr-tag.t-pvz', 'Дошёл до ПВЗ'));
      const fl = n.type === 'wh' || n.type === 'pvz' ? flag(countryOf(n.label)) : null;
      return h(
        'li.rr-node.st-' + n.type + (f.pick ? '.has-pick' : ''),
        { dataset: { id: n.id }, style: { '--i': i, '--nd': Math.round(i * dur) + 'ms' } },
        btn,
        h('div.rr-name', { title: n.label }, fl, n.label),
        h('div.rr-time', shortDt(n.dt)),
        tags.length ? h('div.rr-tags', tags) : null,
      );
    }
    const api = {
      card: railCard,
      mark() {
        const tr = scroller?.querySelector('.rr-track');
        if (!tr) return;
        tr.classList.toggle('has-filter', !!S.stop);
        tr.querySelectorAll('.rr-node').forEach((li) => li.classList.toggle('is-on', li.dataset.id === S.stop));
      },
      paint() {
        railActs.replaceChildren();
        const j = S.journey;
        if (!j || !j.stops.length) {
          railCard.setBody(emptyState('Строк истории нет', { icon: 'route' }));
          return;
        }
        const nodes = railModel(j);
        const nSeg = Math.max(1, nodes.length - 1);
        const dur = Math.max(70, Math.min(300, 900 / nodes.length));
        const last = nodes[nodes.length - 1];
        const endVar = last.type === 'wog' ? '--alarm' : '--arrive';
        const track = h('ol.rr-track' + (nodes.length <= 2 ? '.is-compact' : ''));
        nodes.forEach((n, i) => {
          track.append(nodeEl(n, i, dur));
          if (i < nodes.length - 1) track.append(segEl(n, nodes[i + 1], i, nSeg, dur, endVar));
        });
        const sc = h('div.rr-scroll', track);
        scroller = sc;
        const fade = () => {
          sc.classList.toggle('fade-l', sc.scrollLeft > 6);
          sc.classList.toggle('fade-r', sc.scrollLeft + sc.clientWidth < sc.scrollWidth - 6);
        };
        sc.addEventListener('scroll', fade, { passive: true });
        const ro = new ResizeObserver(() => {
          fade();
          arrows.hidden = sc.scrollWidth <= sc.clientWidth + 4;
        });
        ro.observe(sc);
        cleanups.push(() => ro.disconnect());
        const scrollBy = (d) => sc.scrollBy({ left: d * Math.max(240, sc.clientWidth * 0.6), behavior: 'smooth' });
        const arrows = h(
          'span.rr-arrows',
          { hidden: true },
          h('button.btn.btn-ghost.btn-icon.btn-sm.rr-prev', { type: 'button', 'aria-label': 'Влево', on: { click: () => scrollBy(-1) } }, icon('chevron', 16)),
          h('button.btn.btn-ghost.btn-icon.btn-sm', { type: 'button', 'aria-label': 'Вправо', on: { click: () => scrollBy(1) } }, icon('chevron', 16)),
        );
        const legend = h('span.rr-legend', h('span.lg-wh', 'Склад'), h('span.lg-pvz', 'ПВЗ'), h('span.lg-wog', 'Списан'), h('span.lg-inc', 'Оприходован'), h('span.lg-pick', 'Последний пик'));
        railActs.append(legend, arrows);
        railCard.setBody(sc);
        api.mark();
        requestAnimationFrame(() => {
          fade();
          const pk = track.querySelector('.rr-node.has-pick');
          if (pk && sc.scrollWidth > sc.clientWidth + 4) sc.scrollLeft = Math.max(0, pk.offsetLeft - (sc.clientWidth - pk.offsetWidth) / 2);
        });
      },
      skel() {
        railCard.setBody(h('div.rr-skel', ...[0, 1, 2, 3].map(() => h('div.sk', { style: 'height:44px;width:44px;border-radius:50%' }))));
      },
    };
    rails.push(api);
    return api;
  }
  const railMini = makeRail({ compact: true });
  const railFull = makeRail({ compact: false });
  const markRails = () => rails.forEach((r) => r.mark());
  const paintRails = () => rails.forEach((r) => r.paint());

  // ---------- Таблица «История по ШК» (ТЗ 3.1) ----------
  const markTag = (r) => {
    if (r.mark === 'pick') return h('span.mk.mk-pick', 'Последний пик');
    const tone = rowTone(r);
    if (tone === 'wog') return h('span.mk.mk-wog', 'Списан');
    if (tone === 'retape') return h('span.mk.mk-ret', 'Оклейка');
    return null;
  };
  const rowClass = (r) => {
    const tone = rowTone(r);
    return [r.mark === 'pick' ? 'is-pick' : '', tone ? 'tone-' + tone : ''].filter(Boolean).join(' ');
  };
  const camOf = (r) => 413100 + (hash32(r.mx || r.block || '') % 90);
  const retapeOf = (r) => S.retape.find((e) => e.ms === r.ms);

  // --- Сценарий A: попутные ШК сотрудника рядом с этим пиком ---
  function sameShkPop(anchor, r) {
    const st = { w: 5, dir: 'all', same: false, rows: [], vols: {}, state: 'run', fio: '' };
    const ours = new Set([shk, S.header?.id, S.header?.sticker, S.card.r?.goodsId, ...stickersOf()].filter(Boolean).map(String));
    const body = h('div.sa');
    showInlineDrill(body);
    const fio = r.fio && !isShared(r.fio) ? r.fio : '';
    const draw = () => {
      let rows = st.rows.filter((x) => !ours.has(String(x.id)) && !ours.has(String(x.sticker)));
      if (st.dir === 'before') rows = rows.filter((x) => x.ms < r.ms);
      if (st.dir === 'after') rows = rows.filter((x) => x.ms > r.ms);
      const sameN = r.tare ? rows.filter((x) => x.tare === r.tare).length : 0;
      if (st.same && r.tare) rows = rows.filter((x) => x.tare === r.tare);
      const head = h(
        'div.sa-h',
        h('div.sa-t', icon('layers', 16), h('b', 'Пики сотрудника рядом с этим временем'), h('span.sub', `сотрудник ${r.resp}${fio ? ' · ' + fio : ''} · пик ${hhmmss(r.ms)}`), h('button.sa-x', { type: 'button', 'aria-label': 'Закрыть', on: { click: closeInlineDrill } }, icon('x', 14))),
        h('div.sa-ctl', h('span.sa-l', 'Окно ±'), ...[5, 10, 15, 30, 60].map((w) => h('button.sa-c' + (st.w === w ? '.on' : ''), { type: 'button', on: { click: () => ((st.w = w), load()) } }, `${w} мин`))),
        h(
          'div.sa-ctl',
          segmented({ items: [{ id: 'all', label: 'Все' }, { id: 'before', label: 'До' }, { id: 'after', label: 'После' }], value: st.dir, onChange: (v) => ((st.dir = v), draw()) }),
          h('label.sa-chk' + (r.tare ? '' : '.is-off'), h('input', { type: 'checkbox', checked: st.same || null, disabled: r.tare ? null : true, on: { change: (e) => ((st.same = e.target.checked), draw()) } }), h('span', 'Та же тара'), r.tare ? h('small', String(sameN)) : null),
        ),
      );
      let list;
      if (st.state === 'run') list = h('div.sa-load', skeleton(4));
      else if (st.state === 'err') list = h('div.sa-empty', icon('alert', 16), 'Не удалось получить пики сотрудника');
      else if (!rows.length) list = h('div.sa-empty', icon('clock', 16), `В окне ±${st.w} мин других ШК не найдено`);
      else {
        list = h('ol.sa-list');
        for (const x of rows.slice(0, 80)) {
          const v = st.vols[x.id] || {};
          const d = x.ms - r.ms;
          list.append(
            h(
              'li.sa-row' + (r.tare && x.tare === r.tare ? '.is-same' : ''),
              h('span.sa-d' + (d < 0 ? '.is-b' : '.is-a'), dSec(d)),
              h('span.sa-tm', { 'data-copy': hhmmss(x.ms) }, hhmmss(x.ms)),
              h('span.sa-id', h('a.code', { href: `#/shk/${enc(x.id)}?at=${x.ms}`, title: 'Открыть в новой вкладке' }, x.id), x.sticker && x.sticker !== x.id ? h('small', x.sticker) : null),
              h('span.sa-nm', v.volume != null ? h('b', fmt.ml(v.volume)) : null, h('span', v.name || x.name || x.desc || '')),
              h('span.sa-tr', x.tare ? h('span.cell-cp', h('span.code', { 'data-copy': x.tare }, x.tare)) : dot(), x.mx ? h('small', x.mx) : null),
            ),
          );
        }
      }
      fill(body, head, list, h('div.sa-f', `${rows.length} ШК`, r.tare ? ` · из них в этой таре: ${sameN}` : '', st.rows.length ? '' : null));
    };
    async function load() {
      st.state = 'run';
      draw();
      const key = `hub-sa:${r.resp}:${r.ms}:${st.w}`;
      const res = await cached(key, 120e3, () => send({ type: 'view-picks', emp: String(r.resp), w: winOf(r.ms - st.w * 60e3, r.ms + st.w * 60e3), shared: true }, 60000));
      if (!alive()) return;
      if (!res?.ok) {
        st.state = 'err';
        return draw();
      }
      st.rows = (res.rows || []).map((x) => ({ ...x, ms: x.ms || fmt.dt(x.datetime).ts })).filter((x) => x.ms >= r.ms - st.w * 60e3 - 999 && x.ms <= r.ms + st.w * 60e3 + 999).sort((a, b) => a.ms - b.ms);
      st.state = 'ok';
      draw();
      const items = st.rows.slice(0, 80).map((x) => ({ id: x.id, sticker: x.sticker }));
      const v = await send({ type: 'view-volumes', items }, 60000);
      if (v?.ok && alive()) {
        st.vols = v.vols || {};
        draw();
      }
    }
    load();
  }

  // --- Оклейка: дерево Старый → Новый ---
  function retapePop(anchor, e) {
    const { back, fwd } = retapeChain(S.retape, e);
    const node = (kind, label, shkv, when, cur) =>
      h('li.rt-n.k-' + kind + (cur ? '.is-cur' : ''), h('i.rt-dot'), h('div.rt-b', h('small', label), h('span.cell-cp', h('a.code', { href: `#/shk/${enc(shkv)}`, title: 'Открыть этот ШК в новой вкладке' }, shkv), copyBtn(shkv)), when ? h('span.sub', when) : null));
    const items = [];
    back.forEach((b, i) => {
      if (i === 0) items.push(node('old', 'Исходный ШК', b.old, '', false));
      items.push(node('mid', `${b.status} · оклеен`, b.nw, fullTime(b.datetime), false));
    });
    if (!back.length) items.push(node('old', 'Старый ШК', e.old, '', false));
    items.push(h('li.rt-ev', icon('refresh', 13), h('span', e.desc || 'Оклейка'), h('b', e.status), h('span.sub', fullTime(e.datetime))));
    items.push(node('new', 'Новый ШК', e.nw, fullTime(e.datetime), true));
    fwd.forEach((n, i) => {
      items.push(h('li.rt-ev.is-next', icon('refresh', 13), h('span', n.desc || 'Оклейка'), h('b', n.status), h('span.sub', fullTime(n.datetime))));
      items.push(node(i === fwd.length - 1 ? 'new' : 'mid', i === fwd.length - 1 ? 'Последующий ШК' : 'Промежуточный ШК', n.nw, '', false));
    });
    popover(
      anchor,
      h('div.rt', h('div.rt-h', icon('tag', 15), h('b', 'Оклейка'), h('span.sub', `Старый: ${e.old} → Новый: ${e.nw} (${shortDt(e.datetime)})`)), h('ol.rt-tree', items), h('div.rt-f', back.length || fwd.length ? `Цепочка оклеек: ${back.length + 1 + fwd.length}` : 'Других оклеек по этому ШК нет')),
      { side: 'right', cls: 'rt-p' },
    );
  }

  function tareProductsPop(anchor, r) {
    const body = h('div.sa');
    showInlineDrill(body);
    const now = r.ms || Date.now();
    const w = winOf(now - 60 * 60e3, now + 60 * 60e3);
    const draw = (rows, error) => {
      const list = error ? h('div.sa-empty', icon('alert', 16), 'Не удалось получить товары в таре') : rows.length ? h('ol.sa-list') : h('div.sa-empty', icon('package', 16), 'В этот момент товары не найдены');
      if (!error && rows.length) rows.forEach((x) => list.append(h('li.sa-row.sa-tare-row', h('span.sa-tm', x.datetime || hhmmss(x.ms)), h('span.sa-id', h('a.code', { href: `#/shk/${enc(x.id || x.sticker)}`, target: '_blank', rel: 'noopener' }, x.sticker || x.id || '—')), h('span.sa-nm', h('b', x.name || x.desc || 'Товар')), h('span.sa-tr', x.emp || x.fio || '—'))));
      fill(body, h('div.sa-h', h('div.sa-t', icon('package', 16), h('b', 'Товары в таре на этот момент'), h('span.sub', `${r.tare} · ${rows.length} шт.`), h('button.sa-x', { type: 'button', 'aria-label': 'Закрыть', on: { click: closeInlineDrill } }, icon('x', 14)))), list);
    };
    fill(body, h('div.sa-h', h('div.sa-t', icon('package', 16), h('b', 'Товары в таре на этот момент'), h('span.sub', `${r.tare} · ${hhmmss(r.ms)}`), h('button.sa-x', { type: 'button', 'aria-label': 'Закрыть', on: { click: closeInlineDrill } }, icon('x', 14)))), h('div.sa-load', skeleton(5)));
    send({ type: 'view-tare', tare: String(r.tare), tareType: r.tareType || 'CON', w: { pbDate: w.pbDate, pbTime: w.pbTime, peDate: w.peDate, peTime: w.peTime } }, 120000).then((res) => draw((res?.rows || []).slice(0, 160), !res?.ok));
  }

  const empCell = (r) => {
    if (!r.resp) return dot();
    const at = encodeURIComponent(r.ms || '');
    const href = `#/emp/${enc(r.resp)}?tab=hist&at=${at}`;
    return h(
      'span.cell-cp.hist-id-actions',
      h('span.cell-cp', h('a.code', { href, title: 'Открыть историю сотрудника на это время' }, r.resp), copyBtn(r.resp)),
      h('button.hist-context hist-context-inline', { type: 'button', title: 'Пики сотрудника в этом месте', on: { click: (e) => (e.stopPropagation(), sameShkPop(e.currentTarget, r)) } }, icon('layers', 12), 'Пики'),
    );
  };
  const historyTareCell = (r) => {
    if (!r.tare) return dot();
    const type = r.tareType || 'CON';
    const at = encodeURIComponent(r.ms || '');
    return h(
      'span.cell-cp.hist-id-actions',
      h('span.cell-cp', tareLink(r.tare, { type, at: r.ms, shk }), copyBtn(r.tare)),
      h('button.hist-context hist-context-inline', { type: 'button', title: 'Товары, положенные в тару в этот момент', on: { click: (e) => (e.stopPropagation(), tareProductsPop(e.currentTarget, r)) } }, icon('package', 12), 'ШК'),
    );
  };
  const fioCell = (r) => {
    const isOwner = r.ev === 'wog' || isIncomeRow(r);
    if (!r.resp) return dot();
    if (isOwner) return r.fio || r.responsibleName || h('span.sub', `ID ${r.resp}`);
    const cc = countryOf(r.block) || undefined;
    if (!D.canSeePerson(cc)) return h('span.blur-n', { title: 'Полный ID доступен только руководителю', on: { copy: (e) => e.preventDefault(), contextmenu: (e) => e.preventDefault() } }, D.decoyName(r.resp));
    return h('div', r.fio || dot(), r.genericResp ? h('div.sub', `в WMS: ${r.genericFio || r.genericResp}`) : null);
  };
  const respCell = (r) => {
    const isOwner = r.ev === 'wog' || isIncomeRow(r);
    if (!isOwner || !r.resp) return dot();
    return h('span.cell-cp', personBadge(r.resp, { cc: countryOf(r.block) || D.contour(), at: r.ms }));
  };
  const statusCell = (r) => {
    const e = retapeOf(r);
    return h(
      'div.st-cell',
      h('div.st-l', statusPill(r.status, ''), markTag(r), e ? h('button.rt-btn', { type: 'button', title: 'Оклейка: старый и новый ШК', on: { click: (ev) => (ev.stopPropagation(), retapePop(ev.currentTarget, e)) } }, icon('tag', 11), '▾') : null),
      r.desc ? h('div.sub.st-d', r.desc) : null,
    );
  };
  const fioCamCell = (r) => {
    const camera = r.mx && !noBlock(r.block) && !/^Office|^Офис/i.test(r.mx)
      ? h('a.cam-a', { href: camUrl(camOf(r), r.ms), target: '_blank', rel: 'noopener', title: 'Открыть камеру на это время (демо)' }, icon('camera', 14), 'Камера')
      : null;
    return h('div.shk-fio-cam', fioCell(r), camera);
  };
  const HC = [
    { id: 'dt', label: 'Дата и время', prio: 1, min: 138, nw: 1, render: (r) => dt2(r.datetime) },
    { id: 'sticker', label: 'ВБ стикер', prio: 1, min: 126, nw: 1, render: (r) => (r.sticker ? h('span.cell-cp', h('span.code', r.sticker), copyBtn(r.sticker)) : dot()) },
    { id: 'status', label: 'Статус', prio: 1, min: 126, filter: 1, render: statusCell },
    { id: 'desc', label: 'Описание', prio: 1, min: 180, filter: 1, render: (r) => r.desc || dot() },
    { id: 'mx', label: 'МХ / ПВЗ', prio: 1, min: 150, filter: 1, render: (r) => r.mx ? h('span.mx', r.mx) : dot() },
    { id: 'warehouse', label: 'Склад', prio: 2, min: 128, filter: 1, render: (r) => r.warehouse || r.officeName || blockName(r.block) || dot() },
    { id: 'block', label: 'Блок', prio: 2, min: 130, filter: 1, render: (r) => (noBlock(r.block) ? dot() : h('span.blk', blockFlag(r.block), h('span', blockName(r.block), h('div.sub', 'ID ' + blockId(r.block))))) },
    { id: 'counterpartyType', label: 'Тип тары / контрагента', prio: 2, min: 150, filter: 1, render: (r) => r.tareType || r.counterpartyType || (r.tare ? 'CON' : dot()) },
    { id: 'tare', label: 'ID тары', prio: 1, min: 140, nw: 1, render: historyTareCell },
    { id: 'ws', label: 'Путевой лист', prio: 2, min: 140, render: (r) => r.ws ? h('a.code', { href: `#/ws/${enc(r.ws)}` }, r.ws) : dot() },
    { id: 'carrier', label: 'Перевозчик', prio: 3, min: 150, filter: 1, render: (r) => r.carrier || dot() },
    { id: 'emp', label: 'ID сотрудника / ответственного', prio: 1, min: 160, nw: 1, filter: 1, render: empCell },
    { id: 'fioCam', label: 'ФИО / ответственный', prio: 2, min: 170, filter: 1, render: fioCell },
    { id: 'camera', label: 'Камеры', prio: 3, min: 100, render: (r) => { const c = fioCamCell(r).querySelector('.cam-a'); return c || dot(); } },
    { id: 'source', label: 'Источник данных', prio: 3, min: 130, filter: 1, exportAlways: true, render: (r) => r.source || r.src || r.dataSource || 'WMS' },
  ];
  const prevLoadBlock = new Map();
  /** Погрузка / выгрузка — отдельная строка на всю ширину: перевозчик, ПЛ, офисы, время */
  function wsRow(r) {
    const load = rowTone(r) === 'load';
    const ws = r.ws || String(32000000 + (hash32(`${r.tare}${new Date(r.ms).toDateString()}`) % 999999));
    const carrier = r.carrier || CARRIERS[hash32(ws) % CARRIERS.length];
    const here = blockName(r.block);
    const from = load ? here : blockName(r.from || prevLoadBlock.get(r.tare) || '');
    const to = load ? blockName(r.to || '') : here;
    if (load) prevLoadBlock.set(r.tare, r.block);
    return h(
      'tr.hs-ws' + (load ? '.tone-load' : '.tone-unload'),
      { dataset: { sub: '1' } },
      h(
        'td',
        { colspan: HC.length, dataset: { span: '1' } },
        h(
          'div.ws-in',
          h('span.ws-ic', icon(load ? 'truck' : 'door', 15)),
          h('b.ws-k', load ? 'Погрузка' : 'Выгрузка'),
          dt2(r.datetime),
          h('span.ws-route', blockFlag(r.block), h('span', from || '·'), icon('arrow', 13), h('span', to || '·')),
          h('a.code.ws-link', { href: `#/ws/${enc(ws)}?${new URLSearchParams({ shk, ...(r.tare ? { tare: r.tare } : {}) })}`, title: 'Путевой лист (новая вкладка)' }, icon('truck', 12), 'ПЛ ' + ws),
          h('span.ws-car', icon('user', 12), carrier),
          r.tare ? tareBadge(r.tare, { at: r.ms, shk }) : null,
          r.mx ? h('span.sub.ws-mx', r.mx) : null,
        ),
      ),
    );
  }
  const histTbl = mkTable({
    key: 'shk-hist',
    cols: HC,
    max: '74vh',
    empty: 'Строк нет',
    rowEl: (r) => {
      const tone = rowTone(r);
      if (tone === 'load' || tone === 'unload') return wsRow(r);
      return null;
    },
    rowClass,
  });
  const searchIn = h('input.input', { type: 'search', placeholder: 'Поиск по ШК / стикеру, статусу, таре, сотруднику', 'aria-label': 'Поиск по ШК или стикеру' });
  const countEl = h('span.hs-count.muted');
  const filterHost = h('span.hs-filter');
  const moreBtn = h('button.btn.btn-sm', { type: 'button', hidden: true, on: { click: () => ((S.limit += 400), applyTable()) } });
  const sortSeg = segmented({
    items: [{ id: 'asc', label: 'Старые сверху' }, { id: 'desc', label: 'Новые сверху' }],
    value: S.sort,
    onChange: (v) => {
      S.sort = v;
      localStorage.setItem('imag-hub:shk-sort', v);
      applyTable();
    },
  });
  const legend = h('span.hs-legend', h('i.lg.tone-release', 'Релиз / продажа'), h('i.lg.tone-retape', 'Оклейка'), h('i.lg.tone-load', 'Погрузка'), h('i.lg.tone-unload', 'Выгрузка'), h('i.lg.tone-wog', 'Списан'));
  const historyMode = segmented({ items: [{ id: 'all', label: 'Вся история' }, { id: 'operations', label: 'Списания / оприход' }], value: S.historyMode, onChange: (v) => ((S.historyMode = v), applyTable()) });
  const clearTableFilters = h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => {
    S.q = ''; searchIn.value = ''; S.stop = null; S.historyMode = 'all'; historyMode.set('all');
    histTbl.wrap.querySelector('.tf-clear')?.click();
    applyTable();
  } } }, icon('x', 13), 'Очистить фильтры');
  const bar = h('div.hs-bar', h('div.search', icon('search', 15), searchIn), historyMode, filterHost, h('span.grow'), clearTableFilters, countEl, sortSeg);
  searchIn.addEventListener('input', () => ((S.q = searchIn.value.trim().toLowerCase()), (S.limit = 400), applyTable()));
  const histCard = h('section.card.spot.flush.hs-card.shk-history-wide', h('header.card-h', h('h3.card-t', icon('table', 16), 'История по ШК'), h('span.grow')), bar, histTbl.wrap, h('div.hs-more', moreBtn), inlineDrill);
  tables.push(histTbl);

  function applyTable() {
    const base = S.tableRows;
    let rows = base;
    if (S.stop) rows = rows.filter((r) => (S.stop === 'wog' ? r.ev === 'wog' : r._stop === S.stop));
    if (S.historyMode === 'operations') rows = rows.filter((r) => r.ev === 'wog' || isIncomeRow(r));
    if (S.q) rows = rows.filter((r) => `${r.datetime} ${r.status} ${r.desc} ${r.block} ${r.mx} ${r.tare} ${r.resp} ${r.fio} ${r.sticker}`.toLowerCase().includes(S.q));
    const ordered = S.sort === 'desc' ? [...rows].reverse() : rows;
    const shown = ordered.slice(0, S.limit);
    prevLoadBlock.clear();
    histTbl.setRows(shown);
    countEl.textContent = rows.length === base.length ? `${rows.length} строк` : `${rows.length} / ${base.length}`;
    moreBtn.hidden = ordered.length <= shown.length;
    moreBtn.textContent = `Показать ещё (${ordered.length - shown.length})`;
    filterHost.replaceChildren();
    if (S.stop) {
      const n = railNodeById(S.stop);
      filterHost.append(h('button.hs-chip', { type: 'button', title: 'Снять фильтр', on: { click: () => toggleStop(S.stop) } }, icon('filter', 13), h('span', n ? n.label : 'Станция'), icon('x', 13)));
    }
    paintTabs();
  }
  const railNodeById = (id) => (S.journey ? railModel(S.journey).find((n) => n.id === id) : null);

  function toggleStop(id) {
    S.stop = S.stop === id ? null : id;
    if (S.tab !== 'hist') setTab('hist');
    S.limit = 400;
    markRails();
    applyTable();
    if (S.stop) {
      const r = histCard.getBoundingClientRect();
      if (r.top > innerHeight * 0.6) histCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  // ---------- Карточки (последний пик, пики сотрудника, заказ, камеры) ----------
  let ci = 0;
  const mkCard = (o) => {
    const c = card(o);
    c.classList.add('stag');
    c.style.setProperty('--i', ci++);
    return c;
  };

  const pickCard = mkCard({ title: 'Последний пик', icon: 'pin', cls: 'c-pick' });
  function paintPick() {
    if (!S.journey) return pickCard.setBody(skeleton(4));
    const p = S.journey.lastPick;
    if (!p) return pickCard.setBody(emptyState('Последний пик не найден', { icon: 'pin' }));
    const d = fmt.dt(p.datetime);
    const kv = h('dl.kv.shk-kv');
    const add = (k, v) => v && kv.append(h('dt', k), h('dd', v));
    add('МХ', p.mx ? h('span.mx', { 'data-copy': p.mx }, p.mx) : null);
    add('Блок', noBlock(p.block) ? null : h('span.blk', blockFlag(p.block), blockName(p.block)));
    add('Статус', statusPill(p.status, p.desc));
    add('Тара', p.tare ? tareBadge(p.tare, { at: p.ms, shk }) : null);
    pickCard.setBody(
      h('div.pk-top', h('div.pk-time', { 'data-copy': d.time }, d.time, d.ms ? h('small', ':' + d.ms) : null), h('div.pk-date', { 'data-copy': d.date }, d.date)),
      kv,
      p.resp
        ? h('div.pk-emp', h('span.cell-cp', blockFlag(p.block), personBadge(p.resp, { name: p.fio && !isShared(p.fio) ? p.fio : '', cc: countryOf(p.block) || undefined, at: p.ms, mx: p.mx, shk })), p.genericResp ? h('div.sub.muted', `в WMS: ${p.genericFio || p.genericResp}`) : null)
        : h('div.pk-emp.muted', 'Сотрудник не указан'),
    );
  }

  const NEAR_MIN = 20;
  const nearCard = mkCard({ title: 'Пики сотрудника: до / после', icon: 'clock', cls: 'c-near' });
  const nearEmp = () => {
    const p = S.journey?.lastPick;
    if (!p?.resp) return null;
    return { emp: String(p.resp), ms: p.ms, mx: p.mx || '', fio: p.fio || '', block: p.block || '' };
  };
  async function loadNear(force) {
    const e = nearEmp();
    if (!e) return paintNear();
    S.near = { state: 'run', r: null, vols: {}, around: null };
    paintNear();
    const key = `hub-near:${e.emp}:${e.ms}`;
    if (force) uncache(key);
    const r = await cached(key, 300e3, () => send({ type: 'view-picks', emp: e.emp, w: winOf(e.ms - NEAR_MIN * 60e3, e.ms + NEAR_MIN * 60e3), shared: true }, 120000));
    if (!alive()) return;
    if (!r?.ok) {
      S.near = { state: 'err', r, vols: {}, around: null };
      return paintNear();
    }
    const hd = S.header || {};
    const around = picksAround(r.rows || [], { ms: e.ms, ids: [shk, hd.id, hd.sticker, S.card.r?.goodsId], n: 6 });
    S.near = { state: 'ok', r, vols: {}, around };
    paintNear();
    const items = [...around.before, around.self, ...around.after].filter(Boolean).map((x) => ({ id: x.id, sticker: x.sticker }));
    if (!items.length) return;
    const v = await send({ type: 'view-volumes', items }, 60000);
    if (!alive() || S.near.around !== around) return;
    if (v?.ok) {
      S.near.vols = v.vols || {};
      paintNear();
    }
  }
  function nearRow(x, kind, ref) {
    const v = S.near.vols[x.id] || {};
    const d = fmt.dt(x.datetime);
    return h(
      'li.nr' + (kind === 'self' ? '.is-self' : ''),
      h('span.nr-d', kind === 'self' ? h('b', 'этот ШК') : dSec(x.ms - ref)),
      h('span.nr-t', { 'data-copy': d.time }, d.time),
      h('span.nr-id', h('a.code', { href: `#/shk/${enc(x.id)}` }, x.id), x.sticker && x.sticker !== x.id ? h('span.sub', ' ' + x.sticker) : null),
      h('span.nr-nm', v.volume != null ? h('b.nr-ml', fmt.ml(v.volume)) : null, h('span', v.name || x.desc || '')),
      h('span.nr-tare', x.tare ? h('span.cell-cp', icon('arrow', 12), tareLink(x.tare, { type: x.tareType, at: x.ms, shk }), copyBtn(x.tare)) : dot(), x.mx ? h('div.sub', x.mx) : null),
    );
  }
  function paintNear() {
    const e = nearEmp();
    if (!S.journey) return nearCard.setBody(skeleton(5));
    if (!e) return nearCard.setBody(emptyState('В последнем пике нет сотрудника', { icon: 'user' }));
    const { state, r, around } = S.near;
    const head = h(
      'div.nr-head',
      h('span.cell-cp', blockFlag(e.block), personLink(e.emp, r?.fio && !isShared(r.fio) ? r.fio : e.fio, { photo: true, size: 30, at: e.ms, mx: e.mx, shk }), copyBtn(e.emp)),
      h('span.grow'),
      h('a.btn.btn-sm.btn-ghost', { href: `#/emp/${enc(e.emp)}?${new URLSearchParams({ at: String(e.ms), mx: e.mx, shk })}` }, icon('clock', 14), 'Все пики'),
    );
    if (state === 'idle' || state === 'run') return nearCard.setBody(head, skeleton(5));
    if (state === 'err') return nearCard.setBody(head, errorState(r, () => loadNear(true)));
    if (!around || (!around.self && !around.before.length && !around.after.length)) return nearCard.setBody(head, emptyState(`В окне ±${NEAR_MIN} мин пиков нет`, { icon: 'clock' }));
    const ref = around.ref;
    const list = h('ol.nr-list', ...[...around.before].reverse().map((x) => nearRow(x, 'b', ref)), around.self ? nearRow(around.self, 'self', ref) : h('li.nr.is-gap', h('span.muted', 'Нашего ШК в этой таблице нет (общий аккаунт?)')), ...around.after.map((x) => nearRow(x, 'a', ref)));
    nearCard.setBody(head, list, r?.via === 'shared' ? h('p.c-hint', 'Найдено через общий аккаунт (WBWH) по shk-discard') : null);
  }

  const orderCard = mkCard({ title: 'Заказ / RID', icon: 'cart', cls: 'c-order' });
  function paintOrder() {
    const rid = S.card.r?.rid || '';
    const all = S.tableRows;
    const acc = [...all].reverse().find((x) => x.ev === 'sold');
    const ready = [...all].reverse().find((x) => /^ORG$/.test(x.status) || /готов к выдаче/i.test(x.desc));
    const kv = h('dl.kv.shk-kv');
    const add = (k, v) => v && kv.append(h('dt', k), h('dd', v));
    add('RID', rid ? h('span.cell-cp', h('a.code.rid', { href: `#/rid/${enc(rid)}` }, rid), copyBtn(rid)) : null);
    add('Клиент принял заказ', acc ? h('div', h('b.t-arrive', fullTime(acc.datetime)), h('div.sub', blockName(acc.block))) : null);
    add('Готов к выдаче', ready ? h('div', fullTime(ready.datetime), h('div.sub', blockName(ready.block))) : null);
    const wait = S.card.state === 'run' || S.card.state === 'idle';
    orderCard.setBody(
      kv.childElementCount ? kv : wait ? skeleton(3) : h('p.c-hint', 'RID не найден'),
      h('div.row-wrap', h('button.btn.btn-sm', { type: 'button', on: { click: () => (rid && copy(rid), openExternal(biUrl)) } }, icon('bi', 15), 'Открыть BI', icon('external', 13))),
    );
  }

  const camCard = mkCard({ title: 'Камеры', icon: 'camera', cls: 'c-cam' });
  camCard.hidden = true;
  function camItems() {
    const j = S.journey;
    const out = [];
    const add = (label, r) => {
      if (!r?.mx || !r.datetime) return;
      if (out.some((o) => o.mx === r.mx && o.at === r.datetime)) return;
      out.push({ label, mx: r.mx, block: r.block || '', at: r.datetime });
    };
    add('Последний пик', j?.lastPick);
    for (const s of j?.stops || []) for (const r of s.rows) if (r.ev === 'wog') add('Списан', r);
    return out.slice(0, 8);
  }
  async function loadCam() {
    const items = camItems();
    const key = items.map((x) => x.mx + '|' + x.at).join('~');
    if (!items.length || key === S.cam.key) return;
    S.cam.key = key;
    const r = await send({ type: 'pcam-lookup', items: items.map(({ mx, block, at }) => ({ mx, block, at })) }, 60000);
    if (!alive() || key !== S.cam.key) return;
    const hits = r?.ok ? (r.items || []).map((x, i) => (x ? { ...x, it: items[i] } : null)).filter(Boolean) : [];
    S.cam.hits = hits;
    camCard.hidden = !hits.length;
    if (!hits.length) return;
    camCard.setBody(
      h('div.cam-list', hits.map((x) => h('button.cam-btn', { type: 'button', title: x.it.mx, on: { click: () => openCam(x, x.cam, x.host) } }, icon('camera', 16), h('span.cb-t', h('b', x.cn || x.cam), h('span', `${x.it.label} · ${(x.it.at.split(' ')[1] || '').slice(0, 8)}`)), icon('external', 13)))),
      hits.some((x) => x.extra?.length) ? h('div.row-wrap.cam-extra', hits.flatMap((x) => (x.extra || []).map((e) => h('button.chip', { type: 'button', on: { click: () => openCam(x, e.cam, e.host) } }, icon('camera', 12), e.cn || e.cam)))) : null,
    );
  }
  async function openCam(x, cam, host) {
    const r = await send({ type: 'pcam-open', cam, host, block: x.it.block, at: x.it.at }, 30000);
    if (r?.ok === false) toast(r.error || 'Камера не открылась', 'alarm');
  }

  const grid = h('div.grid.shk-cards', nearCard, pickCard, orderCard, camCard);

  // ---------- Панель табов (ТЗ) ----------
  const TABS = [
    { id: 'hist', label: 'История по ШК', icon: 'table' },
    { id: 'card', label: 'Карточка товара', icon: 'package' },
    { id: 'pvz', label: 'Статусы товара на ПВЗ', icon: 'pin', key: 'rid' },
    { id: 'rid', label: 'Информация RID', icon: 'cart', key: 'rid' },
    { id: 'defect', label: 'Информация об отметках брака', short: 'Отметки брака', icon: 'alert', key: 'rid' },
    { id: 'ali', label: 'Посылка AliExpress', icon: 'package', key: 'rid' },
  ];
  const BUILD = {};
  const built = {};
  const pick = (r, a) => a[Math.floor(r() * a.length)];
  const rnd = D.rng(seed);
  void rnd;
  const demoTag = () => h('span.demo-tag', { title: 'Источник данных ещё не подключён: показаны демо-данные' }, 'демо-данные');
  const tabHead = (title, ic, ...extra) => h('header.card-h', h('h3.card-t', icon(ic, 16), title), h('span.grow'), ...extra);
  histPanel.append(histCard);
  tabPanels.append(histPanel);

  function paintTabs() {
    tabBar.replaceChildren(
      ...TABS.map((x) => {
        const ok = !x.key || D.can(x.key);
        const on = S.tab === x.id;
        const cnt = x.id === 'hist' && S.tableRows.length ? h('span.cnt', String(S.tableRows.length)) : null;
        return h(
          'button.shk-tab' + (on ? '.is-on' : '') + (ok ? '' : '.is-locked'),
          { type: 'button', role: 'tab', 'aria-selected': String(on), title: ok ? x.label : 'Данная информация недоступна', on: { click: () => (ok ? setTab(x.id) : denyModal()) } },
          icon(ok ? x.icon : 'lock', 14),
          h('span.tt', x.short || x.label),
          cnt,
        );
      }),
    );
  }
  function setTab(id) {
    const def = TABS.find((x) => x.id === id);
    if (!def || (def.key && !D.can(def.key))) return denyModal();
    S.tab = id;
    if (id !== 'hist' && !built[id]) {
      const el = h('div.shk-tp', { dataset: { tab: id } });
      built[id] = el;
      tabPanels.append(el);
      BUILD[id](el);
    }
    histPanel.hidden = id !== 'hist';
    for (const k of Object.keys(built)) built[k].hidden = k !== id;
    paintTabs();
  }
  const repaintTab = (id) => built[id] && BUILD[id](built[id]);
  const repaintTabs = () => Object.keys(built).forEach(repaintTab);
  const baseMs = () => S.journey?.lastPick?.ms || S.tableRows[S.tableRows.length - 1]?.ms || Date.now();
  const person = (n, cc = 'by') => {
    const o = D.OFFICES.filter((x) => x.cc === cc)[0] || D.OFFICES[0];
    return D.person(1000000 + ((seed + n * 7919) % 9000000), o);
  };
  const whoCell = (p, ms) => h('span.cell-cp', personBadge(p.id, { cc: p.cc, at: ms, shk }));
  const whoFio = (p) => (D.canSeePerson(p.cc) ? p.name : h('span.blur-n', { title: 'Полный ID доступен только руководителю' }, D.decoyName(p.id)));
  /** Общая оболочка вкладки с таблицей */
  function tabCard(title, ic, tbl, ...extra) {
    return h('section.card.spot.flush.hs-card.shk-tcard', tabHead(title, ic, ...extra), h('div.shk-tbody', tbl.wrap));
  }
  function tabTable(opts) {
    const tbl = mkTable(opts);
    tables.push(tbl);
    return tbl;
  }
  const dropTables = (el) => {
    el.querySelectorAll('.shk-tw').forEach((w) => {
      const i = tables.findIndex((t) => t.wrap === w);
      if (i >= 0) (tables[i].dispose(), tables.splice(i, 1));
    });
  };

  // --- Карточка товара + маршрут (ТЗ 4.2) ---
  function openStickerImport() {
    const back = h('div.shk-import-back');
    const box = h('section.shk-import-dialog', { role: 'dialog', 'aria-modal': 'true' });
    const close = () => { removeEventListener('keydown', onKey, true); back.remove(); };
    const msg = h('div.shk-import-result', 'Выберите CSV или XLSX. Лимит — 1000 ШК.');
    const onKey = (e) => e.key === 'Escape' && close();
    const input = h('input.input', { type: 'file', accept: '.csv,.xlsx', on: { change: async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      if (!/\.(csv|xlsx)$/i.test(file.name)) { msg.textContent = 'Ошибка: поддерживаются только .csv и .xlsx'; return; }
      if (/\.csv$/i.test(file.name)) {
        const txt = await file.text();
        const ids = [...txt.matchAll(/\b\d{11,13}\b/g)].map((m) => m[0]);
        msg.textContent = ids.length > 1000 ? `Ошибка: найдено ${ids.length} ШК, максимум 1000.` : ids.length ? `Предпросмотр: найдено ${ids.length} ШК. Импорт готов к проверке.` : 'Ошибка: файл пуст или ШК не найдены.';
      } else msg.textContent = `${file.name} выбран. Предпросмотр XLSX потребует импорта библиотеки; загрузка в макете не отправляется.`;
    } } });
    fill(box, h('div.shk-wo-head', h('div', h('h3', 'Обогатить файл ШК / стикер'), h('p.muted', 'Проверка файла перед импортом')),
      h('button.btn.btn-icon.btn-ghost', { type: 'button', on: { click: close }, 'aria-label': 'Закрыть' }, icon('x', 18))),
      h('p', 'Выберите файл .csv или .xlsx с ШК (максимум 1000 ШК).'), input, msg,
      h('div.shk-drawer-foot', h('button.btn', { type: 'button', on: { click: close } }, 'Закрыть')));
    back.append(box); back.addEventListener('pointerdown', (e) => e.target === back && close());
    addEventListener('keydown', onKey, true); document.body.append(back);
  }
  const priceValue = (v, cc) => v == null ? dot() : h('button.shk-price-import', { type: 'button', title: 'Загрузить файл ШК / стикеров', on: { click: openStickerImport } }, h('b', money(v, cc)), rubPrice(v, cc));
  BUILD.card = (el) => {
    if (!S.journey) railFull.skel();
    const r = S.card.r || {};
    const cc = priceCc();
    const priceRows = [
      ['Цена сайта', r.prices?.site], ['Цена заказа', r.prices?.order], ['Средняя цена', r.prices?.avg], ['Стоимость товара', r.prices?.cost ?? r.prices?.order],
    ].map(([label, value]) => h('div.shk-attr-price', h('span', label), priceValue(value, cc)));
    const attributes = h('section.card.spot.flush.shk-product-attributes',
      tabHead('Атрибуты товара', 'package', S.card.state === 'ok' ? null : demoTag()),
      h('div.shk-product-grid',
        h('button.shk-product-image', { type: 'button', on: { click: () => lightbox(Array.from({ length: Math.min(r.pics || 3, 6) }, (_, i) => ({ src: productArt(r.nmId || shk, r.name || S.name, i, true), cap: `${r.name || S.name || shk} · фото ${i + 1}` })), 0) } }, h('img', { src: productArt(r.nmId || shk, r.name || S.name, 0, true), alt: r.name || S.name || 'Товар' }), h('span', icon('zoom', 15), 'Увеличить')),
        h('div.shk-product-attrs',
          ...[['Категория', r.category], ['Размер', r.size], ['Бренд', r.brand], ['Поставщик', r.supplier?.name || r.supplier?.portal || r.supplier?.id], ['Продавец', r.sellerName || r.seller]].map(([k,v]) => v ? h('div.shk-attr-row', h('span',k), h('b',String(v))) : null),
          h('div.shk-attr-prices', ...priceRows),
        ),
      ),
    );
    fill(el, attributes, railFull.card);
    const j = S.journey;
    if (j && !el.querySelector('.rt-sum')) {
      const nodes = railModel(j).filter((n) => n.stop);
      const total = j.stops.length ? j.stops[j.stops.length - 1].to - j.stops[0].from : 0;
      const wsList = uniq(S.tableRows.map((r) => r.ws));
      el.append(
        h(
          'div.rt-sum.grid',
          h('div.card.spot.rs', h('div.rs-v', String(nodes.filter((n) => n.type === 'wh').length)), h('div.rs-l', 'складов в маршруте')),
          h('div.card.spot.rs', h('div.rs-v', total ? fmt.dur(total) : '·'), h('div.rs-l', 'общее время в пути')),
          h('div.card.spot.rs', h('div.rs-v', String(uniq(S.tableRows.map((r) => r.tare)).length)), h('div.rs-l', 'тар за время жизни ШК')),
          h('div.card.spot.rs', h('div.rs-v', String(wsList.length)), h('div.rs-l', wsList.length ? 'путевых листов' : 'путевых листов (нет данных)')),
        ),
      );
    }
  };

  // --- Статусы товара на ПВЗ (ТЗ 3.3, демо) ---
  BUILD.pvz = (el) => {
    dropTables(el);
    const j = S.journey;
    if (!j) return fill(el, h('section.card.spot.shk-tcard', skeleton(5)));
    const r = D.rng(seed + 11);
    const pv = j.pvz;
    const office = pv ? blockName(pv.block) || `ПВЗ ${pv.mx}` : `ПВЗ ${pick(r, ['Минск Ленина 5', 'Гомель Советская 12', 'Брест Московская 7'])}`;
    const oid = pv ? (pv.mx.match(/\d{5,}/) || ['50138099'])[0] : String(50000000 + Math.floor(r() * 99999));
    const cc = countryOf(pv?.block || office) || 'by';
    const t0 = pv ? pv.ms : baseMs() - 36e5 * 30;
    const rid = S.card.r?.rid || 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r';
    const sticker = stickersOf().slice(-1)[0] || shk;
    const steps = [
      ['Принят на ПВЗ', 0, 'ORG', 'A-12', 0, ''],
      ['Готов к выдаче', 36e5 * 2, 'ORG', 'A-12', 0, ''],
      ['Клиент принял заказ', 864e5 * 1.4, 'ORS', 'Выдача', 1190, 'Онлайн'],
      ['Возврат с ПВЗ', 864e5 * 3, 'OPS', 'B-03', 1190, 'Онлайн'],
      ['Передан в обратную логистику', 864e5 * 3.2, 'OPS', 'B-03', 0, ''],
    ].slice(0, 3 + Math.floor(r() * 3));
    const rows = steps.map(([st, off, code, cell, price], i) => ({ ms: t0 + off, st, code, cell, price, pay: 'CASH', i, office, oid, rid, sticker, p: person(i + 40, cc), client: String(7000000 + Math.floor(r() * 2999999)), scan: String(Math.floor(r() * 9e11)).padStart(12, '3'), src: pick(r, ['ПВЗ-терминал', 'Приложение курьера', 'WMS']) }));
    const cols = [
      { id: 'pvz', label: 'МХ / ПВЗ', prio: 2, min: 130, filter: 1, render: (x) => h('span.blk', flag(cc), h('span', x.office, h('div.sub', 'ID ' + x.oid))) },
      { id: 'dt', label: 'Дата, время', prio: 1, min: 92, nw: 1, render: (x) => dt2(dtStr(x.ms)) },
      { id: 'sid', label: 'ID статуса', prio: 6, min: 50, nw: 1, render: (x) => h('span.code.sid', String(statusNo(x.code))) },
      { id: 'st', label: 'Статус', prio: 1, min: 130, filter: 1, render: (x) => h('div.st-cell', statusPill(x.code, ''), h('div.sub.st-d', x.st)) },
      { id: 'emp', label: 'ID сотрудника / контрагент', prio: 3, min: 160, nw: 1, render: (x) => whoCell(x.p, x.ms) },
      { id: 'user', label: 'User ID', prio: 8, min: 70, nw: 1, render: (x) => h('span.code', String(2000000 + (Number(x.p.id) % 900000))) },
      { id: 'rid', label: 'rid / srid / item_uid', prio: 4, min: 130, nw: 1, render: (x) => h('span.cell-cp', h('a.code.rid', { href: `#/rid/${enc(x.rid)}` }, x.rid.slice(0, 8) + '…' + x.rid.slice(-4)), copyBtn(x.rid)) },
      { id: 'sticker', label: 'ВБ стикер', prio: 5, min: 96, nw: 1, render: (x) => h('span.cell-cp', h('span.code', x.sticker), copyBtn(x.sticker)) },
      { id: 'cell', label: 'Ячейка', prio: 3, min: 54, nw: 1, render: (x) => h('span.code', x.cell) },
      { id: 'price', label: 'Цена', prio: 4, min: 64, nw: 1, num: 1, render: (x) => (x.price ? num(x.price) : dot()) },
      { id: 'cur', label: 'Валюта', prio: 7, min: 56, nw: 1, render: (x) => (x.price ? D.curOf(cc) : dot()) },
      { id: 'pay', label: 'Тип оплаты', prio: 6, min: 80, nw: 1, filter: 1, render: (x) => x.pay || dot() },
      { id: 'barcode', label: 'Баркод', prio: 9, min: 100, nw: 1, render: (x) => h('span.code', String(2000000000000 + (hash32(x.sticker + x.i) % 999999999999))) },
      { id: 'client', label: 'Id клиента', prio: 7, min: 80, nw: 1, render: (x) => h('span.cell-cp', h('span.code', x.client), copyBtn(x.client)) },
      { id: 'scan', label: 'Скан код', prio: 9, min: 100, nw: 1, render: (x) => h('span.code', x.scan) },
      { id: 'shkc', label: 'ШК код', prio: 8, min: 100, nw: 1, render: () => h('span.code', shk) },
    ];
    const tbl = tabTable({ key: 'shk-pvz', cols, rows, max: '60vh', empty: 'Нет данных' });
    fill(el, tabCard('Статусы товара на ПВЗ', 'pin', tbl, demoTag()));
  };

  // --- Отметки брака (ТЗ 3.4, демо) ---
  BUILD.defect = (el) => {
    dropTables(el);
    const r = D.rng(seed + 23);
    const n = 2 + Math.floor(r() * 2);
    const base = baseMs();
    const reasons = ['Повреждение упаковки', 'Брак производителя', 'Недокомплект', 'Следы вскрытия', 'Не соответствует описанию'];
    const rows = Array.from({ length: n }, (_, i) => ({
      ms: base - 864e5 * (n - i) * 2, p: person(i + 3), reason: reasons[(seed + i) % reasons.length], cm: pick(r, ['Фото приложено', 'Передано на проверку', 'Подтверждено старшим']),
      oid: String(50138000 + ((seed + i * 17) % 999)), srid: `mp.${(0x1000000 + hash32(shk + i)).toString(16).padStart(8, '0')}${(hash32(shk + 'x' + i) >>> 0).toString(16)}.r`, media: 2 + (i % 2),
    }));
    const cols = [
      { id: 'oid', label: 'ID офиса', prio: 3, min: 80, nw: 1, filter: 1, render: (x) => h('span.cell-cp', h('span.code', x.oid), copyBtn(x.oid)) },
      { id: 'shk', label: 'ШК', prio: 2, min: 100, nw: 1, render: () => h('span.cell-cp', h('span.code', shk), copyBtn(shk)) },
      { id: 'type', label: 'Тип брака', prio: 1, min: 130, filter: 1, render: (x) => chip(x.reason, { tone: 'alarm' }) },
      { id: 'cm', label: 'Комментарий', prio: 4, min: 130, render: (x) => x.cm },
      { id: 'emp', label: 'ID сотрудника', prio: 2, min: 160, nw: 1, render: (x) => whoCell(x.p, x.ms) },
      { id: 'fio', label: 'ФИО', prio: 5, min: 120, render: (x) => whoFio(x.p) },
      { id: 'dt', label: 'Дата создания', prio: 1, min: 92, nw: 1, render: (x) => dt2(dtStr(x.ms)) },
      {
        id: 'media', label: 'Медиа', prio: 1, min: 150, nw: 1,
        render: (x, i) => {
          const list = Array.from({ length: x.media }, (_, k) => ({ src: mediaArt(i + k), cap: `${x.reason} · ${dtStr(x.ms).slice(0, 16)} · фото ${k + 1}` }));
          return h('span.media-row', list.map((m, k) => h('button.media-th', { type: 'button', title: 'Увеличить', on: { click: () => lightbox(list, k) } }, h('img', { src: m.src, alt: '' }))));
        },
      },
      { id: 'srid', label: 'SRID', prio: 6, min: 130, nw: 1, render: (x) => h('span.cell-cp', h('a.code.rid', { href: `#/rid/${enc(x.srid)}` }, x.srid.slice(0, 10) + '…'), copyBtn(x.srid)) },
    ];
    const tbl = tabTable({ key: 'shk-defect', cols, rows, max: '60vh', empty: 'Отметок брака по этому ШК нет' });
    fill(el, tabCard('Информация об отметках брака', 'alert', tbl, demoTag()));
  };

  // --- История RID (ТЗ 3.5): реальный RID + демо-журнал ---
  let ridSub = 'hist';
  BUILD.rid = (el) => {
    dropTables(el);
    const rid = S.card.r?.rid || '';
    if (S.card.state === 'run' || S.card.state === 'idle') return fill(el, h('section.card.spot.shk-tcard', tabHead('История RID', 'cart'), skeleton(4)));
    if (!rid) return fill(el, h('section.card.spot.shk-tcard', tabHead('История RID', 'cart'), emptyState('RID по этому ШК не найден', { icon: 'cart' })));
    const base = baseMs();
    const r = D.rng(seed + 31);
    const offices = D.OFFICES.filter((x) => x.cc === 'by');
    const seq = ['Заказан', 'Сборка на складе', 'Передан в доставку', 'Прибыл на ПВЗ', 'Доставлен'];
    const hist = seq.map((st, i) => ({ ms: base - 864e5 * (seq.length - i), st, off: pick(r, offices), dst: offices[(i + 1) % offices.length], p: person(i + 20), pay: i ? 'Онлайн' : 'Онлайн', dl: 'ПВЗ' }));
    const hc = [
      { id: 'id', label: 'ID товара', prio: 4, min: 100, nw: 1, render: () => h('span.cell-cp', h('span.code', shk), copyBtn(shk)) },
      { id: 'st', label: 'Статус', prio: 1, min: 120, filter: 1, render: (x) => h('b', x.st) },
      { id: 'off', label: 'Офис', prio: 2, min: 120, filter: 1, render: (x) => h('span.blk', flag(x.off.cc), x.off.short) },
      { id: 'dst', label: 'Офис назначения', prio: 3, min: 120, filter: 1, render: (x) => h('span.blk', flag(x.dst.cc), x.dst.short) },
      { id: 'emp', label: 'Сотрудник', prio: 3, min: 160, nw: 1, render: (x) => whoCell(x.p, x.ms) },
      { id: 'dt', label: 'Дата, время', prio: 1, min: 92, nw: 1, render: (x) => dt2(dtStr(x.ms)) },
      { id: 'pay', label: 'Тип оплаты', prio: 5, min: 80, nw: 1, render: (x) => x.pay },
      { id: 'dl', label: 'Тип доставки', prio: 6, min: 80, nw: 1, render: (x) => x.dl },
    ];
    const srid = hist.map((x, i) => ({ ms: x.ms + 6e5, ev: ['Создан', 'Присвоен', 'Отправлен', 'Принят', 'Доставлен'][i], src: 'SRID трекер', off: x.off }));
    const sc = [
      { id: 'dt', label: 'Дата, время', prio: 1, min: 92, nw: 1, render: (x) => dt2(dtStr(x.ms)) },
      { id: 'ev', label: 'Событие', prio: 1, min: 120, filter: 1, render: (x) => h('b', x.ev) },
      { id: 'off', label: 'Офис', prio: 2, min: 120, filter: 1, render: (x) => h('span.blk', flag(x.off.cc), x.off.short) },
      { id: 'src', label: 'Источник', prio: 3, min: 100, filter: 1, render: (x) => x.src },
    ];
    const nnsz = hist.slice(0, 3).map((x, i) => ({ ms: x.ms + 12e5, ev: ['Проверка ННСЗ', 'Подтверждение', 'Закрыто'][i], off: x.off, src: 'ННСЗ' }));
    const tbl = ridSub === 'hist' ? tabTable({ key: 'shk-rid-h', cols: hc, rows: hist, max: '60vh' }) : tabTable({ key: 'shk-rid-' + ridSub, cols: sc, rows: ridSub === 'srid' ? srid : nnsz, max: '60vh' });
    const seg = segmented({ items: [{ id: 'hist', label: 'История' }, { id: 'srid', label: 'История SRID трекер' }, { id: 'nnsz', label: 'История ННСЗ' }], value: ridSub, onChange: (v) => ((ridSub = v), BUILD.rid(el)) });
    const head = h('div.hs-bar', h('span.cell-cp.rid-box', h('small', 'RID'), h('a.code.rid', { href: `#/rid/${enc(rid)}` }, rid), copyBtn(rid)), h('span.grow'), seg);
    const pane = h('section.card.spot.flush.hs-card.shk-tcard', tabHead('История RID', 'cart', demoTag()), head, h('div.shk-tbody', tbl.wrap));
    fill(el, pane);
  };

  // --- Посылка AliExpress (ТЗ 3.6, демо) ---
  BUILD.ali = (el) => {
    const r = D.rng(seed + 47);
    if (!(S.card.r?.ali ?? !(seed % 2))) return fill(el, h('section.card.spot.shk-tcard', tabHead('Посылка AliExpress', 'package', demoTag()), emptyState('Связанной посылки AliExpress нет', { icon: 'package' })));
    const base = baseMs();
    const ord = '8' + String(Math.floor(r() * 1e15)).padStart(15, '0');
    const trk = 'LP' + String(Math.floor(r() * 1e14)).padStart(14, '0') + 'RU';
    const steps = [['Заказ оформлен', 14], ['Передан перевозчику', 11], ['Таможенное оформление', 8], ['Прибыл на сортировочный центр', 4], ['Принят на склад WB', 1]];
    const cur = 4;
    const kv = h('dl.kv.shk-kv.ali-kv');
    const add = (k, v) => kv.append(h('dt', k), h('dd', v));
    add('Заказ AliExpress', h('span.cell-cp', h('span.code', ord), copyBtn(ord)));
    add('Трек-номер', h('span.cell-cp', h('span.code', trk), copyBtn(trk)));
    add('ШК товара', h('span.cell-cp', h('span.code', shk), copyBtn(shk)));
    add('Статус', chip('Принят на склад WB', { tone: 'route' }));
    add('Логистика', 'AliExpress Standard · СЦ Минск Привольный');
    add('Дата заказа', dtStr(base - 864e5 * 14).slice(0, 16));
    add('Вес посылки', `${(0.4 + r() * 1.8).toFixed(2)} кг`);
    add('Комментарий', h('span', pick(r, ['Посылка вскрыта, вложение на месте', 'Без повреждений', 'Упаковка помята, товар цел', 'Вес совпадает с декларацией'])));
    const tl = h('ol.ali-tl', ...steps.map(([s, d], i) => h('li' + (i <= cur ? '.on' : '') + (i === cur ? '.cur' : ''), h('i'), h('div', h('b', s), h('span.sub', dtStr(base - 864e5 * d).slice(0, 16))))));
    fill(el, h('section.card.spot.flush.hs-card.shk-tcard', tabHead('Посылка AliExpress', 'package', demoTag()), h('div.ali-grid', h('div.shk-tbody', kv), h('div.ali-t', tl))));
  };

  // ---------- Загрузка ----------
  function paintAll() {
    const bad = S.state === 'error';
    errHost.hidden = !bad;
    body.hidden = bad;
    if (bad) fill(errHost, h('div.card', h('div.card-b', errorState(S.err, () => load(true)))));
    paintHero();
    if (bad) return;
    paintRails();
    paintPick();
    paintNear();
    paintOrder();
    applyTable();
    repaintTabs();
    BUILD.card && built.card && BUILD.card(built.card);
  }

  function prepare(r) {
    S.rows = r.wo?.rows || [];
    S.header = r.wo?.header || {};
    S.name = S.header.name || S.name || '';
    S.journey = journeyOf(S.rows);
    S.tableRows = S.journey.stops.flatMap((s) => s.rows.map((row) => ({ ...row, _stop: s.id }))).sort((a, b) => a.ms - b.ms);
    S.retape = retapeEvents(S.tableRows);
    const lp = S.journey.lastPick;
    if (lp && !S.tableRows.some((r) => r.mark === 'pick')) {
      const hit = S.tableRows.find((r) => r.ms === lp.ms && r.status === lp.status && r.mx === lp.mx);
      if (hit) hit.mark = 'pick';
    }
  }

  async function load(force) {
    S.state = 'loading';
    S.stop = null;
    S.near = { state: 'idle', r: null, vols: {}, around: null };
    S.cam = { key: '', hits: [] };
    camCard.hidden = true;
    if (!S.journey) {
      paintHero();
      paintPick();
      paintNear();
      rails.forEach((r) => r.skel());
      histTbl.setRows([]);
    }
    const key = 'shk-single:' + shk;
    if (force) uncache(key);
    loadCard(force);
    const r = await cached(key, 120e3, () => send({ type: 'view-ticket', shk, single: true }, 120000));
    if (!alive()) return;
    if (!r?.ok) {
      S.state = 'error';
      S.err = r;
      S.journey = null;
      paintAll();
      return;
    }
    S.state = 'ok';
    prepare(r);
    ctx.title?.(`ШК ${shk}${S.name ? ' · ' + S.name : ''}`);
    paintAll();
    loadNear(force);
    loadCam();
    const want = query?.get?.('tab');
    if (want && want !== S.tab && TABS.some((x) => x.id === want)) setTab(want);
  }

  // ---------- Клавиатура: Esc — из вкладки в «Историю», затем снимает фильтр станции ----------
  const onKey = (e) => {
    if (!active() || e.key !== 'Escape' || e.defaultPrevented) return;
    if (e.target?.closest?.('input, textarea, select')) return;
    if (S.tab !== 'hist') {
      e.preventDefault();
      e.stopPropagation();
      setTab('hist');
    } else if (S.stop) {
      e.preventDefault();
      e.stopPropagation();
      toggleStop(S.stop);
    }
  };
  window.addEventListener('keydown', onKey, true);
  cleanups.push(() => window.removeEventListener('keydown', onKey, true));

  paintHero();
  paintPick();
  paintNear();
  paintOrder();
  paintTabs();
  rails.forEach((r) => r.skel());
  ctx.title?.(`ШК ${shk}`);
  load(false);

  return () => {
    dead = true;
    for (const t of tables) t.dispose?.();
    closePop();
    for (const fn of cleanups) {
      try {
        fn();
      } catch (e) {
        console.error(e);
      }
    }
  };
}
