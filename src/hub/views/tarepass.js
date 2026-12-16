// История тары (ТЗ стр. 5): ввод тары + тип, паспорт (дата, МХ, блок, ответственный, декларации),
// наполнение, ПЛ (попутные тары, маршрут), история декларации.
// Данные тары берутся из реального снимка box.js (setReal), недостающее — демо.
import { h, icon, flag, chip, segmented, copyBtn, tabs, table, router, prefs } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import * as C from '../core.js';
import * as P from '../people.js';
import { personBadge, countryBlock } from '../people.js';

const TYPES = {
  TBX: ['Передача', 'коробка для передачи между складами'],
  CON: ['Контейнер', 'контейнер / сетка'],
  BOX: ['Короб', 'картонный короб'],
  MPB: ['Мешок', 'мешок / полибокс'],
  PLT: ['Паллета', 'паллета с грузом'],
};
const CUR = { by: ['BYN', 'Br'], kz: ['KZT', '₸'], kg: ['KGS', 'сом'], am: ['AMD', '֏'], ru: ['RUB', '₽'], uz: ['UZS', 'сум'] };
const STATE_LBL = { pvz: 'На ПВЗ', sold: 'Продан', transit: 'В пути', moved: 'В другой таре', lost: 'Списан', nohist: 'Нет истории', checking: 'Проверка' };
const STREETS = ['ул. Советская', 'пр. Независимости', 'ул. Ленина', 'ул. Мира', 'ул. Гагарина', 'пр. Победы'];
const CARRIERS = ['ООО «Транслогистик»', 'ИП «Авто-Экспресс»', 'ЗАО «Магистраль»', 'ООО «ГрузовичкоФ»'];
const pad = (n) => String(n).padStart(2, '0');
const fmt = (ms) => { const d = new Date(ms); return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
const CODE = { by: 'BYN', ru: 'RUB', kz: 'KZT', kg: 'KGS', am: 'AMD', uz: 'UZS', tj: 'TJS', ge: 'GEL' };
const num = (n) => Math.round(n * 100) / 100 === Math.round(n) ? Math.round(n).toLocaleString('ru-RU') : (Math.round(n * 100) / 100).toLocaleString('ru-RU');
/** Сумма списания: флаг страны + число + код валюты («🇰🇿 5 000 KZT»). Ядро (core.money) приоритетнее */
export function mny(amount, cc) {
  if (typeof C.money === 'function') return C.money(amount, cc);
  return h('span.money', flag(cc), h('b', num(amount)), ' ', h('small', CODE[cc] || ''));
}
const money = mny;
/** ссылка на сущность: новая вкладка браузера */
export const A = (path, cls, ...kids) => h('a' + (cls ? '.' + cls : ''), { href: '#' + path, target: '_blank', rel: 'noopener' }, ...kids);
/** виджет сотрудника: ID копируется, ⋯ меню (фото / СКУД / пики / история) — people.personBadge */
export const empW = (id, o = {}) => personBadge(id, { ...o, link: o.link ?? true });
/** виджет тары: ID копируется, ⋯ меню (декларации / товары / открыть) */
export function tareW(tare, o = {}) {
  if (typeof P.tareBadge === 'function') return P.tareBadge(tare, o);
  const q = (x) => '#/box/' + encodeURIComponent(tare) + '?' + new URLSearchParams({ ...(o.type ? { type: o.type } : {}), ...(o.at ? { at: o.at } : {}), ...x }).toString();
  return h('span.tw', h('a.code', { href: q({}), target: '_blank', rel: 'noopener', 'data-copy': String(tare), title: 'Нажмите, чтобы скопировать' }, String(tare)),
    h('a.tw-more', { href: q({ tab: 'decl' }), target: '_blank', rel: 'noopener', title: 'Декларации' }, '⋯'));
}
/** таблица: вторичные колонки (sec) скрываются на узком экране, фильтр только у колонок с filter:true */
export function tune(wrap, cols) {
  const ths = wrap.querySelectorAll('thead th');
  cols.forEach((c, i) => {
    const th = ths[i];
    if (!th) return;
    if (c.filter) th.setAttribute('data-filter', '');
    if (c.sec) th.classList.add('sec');
    if (c.sec) wrap.querySelectorAll(`tbody tr > :nth-child(${i + 1})`).forEach((td) => td.classList.add('sec'));
  });
  wrap._cols = cols;
  const orig = wrap.setRows;
  if (orig && !wrap._tuned) {
    wrap._tuned = true;
    wrap.setRows = (rs) => { orig(rs); cols.forEach((c, i) => c.sec && wrap.querySelectorAll(`tbody tr > :nth-child(${i + 1})`).forEach((td) => td.classList.add('sec'))); };
  }
  return wrap;
}
const hash = (s) => { let x = 7; for (const c of String(s)) x = (Math.imul(x, 31) + c.charCodeAt(0)) >>> 0; return x; };
const officeByName = (name) => {
  const m = String(name || '').match(/ID:\s*(\d+)/);
  return (m && D.OFFICES.find((o) => String(o.id) === m[1])) || D.OFFICES.find((o) => name && String(name).includes(o.short)) || null;
};
const parseMs = (s) => {
  const m = String(s || '').match(/(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  return m ? Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +(m[6] || 0)) : 0;
};

// детерминированные данные по номеру тары и типу
function build(tare, type, at) {
  const r = D.rng(Number(String(tare).replace(/\D/g, '').slice(-9)) + type.charCodeAt(0) * 7);
  const int = (a, b) => a + Math.floor(r() * (b - a + 1));
  const office = D.OFFICES[int(0, 3)];
  const dest = D.OFFICES[int(0, D.OFFICES.length - 1)];
  const cap = { TBX: 60, CON: 220, BOX: 40, MPB: 90, PLT: 400 }[type];
  const items = int(Math.round(cap * 0.3), cap);
  const lost = r() < 0.2 ? items : r() < 0.35 ? 0 : int(1, Math.max(1, Math.round(items * 0.4)));
  const base = (Number(at) || Date.UTC(2026, 11, 8, 6, 0)) - int(1, 4) * 36e5 * 6;
  const hr = 36e5;
  const steps = [
    ['Создана', base], ['Наполнена', base + int(1, 3) * hr], ['Погружена', base + int(4, 7) * hr], ['Выгружена', base + int(9, 20) * hr],
    [lost >= items ? 'Списана' : 'На ПВЗ', base + int(22, 40) * hr],
  ];
  const cc = office.cc;
  const pl = String(int(40, 99) * 1e6 + int(100000, 999999));
  // попутные тары того же ПЛ
  const mates = Array.from({ length: int(3, 6) }, (_, i) => {
    const t = ['TBX', 'TBX', 'CON', 'BOX', 'MPB'][int(0, 4)];
    const n = t === 'CON' ? `100${int(1000000, 9999999)}` : String(int(4e9, 5.9e9) + i);
    return { tare: n, type: t, items: int(6, 80), lost: r() < 0.3 ? int(1, 5) : 0, dest: D.OFFICES[int(0, D.OFFICES.length - 1)] };
  });
  const decl = Array.from({ length: int(2, 3) }, (_, i) => ({ start: base + i * int(3, 9) * hr, qty: Math.max(1, Math.round(items * (0.3 + 0.35 * i))), emp: int(3000000, 7999999), office: i ? D.OFFICES[int(0, 3)] : office }));
  return {
    type, office, dest, items, cap, lost, sum: lost * int(900, 5200) + int(0, 99), cc, steps, mates, decl, base,
    mx: `${office.short.slice(0, 3).toUpperCase()}.${int(1, 12)}.${int(1, 40)}`,
    pl,
    carrier: { name: CARRIERS[int(0, 3)], id: int(10000, 99999), plate: `${int(1000, 9999)} ${'ABEHKMOPCTX'[int(0, 10)]}${'ABEHKMOPCTX'[int(0, 10)]}-${int(1, 7)}`, cc: office.cc },
    street: STREETS[int(0, 5)] + ', ' + int(1, 120),
    volume: Math.round((items / cap) * 100),
    emp: int(3000000, 7999999),
  };
}

function verdict(d) {
  if (d.lost <= 0) return ['no', 'Не утеряна', 'check'];
  if (d.lost >= d.items) return ['all', 'Вся коробка утеряна', 'alert'];
  return ['part', 'Утеряна частично', 'alert'];
}

export function tarePassport(tare, { type, at, fromRow, tab } = {}) {
  let cur = TYPES[type] ? type : 'CON';
  let sec = tab === 'pl' ? 'pl' : 'decl';
  let openDeclKey = '';
  let real = null; // {items, lost, rows, decls, decl}
  let draft = null; // {tare, type} в поле ввода
  const root = h('section.card.tpass');

  const go = (v, ty) => {
    v = String(v || '').replace(/\D/g, '');
    if (!v) return;
    router.go(`/box/${encodeURIComponent(v)}?type=${ty}`);
  };

  const paint = () => {
    const hadFocus = document.activeElement?.classList?.contains('tp-in') && root.contains(document.activeElement);
    const d = build(tare, cur, at);
    const rows = real?.rows?.length ? real.rows : null;
    const cc0 = d.cc;
    // реальные цифры из снимка box.js: наполнение и списание
    if (real && real.items > 0) {
      const avg = d.lost ? d.sum / d.lost : 2400;
      d.items = real.items;
      d.lost = Math.min(real.items, real.lost);
      d.sum = Math.round(d.lost * avg);
      d.cap = Math.max(d.cap, d.items);
      d.volume = Math.round((d.items / d.cap) * 100);
      d.steps[d.steps.length - 1][0] = d.lost >= d.items ? 'Списана' : 'На ПВЗ';
    }
    // строки наполнения (реальные или демо) с ценой, ПВЗ, заказом
    const price = (id) => 450 + (hash(id) % 4800);
    const list = rows
      ? rows.map((x) => {
          const pvzId = x.arrival?.pvzId || '';
          const wo = x.state === 'lost';
          return { id: x.id, name: x.name || '', state: x.state, vol: x.volume || 0, price: price(x.id), pvz: pvzId, wo, active: x.state === 'transit' || x.state === 'pvz', ms: parseMs(x.dtIn) };
        })
      : Array.from({ length: d.items }, (_, i) => {
          const rr = D.rng(hash(tare + ':' + i));
          const wo = i < d.lost;
          const st = wo ? 'lost' : ['pvz', 'pvz', 'sold', 'transit'][Math.floor(rr() * 4)];
          return { id: String(50000000000 + hash(tare + i) % 8999999999), name: '', state: st, vol: 300 + Math.floor(rr() * 4200), price: price(tare + i), pvz: st === 'lost' ? '' : String(d.dest.id) + '0' + (i % 9), wo, active: st === 'transit' || st === 'pvz', ms: d.base + i * 41e3 };
        });
    const woSum = list.filter((x) => x.wo).reduce((a, x) => a + x.price, 0);
    if (rows) d.sum = woSum;
    const [vk, vt, vi] = verdict(d);

    // декларации: реальные или демо
    const decls = real?.decls?.length
      ? real.decls.map((x) => ({ key: x.key, ms: parseMs(x.start) || x.startMs || 0, qty: x.qty, emp: x.emp, block: x.block, cov: x.covering, mx: x.mx }))
      : d.decl.map((x, i) => ({ key: `demo-${i}`, ms: x.start, qty: x.qty, emp: x.emp, block: `${x.office.name} ID: ${x.office.id}`, cov: i === d.decl.length - 1, mx: d.mx, demo: true }));
    const dcl = real?.decl && real.decls?.length ? real.decls.find((x) => x.key === real.decl.key) || real.decl : null;
    const created = dcl ? parseMs(dcl.start) || dcl.startMs || d.steps[0][1] : d.steps[0][1];
    if (dcl) { const sh = created - d.steps[0][1]; d.steps.forEach((x) => { x[1] += sh; }); }
    const mx = dcl?.mx || d.mx;
    const blockTxt = dcl?.block || `${d.office.name} ID: ${d.office.id}`;
    const blockOff = officeByName(blockTxt) || d.office;
    const emp = dcl?.emp || d.emp;
    const cc = blockOff.cc || cc0;
    const cur$ = CUR[cc] || CUR.by;

    // ---- форма ввода
    draft = draft || { tare: '', type: cur };
    const inp = h('input.input.tp-in', { type: 'text', inputmode: 'numeric', placeholder: 'Номер тары', 'aria-label': 'Номер тары', value: draft.tare, on: { input: () => { draft.tare = inp.value; }, keydown: (e) => e.key === 'Enter' && go(inp.value || tare, tseg.value) } });
    const tseg = segmented({ items: Object.keys(TYPES).map((id) => ({ id, label: id })), value: cur, onChange: (v) => { cur = v; draft.type = v; if (!draft.tare.trim() || draft.tare.replace(/\D/g, '') === String(tare)) go(tare, v); else paint(); } });
    const form = h('form.tp-form', { on: { submit: (e) => { e.preventDefault(); go(inp.value || tare, tseg.value); } } },
      h('label.tp-fl', icon('search', 15), inp),
      tseg,
      h('button.btn.btn-sm.btn-primary', { type: 'submit' }, 'Найти'),
    );

    const gauge = h('div.tp-gauge', h('i', { style: { '--w': d.volume + '%' } }));
    const cnt = h('b.tp-big', '0');
    const sum = h('b.tp-big', '0');
    const lost = h('b.tp-big', '0');
    const kv = (label, ...kids) => h('div.tp-kv', h('small', label), h('div', ...kids));

    const stats = h('div.tp-stats',
      h('div.tp-s', h('small', 'Наполнение'), h('div.tp-row', cnt, h('span', `/ ${d.cap} шт`)), gauge, h('small.tp-sub', `Заполнено на ${d.volume}%`)),
      h('div.tp-s', h('small', 'Товаров в списании'), h('div.tp-row', lost, h('span', `из ${d.items}`)), h('span.tp-verdict.v-' + vk, icon(vi, 14), vt)),
      h('div.tp-s', h('small', 'Сумма списанных товаров'), h('div.tp-row', sum, h('span', cur$[0])), h('small.tp-sub', rows ? 'цены по сайту — демо' : 'из короба, по сайту')),
    );

    // 1.1–1.5 паспорт тары
    const declLast = decls.length ? decls[decls.length - 1] : null;
    const info = h('div.tp-info',
      kv('Создана / обработана', h('b', fmt(created)), fromRow && at ? h('span.tp-mut', 'строка: ' + fmt(at)) : null),
      kv('МХ тары', h('b.code', mx), copyBtn(mx)),
      kv('Блок', flag(cc), h('b', blockTxt)),
      kv('Ответственный', personBadge(emp, { cc, name: D.empInfo(emp, { cc }).name, link: true })),
      kv('История декларации', h('b', decls.length ? `${decls.length} шт` : 'нет'), declLast ? h('span.tp-mut', `последняя: ${fmt(declLast.ms)}`) : null, decls.length ? h('a.tp-link', { href: '#', on: { click: (e) => { e.preventDefault(); sec = 'decl'; tb.set('decl', true); show(); } } }, 'смотреть') : null),
      kv('ПЛ', h('a.tp-link', { href: '#/ws/' + d.pl }, icon('route', 13), d.pl), copyBtn(d.pl)),
      kv('Перевозчик', flag(d.carrier.cc), d.carrier.cc !== D.contour() ? h('button.tp-carr', { type: 'button', title: 'Другой контур', on: { click: () => countryBlock(d.carrier.name, 'carrier') } }, d.carrier.name) : h('b', d.carrier.name), h('span.tp-mut', `ID ${d.carrier.id} · ТС ${d.carrier.plate}`)),
      kv('Назначение', flag(d.dest.cc), h('b', `ПВЗ ${d.dest.id}${String(d.dest.id).slice(-2)}`), h('span.tp-mut', d.street)),
    );

    // ---- 2. наполнение
    const cols = [
      { label: 'ШК', render: (x) => h('a.code', { href: '#/shk/' + x.id }, x.id) },
      { label: 'Товар', prio: 2, render: (x) => x.name || h('span.tp-mut', '—') },
      { label: 'Статус', filter: true, render: (x) => h('span.tp-st.s-' + x.state, STATE_LBL[x.state] || x.state) },
      { label: 'Объём, мл', num: true, render: (x) => x.vol ? x.vol.toLocaleString('ru-RU') : '—' },
      { label: 'Сумма', num: true, render: (x) => money(x.price, cc) },
      { label: 'ПВЗ назначения', filter: true, prio: 2, render: (x) => x.pvz ? h('span', h('b', x.pvz), ' ', h('span.tp-mut', STREETS[hash(x.pvz) % 6])) : h('span.tp-mut', '—') },
      { label: 'ПЛ', prio: 3, render: () => h('a.tp-link', { href: '#/ws/' + d.pl }, d.pl) },
      { label: 'Перевозчик', prio: 3, filter: true, render: () => d.carrier.name },
      { label: 'Заказ', filter: true, prio: 2, render: (x) => h('span.tp-ord' + (x.active ? '.on' : ''), x.active ? 'активный' : 'не активный') },
    ];
    const fillT = table({ cols, rows: list, rowClass: (x) => (x.wo ? 'tp-wo' : ''), max: '430px', empty: 'В таре нет товаров' });
    const fillSec = h('div.tp-sec',
      h('div.tp-sbar',
        h('span.tp-sc', h('b', String(list.length)), ' ШК в таре'),
        h('span.tp-sc.wo', h('i'), h('b', String(list.filter((x) => x.wo).length)), ' списано на ', h('b', money(woSum || d.sum, cc))),
        h('span.tp-sc.ok', h('i'), h('b', String(list.filter((x) => !x.wo).length)), ' без списания'),
        h('span.tp-mut', rows ? 'цены — демо-значения' : 'демо-данные'),
      ),
      fillT,
    );

    // ---- 3. ПЛ
    const nodes = [
      { t: 'Погрузка', o: blockOff, ms: d.steps[2][1] },
      ...(d.dest.id !== blockOff.id && D.OFFICES[(hash(d.pl) % 3) + 1].id !== blockOff.id ? [{ t: 'Транзит', o: D.OFFICES[(hash(d.pl) % 3) + 1], ms: d.steps[2][1] + 4 * 36e5 }] : []),
      { t: 'Разгрузка', o: d.dest, ms: d.steps[3][1] },
    ];
    const route = h('ol.tp-route', ...nodes.map((n, i) => h('li', { style: { '--i': i } }, h('i', flag(n.o.cc) || icon('globe', 14)), h('b', n.o.name), h('small', n.t + ' · ' + fmt(n.ms)))));
    const mateT = table({
      cols: [
        { label: 'Тара', render: (m) => tareW(m.tare, { type: m.type, at: d.steps[2][1] }) },
        { label: 'Тип', filter: true, render: (m) => h('span.tp-abbr.sm.t-' + m.type, m.type) },
        { label: 'Товаров', num: true, render: (m) => m.items },
        { label: 'Списано', num: true, render: (m) => (m.lost ? h('b.tp-lostn', String(m.lost)) : '0') },
        { label: 'ПВЗ', filter: true, render: (m) => h('span', flag(m.dest.cc), ' ', String(m.dest.id) + '00') },
      ],
      rows: d.mates, max: '300px',
    });
    const plSec = h('div.tp-sec.tp-pl',
      h('div.tp-plh',
        h('div.tp-plc', h('small', 'Путевой лист'), h('a.tp-link', { href: '#/ws/' + d.pl }, icon('route', 14), d.pl), copyBtn(d.pl)),
        h('div.tp-plc', h('small', 'Перевозчик'), flag(d.carrier.cc), h('b', d.carrier.name), h('span.tp-mut', `ТС ${d.carrier.plate}`)),
      ),
      h('small.tp-lt', 'Маршрут'), route,
      h('small.tp-lt', `Попутные тары в этом ПЛ · ${d.mates.length}`), mateT,
      h('span.tp-mut', 'демо-данные: попутные тары и маршрут'),
    );

    // ---- 4. история декларации
    const declT = table({
      cols: [
        { label: 'Открытие тары', render: (x) => h('b', fmt(x.ms)) },
        { label: 'Кол-во единиц', num: true, render: (x) => (x.qty ?? '—') },
        { label: 'Ответственный', render: (x) => (x.emp ? personBadge(x.emp, { cc, name: D.empInfo(x.emp, { cc }).name, link: true }) : '—') },
        { label: 'Блок', filter: true, render: (x) => h('span', flag((officeByName(x.block) || blockOff).cc), ' ', x.block || '—') },
        { label: 'МХ', filter: true, prio: 2, render: (x) => h('span.code', x.mx || mx) },
      ],
      rows: decls,
      rowClass: (x) => (x.cov ? 'tp-cov' : ''),
      onRow: (x) => {
        openDeclKey = openDeclKey === x.key ? '' : x.key;
        paint();
        if (openDeclKey && !x.demo) root.dispatchEvent(new CustomEvent('tare-decl-select', { detail: { key: x.key || '', at: x.ms || 0 } }));
      },
      empty: 'Деклараций нет',
    });
    const declSec = h('div.tp-sec', declT, decls[0]?.demo ? h('span.tp-mut', 'демо-данные') : null);

    if (openDeclKey) {
      const demoOpen = !!decls.find((x) => x.key === openDeclKey)?.demo;
      const expanded = real?.decl?.key === openDeclKey ? rows || [] : demoOpen ? list : [];
      const detail = expanded.length ? table({
        cols: [
          { label: 'Дата', render: (x) => fmt(x.ms || parseMs(x.dtIn) || 0) },
          { label: 'Товар / вложение', render: (x) => h('a.code', { href: '#/shk/' + encodeURIComponent(x.id || '') }, x.id || '—') },
          { label: 'Тип', render: (x) => x.type || 'Товар' },
          { label: 'ВБ стикер', render: (x) => x.sticker || x.id || '—' },
          { label: 'Статус', render: (x) => h('span.tp-st.s-' + (x.state || 'transit'), STATE_LBL[x.state] || x.state || '—') },
          { label: 'Объём (мл)', num: true, render: (x) => x.volume ? Number(x.volume).toLocaleString('ru-RU') : '—' },
        ], rows: expanded,
      }) : h('div.tp-decl-wait', demoOpen ? 'В демо-декларации список товаров недоступен' : real?.decl?.key === openDeclKey ? 'По выбранной декларации товары не найдены' : 'Загружаю товары выбранной декларации…');
      declSec.append(h('section.tp-decl-detail', h('div.tp-decl-detail-h', h('b', `Товары декларации · ${expanded.length}`), h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => { openDeclKey = ''; paint(); } } }, icon('x', 14), 'Закрыть')), detail));
    }
    const panels = { fill: fillSec, pl: plSec, decl: declSec };
    const tb = tabs({ items: [{ id: 'decl', label: 'История декларации', count: decls.length }, { id: 'pl', label: 'ПЛ и маршрут' }, { id: 'fill', label: 'Товары / наполнение', count: list.length }], value: sec, onChange: (id) => { sec = id; show(); } });
    const holder = h('div.tp-panel');
    const show = () => holder.replaceChildren(panels[sec]);
    show();

    const tl = h('ol.tp-tl', ...d.steps.map(([name, ms], i) => h('li' + (i === d.steps.length - 1 ? '.last' : ''), { style: { '--i': i } }, h('i'), h('b', name), h('small', fmt(ms)))));
    root.replaceChildren(
      h('header.card-h.tp-h',
        h('div.tp-ttl', icon('tare', 18), h('b', 'История тары'), h('span.tp-num.code', tare), h('span.tp-abbr.t-' + cur, cur), h('span.tp-tname', h('b', TYPES[cur][0]), h('small', TYPES[cur][1])), real ? null : h('span.tp-demo', 'демо-данные')),
        form,
      ),
      h('div.tp-body', stats, info, h('div.tp-life', h('small.tp-lt', 'Жизненный цикл'), tl)),
      h('div.tp-tabs', tb),
      holder,
    );
    const titleNode = root.querySelector('.tp-ttl > b');
    if (titleNode) titleNode.textContent = 'Информация о таре';
    if (hadFocus) inp.focus();
    countUp(cnt, d.items, { dur: 700 });
    countUp(lost, d.lost, { dur: 700 });
    countUp(sum, d.sum, { dur: 900, format: (v) => Math.round(v).toLocaleString('ru-RU') });
    requestAnimationFrame(() => { gauge.classList.add('on'); tb.set(sec); });
  };
  paint();
  // box бетінің нақты деректері: сан, товарлар тізімі, декларациялар
  root.setReal = (o) => {
    const k = o ? [o.items, o.lost, o.rows?.length || 0, o.decls?.length || 0, o.decl?.key || ''].join(':') : '';
    const same = k === (real ? [real.items, real.lost, real.rows?.length || 0, real.decls?.length || 0, real.decl?.key || ''].join(':') : '');
    if (same && !(openDeclKey && o?.decl?.key === openDeclKey)) return;
    real = o;
    paint();
  };
  return root;
}
