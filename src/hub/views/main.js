// Главная: приветствие, один поиск с типами, быстрые разделы, живые цифры, выбор варианта интерфейса.
import { h, icon, logo, motionOn, prefs, QUERY_KINDS, recent, router, routeFor, toast, flag, segmented } from '../core.js';
import { classifyQuery } from '../../lib/hubcore.js';
import { access, can, contour, COUNTRIES, me, ROLES } from '../demo.js';
import { mountFestive } from './login.js';
import { EXAMPLES, scenLabel } from '../../fx/gen.js';

// ---------- Варианты интерфейса ----------
export const LAYOUTS = [
  { n: 1, name: 'Классика', note: 'Узкая навигация слева' },
  { n: 2, name: 'Минимализм', note: 'Верхнее меню, больше воздуха' },
  { n: 3, name: 'Центр управления', note: 'Панель разделов слева, плотные карточки' },
];
const LKEY = 'imag-site:layout';
export const getLayout = () => {
  let n = 1;
  try {
    n = +localStorage.getItem(LKEY) || 1;
  } catch (e) {
    /* нет хранилища */
  }
  const q = +new URLSearchParams(location.search).get('layout');
  return [1, 2, 3].includes(q) ? q : [1, 2, 3].includes(n) ? n : 1;
};
export function setLayout(n) {
  try {
    localStorage.setItem(LKEY, String(n));
  } catch (e) {
    /* нет хранилища */
  }
  document.documentElement.dataset.layout = String(n);
  dispatchEvent(new CustomEvent('imag-layout', { detail: n }));
}
export const applyLayout = () => (document.documentElement.dataset.layout = String(getLayout()));

// ---------- Проверка запроса по типу (демо-правила) ----------
export const KIND_RU = { shk: 'ШК', tare: 'Тара', emp: 'Сотрудник', ws: 'Путевой лист', mx: 'МХ', rid: 'RID' };
const RULES = {
  shk: { min: 11, max: 13, msg: 'ШК состоит из 11–13 цифр' },
  tare: { min: 8, max: 12, msg: 'Номер тары состоит из 8–12 цифр' },
  emp: { min: 3, max: 8, msg: 'ID сотрудника состоит из 3–8 цифр' },
  ws: { min: 6, max: 10, msg: 'Путевой лист состоит из 6–10 цифр' },
};
// «Тара … не найдена», «Путевой лист … не найден»
const notFoundTitle = (kind, v) => ({ shk: `ШК ${v} не найден`, tare: `Тара ${v} не найдена`, emp: `Сотрудник ${v} не найден`, ws: `Путевой лист ${v} не найден`, mx: `МХ «${v}» не найден`, rid: `RID ${v} не найден` })[kind];
/** → {ok:true,value} | {ok:false, code:'format'|'notfound', msg, title} */
export function checkQuery(kind, raw) {
  const v0 = String(raw ?? '').trim();
  if (!kind || !v0) return { ok: false, code: 'format', title: 'Введите запрос', msg: 'Укажите номер или название и выберите тип.' };
  if (kind === 'mx') {
    const v = v0.replace(/\s+/g, ' ');
    if (!/[A-Za-zА-Яа-яЁё]/.test(v) || v.length < 3) return { ok: false, code: 'format', title: 'Некорректное название МХ', msg: 'Название МХ содержит буквы, например «Сортировка в коробки МИН.2».' };
    return /^zzz|не существует/i.test(v) ? { ok: false, code: 'notfound', title: `МХ «${v}» не найден`, msg: 'Такого места хранения нет в WMS.' } : { ok: true, value: v };
  }
  if (kind === 'rid') {
    if (!/^[A-Za-z]{2,4}\.[\w.\-]{6,}$/.test(v0)) return { ok: false, code: 'format', title: 'Некорректный RID', msg: 'RID имеет вид mp.… или eAF.…' };
    return { ok: true, value: v0 };
  }
  const d = v0.replace(/\s+/g, '');
  const r = RULES[kind];
  if (!/^\d+$/.test(d)) return { ok: false, code: 'format', title: `${KIND_RU[kind]}: только цифры`, msg: r.msg + '.' };
  if (d.length < r.min || d.length > r.max) return { ok: false, code: 'format', title: `Неверная длина (${d.length})`, msg: r.msg + '.' };
  if (/0$/.test(d)) return { ok: false, code: 'notfound', title: notFoundTitle(kind, d), msg: 'Запись с таким номером не найдена. Проверьте цифры или выберите другой тип.' };
  return { ok: true, value: d };
}

// ---------- Быстрые разделы ----------
const SECTIONS = [
  { ic: 'hash', t: 'Информация по ШК', d: 'Маршрут товара, история статусов, пики сотрудника', type: 'shk', c: 'route' },
  { ic: 'link', t: 'Информация по RID', d: 'Заказ, клиент, статусы доставки', type: 'rid', c: 'sold', need: 'rid' },
  { ic: 'box', t: 'Информация по таре', d: 'Содержимое, декларации, кто и что положил', type: 'tare', c: 'transit' },
  { ic: 'truck', t: 'Информация по путевому листу', d: 'Перевозчик, коробки, маршрут', type: 'ws', c: 'beacon' },
  { ic: 'user', t: 'Информация о сотруднике', d: 'Пики, СКУД, история и списания', type: 'emp', c: 'arrive' },
  { ic: 'route', t: 'Отгрузки', d: 'Передачи, путевые листы, перевозчики', href: '#/ship', c: 'cyan' },
  { ic: 'shield', t: 'Управление ролями и группами доступа', d: 'Матрица доступов по ролям и странам', href: '#/roles', c: 'sold', need: 'admin' },
];

// ---------- Поиск ----------
let focusHook = null;
export const focusSearch = (o) => focusHook?.(o);

function searchBox(slot, { onResult }) {
  let forced = '';
  let tareType = 'CON';
  let shkType = 'SHK';
  const input = h('input.ls-input', { type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: 'ШК, тара, сотрудник, путевой лист, МХ или RID', 'aria-label': 'Поиск' });
  const detect = h('span.ls-detect');
  const go = h('button.ls-go', { type: 'button', 'aria-label': 'Найти' }, icon('arrow', 22));
  const chips = h('div.ls-chips');
  const typeBar = h('div.ls-typebar');
  const out = h('div.ls-out', { 'aria-live': 'polite' });
  const fileInput = h('input.ls-file-input', { type: 'file', accept: '.csv,.xlsx', 'aria-label': 'Выбрать файл с ШК' });
  const box = h('div.ls-box', h('span.ls-ico', icon('search', 24)), input, detect, go);
  slot.append(box, typeBar, chips, out, fileInput);
  const openFilePreview = (file, ids, error = '') => {
    const back = h('div.ls-file-back');
    const list = h('div.ls-file-list');
    const close = () => { back.remove(); };
    const draw = () => {
      list.replaceChildren(...ids.map((id, i) => h('div.ls-file-row', h('span', String(i + 1)), h('code', id), h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => (close(), router.go(routeFor('shk', id).replace('?type=SHK', `?type=${shkType}`))) } }, 'Открыть'), h('button.btn.btn-sm.btn-ghost', { type: 'button', 'aria-label': 'Удалить строку', on: { click: () => (ids.splice(i, 1), draw()) } }, '×'))));
      count.textContent = `${ids.length} ШК`;
    };
    const count = h('span.ls-file-count');
    const pane = h('section.ls-file-pane', h('header', h('div', h('h3', 'Предпросмотр файла'), h('span.muted', file.name)), h('button.btn.btn-icon.btn-ghost', { type: 'button', on: { click: close }, 'aria-label': 'Закрыть' }, icon('x', 18))),
      error ? h('p.ls-file-error', error) : null, count, list,
      h('footer', h('span.muted', 'Выберите строку, чтобы открыть её карточку товара'), h('button.btn.btn-ghost', { type: 'button', on: { click: close } }, 'Закрыть')));
    draw(); back.append(pane); back.addEventListener('pointerdown', (e) => e.target === back && close()); document.body.append(back);
  };
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0]; if (!file) return;
    if (/\.csv$/i.test(file.name)) {
      const ids = [...new Set((await file.text()).match(/\b\d{11,13}\b/g) || [])];
      const error = ids.length > 1000 ? `В файле ${ids.length} ШК. Допустимо максимум 1000.` : ids.length ? '' : 'Файл пуст или ШК не найдены.';
      openFilePreview(file, ids.slice(0, 1000), error);
    } else openFilePreview(file, [], 'XLSX выбран. Для чтения таблицы XLSX нужен подключенный импортёр; файл не отправлялся.');
    fileInput.value = '';
  });

  const auto = () => classifyQuery(input.value.trim());
  const paint = () => {
    const raw = input.value.trim();
    const c = auto();
    chips.replaceChildren(
      h('span.ls-lbl', 'Искать как:'),
      ...Object.keys(KIND_RU).map((k) => {
        const on = forced === k;
        const b = h('button.ls-chip' + (on ? '.on' : '') + (!forced && c.kind === k && raw ? '.hint' : ''), { type: 'button', 'aria-pressed': String(on), on: { click: () => ((forced = on ? '' : k), paint(), input.focus()) } }, icon(QUERY_KINDS[k].icon, 15), KIND_RU[k]);
        return b;
      }),
      h('button.ls-chip.ls-file-trigger', { type: 'button', on: { click: () => fileInput.click() } }, icon('table', 15), 'По файлу'),
    );
    typeBar.replaceChildren();
    if (forced === 'tare') {
      typeBar.append(h('span.ls-type-label', 'Тип тары:'), segmented({ items: ['TBX', 'CON', 'BOX', 'MPB', 'PLT'].map((id) => ({ id, label: id })), value: tareType, onChange: (id) => { tareType = id; } }));
    } else if (forced === 'shk') {
      typeBar.append(h('span.ls-type-label', 'Искать по:'), segmented({ items: [{ id: 'SHK', label: 'ШК' }, { id: 'STICKER', label: 'Стикер' }], value: shkType, onChange: (id) => { shkType = id; } }));
    }
    detect.textContent = '';
    if (raw && !forced && c.kind) detect.append(h('span', icon(QUERY_KINDS[c.kind].icon, 14), 'Определено: ' + KIND_RU[c.kind]));
    else if (forced) detect.append(h('span.f', 'Тип: ' + KIND_RU[forced]));
    input.placeholder = forced ? { shk: 'Введите ШК (11–13 цифр)', tare: 'Введите номер тары', emp: 'Введите ID сотрудника', ws: 'Введите номер путевого листа', mx: 'Введите название МХ', rid: 'Введите RID (mp.… или eAF.…)' }[forced] : 'ШК, тара, сотрудник, путевой лист, МХ или RID';
    box.classList.toggle('err', out.firstChild?.classList?.contains('ls-err'));
  };
  const showErr = (kind, res, value) => {
    const nf = res.code === 'notfound';
    const alt = Object.keys(KIND_RU).filter((k) => k !== kind && checkQuery(k, value).ok).slice(0, 3);
    out.replaceChildren(
      h(
        'div.ls-err',
        h('span.ic', icon(nf ? 'search' : 'alert', 22)),
        h('div.tx', h('b', nf ? notFoundTitle(kind, value) : res.title), h('span', res.msg), alt.length ? h('div.alts', 'Попробовать как: ', ...alt.map((k) => h('button', { type: 'button', on: { click: () => ((forced = k), paint(), submit()) } }, KIND_RU[k]))) : null),
      ),
    );
    box.classList.add('err');
    box.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 280 });
  };
  const askType = (value, opts) => {
    out.replaceChildren(
      h('div.ls-ask', h('b', 'Что это за номер?'), h('span', value), h('div.row', ...opts.map((k) => h('button', { type: 'button', on: { click: () => ((forced = k), paint(), submit()) } }, icon(QUERY_KINDS[k].icon, 16), KIND_RU[k])))),
    );
  };
  function submit() {
    const raw = input.value.trim();
    out.replaceChildren();
    box.classList.remove('err');
    if (!raw) {
      showErr('', { code: 'format', title: 'Введите запрос', msg: 'Укажите номер или название и при желании выберите тип.' }, '');
      return;
    }
    let kind = forced;
    if (!kind) {
      const c = auto();
      if (c.ambig) return askType(raw.replace(/\s+/g, ''), [c.kind, ...(c.alts || [])]);
      kind = c.kind;
      if (!kind) return showErr('', { code: 'format', title: 'Тип не определён', msg: 'Выберите тип запроса под строкой поиска.' }, raw);
    }
    const res = checkQuery(kind, raw);
    if (!res.ok) return showErr(kind, res, raw.replace(/\s+/g, ''));
    recent.add(res.value);
    onResult?.(kind, res.value);
    const path = routeFor(kind, res.value);
    router.go(kind === 'tare' ? path.replace('?type=CON', `?type=${tareType}`) : kind === 'shk' ? path.replace('?type=SHK', `?type=${shkType}`) : path);
  }
  input.addEventListener('input', () => (out.replaceChildren(), paint()));
  input.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), submit()));
  go.addEventListener('click', submit);
  paint();
  return {
    input,
    focus({ hint } = {}) {
      if (hint !== undefined) {
        forced = hint && KIND_RU[hint] ? hint : '';
        paint();
      }
      input.focus();
      input.select();
    },
  };
}

// ---------- Живые цифры ----------
const STATS = [];
function spark(vals, c) {
  const w = 120;
  const hh = 34;
  const max = Math.max(...vals);
  const min = Math.min(...vals);
  const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * w).toFixed(1)},${(hh - 3 - ((v - min) / (max - min || 1)) * (hh - 8)).toFixed(1)}`);
  const el = h('span.ls-spark');
  el.innerHTML = `<svg viewBox="0 0 ${w} ${hh}" width="100%" height="${hh}" preserveAspectRatio="none"><defs><linearGradient id="sg-${c}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--${c})" stop-opacity=".28"/><stop offset="1" stop-color="var(--${c})" stop-opacity="0"/></linearGradient></defs><polygon points="0,${hh} ${pts.join(' ')} ${w},${hh}" fill="url(#sg-${c})"/><polyline points="${pts.join(' ')}" fill="none" stroke="var(--${c})" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  return el;
}

const greet = () => {
  const hr = new Date().getHours();
  return hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
};
const daysToNY = () => {
  const n = new Date();
  const y = n.getMonth() === 0 && n.getDate() > 10 ? n.getFullYear() : n.getMonth() === 11 || n.getDate() <= 10 ? (n.getMonth() === 11 ? n.getFullYear() + 1 : n.getFullYear()) : null;
  if (!y || (n.getMonth() < 11 && n.getMonth() > 0)) return null;
  const d = Math.ceil((new Date(y, 0, 1) - n) / 864e5);
  return d > 0 && d <= 31 ? d : null;
};
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c);

function layoutCards() {
  const prev = (n) => {
    const p = h('span.lv-prev.p' + n);
    p.innerHTML = n === 1 ? '<i class="r"></i><i class="c"></i><i class="c2"></i>' : n === 2 ? '<i class="t"></i><i class="c"></i><i class="c2"></i>' : '<i class="s"></i><i class="c"></i><i class="c2"></i><i class="c3"></i>';
    return p;
  };
  const btns = LAYOUTS.map((l) => h('button.lv', { type: 'button', 'data-layout-pick': l.n, on: { click: () => setLayout(l.n) } }, prev(l.n), h('b', `Вариант ${l.n} · ${l.name}`), h('span', l.note), h('i.tick', icon('check', 14))));
  const mark = () => btns.forEach((b, i) => (b.classList.toggle('on', LAYOUTS[i].n === getLayout()), b.setAttribute('aria-pressed', String(LAYOUTS[i].n === getLayout()))));
  mark();
  addEventListener('imag-layout', mark);
  const el = h('section.ls-layouts', h('div.ls-sh', h('h2', 'Вариант интерфейса'), h('span', 'Три варианта общего вида: переключается мгновенно и запоминается')), h('div.lv-grid', btns));
  el._off = () => removeEventListener('imag-layout', mark);
  return el;
}

export function render(outlet, params, query, ctx) {
  ctx.title('Главная');
  const stopFest = mountFestive({ app: true });
  const m = me();
  const role = access();
  const nm = String(m.name || '').split(/\s+/).filter(Boolean);
  const first = (nm.length >= 3 ? nm[1] : nm[0]) || 'коллега'; // демо: «Фамилия Имя Отчество», состав: «Имя Фамилия»
  const ny = daysToNY();
  const slot = h('div.ls-search');
  const sb = searchBox(slot, {});
  focusHook = (o) => sb.focus(o);

  const top = h(
    'section.ls-hero',
    h('div.ls-logo', logo(54)),
    h('div.ls-hi', h('span.ls-ey', greet() + ','), h('h1', first, h('span.wave', ' 👋'))),
    h('div.ls-meta', h('span.ls-role', h('i', { style: { '--c': ROLES[role]?.color } }), ROLES[role]?.label || ''), contour() ? h('span.ls-cc', flag(contour()), COUNTRIES[contour()] || '') : null, ny ? h('span.ls-ny', '🎄 До Нового года ' + ny + ' ' + plural(ny, 'день', 'дня', 'дней')) : null),
    slot,
  );

  const statEls = STATS.map((s) => {
    const hist = Array.from({ length: 16 }, (_, i) => s.v * (0.9 + 0.1 * Math.sin(i * 0.7 + s.d) + (i / 160)));
    const val = h('b', s.fmt(s.v));
    const card = h('div.ls-stat', { style: { '--c': `var(--${s.c})` } }, h('span.ic', icon(s.ic, 16)), h('span.lb', s.t), val, h('span.live', h('i'), 'в эфире'), spark(hist, s.c));
    return { s, val, card, cur: s.v };
  });
  const stats = null;
  const timer = STATS.length ? setInterval(() => {
    const x = statEls[Math.floor(Math.random() * statEls.length)];
    const step = x.s.d * (Math.random() * 2 - 0.9);
    x.cur = Math.max(1, x.s.k === 'sla' ? Math.min(99.9, x.cur + step * 0.2) : Math.round(x.cur + step));
    x.val.textContent = x.s.fmt(x.cur);
    if (motionOn()) x.val.animate?.([{ transform: 'translateY(4px)', opacity: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }, 2600) : 0;

  const grid = h(
    'section.ls-secs',
    SECTIONS.map((s, i) => {
      const locked = s.need && !can(s.need);
      const body = [h('span.ic', icon(locked ? 'lock' : s.ic, 22)), h('b', s.t), h('span.d', s.d)];
      if (s.subs && !locked) body.push(h('div.subs', s.subs.map(([n, hr]) => h('a', { href: hr, on: { click: (e) => e.stopPropagation() } }, n))));
      const props = { class: 'ls-sec stag' + (s.wide ? ' wide' : '') + (locked ? ' lock' : ''), style: { '--i': i + 2, '--c': `var(--${s.c})` } };
      if (locked) return h('button', { ...props, type: 'button', on: { click: () => toast('Раздел доступен старшему и куратору', 'alarm') } }, body);
      if (s.href) return h('a', { ...props, href: s.href }, body, h('span.go', icon('arrow', 16)));
      return h('button', { ...props, type: 'button', on: { click: () => (sb.focus({ hint: s.type }), window.scrollTo({ top: 0, behavior: 'smooth' })) } }, body, h('span.go', icon('arrow', 16)));
    }),
  );

  const lay = layoutCards();
  // user 2026-12-15: демо-база — 36 ШК с полной историей (кликнуть — откроется в новой вкладке)
  const SC_C = { box: 'route', delivered: 'route', sold: 'sold', presort: 'transit', net: 'transit', repack: 'beacon', wmi: 'alarm', ali: 'sold', oprih: 'route' };
  const exEl = h(
    'section.ls-ex',
    h('div.ls-sh', h('h2', 'Примеры ШК'), h('span', 'Демо-база: у каждого ШК полная история, маршрут, карточка товара')),
    h('div.ls-ex-grid', EXAMPLES.map((e) => h('a', { href: '#/shk/' + e.shk, title: scenLabel(e.scen), style: { '--c': `var(--${SC_C[e.scen] || 'route'})` } }, h('i'), e.shk, h('small', scenLabel(e.scen))))),
  );

  outlet.append(h('div.ls', top, stats, h('div.ls-sh', h('h2', 'Разделы')), grid, exEl, lay));
  const hint = query?.get('t');
  if (hint && KIND_RU[hint]) setTimeout(() => sb.focus({ hint }), 60);
  else if (!matchMedia('(hover: none)').matches) setTimeout(() => sb.input.focus({ preventScroll: true }), 120);

  return () => {
    clearInterval(timer);
    stopFest();
    lay._off();
    focusHook = null;
  };
}
