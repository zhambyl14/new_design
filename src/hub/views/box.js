// «Коробка / тара» көрінісі: донат (ПВЗ-ға жеткені), декларациялар, семантикалық масштаб торы,
// «Тараға кім салды» және boxreport. Бірнеше рет қатар орнатылуы мүмкін: күй тек render ішінде.
import { cached, chip, emptyState, errorState, fill, fmt, h, hoverLens, icon, motionOn, photo, poll, prefs, segmented, send, stat, t, tabs, toast, flag, attachCalendar } from '../core.js';
import { countryOf } from '../../lib/hubcore.js';
import { tarePassport } from './tarepass.js?v=20261215-preview11';
import { personBadge } from '../people.js';

// ---------- Күйлер ----------
const STATES = [
  { id: 'pvz', label: 'Жетті', short: 'Жетті', tip: 'ПВЗ-ға жетті' },
  { id: 'sold', label: 'Сатылды', short: 'Сатылды', tip: 'ПВЗ-ға жетіп, сатылды' },
  { id: 'transit', label: 'Жолда', short: 'Жолда', tip: 'Әлі ПВЗ-ға жеткен жоқ' },
  { id: 'moved', label: 'Басқа тараға', short: 'Басқа тара', tip: 'ПВЗ-ға жеткенше басқа тараға ауысты' },
  { id: 'lost', label: 'Списан / жоғалды', short: 'Списан', tip: 'ПВЗ-ға жеткенше списан болды' },
  { id: 'nohist', label: 'Тарихы жоқ', short: 'Тарихы жоқ', tip: 'Тарихын оқу мүмкін болмады' },
  { id: 'checking', label: 'Тексерілуде', short: 'Тексерілуде', tip: 'Тарихы әлі жүктелген жоқ' },
];
const SMAP = Object.fromEntries(STATES.map((s) => [s.id, s]));
const ORDER = STATES.map((s) => s.id);
const LEVELS = { 1: 'Нүктелер', 2: 'Карточкалар', 3: 'Толық' };
const NS = 'http://www.w3.org/2000/svg';

// ---------- Көмекшілер ----------
const enc = encodeURIComponent;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (ms) => {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};
const hms = (ms) => {
  const d = new Date(ms);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
};
const hm = (ms) => hms(ms).slice(0, 5);
const wallNow = () => Date.now() - new Date().getTimezoneOffset() * 60000;
const shortDt = (s) => {
  const d = fmt.dt(s);
  return d.time ? `${d.date.slice(0, 5)} ${d.time.slice(0, 5)}` : String(s || '');
};
const noMs = (s) => String(s || '').replace(/:\d{3}$/, '');
const guessType = (tare) => (/^100\d{7}$/.test(tare) ? 'CON' : 'TBX');
const svg = (tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  return e;
};
const tone = (state) => ({ pvz: 'arrive', sold: 'sold', lost: 'alarm', moved: 'transit', transit: 'route' }[state] || 'muted');

/** Ішкі сілтеме: басса бет ауысады, Ctrl / орта түйме жаңа табта (app.js data-href арқылы) */
function link(path, cls, ...kids) {
  return h('a' + (cls ? '.' + cls : ''), { href: '#' + path, 'data-href': '#' + path }, ...kids);
}

/** Санның өсуі (rAF уақытымен: виртуалды уақытта да теріс мән бермейді) */
function roll(el, to, from = 0, dur = 650) {
  to = Number(to) || 0;
  cancelAnimationFrame(el._raf);
  if (!motionOn() || from === to) {
    el.textContent = String(to);
    return;
  }
  let t0 = 0;
  const step = (ts) => {
    t0 = t0 || ts;
    const p = Math.min(1, Math.max(0, (ts - t0) / dur));
    el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
    if (p < 1 && el.isConnected) el._raf = requestAnimationFrame(step);
    else el.textContent = String(to);
  };
  el._raf = requestAnimationFrame(step);
}

// ---------- Донат ----------
function makeDonut(onPick) {
  const root = svg('svg', { viewBox: '0 0 240 240', class: 'box-donut-svg', role: 'img', 'aria-label': t('ПВЗ-ға жеткен товарлар') });
  root.append(svg('circle', { cx: 120, cy: 120, r: 96, class: 'box-track' }));
  root.append(svg('circle', { cx: 120, cy: 120, r: 96, class: 'box-wait', pathLength: 100 }));
  const g = svg('g', { transform: 'rotate(-90 120 120)' });
  const arcs = {};
  for (const s of STATES) {
    const c = svg('circle', { cx: 120, cy: 120, r: 96, pathLength: 100, class: 'box-arc', 'data-state': s.id });
    c.style.strokeDasharray = '0 100';
    c.addEventListener('click', () => onPick(s.id));
    const ti = svg('title', {});
    ti.textContent = t(s.label);
    c.append(ti);
    arcs[s.id] = c;
    g.append(c);
  }
  root.append(g);
  const big = h('b.v', '0');
  const of = h('span.of', '/ 0');
  const sub = h('span.sub', '');
  const el = h('div.box-donut', root, h('div.bd-c', h('div.bd-big', big, of), sub));
  return {
    el,
    big,
    of,
    sub,
    arcs,
    /** counts + жалпы сан; wait = әлі деректер жоқ */
    update(counts, total, wait) {
      el.classList.toggle('is-wait', !!wait);
      let start = 0;
      const live = ORDER.filter((id) => (counts[id] || 0) > 0).length;
      const gap = live > 1 ? 0.8 : 0;
      for (const s of STATES) {
        const n = counts[s.id] || 0;
        const pct = total ? (n / total) * 100 : 0;
        const len = Math.max(0, pct - gap);
        arcs[s.id].style.strokeDasharray = `${len} ${100 - len}`;
        arcs[s.id].style.strokeDashoffset = String(-(start + gap / 2));
        start += pct;
      }
    },
    mark(filter) {
      el.classList.toggle('has-filter', filter.size > 0);
      for (const s of STATES) arcs[s.id].classList.toggle('is-sel', filter.has(s.id));
    },
  };
}

// ---------- Негізгі көрініс ----------
export async function render(outlet, params, query, ctx) {
  const tare = String(params[0] || '').trim();
  if (!tare) {
    outlet.append(emptyState(t('Тара нөмірін жазыңыз'), { icon: 'box' }));
    return;
  }
  const goTab = (p) => (ctx.openTab || ctx.go || ((x) => (location.hash = x)))(p);
  const qType = String(query.get('type') || '').toUpperCase();
  const S = {
    tare,
    // При ручном поиске тип тары по умолчанию — CON; явно переданный тип сохраняем.
    type: qType || 'CON',
    // v0.22.5: ?at= — жолдың жергілікті уақыты (L.parseDT, epoch мс); бұл көрініс «қабырға сағатын» UTC ретінде ұстайды
    at: Number(query.get('at')) ? Number(query.get('at')) - new Date(Number(query.get('at'))).getTimezoneOffset() * 60000 : 0,
    fromRow: !!Number(query.get('at')),
    shk: query.get('shk') || '',
    tKey: '',
    seq: 0,
    job: null,
    snap: null,
    poller: null,
    dead: false,
    filter: new Set(),
    sort: 'state',
    q: '',
    level: Number(prefs.get().boxLevel) || 0,
    levelFixed: !!Number(prefs.get().boxLevel),
    tiles: new Map(),
    sk: true,
    tab: 'who',
    whoRange: Number(query.get('at')) ? '1' : '',
    whoCustom: null, // [a, b] — «от» / «до» қолмен (қабырға сағаты, UTC мс)
    whoTouched: false,
    lowerKey: '',
    prev: { reached: 0, total: 0, lost: 0, rest: 0 },
  };
  const R = {};
  let titleSet = '';

  // ---------- Донат + hero ----------
  const donut = makeDonut((id) => toggleFilter(id));
  R.typeSeg = segmented({
    items: [...new Set(['TBX', 'CON', S.type])].map((id) => ({ id, label: id })),
    value: S.type,
    onChange: (v) => reload({ type: v, tKey: '' }),
  });
  R.chips = h('div.row-wrap.bh-chips');
  R.statA = stat(t('Жетті'), '0', { tone: 'arrive' });
  R.statL = stat(t('Жетпеді'), '0', { tone: 'alarm' });
  R.statR = stat(t('Жолда / белгісіз'), '0', { tone: 'transit' });
  R.statT = stat(t('Барлығы'), '0');
  R.note = h('div.bh-note');
  R.prog = h('div.box-prog', h('div.bar', (R.progBar = h('i'))), (R.progTxt = h('span')));
  R.legend = h('div.bh-legend');
  R.legBtn = {};
  for (const s of STATES) {
    const b = h(
      'button.box-leg',
      { type: 'button', 'data-state': s.id, 'aria-pressed': 'false', title: t(s.tip), on: { click: () => toggleFilter(s.id) } },
      h('i.dot'),
      h('span.lb', t(s.label)),
      h('b.n', '0'),
      h('span.pc', ''),
    );
    R.legBtn[s.id] = b;
    R.legend.append(b);
  }
  R.legClear = h('button.btn.btn-ghost.btn-sm.leg-clear.hidden', { type: 'button', on: { click: () => ((S.filter = new Set()), applyFilter()) } }, icon('x', 14), t('Сүзгіні алу'));
  R.legend.append(R.legClear);

  R.hero = h(
    'section.card.spot.box-hero',
    { style: 'view-transition-name: box-hero' },
    h(
      'div.bh-main',
      h(
        'div.bh-top',
        h('span.bh-ic', icon('box', 24)),
        h('div.bh-ttl', h('span.bh-lbl', t('Тара')), h('button.bh-num.code', { type: 'button', 'data-copy': tare, title: t('Көшіру') }, tare)),
      ),
      h('div.bh-meta', R.typeSeg, R.chips),
      h('div.bh-stats', R.statA, R.statL, R.statR, R.statT),
      R.note,
    ),
    h('div.bh-viz', donut.el, R.prog),
    R.legend,
  );

  // ---------- Декларациялар ----------
  R.declStrip = h('div.bd-strip');
  R.date = h('input.input', { type: 'date', 'aria-label': t('Күні'), on: { change: () => pickDate(R.date.value) } });
  R.decl = h(
    'section.card.box-decl',
    h('div.bd-lbl', icon('layers', 16), h('span', t('Декларациялар'))),
    R.declStrip,
    h(
      'div.bd-date',
      h('button.btn.btn-sm.btn-icon.btn-ghost', { type: 'button', 'aria-label': t('Алдыңғы күн'), title: t('Алдыңғы күн'), on: { click: () => shiftDay(-1) } }, icon('back', 15)),
      R.date,
      h('button.btn.btn-sm.btn-icon.btn-ghost', { type: 'button', 'aria-label': t('Келесі күн'), title: t('Келесі күн'), on: { click: () => shiftDay(1) } }, icon('arrow', 15)),
    ),
  );

  // ---------- Товарлар торы ----------
  R.grid = h('div.box-grid');
  R.notice = h('div.box-notice.hidden');
  R.fnote = h(
    'div.box-notice.hidden',
    emptyState(t('Сүзгіге сай товар жоқ'), {
      icon: 'filter',
      action: h('button.btn.btn-sm', { type: 'button', on: { click: () => ((S.filter = new Set()), (R.search.value = ''), (S.q = ''), applyFilter()) } }, t('Сүзгіні алу')),
    }),
  );
  R.count = h('span.bi-count.muted', '');
  R.search = h('input.input', { type: 'search', placeholder: t('ШК немесе атауы'), 'aria-label': t('Іздеу'), on: { input: () => ((S.q = R.search.value.trim().toLowerCase()), applyFilter()) } });
  R.sortSeg = segmented({
    items: [
      { id: 'state', label: 'Күйі' },
      { id: 'volume', label: 'Көлемі' },
      { id: 'time', label: 'Уақыты' },
    ],
    value: S.sort,
    onChange: (v) => ((S.sort = v), applyFilter()),
  });
  R.slider = h('input.bz-range', { type: 'range', min: 1, max: 3, step: 1, value: S.level || 2, 'aria-label': t('Масштаб'), on: { input: () => setLevel(+R.slider.value) } });
  R.levelTxt = h('span.bz-lv', '');
  R.zoomBox = h(
    'div.bz-zoom',
    h('button.btn.btn-sm.btn-icon.btn-ghost', { type: 'button', 'aria-label': t('Кішірейту'), title: t('Кішірейту'), on: { click: () => setLevel(S.level - 1) } }, icon('minus', 15)),
    R.slider,
    h('button.btn.btn-sm.btn-icon.btn-ghost', { type: 'button', 'aria-label': t('Үлкейту'), title: t('Үлкейту'), on: { click: () => setLevel(S.level + 1) } }, icon('plus', 15)),
    R.levelTxt,
  );
  R.banner = h('div.box-banner.hidden');
  R.bar = h(
    'div.bi-bar',
    h('h3', icon('package', 16), t('Товарлар'), R.count),
    h('div.search', icon('search', 15), R.search),
    R.sortSeg,
    h('div.grow'),
    R.zoomBox,
  );
  R.gridWrap = h('div.bi-body', R.banner, R.grid, R.notice, R.fnote);
  R.items = h('section.card.box-items', R.bar, R.gridWrap);
  if (!query.get('shk') && !query.get('tKey') && query.get('tab') !== 'fill') R.items.classList.add('hidden');

  // ---------- Төменгі табтар ----------
  R.whoRangeBox = h('div.bl-acts');
  R.tabs = tabs({
    items: [
      { id: 'who', label: 'Тараға кім салды', count: '' },
    ],
    value: S.tab,
    onChange: (id) => {
      S.tab = id;
      paintLowerShell();
      maybeLoadLower();
    },
  });
  R.lowerBody = h('div.bl-body');
  R.lower = h('section.card.box-lower', h('header.card-h.bl-h', R.tabs, R.whoRangeBox), R.lowerBody);

  outlet.classList.add('box-view');
  // v0.22.5 (user: «тараға бассам — сол тараға салынған товарлар, сол строка уақытында»): жолдан ашылса «Тараға кім салды» бірінші
  // v0.22.7: «История тары» паспорты (ТЗ стр. 4)
  const pass = tarePassport(S.tare, { type: S.type, at: S.at, fromRow: S.fromRow, tab: query.get('tab') || '' });
  pass.addEventListener('tare-decl-select', (e) => {
    const d = e.detail || {};
    reload({ at: d.at || 0, tKey: d.key || '' });
  });
  // Паспорт тары содержит все нужные вкладки. Отдельный блок «Кто положил в тару»
  // и карточки-тайлы убраны: товары открываются внутри «Товары / наполнение» таблицей.
  outlet.append(pass);

  // ---------- Масштаб ----------
  R.gridWrap.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      e.stopPropagation();
      const now = performance.now();
      if (now - (S.lastWheel || 0) < 170) return;
      S.lastWheel = now;
      setLevel(S.level + (e.deltaY < 0 ? 1 : -1), true);
    },
    { passive: false },
  );

  function setLevel(n, save = true) {
    n = Math.max(1, Math.min(3, Math.round(n) || 2));
    S.level = n;
    R.grid.dataset.level = String(n);
    R.slider.value = String(n);
    R.levelTxt.textContent = t(LEVELS[n]);
    if (save) {
      S.levelFixed = true;
      prefs.set({ boxLevel: n });
    }
  }
  setLevel(S.level || 2, false);

  // ---------- Сүзгі, сұрыптау ----------
  function toggleFilter(id) {
    if (!S.snap || !(S.snap.counts?.[id] > 0)) return;
    S.filter.has(id) ? S.filter.delete(id) : S.filter.add(id);
    applyFilter();
  }
  const rank = (it) => ORDER.indexOf(it.state);
  const tsOf = (it) => fmt.dt(it.dtIn).ts || 0;
  function sorted(items) {
    const a = [...items];
    const key = {
      state: (x, y) => rank(x) - rank(y) || (y.volume || 0) - (x.volume || 0),
      volume: (x, y) => (y.volume || 0) - (x.volume || 0),
      time: (x, y) => tsOf(x) - tsOf(y),
    }[S.sort];
    a.sort((x, y) => (y.ours ? 1 : 0) - (x.ours ? 1 : 0) || key(x, y));
    return a;
  }
  const matches = (it) => (!S.filter.size || S.filter.has(it.state)) && (!S.q || String(it.id).includes(S.q) || String(it.sticker || '').includes(S.q) || String(it.name || '').toLowerCase().includes(S.q));

  function applyFilter() {
    donut.mark(S.filter);
    for (const s of STATES) R.legBtn[s.id].setAttribute('aria-pressed', S.filter.has(s.id) ? 'true' : 'false');
    R.legClear.classList.toggle('hidden', !S.filter.size);
    const items = S.snap?.items || [];
    const list = sorted(items);
    // тәртіп өзгерсе ғана DOM-да жылжытамыз (анимация қайталанбасын)
    const want = list.map((it) => S.tiles.get(it.id)).filter(Boolean);
    const have = [...R.grid.children];
    if (want.length === have.length ? want.some((el, i) => el !== have[i]) : true) R.grid.append(...want);
    let shown = 0;
    for (const it of list) {
      const el = S.tiles.get(it.id);
      if (!el) continue;
      const ok = matches(it);
      el.classList.toggle('is-off', !ok);
      if (ok) shown++;
    }
    R.count.textContent = items.length ? (shown === items.length ? String(items.length) : `${shown} / ${items.length}`) : '';
    const none = items.length > 0 && shown === 0;
    R.fnote.classList.toggle('hidden', !none);
    R.grid.classList.toggle('hidden', none || !!R.notice.dataset.kind);
  }

  // ---------- Плитка ----------
  function lastText(it) {
    if (it.state === 'pvz' || it.state === 'sold') {
      const a = it.arrival;
      return a ? `${t('ПВЗ')} ${a.pvzId || ''} · ${shortDt(a.datetime)}` : '';
    }
    if (it.state === 'checking') return t('тексерілуде…');
    const l = it.last;
    if (l) return `${[l.status, l.desc].filter(Boolean).join(' ')} · ${shortDt(l.datetime)}`;
    return it.reason || '';
  }
  function whereText(it) {
    const x = it.arrival || it.last;
    return x ? [x.block, x.mx].filter(Boolean).join(' · ') : '';
  }
  function lensFor(it) {
    const st = SMAP[it.state];
    const rows = [
      [t('Күйі'), st ? t(st.label) : ''],
      [t('Атауы'), it.name],
      [t('Көлемі'), it.volume ? fmt.ml(it.volume) : ''],
      [t('Түрі'), it.type === 'Вложение' ? t('вложение') : it.type ? t('Товар') : ''],
      [t('ВБ стикер'), it.sticker && String(it.sticker) !== String(it.id) ? it.sticker : ''],
      [t('ПВЗ'), it.arrival ? `${it.arrival.pvzId || ''} · ${noMs(it.arrival.datetime)}` : ''],
      [t('Соңғы жол'), it.last ? `${[it.last.status, it.last.desc].filter(Boolean).join(' ')} · ${noMs(it.last.datetime)}` : ''],
      [t('Орны'), whereText(it)],
      [t('Себебі'), it.reason],
    ].filter((r) => r[1]);
    return h('div', h('h5', it.id, it.ours ? h('span.muted', ' · ' + t('біздің ШК')) : ''), h('dl.kv', rows.flatMap(([k, v]) => [h('dt', k), h('dd', String(v))])), h('p.muted.bt-lens-hint', t('Ашу: басыңыз · Ctrl + басу: жаңа таб')));
  }
  function makeTile(it, i) {
    const el = h(
      'a.box-tile.is-new',
      { href: '#/shk/' + enc(it.id), 'data-href': '#/shk/' + enc(it.id), style: { '--i': Math.min(i, 40) } },
      h(
        'span.bt-c',
        h('span.bt-top', h('i.bt-dot'), h('b.bt-id.code', it.id), h('span.bt-type')),
        h('span.bt-row', h('span.bt-state'), h('span.bt-ml')),
        h('span.bt-l3.bt-name'),
        h('span.bt-l3.bt-last'),
        h('span.bt-l3.bt-where'),
      ),
    );
    el.addEventListener('animationend', (ev) => ev.animationName === 'tile-in' && el.classList.remove('is-new'));
    hoverLens(el, () => lensFor(el._it), { delay: 140, side: 'top' });
    return el;
  }
  function patchTile(el, it) {
    el._it = it;
    const sig = [it.state, it.ours, it.volume, it.name, it.type, it.arrival?.pvzId, it.arrival?.datetime, it.last?.datetime, it.last?.status].join('|');
    if (el._sig === sig) return;
    const flip = el._sig && el.dataset.state !== it.state;
    el._sig = sig;
    el.dataset.state = it.state;
    el.classList.toggle('is-ours', !!it.ours);
    el.setAttribute('aria-label', `${it.id} ${t(SMAP[it.state]?.label || '')}`);
    el.querySelector('.bt-state').textContent = t(SMAP[it.state]?.short || '');
    el.querySelector('.bt-ml').textContent = it.volume ? fmt.ml(it.volume) : '';
    el.querySelector('.bt-type').textContent = it.type === 'Вложение' ? t('вложение') : '';
    el.querySelector('.bt-name').textContent = it.name || '';
    el.querySelector('.bt-last').textContent = lastText(it);
    el.querySelector('.bt-where').textContent = whereText(it);
    if (flip) {
      el.classList.remove('is-flip');
      void el.offsetWidth;
      el.classList.add('is-flip');
    }
  }
  function updateGrid() {
    const items = S.snap?.items || [];
    if (S.sk && items.length) {
      R.grid.replaceChildren();
      S.sk = false;
    }
    const seen = new Set();
    items.forEach((it, i) => {
      seen.add(it.id);
      let el = S.tiles.get(it.id);
      if (!el) {
        el = makeTile(it, i);
        S.tiles.set(it.id, el);
      }
      patchTile(el, it);
    });
    for (const [id, el] of S.tiles) {
      if (!seen.has(id)) {
        el.remove();
        S.tiles.delete(id);
      }
    }
    if (!S.levelFixed && items.length) {
      const n = items.length > 120 ? 1 : items.length > 40 ? 2 : 3;
      if (n !== S.level) setLevel(n, false);
    }
    applyFilter();
  }
  function skeletonGrid() {
    S.sk = true;
    R.grid.replaceChildren(...Array.from({ length: 24 }, (_, i) => h('div.box-tile.is-sk', { style: { '--i': i } }, h('span.bt-c'))));
  }

  // ---------- Hero жаңарту ----------
  function ourItem() {
    return (S.snap?.items || []).find((x) => x.ours) || null;
  }
  function updateHero() {
    const sn = S.snap;
    const c = sn?.counts || {};
    const total = sn?.total || 0;
    const reached = c.reached ?? (c.pvz || 0) + (c.sold || 0);
    const lost = (c.lost || 0) + (c.moved || 0);
    const rest = (c.transit || 0) + (c.nohist || 0);
    if (sn?.done && total) pass?.setReal?.({ items: total, lost: c.lost || 0, rows: sn.items, decls: sn.decls, decl: sn.decl });
    donut.update(c, total, !S.err && (!sn || (!total && !sn.done)));
    roll(donut.big, reached, S.prev.reached);
    donut.of.textContent = `/ ${total}`;
    donut.sub.textContent = S.err ? t('жүктелмеді') : !sn ? t('жүктелуде…') : sn.done ? t('ПВЗ-ға жетті') : total ? t('тексерілуде {} / {}', sn.checked, total) : t('декларация іздеуде…');
    roll(R.statA.querySelector('.v'), reached, S.prev.reached);
    roll(R.statL.querySelector('.v'), lost, S.prev.lost);
    roll(R.statR.querySelector('.v'), rest, S.prev.rest);
    roll(R.statT.querySelector('.v'), total, S.prev.total);
    S.prev = { reached, total, lost, rest };
    for (const s of STATES) {
      const n = c[s.id] || 0;
      const b = R.legBtn[s.id];
      b.querySelector('.n').textContent = String(n);
      b.querySelector('.pc').textContent = total && n ? Math.round((n / total) * 100) + '%' : '';
      b.classList.toggle('is-zero', n === 0);
      b.disabled = n === 0;
      if (s.id === 'checking') b.classList.toggle('hidden', n === 0);
    }
    // прогресс
    const run = sn && !sn.done && total > 0;
    R.prog.classList.toggle('on', !!run);
    if (run) {
      R.progBar.style.width = Math.round((sn.checked / total) * 100) + '%';
      R.progTxt.textContent = t('Тарихтар тексерілуде: {} / {}', sn.checked, total);
    }
    // чиптер
    const kids = [];
    if (sn?.period) kids.push(chip(`${sn.period.from} – ${sn.period.to}`, { icon: 'clock', label: t('Кезең') }));
    if (S.shk) {
      const o = ourItem();
      const ch = chip(S.shk, { icon: 'package', label: t('Біздің ШК'), tone: o ? tone(o.state) : 'beacon', href: '#/shk/' + enc(S.shk) });
      ch.setAttribute('data-href', '#/shk/' + enc(S.shk));
      kids.push(ch);
      if (o) kids.push(h('span.bh-state', { 'data-state': o.state }, h('i.dot'), t(SMAP[o.state]?.label || '')));
      else if (sn?.done && total) kids.push(h('span.muted.bh-state', t('декларацияда табылмады')));
    }
    fill(R.chips, kids);
    // қорытынды
    const others = (sn?.items || []).filter((x) => !x.ours);
    const oReached = others.filter((x) => x.state === 'pvz' || x.state === 'sold').length;
    let note = null;
    if (sn?.done && others.length > 0 && oReached === 0) note = ['alarm', 'alert', t('Басқа {} товардың ешқайсысы ПВЗ-ға жеткен жоқ. Коробка жетпеген болуы мүмкін: жеткізуші тарапын тексеріңіз.', others.length)];
    else if (sn?.done && total > 0 && reached === total) note = ['arrive', 'check', t('Барлық {} товар ПВЗ-ға жеткен.', total)];
    fill(R.note, note ? h('div.bh-callout.t-' + note[0], icon(note[1], 16), h('span', note[2])) : null);
    const ttl = `${t('Тара')} ${tare}${sn?.done && total ? ` · ${reached}/${total}` : ''}`;
    if (ttl !== titleSet) {
      titleSet = ttl;
      ctx.title?.(ttl);
    }
  }

  // ---------- Декларациялар ----------
  function updateDecl() {
    const sn = S.snap;
    const list = sn?.decls || [];
    R.date.value = ymd(S.at || sn?.decl?.startMs || wallNow());
    if (!sn && S.err) {
      fill(R.declStrip, h('span.muted.bd-none', t('Декларациялар жүктелмеді')));
      return;
    }
    if (!sn) {
      fill(R.declStrip, ...[1, 2, 3].map(() => h('div.sk', { style: 'width:150px;height:44px;border-radius:12px' })));
      return;
    }
    if (!list.length) {
      fill(R.declStrip, h('span.muted.bd-none', sn.done ? t('Бұл кезеңде декларация табылмады') : t('Декларациялар іздеуде…')));
      return;
    }
    const act = sn.decl?.key;
    const pills = list.map((d) => {
      const on = d.key === act;
      const b = h(
        'button.box-dpill' + (on ? '.is-on' : ''),
        {
          type: 'button',
          'aria-pressed': on ? 'true' : 'false',
          title: [`${d.start} → ${d.changed || '…'}`, d.block, d.emp ? `ID ${d.emp}` : ''].filter(Boolean).join('\n'),
          on: { click: () => !on && reload({ tKey: d.key }) },
        },
        d.covering ? h('i.cov', { title: t('Уақытты қамтиды') }) : null,
        h('b', shortDt(d.start)),
        h('span', [d.changed ? '→ ' + shortDt(d.changed).slice(6) : '', d.qty != null && d.qty !== '' ? `· ${d.qty}` : ''].filter(Boolean).join(' ')),
      );
      return b;
    });
    fill(R.declStrip, pills);
    const on = R.declStrip.querySelector('.is-on');
    if (on) R.declStrip.scrollLeft = Math.max(0, on.offsetLeft - R.declStrip.clientWidth / 2 + on.offsetWidth / 2);
  }

  // ---------- Бос / қате күйлер ----------
  function showNotice(kind, node) {
    R.notice.dataset.kind = kind;
    fill(R.notice, node);
    R.notice.classList.remove('hidden');
    R.grid.classList.add('hidden');
    R.grid.replaceChildren();
    R.bar.classList.add('hidden');
  }
  function clearNotice() {
    R.notice.dataset.kind = '';
    R.notice.replaceChildren();
    R.notice.classList.add('hidden');
    R.grid.classList.remove('hidden');
    R.bar.classList.remove('hidden');
  }
  function noDeclNotice() {
    const con = S.type === 'CON';
    const day = (d) => h('button.btn.btn-sm', { type: 'button', on: { click: () => shiftDay(d) } }, icon(d < 0 ? 'back' : 'arrow', 14), d < 0 ? t('Алдыңғы күн') : t('Келесі күн'));
    const other = S.type === 'CON' ? 'TBX' : 'CON';
    return emptyState(con ? t('CON тараларда декларация әрдайым бола бермейді. Тараға кімнің не салғанын төмендегі «Тараға кім салды» қойындысынан қараңыз.') : t('Таңдалған кезеңде бұл тараға декларация жоқ. Басқа күнді көріңіз немесе тара түрін ауыстырыңыз.'), {
      icon: 'layers',
      title: t('Декларация табылмады'),
      action: h(
        'div.row-wrap.box-empty-acts',
        day(-1),
        day(1),
        h('button.btn.btn-sm', { type: 'button', on: { click: () => reload({ type: other, tKey: '' }) } }, icon('refresh', 14), t('{} ретінде іздеу', other)),
        h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: () => (R.tabs.set('who', true), R.lower.scrollIntoView({ behavior: 'smooth', block: 'start' })) } }, icon('user', 14), t('Тараға кім салды')),
      ),
    });
  }

  // ---------- Жүктеу ----------
  function stopPoll() {
    S.poller?.stop();
    S.poller = null;
  }
  function reload(o = {}) {
    stopPoll();
    if (o.type) S.type = o.type;
    if ('at' in o) S.at = o.at;
    S.tKey = o.tKey ?? '';
    S.job = null;
    S.snap = null;
    S.err = false;
    S.lowerKey = '';
    S.whoTouched = false;
    S.filter = new Set();
    S.tiles.clear();
    S.prev = { reached: 0, total: 0, lost: 0, rest: 0 };
    R.banner.classList.add('hidden');
    clearNotice();
    skeletonGrid();
    R.count.textContent = '';
    updateHero();
    updateDecl();
    applyFilter();
    paintLowerShell();
    start();
  }
  function start() {
    const my = ++S.seq;
    const first = () => ({ type: 'hub-box', tare: S.tare, tareType: S.type, at: S.at || undefined, tKey: S.tKey || undefined, shk: S.shk || undefined });
    S.poller = poll(
      async () => {
        if (my !== S.seq || S.dead) return { ok: true, done: true, stale: true };
        let r = await send(S.job ? { type: 'hub-box', job: S.job } : first(), 180000);
        if (r.ok === false && r.code === 'empty' && S.job) {
          S.job = null;
          r = await send(first(), 180000);
        }
        return r;
      },
      {
        every: 700,
        until: (r) => !r || r.stale || r.ok === false || r.done,
        onUpdate: (r) => my === S.seq && !S.dead && !r.stale && onSnap(r),
      },
    );
  }
  function onSnap(r) {
    if (r.ok === false) {
      if (S.snap?.items?.length) {
        fill(R.banner, icon('alert', 15), h('span', t('Жаңарту тоқтады: {}', r.error || '')), h('button.btn.btn-sm', { type: 'button', on: { click: () => reload({ tKey: S.tKey }) } }, icon('refresh', 14), t('Қайта көру')));
        R.banner.classList.remove('hidden');
      } else {
        S.snap = null;
        S.err = true;
        showNotice('error', errorState(r, () => reload({ tKey: S.tKey })));
        updateHero();
        updateDecl();
      }
      return;
    }
    R.banner.classList.add('hidden');
    S.job = r.job || S.job;
    S.snap = r;
    // жолдан ашылса — жол уақыты ±1 сағ қалады (декларация аралығына ауыспайды)
    if (!S.whoTouched && !S.fromRow) S.whoRange = r.decl?.startMs ? 'decl' : '3';
    const empty = r.done && !r.items?.length;
    if (empty) {
      showNotice('empty', noDeclNotice());
      if (S.tab !== 'who') R.tabs.set('who', true);
    } else {
      if (R.notice.dataset.kind === 'empty' || R.notice.dataset.kind === 'error') clearNotice();
      if (r.error && r.items?.length) {
        fill(R.banner, icon('info', 15), h('span', r.error));
        R.banner.classList.remove('hidden');
      }
    }
    updateHero();
    updateDecl();
    updateGrid();
    maybeLoadLower();
  }

  function shiftDay(d) {
    reload({ at: (S.at || S.snap?.decl?.startMs || wallNow()) + d * 864e5, tKey: '' });
  }
  function pickDate(v) {
    const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) reload({ at: Date.UTC(+m[1], +m[2] - 1, +m[3], 12), tKey: '' });
  }

  // ---------- Төменгі бөлім ----------
  function whoWindow() {
    const dc = S.snap?.decl;
    let a;
    let b;
    if (S.whoRange === 'custom' && S.whoCustom) {
      [a, b] = S.whoCustom;
    } else if (S.whoRange === 'decl' && dc?.startMs) {
      a = dc.startMs - 5 * 60e3;
      b = dc.changedMs ?? dc.startMs + 6 * 36e5;
      if (b - a > 3 * 864e5) b = a + 3 * 864e5;
    } else {
      const c = S.at || dc?.startMs || wallNow();
      const span = (S.whoRange === '12' ? 12 : S.whoRange === '1' ? 1 : 3) * 36e5;
      a = c - span;
      b = c + span;
    }
    return { pbDate: ymd(a), pbTime: hms(a), peDate: ymd(b), peTime: hms(b), a, b };
  }
  function paintLowerShell() {
    const showRange = S.tab === 'who';
    const items = [
      ...(S.snap?.decl?.startMs ? [{ id: 'decl', label: 'Декларация' }] : []),
      { id: '1', label: '±1 сағ' },
      { id: '3', label: '±3 сағ' },
      { id: '12', label: '±12 сағ' },
    ];
    if (!S.whoRange) S.whoRange = items[0].id;
    if (S.whoRange !== 'custom' && !items.some((x) => x.id === S.whoRange)) S.whoRange = items[0].id;
    const seg = segmented({ items, value: S.whoRange, onChange: (v) => ((S.whoRange = v), (S.whoCustom = null), (S.whoTouched = true), maybeLoadLower()) });
    // v0.22.5: «от» / «до» — өзің жазасың (ДД.ММ.ГГГГ ЧЧ:ММ немесе ЧЧ:ММ), Enter / «Көрсету»
    const w = whoWindow();
    const show = (ms) => `${ymd(ms).split('-').reverse().join('.')} ${hms(ms)}`;
    const fIn = h('input.input.input-sm.bl-rg', { type: 'text', value: show(w.a), 'aria-label': t('от'), spellcheck: 'false' });
    const tIn = h('input.input.input-sm.bl-rg', { type: 'text', value: show(w.b), 'aria-label': t('до'), spellcheck: 'false' });
    const parseW = (txt, ref) => {
      const x = String(txt || '');
      const dm = x.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
      const tm = x.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
      if (!dm && !tm) return null;
      const r = new Date(ref);
      const [y, mo, d] = dm ? [+dm[3], +dm[2] - 1, +dm[1]] : [r.getUTCFullYear(), r.getUTCMonth(), r.getUTCDate()];
      return Date.UTC(y, mo, d, tm ? +tm[1] : 0, tm ? +tm[2] : 0, tm ? +(tm[3] || 0) : 0);
    };
    const apply = () => {
      const a = parseW(fIn.value, w.a);
      const b = parseW(tIn.value, a ?? w.b);
      if (a == null || b == null || b <= a || b - a > 3 * 864e5) return toast('«от» должно быть раньше «до», интервал не больше 3 суток', 'alarm');
      S.whoCustom = [a, b];
      S.whoRange = 'custom';
      S.whoTouched = true;
      paintLowerShell();
      maybeLoadLower();
    };
    for (const el of [fIn, tIn]) el.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), apply()));
    for (const el of [fIn, tIn]) attachCalendar(el, { time: true });
    const go = h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: apply } }, icon('search', 14), t('Көрсету'));
    fill(R.whoRangeBox, showRange ? h('div.bl-range', seg, h('span.muted', t('от')), fIn, h('span.muted', t('до')), tIn, go) : null);
    if (!S.lowerKey) fill(R.lowerBody, lowerSkeleton());
  }
  const lowerSkeleton = () => h('div.bl-pad', h('div.sk-lines', ...[1, 2, 3].map(() => h('div.sk', { style: 'height:64px;border-radius:14px' }))));

  function maybeLoadLower() {
    // жолдан ашылғанда «кім салды» декларацияны күтпейді (тек «Декларация» аралығы күтеді)
    if (!S.snap && !(S.tab === 'who' && S.at && S.whoRange !== 'decl')) return;
    const key = [S.tab, S.tab === 'who' && S.whoRange !== 'decl' ? '' : S.snap?.decl?.key || '-', S.tab === 'who' ? S.whoRange + (S.whoCustom || '') : ''].join('|');
    if (key === S.lowerKey) return;
    S.lowerKey = key;
    if (S.tab === 'who') {
      paintLowerShell();
      loadWho(key);
    } else loadTrack(key);
  }

  async function loadWho(key) {
    fill(R.lowerBody, lowerSkeleton());
    const w = whoWindow();
    const r = await send({ type: 'view-tare', tare: S.tare, tareType: S.snap?.tareType || S.type, w: { pbDate: w.pbDate, pbTime: w.pbTime, peDate: w.peDate, peTime: w.peTime } }, 150000);
    if (S.dead || S.lowerKey !== key) return;
    if (!r.ok) return fill(R.lowerBody, errorState(r, () => ((S.lowerKey = ''), maybeLoadLower())));
    paintWho(r.rows || [], w);
  }
  function paintWho(rows, w) {
    R.tabs.setCount('who', rows.length || '');
    if (!rows.length) {
      fill(R.lowerBody, emptyState(t('Бұл уақыт аралығында тараға ештеңе салынбаған. Аралықты кеңейтіп көріңіз.'), { icon: 'user' }));
      return;
    }
    const ours = new Set([S.shk, ...(S.snap?.items || []).filter((x) => x.ours).flatMap((x) => [x.id, x.sticker])].filter(Boolean).map(String));
    const inDecl = new Set((S.snap?.items || []).flatMap((x) => [String(x.id), String(x.sticker || '')]));
    const by = new Map();
    for (const r of rows) {
      const k = String(r.emp || '');
      if (!by.has(k)) by.set(k, { emp: k, fio: r.fio || '', rows: [] });
      by.get(k).rows.push(r);
    }
    const groups = [...by.values()].sort((a, b) => b.rows.length - a.rows.length);
    const max = groups[0].rows.length;
    const mineCount = rows.filter((r) => ours.has(String(r.id)) || ours.has(String(r.sticker))).length;
    const cards = groups.map((g, gi) => {
      g.rows.sort((a, b) => (a.ms || 0) - (b.ms || 0));
      const first = g.rows[0].ms;
      const last = g.rows[g.rows.length - 1].ms;
      const mine = g.rows.some((r) => ours.has(String(r.id)) || ours.has(String(r.sticker)));
      const mx = new Map();
      for (const r of g.rows) r.mx && mx.set(r.mx, (mx.get(r.mx) || 0) + 1);
      const mxTop = [...mx.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
      const bar = h('i');
      requestAnimationFrame(() => requestAnimationFrame(() => (bar.style.transform = `scaleX(${g.rows.length / max})`)));
      const list = h(
        'div.wc-items',
        g.rows.map((r) =>
          link(`/shk/${enc(r.id)}`, 'who-item' + (ours.has(String(r.id)) || ours.has(String(r.sticker)) ? '.is-ours' : inDecl.has(String(r.id)) ? '.in-decl' : ''), h('span.t', r.ms ? hm(r.ms) : ''), String(r.id)),
        ),
      );
      const head = h(
        'div.wc-head',
        g.emp ? h('div.wc-who', personBadge(g.emp, { name: g.fio || undefined, fio: !g.fio, cc: countryOf(g.rows[0]?.block) || undefined, at: first ? first + new Date(first).getTimezoneOffset() * 60000 : undefined, photo: true, size: 38 })) : h('span.wc-who', photo('', { size: 38 }), h('span.wc-name', h('b', t('Сотрудник белгісіз')))),
        h('span.wc-n', h('b', String(g.rows.length)), h('span.muted', t('товар'))),
      );
      const more = h('button.btn.btn-ghost.btn-sm.wc-more', { type: 'button', 'aria-expanded': 'false', on: { click: () => card.classList.toggle('is-open') || more.setAttribute('aria-expanded', String(card.classList.contains('is-open'))) } }, t('Тізім'), icon('chevron', 14));
      const card = h(
        'div.who-card.stag' + (mine ? '.is-ours' : ''),
        { style: { '--i': Math.min(gi, 12) } },
        head,
        h('div.wc-bar', bar),
        h(
          'div.wc-meta',
          h('span', icon('clock', 13), `${hm(first)} → ${hm(last)}`, ymd(first) !== ymd(last) ? ` (${ymd(last).slice(5).split('-').reverse().join('.')})` : ''),
          ...mxTop.map(([m, n]) => h('span.wc-mx', { title: m }, m, n > 1 ? ` ×${n}` : '')),
          mine ? h('span.wc-mine', icon('flag', 13), t('біздің ШК осында')) : null,
          h('div.grow'),
          more,
        ),
        list,
      );
      return card;
    });
    const sum = h(
      'div.who-sum',
      chip(`${rows.length}`, { icon: 'package', label: t('Салынды') }),
      chip(`${groups.length}`, { icon: 'user', label: t('Сотрудник') }),
      mineCount ? chip(String(mineCount), { icon: 'flag', label: t('Біздің ШК'), tone: 'beacon' }) : null,
      h('span.muted.who-per', `${ymd(w.a).split('-').reverse().join('.')} ${hm(w.a)} → ${ymd(w.b).split('-').reverse().join('.')} ${hm(w.b)}`),
    );
    fill(R.lowerBody, h('div.bl-pad', sum, h('div.who-grid', cards)));
  }

  async function loadTrack(key) {
    fill(R.lowerBody, h('div.bl-pad', h('p.muted.trk-wait', icon('clock', 14), t('boxreport дашборды ашылуда, 10-30 секунд кетуі мүмкін…')), lowerSkeleton()));
    const block = S.snap?.decl?.block || '';
    const r = await cached(`hubtrack|${S.tare}|${block}`, 300000, () => send({ type: 'hub-track', tare: S.tare, block }, 240000));
    if (S.dead || S.lowerKey !== key) return;
    if (!r.ok) return fill(R.lowerBody, errorState(r, () => ((S.lowerKey = ''), maybeLoadLower())));
    const rows = r.rows || [];
    R.tabs.setCount('track', rows.length || '');
    if (!rows.length) {
      fill(R.lowerBody, emptyState(t('Бұл тара boxreport-та табылмады'), { icon: 'table' }));
      return;
    }
    const href = r.link || r.url;
    const gate = (x) => /ворота|gate/i.test(x.placeName || '');
    const list = h(
      'ol.trk',
      rows.map((x, i) =>
        h(
          'li.trk-row.stag' + (gate(x) ? '.is-gate' : ''),
          { style: { '--i': Math.min(i, 14) } },
          h('div.trk-t', h('b', { 'data-copy': x.date }, x.date), ' ', h('span.muted', { 'data-copy': x.time }, x.time)),
          h('div.trk-p', h('b', x.placeName || ''), x.sticker ? link(`/shk/${enc(x.sticker)}`, 'code muted', t('стикер') + ' ' + x.sticker) : null),
          x.whId ? h('span.chip.t-muted', h('span.lbl', 'wh'), String(x.whId)) : null,
        ),
      ),
    );
    fill(
      R.lowerBody,
      h(
        'div.bl-pad',
        h('div.who-sum', chip(String(rows.length), { icon: 'table', label: t('Жол') })),
        list,
      ),
    );
  }

  // ---------- Іске қосу ----------
  skeletonGrid();
  updateHero();
  updateDecl();
  paintLowerShell();
  applyFilter();
  start();
  maybeLoadLower(); // v0.22.5: жолдан ашылса «кім салды» бірден

  return () => {
    S.dead = true;
    S.seq++;
    stopPoll();
    S.tiles.clear();
  };
}
