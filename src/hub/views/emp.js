// «Сотрудник» (#/emp/<ID>) және «МХ» (#/mx/<МХ>) көріністері.
// Басты элемент: пик таймлайны (уақыт осі, Ctrl+дөңгелек масштаб, сүйреп жылжыту, hover lens, minimap).
// Көрініс бірнеше рет қатар тірі тұруы мүмкін: модульдік күй жоқ, id атрибуты жоқ, window тыңдаушылары жоқ.
import { card, chip, closeLens, dateCell, emptyState, errorState, fill, fmt, h, icon, lens, localeOf, motionOn, photo, router, segmented, send, shkLink, skeleton, statusPill, t, table, tareLink, toast, flag } from '../core.js';
import { countryOf } from '../../lib/hubcore.js';
import { attachCalendar } from '../core.js';
import { empHistory } from './emphist.js';
import { countUp } from '../fx.js';
import * as L from '../../lib/logic.js';
import * as D from '../demo.js';
import { personBadge, tareBadge } from '../people.js';

const MIN = 6e4;
const HOUR = 36e5;
const PRE = [
  { id: 'live', label: 'Соңғы 2 сағ', b: 2 * HOUR, a: 0 },
  { id: 'p1', label: '−2 / +10 мин', b: 2 * MIN, a: 10 * MIN },
  { id: 'p2', label: '±15 мин', b: 15 * MIN, a: 15 * MIN },
  { id: 'p3', label: '±1 сағ', b: HOUR, a: HOUR },
  { id: 'p4', label: '±3 сағ', b: 3 * HOUR, a: 3 * HOUR },
];
const WIDER = { p1: 'p2', p2: 'p3', p3: 'p4' };
const PALETTE = 8; // сотрудник түстері (МХ режимі)

// SVG өлшемдері (px)
const HT = 238;
const LANES = 5;
const LH = 21;
const TOP = 40;
const AXIS_Y = TOP + LANES * LH + 10;
const MINI_Y = AXIS_Y + 56;
const MINI_H = 28;
const PAD_R = 0.25; // жылжытуға болатын қосымша аралық (терезе ұзындығының үлесі)

// [қадам мс, ұсақ бөлік саны]
const STEPS = [[1e3, 5], [2e3, 4], [5e3, 5], [1e4, 5], [15e3, 3], [3e4, 3], [6e4, 6], [12e4, 4], [3e5, 5], [6e5, 5], [9e5, 3], [18e5, 3], [36e5, 6], [72e5, 4], [108e5, 3], [216e5, 6], [432e5, 6], [864e5, 4]];

const p2 = (n) => String(n).padStart(2, '0');
const enc = encodeURIComponent;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const dmy = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const hms = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
};
const hm = (ms) => hms(ms).slice(0, 5);
const rate = (n) => new Intl.NumberFormat(localeOf(), { maximumFractionDigits: 1 }).format(n);
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const signed = (ms) => (ms < 0 ? '−' : '+') + fmt.dur(Math.abs(ms));

/** Статус отбасы (түс) */
function famOf(r) {
  const s = r.status || '';
  if (/^(WOG|WRO|5LR)/.test(s)) return 'wog';
  if (/^(ORS|ORZ)/.test(s)) return 'sold';
  if (/^(ORG|OPS)/.test(s)) return 'arrive';
  if (/^(WMI|WWE|TWR)/.test(s)) return 'transit';
  return s ? 'pick' : 'move';
}
const FAM_LABEL = { pick: 'Пик', arrive: 'Жетті', transit: 'Телепорт / көші', sold: 'Сатылды', wog: 'Списан', move: 'Статуссыз' };

/** Күн мен уақыт жолдарынан ms: екеуі де бос — «тікелей» */
function parseStamp(dTxt, tTxt) {
  dTxt = String(dTxt || '').trim();
  tTxt = String(tTxt || '').trim();
  if (!dTxt && !tTxt) return { live: true };
  const v = L.parseClipTime(`${dTxt} ${tTxt}`.trim());
  if (!v || (!v.date && !v.time)) return null;
  const now = Date.now();
  const today = new Date(now);
  const [Y, M, D] = v.date ? v.date.split('-').map(Number) : [today.getFullYear(), today.getMonth() + 1, today.getDate()];
  const [hh, mi, ss] = (v.time || '12:00:00').split(':').map(Number);
  let ms = new Date(Y, M - 1, D, hh, mi, ss).getTime();
  if (!v.date && ms - now > 30 * MIN) ms -= 24 * HOUR; // түнгі ауысым: «кеше»
  return { ms };
}

/** Жақсы тордың қадамы: ең болмағанда ~92 px бір белгіге */
function pickStep(span, W) {
  const want = span / Math.max(1, W / 92);
  return STEPS.find((s) => s[0] >= want) || STEPS[STEPS.length - 1];
}
function ticksOf(v0, v1, step) {
  const off = new Date(v0).getTimezoneOffset() * MIN;
  const out = [];
  let tk = Math.ceil((v0 - off) / step) * step + off;
  for (; tk <= v1 && out.length < 400; tk += step) out.push(tk);
  return out;
}
const lowerBound = (rows, ms) => {
  let lo = 0;
  let hi = rows.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (rows[m].ms < ms) lo = m + 1;
    else hi = m;
  }
  return lo;
};

export async function render(outlet, params, query, ctx) {
  return mount(outlet, ctx, 'emp', String(params[0] || ''), query);
}
export async function renderMx(outlet, params, query, ctx) {
  return mount(outlet, ctx, 'mx', String(params[0] || ''), query);
}

function mount(outlet, ctx, mode, key, query) {
  const isMx = mode === 'mx';
  const go = (p) => (ctx.go || router.go)(p);
  const openTab = (p) => (ctx.openTab || ctx.go || router.go)(p);
  let alive = true;
  const timers = new Set();
  const later = (fn, ms) => {
    const id = setTimeout(() => (timers.delete(id), alive && fn()), ms);
    timers.add(id);
    return id;
  };

  const atQ = Number(query?.get('at')) || 0;
  const S = {
    at: atQ || null,
    pre: atQ ? 'p2' : 'live',
    custom: null, // v0.22.5 (user: «от–до өзім жаза алуым керек») — [a, b] қолмен жазылған аралық
    win: [0, 0],
    rows: [],
    fio: '',
    via: '',
    places: [],
    place: null,
    vols: new Map(),
    volErr: null,
    seq: 0,
    ready: false,
    err: null,
    q: '',
    sort: atQ ? 'asc' : 'desc',
    limit: 300,
    onlyEmp: '',
    rangeOn: true,
    nearIdx: -1,
    keyIdx: -1,
    hl: -1,
    empRank: new Map(),
    prevStats: {},
    scrollNear: false,
  };
  const keyShk = String(query?.get('shk') || '');
  let view = [0, 0]; // көрінетін аралық [v0, v1]
  let fit = [0, 0];
  let W = 0;
  let raf = 0;
  let laneScale = 0;
  let lanes = [];
  let drag = null;
  let dragEnd = 0;
  let tween = 0;
  let lensI = null;
  let lensTimer = 0;

  // ---------- Қаңқа ----------
  const root = h('div.emp' + (isMx ? '.is-mx' : ''), { dataset: { mode } });
  const heroAva = h('div.emp-ava');
  const nameEl = h('h1.emp-name');
  const subEl = h('div.emp-sub');
  const statsEl = h('div.emp-stats');
  const infoEl = h('dl.emp-info-kv');
  const hero = h('section.card.spot.emp-hero', heroAva, h('div.emp-who', nameEl, subEl), infoEl);

  // басқару жолағы
  const seg = segmented({ items: PRE.map((p) => ({ id: p.id, label: p.label })), value: S.pre, onChange: onPreset });
  const dIn = h('input.input.emp-in.emp-d', { type: 'text', placeholder: t('ДД.ММ.ГГГГ'), 'aria-label': t('Күні'), autocomplete: 'off', spellcheck: 'false', inputmode: 'numeric' });
  const tIn = h('input.input.emp-in.emp-tm', { type: 'text', placeholder: t('ЧЧ:ММ:СС'), 'aria-label': t('Уақыты'), autocomplete: 'off', spellcheck: 'false', inputmode: 'numeric' });
  const prevBtn = h('button.btn.btn-icon.btn-sm.btn-ghost', { type: 'button', title: t('Алдыңғы аралық'), 'aria-label': t('Алдыңғы аралық'), on: { click: () => shift(-1) } }, icon('back', 15));
  const nextBtn = h('button.btn.btn-icon.btn-sm.btn-ghost', { type: 'button', title: t('Келесі аралық'), 'aria-label': t('Келесі аралық'), on: { click: () => shift(1) } }, icon('arrow', 15));
  const liveBtn = h('button.btn.btn-sm', { type: 'button', on: { click: () => onPreset('live') } }, icon('clock', 14), t('Қазір'));
  const reloadBtn = h('button.btn.btn-sm.btn-icon', { type: 'button', title: t('Жаңарту'), 'aria-label': t('Жаңарту'), on: { click: () => load() } }, icon('refresh', 15));
  const rangeTxt = h('span.emp-range');
  // v0.22.5: «от» / «до» — жол уақытымен толады, өзің жазасың (ДД.ММ.ГГГГ ЧЧ:ММ:СС немесе тек ЧЧ:ММ), Enter — жүктеу
  const fromIn = h('input.input.emp-in.emp-rg', { type: 'text', placeholder: t('ДД.ММ.ГГГГ ЧЧ:ММ'), 'aria-label': t('от'), autocomplete: 'off', spellcheck: 'false' });
  const toIn = h('input.input.emp-in.emp-rg', { type: 'text', placeholder: t('ДД.ММ.ГГГГ ЧЧ:ММ'), 'aria-label': t('до'), autocomplete: 'off', spellcheck: 'false' });
  const goBtn = h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: () => commitRange() } }, icon('search', 14), t('Көрсету'));
  for (const el of [fromIn, toIn]) el.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), commitRange()));
  // v0.22.6: күнтізбе — басқанда ашылады
  attachCalendar(fromIn, { time: true });
  attachCalendar(toIn, { time: true });
  attachCalendar(dIn, { time: false });
  const bar = h(
    'div.emp-bar',
    seg,
    h('div.emp-when', prevBtn, h('div.emp-flds', h('span.emp-at', t('от')), fromIn, h('span.emp-at', t('до')), toIn, goBtn), nextBtn),
    liveBtn,
    reloadBtn,
    rangeTxt,
  );
  const noteBox = h('div.emp-notes');

  // таймлайн
  const legend = h('div.emp-keys');
  const zoomOut = h('button.btn.btn-icon.btn-sm.btn-ghost', { type: 'button', title: t('Кішірейту'), 'aria-label': t('Кішірейту'), on: { click: () => zoomBy(1.6) } }, icon('minus', 15));
  const zoomIn = h('button.btn.btn-icon.btn-sm.btn-ghost', { type: 'button', title: t('Үлкейту'), 'aria-label': t('Үлкейту'), on: { click: () => zoomBy(1 / 1.6) } }, icon('plus', 15));
  const fitBtn = h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => fitView(true) } }, icon('zoom', 14), t('Барлығы'));
  const nearBtn = h('button.btn.btn-sm.btn-ghost.emp-near', { type: 'button', hidden: true, on: { click: () => S.nearIdx >= 0 && focusOn(S.rows[S.nearIdx].ms) } });
  const tlHost = h('div.emp-tl');
  const tlCard = card({ title: t('Пик таймлайны'), icon: 'clock', spot: false, cls: 'emp-tlc', actions: [legend, nearBtn, zoomOut, zoomIn, fitBtn] });
  const tw = h('div');
  tw.innerHTML =
    `<svg class="emp-svg" tabindex="0" role="application" aria-label="${esc(t('Пик таймлайны'))}" preserveAspectRatio="none">` +
    '<g class="g-bg"></g><g class="g-dots"></g><g class="g-fg"></g><g class="g-mini"></g></svg>';
  const svg = tw.firstChild;
  const gBg = svg.querySelector('.g-bg');
  const gDots = svg.querySelector('.g-dots');
  const gFg = svg.querySelector('.g-fg');
  const gMini = svg.querySelector('.g-mini');
  tlHost.append(svg, h('div.emp-hint', h('kbd', 'Ctrl'), ' + ', t('дөңгелек: масштаб'), h('span.dotsep', '·'), t('сүйреу: жылжыту')));
  tlCard.setBody(tlHost);

  // төменгі бөлік
  const topCard = card({ title: t('Ең үлкен пиктері'), icon: 'package', cls: 'emp-topc' });
  const bkCard = card({ title: isMx ? t('Сотрудниктер') : t('МХ бойынша'), icon: isMx ? 'user' : 'pin', cls: 'emp-bkc' });
  const bk2Card = card({ title: t('Тара бойынша'), icon: 'tare', cls: 'emp-bkc' });
  const side = h('div.emp-side', topCard, bkCard, bk2Card);

  const search = h('input.input', { type: 'search', placeholder: t('Іздеу: ШК, статус, МХ, тара…'), 'aria-label': t('Іздеу'), on: { input: onSearch } });
  const sortSeg = segmented({
    items: [{ id: 'asc', label: 'Ескіден' }, { id: 'desc', label: 'Жаңадан' }],
    value: S.sort,
    onChange: (v) => {
      S.sort = v;
      paintTable();
    },
  });
  sortSeg.title = t('Сұрыптау');
  const countEl = h('span.emp-cnt.muted');
  const rangeChip = h('button.chip.emp-rchip', { type: 'button', hidden: true, on: { click: () => ((S.rangeOn = !S.rangeOn), paintTable(), syncRangeChip()) } });
  const tbl = table({ cols: tableCols(), rows: [], rowClass, onRow: (r) => openTab(`/shk/${enc(r.id)}`), empty: t('Бұл сүзгіде пик жоқ'), max: '64vh' });
  const moreBtn = h('button.btn.btn-sm', { type: 'button', hidden: true, on: { click: () => ((S.limit += 400), paintTable(true)) } });
  const tblCard = card({
    title: t('Пиктер'),
    icon: 'table',
    flush: true,
    cls: 'emp-tblc',
    actions: [h('span.search', icon('search', 15), search), sortSeg],
  });
  tblCard.setBody(h('div.emp-tbl-head', countEl, rangeChip), tbl, h('div.emp-more', moreBtn));
  const low = h('div.emp-low', side, tblCard);

  const body = h('div.emp-body', tlCard, low);
  const stateBox = h('div.emp-state');
  // «История сотрудника» — беттің ФИО-сы белгілі болған соң (бір адам болсын)
  const histHost = h('div.emp-hist');
  let histFio = null;
  const paintHist = () => {
    if (isMx || histFio === (S.fio || '')) return;
    histFio = S.fio || '';
    fill(histHost, empHistory(key, { at: S.at || Date.now(), name: S.fio || undefined, cc: countryOf(S.rows.find((r) => r.block)?.block) || undefined }));
  };
  // Финансовые разделы сотрудника намеренно разделены: операционная финкарточка
  // не смешивается с расчётным тарификатором.
  const finance = h('section.card.spot.emp-fin');
  let financeTab = 'fin';
  const financeMetric = (label, value, note, tone = 'route') => h('div.emp-fin-metric', h('span', label), h('b', { class: tone }, value), h('small', note));
  const paintFinance = () => {
    const isFin = financeTab === 'fin';
    const seg = segmented({
      items: [{ id: 'fin', label: 'Финкарточка', icon: 'layers' }, { id: 'tariff', label: 'Тарификатор', icon: 'tag' }],
      value: financeTab,
      onChange: (v) => ((financeTab = v), paintFinance()),
    });
    fill(
      finance,
      h('div.emp-fin-head', h('div', h('span.eyebrow', icon('layers', 14), 'Финансовая информация'), h('h3', isFin ? 'Финкарточка' : 'Тарификатор'), h('p.muted', isFin ? 'Операционные данные за выбранную смену' : 'Общий баланс и удержания сотрудника')), seg),
      h('div.emp-fin-grid', ...(isFin
        ? [financeMetric('Выработка за месяц', '182 ч', 'декабрь 2026', 'route'), financeMetric('Списания по ШК', '3', 'на сумму 191,65 BYN', 'alarm'), financeMetric('Возвраты / оприходования', '1', 'на сумму 63,55 BYN', 'arrive')]
        : [financeMetric('Общий баланс', '+1 284,40 BYN', 'к выплате', 'arrive'), financeMetric('Штрафы', '0,00 BYN', 'за текущий период', 'route'), financeMetric('Вендинг', '−18,50 BYN', '2 использования', 'alarm')]),
      ),
    );
  };
  paintFinance();
  // user 2026-12-15: «История сотрудника» әрқашан бірінші, пик таймлайнынан бұрын
  if (isMx) root.append(hero, histHost);
  else root.append(hero, histHost, finance);
  paintHist();
  outlet.append(root);

  // ---------- Hero ----------
  function paintHero() {
    paintHist();
    const n = S.rows.length;
    if (isMx) {
      if (!heroAva.firstChild) heroAva.append(h('span.emp-mxico', icon('pin', 40)));
      fill(nameEl, key);
      nameEl.classList.add('is-mx');
      infoEl.hidden = true;
    } else {
      const cc = countryOf(S.rows.find((r) => r.block)?.block) || D.empInfo(key).cc; // жалауша — пиктерінің складынан
      const info = D.empInfo(key, { cc, name: S.fio || undefined });
      const see = D.canSeePerson(cc);
      if (S.avaFor !== S.fio + see) {
        S.avaFor = S.fio + see;
        fill(heroAva, see ? photo(key, { size: 92, name: S.fio }) : h('span.dava.blurred.emp-blur-ava', { style: { '--s': '92px', '--h': 215 } }, '?'));
      }
      const nm = S.fio || (S.ready || S.err ? D.empInfo(key, { cc }).name : '');
      fill(nameEl, cc ? flag(cc) : null, cc ? ' ' : null, !nm ? h('span.sk.emp-nsk') : see ? nm : h('span.pb-bl', { title: 'Полный ID доступен только руководителю' }, D.decoyName(key)));
      const lastEv = D.skud(key, Date.now()).events.filter((e) => e.at <= Date.now()).pop();
      const office = info.office?.name || D.OFFICES.find((o) => o.cc === cc)?.name || D.COUNTRIES[cc] || '—';
      fill(infoEl,
        h('dt', 'Должность'), h('dd', info.position || '—'),
        h('dt', 'Департамент'), h('dd', info.department || '—'),
        h('dt', 'Договор'), h('dd', h('span.pc-st' + (info.fired ? '.bad' : '.ok'), info.contract || (info.fired ? 'Неактивен' : 'Активен'))),
        h('dt', 'Последний ЛО'), h('dd', office, lastEv ? h('small.muted', ` · ${dmy(lastEv.at)} ${hms(lastEv.at).slice(0, 5)}`) : null),
      );
      infoEl.hidden = !see;
    }
    const subs = isMx ? [] : [personBadge(key, { cc: countryOf(S.rows.find((r) => r.block)?.block) || D.empInfo(key).cc, at: S.at || undefined })];
    if (isMx && S.place) subs.push(chip(String(S.place.id || ''), { copy: true, label: t('МХ ID'), icon: 'pin' }), chip(String(S.place.wh || ''), { copy: true, label: t('Склад'), icon: 'warehouse' }));
    if (isMx) nameEl.dataset.copy = key;
    if (S.pre === 'live') subs.push(h('span.emp-live', h('i'), 'Активен'));
    fill(subEl, subs);
    // көрсеткіштер
    const mxs = new Set(S.rows.map((r) => r.mx).filter(Boolean));
    const emps = new Set(S.rows.map((r) => r.emp).filter(Boolean));
    const tares = new Set(S.rows.map((r) => r.tare).filter(Boolean));
    const span = n > 1 ? S.rows[n - 1].ms - S.rows[0].ms : 0;
    const pace = n ? (span >= MIN ? n / (span / MIN) : n) : 0;
    const vals = [
      [t('Пик'), n, 'route', 'n'],
      [isMx ? t('Сотрудник') : t('МХ'), isMx ? emps.size : mxs.size, '', 'x'],
      [t('Тара'), tares.size, '', 't'],
      [t('Пик / мин'), pace, 'arrive', 'p'],
    ];
    fill(
      statsEl,
      vals.map(([label, v, tone, k]) => {
        const num = h('span.n', S.ready ? '' : S.err ? h('span.muted', '–') : h('span.sk.emp-vsk'));
        if (S.ready) {
          // rAF уақыты кейде performance.now()-дан кіші: теріс мән болмасын
          const fmtN = k === 'p' ? (x) => (x < 10 ? rate(Math.max(0, x)) : String(Math.round(x))) : (x) => fmt.num(Math.max(0, Math.round(x)));
          countUp(num, v, { from: S.prevStats[k] || 0, format: fmtN });
          S.prevStats[k] = v;
        }
        return h('div.stat' + (tone ? '.t-' + tone : ''), h('span.l', label), h('span.v', num));
      }),
    );
  }

  // ---------- Басқару жолағы ----------
  const win = () => {
    if (S.custom) return S.custom;
    if (!S.at) {
      const now = Date.now();
      return [now - 2 * HOUR, now];
    }
    const p = PRE.find((x) => x.id === S.pre) || PRE[2];
    return [S.at - p.b, S.at + p.a];
  };
  function syncBar() {
    seg.set(S.custom ? '' : S.pre);
    if (S.at) {
      dIn.value = dmy(S.at);
      tIn.value = hms(S.at);
    } else {
      dIn.value = '';
      tIn.value = '';
    }
    nextBtn.disabled = !S.at;
    const [a, b] = S.win[0] ? S.win : win();
    if (document.activeElement !== fromIn) fromIn.value = `${dmy(a)} ${hms(a)}`;
    if (document.activeElement !== toIn) toIn.value = `${dmy(b)} ${hms(b)}`;
    const sameDay = dmy(a) === dmy(b);
    fill(rangeTxt, icon('clock', 14), h('span', `${dmy(a)} ${hm(a)} → ${sameDay ? '' : dmy(b) + ' '}${hm(b)}`), h('span.muted', `(${fmt.dur(b - a)})`));
  }
  // «ДД.ММ.ГГГГ ЧЧ:ММ[:СС]» / «ЧЧ:ММ[:СС]» (күні ref-тен) → жергілікті мс
  function parseWhen(txt, ref) {
    const s2 = String(txt || '').trim();
    const dm = s2.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
    const tm = s2.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!dm && !tm) return null;
    const r = new Date(ref || Date.now());
    const d = dm ? new Date(+dm[3], +dm[2] - 1, +dm[1]) : new Date(r.getFullYear(), r.getMonth(), r.getDate());
    if (tm) d.setHours(+tm[1], +tm[2], +(tm[3] || 0), 0);
    const ms = d.getTime();
    return Number.isFinite(ms) ? ms : null;
  }
  function commitRange() {
    const [a0, b0] = S.win[0] ? S.win : win();
    const a = parseWhen(fromIn.value, a0);
    const b = parseWhen(toIn.value, a ?? b0);
    if (a == null || b == null || b <= a || b - a > 2 * 864e5) {
      for (const el of [fromIn, toIn]) {
        el.classList.remove('is-bad');
        void el.offsetWidth;
        el.classList.add('is-bad');
      }
      toast(t('«от» «до»-дан ерте болсын, аралық 2 тәуліктен аспасын'), 'alarm');
      return;
    }
    S.custom = [a, b];
    S.at = Math.round((a + b) / 2);
    if (S.pre === 'live') S.pre = 'p2';
    S.sort = 'asc';
    sortSeg.set('asc');
    syncBar();
    load();
  }
  function onPreset(id) {
    S.custom = null;
    S.pre = id;
    if (id === 'live') S.at = null;
    else if (!S.at) S.at = Date.now();
    S.sort = S.at ? 'asc' : 'desc';
    sortSeg.set(S.sort);
    syncBar();
    load();
  }
  function shift(dir) {
    if (S.custom) {
      const len = S.custom[1] - S.custom[0];
      S.custom = [S.custom[0] + dir * len, S.custom[1] + dir * len];
      S.at += dir * len;
      syncBar();
      load();
      return;
    }
    if (!S.at) {
      S.at = Date.now() - 3 * HOUR;
      S.pre = 'p3';
    } else {
      const p = PRE.find((x) => x.id === S.pre) || PRE[2];
      S.at += dir * (p.b + p.a);
    }
    S.sort = 'asc';
    sortSeg.set('asc');
    syncBar();
    load();
  }
  function commitInputs() {
    const v = parseStamp(dIn.value, tIn.value);
    if (!v) {
      for (const el of [dIn, tIn]) {
        el.classList.remove('is-bad');
        void el.offsetWidth;
        el.classList.add('is-bad');
      }
      return;
    }
    if (v.live) return onPreset('live');
    S.at = v.ms;
    if (S.pre === 'live') S.pre = 'p2';
    S.sort = 'asc';
    sortSeg.set('asc');
    syncBar();
    load();
  }
  for (const el of [dIn, tIn]) {
    el.addEventListener('paste', (e) => {
      const txt = e.clipboardData?.getData('text') || '';
      const v = L.parseClipTime(txt);
      if (!v) return;
      e.preventDefault();
      if (v.date) dIn.value = v.date.split('-').reverse().join('.');
      if (v.time) tIn.value = v.time;
      commitInputs();
    });
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        commitInputs();
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        el.blur();
      }
    });
    el.addEventListener('change', commitInputs);
    el.addEventListener('animationend', () => el.classList.remove('is-bad'));
  }

  // ---------- Сүзгі ----------
  function applyFilter() {
    const q = S.q.trim().toLowerCase();
    for (const r of S.rows) {
      let ok = !S.onlyEmp || r.emp === S.onlyEmp;
      if (ok && q) {
        const v = S.vols.get(r.id);
        ok = [r.id, r.sticker, r.status, r.desc, r.mx, r.tare, r.emp, r.fio, v?.name].some((x) => x && String(x).toLowerCase().includes(q));
      }
      r._m = ok;
    }
  }
  function onSearch() {
    later(() => {
      S.q = search.value;
      S.limit = 300;
      applyFilter();
      schedule();
      paintTable();
    }, 120);
  }

  // ---------- Деректер ----------
  async function load() {
    const my = ++S.seq;
    S.win = win();
    root.classList.add('is-loading');
    syncBar();
    const [a, b] = S.win;
    const w = L.nearWindow(a, 0, Math.max(1000, b - a));
    let res;
    if (isMx) res = await send({ type: 'view-picks-mx', mx: key, w });
    else res = await send({ type: 'view-picks', emp: key, w });
    if (!alive || my !== S.seq) return;
    root.classList.remove('is-loading');
    S.volErr = null;
    if (!res?.ok) {
      S.err = res || { ok: false, code: 'fail' };
      S.rows = [];
      paintState();
      paintHero();
      return;
    }
    S.err = null;
    S.ready = true;
    S.fio = res.fio || S.fio || '';
    S.via = res.via || '';
    S.places = res.places || [];
    S.place = res.place || null;
    const rows = (res.rows || [])
      .filter((r) => r && r.ms)
      .map((r) => ({ ...r }))
      .sort((x, y) => x.ms - y.ms);
    rows.forEach((r, i) => (r._i = i));
    S.rows = rows;
    S.nearIdx = -1;
    S.keyIdx = -1;
    if (S.at && rows.length) {
      let best = Infinity;
      rows.forEach((r, i) => {
        const d = Math.abs(r.ms - S.at);
        if (d < best) ((best = d), (S.nearIdx = i));
      });
    }
    if (keyShk) S.keyIdx = rows.findIndex((r) => r.id === keyShk || r.sticker === keyShk);
    // МХ режимі: сотрудниктер саны бойынша түс рейтингі
    S.empRank = new Map();
    if (isMx) {
      const cnt = new Map();
      rows.forEach((r) => r.emp && cnt.set(r.emp, (cnt.get(r.emp) || 0) + 1));
      [...cnt.entries()].sort((x, y) => y[1] - x[1]).forEach(([id], i) => S.empRank.set(id, i));
    }
    if (S.onlyEmp && !S.empRank.has(S.onlyEmp)) S.onlyEmp = '';
    S.limit = 300;
    S.scrollNear = true;
    laneScale = 0;
    ctx.title?.(isMx ? `${t('МХ')} ${key}` : `${t('Сотрудник')} ${S.fio || key}`);
    applyFilter();
    paintState();
    if (!rows.length) return paintHero();
    fitView(false);
    paintAll();
    prefetchVols();
  }

  function paintState() {
    const e = S.err;
    const isEmpty = !e && S.ready && !S.rows.length;
    body.hidden = !!e || isEmpty || !S.ready;
    stateBox.hidden = !(e || isEmpty || !S.ready);
    if (!stateBox.hidden) {
      if (!S.ready && !e) {
        fill(stateBox, h('div.card.emp-skel', skeleton(1, 'emp-skel-tl'), h('div.emp-skel-row', skeleton(4), skeleton(6))));
      } else if (e && e.code === 'mx-many') {
        fill(
          stateBox,
          h(
            'div.card',
            h('div.card-b', emptyState(t('Бірнеше МХ табылды, керегін таңдаңыз'), { icon: 'pin', action: h('div.row-wrap.emp-opts', (e.options || []).map((o) => h('a.chip.t-route', { href: `#/mx/${enc(o)}${S.at ? '?at=' + S.at : ''}` }, o))) })),
          ),
        );
      } else if (e && e.code === 'mx-none') {
        fill(stateBox, h('div.card', h('div.card-b', emptyState(t('Мұндай МХ табылмады: атауын WMS-тегідей жазыңыз'), { icon: 'pin' }))));
      } else if (e) {
        fill(stateBox, h('div.card', h('div.card-b', errorState(e, () => load()))));
      } else {
        const next = WIDER[S.pre];
        const act = h(
          'div.row-wrap',
          next || S.pre === 'live' ? h('button.btn.btn-primary.btn-sm', { type: 'button', on: { click: widen } }, icon('zoom', 14), t('Аралықты кеңейту')) : null,
          S.at ? h('button.btn.btn-sm', { type: 'button', on: { click: () => onPreset('live') } }, icon('clock', 14), t('Қазір')) : null,
        );
        fill(stateBox, h('div.card', h('div.card-b', emptyState(t('Бұл аралықта пик жоқ'), { icon: 'search', action: act }))));
      }
    }
    paintNotes();
  }
  function widen() {
    if (S.pre === 'live') {
      S.at = Date.now() - 3 * HOUR;
      S.pre = 'p4';
    } else S.pre = WIDER[S.pre] || S.pre;
    S.sort = 'asc';
    sortSeg.set('asc');
    syncBar();
    load();
  }

  function paintNotes() {
    const notes = [];
    if (!isMx && (S.via === 'shared' || /wbwh/i.test(S.fio))) {
      const places = S.places.slice(0, 4);
      notes.push(
        h(
          'div.emp-note',
          icon('info', 17),
          h(
            'div',
            h('b', t('Пиктер ортақ WBWH аккаунты арқылы табылды')),
            h('span', ' ' + t('(Великий Камень): нақты сотрудниктің пиктері МХ және shk-discard бойынша жиналды.')),
            places.length ? h('div.row-wrap.emp-pl', places.map((p) => h('a.chip.t-muted', { href: `#/mx/${enc(p)}${S.at ? '?at=' + S.at : ''}` }, icon('pin', 12), p))) : null,
          ),
        ),
      );
    }
    fill(noteBox, notes);
    tagLinks(noteBox);
  }

  // ---------- Көлемдер / атаулар ----------
  const inflight = new Map();
  function loadVols(list) {
    const need = [];
    const seen = new Set();
    for (const r of list) {
      if (!r?.id || S.vols.has(r.id) || inflight.has(r.id) || seen.has(r.id)) continue;
      seen.add(r.id);
      need.push(r);
    }
    const jobs = [];
    for (let i = 0; i < need.length; i += 80) {
      const part = need.slice(i, i + 80);
      const p = send({ type: 'view-volumes', items: part.map((r) => ({ id: r.id, sticker: r.sticker })) }, 90000).then((res) => {
        part.forEach((r) => inflight.delete(r.id));
        if (!alive) return;
        if (res?.ok) part.forEach((r) => S.vols.set(r.id, res.vols?.[r.id] || null));
        else {
          S.volErr = res;
          part.forEach((r) => S.vols.set(r.id, null));
        }
      });
      part.forEach((r) => inflight.set(r.id, p));
      jobs.push(p);
    }
    for (const r of list) inflight.has(r.id) && jobs.push(inflight.get(r.id));
    return Promise.all(jobs);
  }
  function prefetchVols() {
    const my = S.seq;
    const anchor = S.at || (S.win[0] + S.win[1]) / 2;
    const near = [...S.rows].sort((x, y) => Math.abs(x.ms - anchor) - Math.abs(y.ms - anchor)).slice(0, 80);
    paintTop(true);
    loadVols(near).then(() => {
      if (!alive || my !== S.seq) return;
      paintTop(false);
      applyFilter();
      paintTable(true);
      // кестенің көрінетін алғашқы жолдары да атау алсын
      const shown = shownRows().slice(0, 80);
      loadVols(shown).then(() => alive && my === S.seq && (applyFilter(), paintTable(true)));
    });
  }

  // ---------- Төменгі бөлік: top, бөліністер ----------
  function paintTop(loading) {
    if (loading) return topCard.setBody(skeleton(4));
    const withVol = [...new Map(S.rows.filter((r) => S.vols.get(r.id)?.volume > 0).map((r) => [r.id, r])).values()].sort((x, y) => S.vols.get(y.id).volume - S.vols.get(x.id).volume).slice(0, 5);
    if (!withVol.length) {
      topCard.setBody(S.volErr ? errorState(S.volErr, () => (S.vols.clear(), prefetchVols())) : emptyState(t('Көлем деректері жоқ'), { icon: 'package' }));
      return;
    }
    const max = S.vols.get(withVol[0].id).volume;
    const checked = [...S.vols.values()].filter((v) => v?.volume > 0).length;
    topCard.setBody(
      h(
        'div.emp-top',
        withVol.map((r, i) => {
          const v = S.vols.get(r.id);
          return h(
            'div.emp-top-i.stag',
            { style: { '--i': i, '--w': (v.volume / max).toFixed(3) }, on: { pointerenter: () => setHl(r._i), pointerleave: () => setHl(-1) } },
            h('span.emp-rank', String(i + 1)),
            h('div.emp-top-m', h('a.emp-top-nm', { href: `#/shk/${enc(r.id)}`, title: v.name || '' }, v.name || t('Тауар')), h('div.row-wrap', chip(r.id, { copy: `пример ШК ${r.id}`, label: t('пример ШК'), icon: 'copy' }), h('span.muted.emp-top-t', hms(r.ms) + (S.at ? ' · ' + signed(r.ms - S.at) : '')))),
            h('div.emp-top-r', h('b.emp-ml', fmt.ml(v.volume)), h('button.btn.btn-ghost.btn-icon.btn-sm', { type: 'button', title: t('Таймлайнда көрсету'), 'aria-label': t('Таймлайнда көрсету'), on: { click: () => focusOn(r.ms) } }, icon('pin', 15))),
            h('span.emp-bar-fill'),
          );
        }),
        h('p.emp-top-note.muted', t('Көлем {} товар бойынша (уақытқа жақындары)', checked)),
      ),
    );
    tagLinks(topCard);
  }

  function groupCount(keyFn) {
    const m = new Map();
    for (const r of S.rows) {
      const k = keyFn(r);
      if (!k) continue;
      const g = m.get(k) || { k, n: 0, last: r };
      g.n++;
      if (r.ms > g.last.ms) g.last = r;
      m.set(k, g);
    }
    return [...m.values()].sort((x, y) => y.n - x.n);
  }
  function bkRow(href, label, n, max, extra) {
    return h('a.emp-bk-i', { href }, h('span.bar', { style: { '--w': (n / max).toFixed(3) } }), extra || null, h('span.nm', label), h('b.n', fmt.num(n)));
  }
  function paintBreak() {
    const tareRows = groupCount((r) => r.tare).slice(0, 5);
    const bkList = (rows, mk) => (rows.length ? h('div.emp-bk', rows.map((g, i) => mk(g, i, rows[0].n))) : emptyState(t('Дерек жоқ'), { icon: 'layers' }));
    if (isMx) {
      const ppl = groupCount((r) => r.emp).slice(0, 8);
      bkCard.setBody(
        bkList(ppl, (g, i, max) => {
          const fio = S.rows.find((r) => r.emp === g.k)?.fio || '';
          const rank = S.empRank.get(g.k);
          const sw = h('span.emp-sw' + (rank < PALETTE ? '.c' + rank : '.cx'));
          const el = h('div.emp-bk-i.is-btn' + (S.onlyEmp === g.k ? '.is-on' : ''), { role: 'button', tabindex: '0', title: t('Тек осы сотрудник'), on: { click: () => toggleEmp(g.k), keydown: (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleEmp(g.k)) } }, h('span.bar', { style: { '--w': (g.n / max).toFixed(3) } }), sw, i < 5 ? photo(g.k, { size: 26, name: fio }) : null, h('span.nm', fio || g.k, fio ? h('span.muted', ' ' + g.k) : null), h('a.emp-go', { href: `#/emp/${enc(g.k)}${S.at ? '?at=' + S.at + '&mx=' + enc(key) : ''}`, title: t('Сотрудник беті'), 'aria-label': t('Сотрудник беті') }, icon('arrow', 14)), h('b.n', fmt.num(g.n)));
          return el;
        }),
      );
    } else {
      const mxs = groupCount((r) => r.mx).slice(0, 6);
      bkCard.setBody(bkList(mxs, (g, i, max) => bkRow(`#/mx/${enc(g.k)}${S.at ? '?at=' + S.at : ''}`, g.k, g.n, max)));
    }
    bk2Card.setBody(
      bkList(tareRows, (g, i, max) => {
        const q = new URLSearchParams();
        if (g.last.tareType) q.set('type', g.last.tareType);
        q.set('at', g.last.ms);
        return bkRow(`#/box/${enc(g.k)}?${q}`, g.k, g.n, max, h('span.muted.emp-ty', g.last.tareType || ''));
      }),
    );
    tagLinks(bkCard);
    tagLinks(bk2Card);
  }
  function toggleEmp(id) {
    S.onlyEmp = S.onlyEmp === id ? '' : id;
    S.limit = 300;
    applyFilter();
    paintBreak();
    paintLegend();
    schedule();
    paintTable();
  }

  // ---------- Кесте ----------
  function tableCols() {
    const cols = [
      {
        label: t('Уақыты'),
        render: (r) => {
          const d = fmt.dt(r.datetime);
          return d.time ? h('div.emp-time', h('div', h('b', { 'data-copy': d.time }, d.time), d.ms ? h('span.sub', ':' + d.ms) : null), h('span.sub', { 'data-copy': d.date }, d.date)) : dateCell(r.datetime);
        },
      },
      {
        label: t('Тауар'),
        render: (r) => {
          const v = S.vols.get(r.id);
          return h('div.emp-item', h('div.row-wrap.emp-ids', shkLink(r.id), r.sticker && r.sticker !== r.id ? h('span.sub.code', r.sticker) : null), v?.name ? h('div.sub.emp-nm', { title: v.name }, v.name) : null);
        },
      },
      { label: t('Статус'), filter: true, render: (r) => statusPill(r.status, r.desc) },
    ];
    if (isMx) cols.push({ label: t('Сотрудник'), filter: true, render: (r) => (r.emp ? personBadge(r.emp, { name: r.fio || undefined, fio: !r.fio, cc: countryOf(r.block) || undefined, at: r.ms, mx: key }) : '') });
    else cols.push({ label: t('МХ'), filter: true, prio: 2, render: (r) => (r.mx ? h('a.emp-mx', { href: `#/mx/${enc(r.mx)}?at=${r.ms}`, title: r.mx }, r.mx) : '') });
    cols.push({ label: t('Тара'), filter: true, prio: isMx ? 2 : undefined, render: (r) => (r.tare ? tareBadge(r.tare, { type: r.tareType, at: r.ms, shk: r.id }) : h('span.muted', '·')) });
    cols.push({ label: t('Көлем'), num: true, prio: 3, render: (r) => (S.vols.get(r.id)?.volume ? fmt.ml(S.vols.get(r.id).volume) : '') });
    return cols;
  }
  function rowClass(r) {
    if (r._i === S.nearIdx || r._i === S.keyIdx) return 'is-pick';
    return famOf(r) === 'wog' ? 'is-wog' : '';
  }
  const inView = (r) => r.ms >= view[0] && r.ms <= view[1];
  const isFit = () => Math.abs(view[0] - fit[0]) < (fit[1] - fit[0]) * 0.012 && Math.abs(view[1] - fit[1]) < (fit[1] - fit[0]) * 0.012;
  const rangeActive = () => S.rangeOn && !isFit();
  function shownRows() {
    const ra = rangeActive();
    let rows = S.rows.filter((r) => r._m && (!ra || inView(r)));
    if (S.sort === 'desc') rows = rows.reverse();
    return rows;
  }
  function syncRangeChip() {
    const fitNow = isFit();
    rangeChip.hidden = fitNow;
    rangeChip.classList.toggle('is-on', S.rangeOn);
    fill(rangeChip, icon('filter', 12), S.rangeOn ? t('Тек көрінетін аралық: {}–{}', hms(view[0]), hms(view[1])) : t('Бүкіл терезе'));
  }
  function paintTable(keepScroll) {
    const rows = shownRows();
    const total = S.rows.length;
    const part = rows.slice(0, S.limit);
    const wrapTop = tbl.scrollTop;
    tbl.setRows(part);
    tbl.querySelectorAll('tbody tr').forEach((tr, i) => (tr.dataset.i = part[i]?._i ?? ''));
    tagLinks(tbl);
    fill(countEl, t('{} / {} пик', fmt.num(rows.length), fmt.num(total)));
    moreBtn.hidden = rows.length <= S.limit;
    fill(moreBtn, icon('plus', 14), t('Тағы көрсету'));
    syncRangeChip();
    if (keepScroll) tbl.scrollTop = wrapTop;
    else if (S.scrollNear) {
      S.scrollNear = false;
      const tr = tbl.querySelector(`tbody tr[data-i="${S.nearIdx >= 0 ? S.nearIdx : S.keyIdx}"]`);
      if (tr) tbl.scrollTop = Math.max(0, tr.offsetTop - tbl.clientHeight / 2 + tr.offsetHeight / 2);
      else tbl.scrollTop = 0;
    }
  }
  tbl.addEventListener('pointerover', (e) => {
    const tr = e.target.closest?.('tbody tr[data-i]');
    setHl(tr && tr.dataset.i !== '' ? +tr.dataset.i : -1);
  });
  tbl.addEventListener('pointerleave', () => setHl(-1));

  function setHl(i) {
    if (i === S.hl) return;
    svg.querySelector('.dot.is-hl')?.classList.remove('is-hl');
    S.hl = i;
    if (i >= 0) svg.querySelector(`.dot[data-i="${i}"]`)?.classList.add('is-hl');
  }

  // ---------- Таймлайн ----------
  const fullSpan = () => Math.max(1000, S.win[1] - S.win[0]);
  function fitView(animate) {
    const span = fullSpan();
    const pad = span * 0.02;
    fit = [S.win[0] - pad, S.win[1] + pad];
    if (animate) return tweenTo(fit[0], fit[1]);
    view = [...fit];
    onViewport();
  }
  function limits() {
    const span = fullSpan();
    return { lo: S.win[0] - span * PAD_R, hi: S.win[1] + span * PAD_R, min: 4000, max: span * (1 + 2 * PAD_R) };
  }
  function setView(v0, v1) {
    const l = limits();
    let span = clamp(v1 - v0, l.min, l.max);
    const mid = (v0 + v1) / 2;
    v0 = mid - span / 2;
    if (v0 < l.lo) v0 = l.lo;
    if (v0 + span > l.hi) v0 = Math.max(l.lo, l.hi - span);
    view = [v0, v0 + span];
    schedule();
    onViewport();
  }
  function tweenTo(a, b) {
    cancelAnimationFrame(tween);
    if (!motionOn()) return setView(a, b);
    const [s0, s1] = view;
    const t0 = performance.now();
    const step = (now) => {
      if (!alive) return;
      const p = Math.min(1, (now - t0) / 340);
      const e = 1 - Math.pow(1 - p, 3);
      setView(s0 + (a - s0) * e, s1 + (b - s1) * e);
      if (p < 1) tween = requestAnimationFrame(step);
    };
    tween = requestAnimationFrame(step);
  }
  function zoomBy(f, px = W / 2) {
    const span = view[1] - view[0];
    const m = view[0] + (px / (W || 1)) * span;
    const ns = span * f;
    tweenTo(m - (px / (W || 1)) * ns, m + (1 - px / (W || 1)) * ns);
  }
  function focusOn(ms, span = 3 * MIN) {
    tweenTo(ms - span / 2, ms + span / 2);
    tlHost.scrollIntoView?.({ block: 'nearest' });
  }
  let vpTimer = 0;
  function onViewport() {
    syncRangeChip();
    if (!S.ready) return;
    clearTimeout(vpTimer);
    vpTimer = later(() => S.rangeOn && paintTable(true), 160);
  }
  function schedule() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function ensureLanes() {
    const scale = (view[1] - view[0]) / W;
    if (laneScale && Math.abs(scale - laneScale) / laneScale < 0.002 && lanes.length === S.rows.length) return;
    laneScale = scale;
    lanes = new Array(S.rows.length);
    const ends = new Array(LANES).fill(-1e9);
    const base = S.rows[0]?.ms || 0;
    S.rows.forEach((r, i) => {
      const px = (r.ms - base) / scale;
      let best = 0;
      for (let l = 0; l < LANES; l++) {
        if (px - ends[l] >= 12) {
          best = l;
          break;
        }
        if (ends[l] < ends[best]) best = l;
      }
      ends[best] = px;
      lanes[i] = best;
    });
  }
  const dotCls = (r) => {
    const c = isMx ? (S.empRank.has(r.emp) && S.empRank.get(r.emp) < PALETTE ? 'c' + S.empRank.get(r.emp) : 'cx') : 'f-' + famOf(r);
    return `dot ${c}${r._m ? '' : ' is-dim'}${r._i === S.hl ? ' is-hl' : ''}`;
  };

  function draw() {
    raf = 0;
    if (!alive || !S.rows.length) return;
    W = svg.clientWidth;
    if (W < 80) return;
    svg.setAttribute('viewBox', `0 0 ${W} ${HT}`);
    ensureLanes();
    const [v0, v1] = view;
    const span = v1 - v0;
    const X = (ms) => ((ms - v0) / span) * W;
    const [stepMs, div] = pickStep(span, W);
    const ticks = ticksOf(v0, v1, stepMs);
    // тор + ось
    let bg = '';
    let fg = '';
    let prevDay = '';
    const showSec = stepMs < MIN;
    ticks.forEach((tk) => {
      const x = X(tk);
      bg += `<line class="tl-grid" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${TOP - 14}" y2="${AXIS_Y}"/>`;
      const anchor = x < 26 ? 'start' : x > W - 26 ? 'end' : 'middle';
      fg += `<text class="tl-lbl" x="${x.toFixed(1)}" y="${AXIS_Y + 20}" text-anchor="${anchor}">${showSec ? hms(tk) : hm(tk)}</text>`;
      const day = dmy(tk);
      if (day !== prevDay) {
        fg += `<text class="tl-day" x="${x.toFixed(1)}" y="${AXIS_Y + 36}" text-anchor="${anchor}">${day.slice(0, 5)}</text>`;
        prevDay = day;
      }
    });
    const minor = stepMs / div;
    if (minor * (W / span) >= 5) {
      const off = new Date(v0).getTimezoneOffset() * MIN;
      let n = 0;
      for (let tk = Math.ceil((v0 - off) / minor) * minor + off; tk <= v1 && n < 900; tk += minor, n++) {
        const x = X(tk).toFixed(1);
        bg += `<line class="tl-minor" x1="${x}" x2="${x}" y1="${AXIS_Y}" y2="${AXIS_Y + 5}"/>`;
      }
    }
    bg += `<line class="tl-axis" x1="0" x2="${W}" y1="${AXIS_Y}" y2="${AXIS_Y}"/>`;
    // терезенің шектері (жүктелген аралық)
    const wx0 = X(S.win[0]);
    const wx1 = X(S.win[1]);
    if (wx0 > 0) bg += `<rect class="tl-out" x="0" y="${TOP - 14}" width="${Math.min(W, wx0).toFixed(1)}" height="${AXIS_Y - TOP + 14}"/>`;
    if (wx1 < W) bg += `<rect class="tl-out" x="${Math.max(0, wx1).toFixed(1)}" y="${TOP - 14}" width="${(W - Math.max(0, wx1)).toFixed(1)}" height="${AXIS_Y - TOP + 14}"/>`;
    // «осы сәт» белгісі
    if (S.at) {
      const x = X(S.at);
      if (x >= 0 && x <= W) {
        const lbl = hms(S.at);
        const lw = lbl.length * 7 + 56;
        const fx = clamp(x - lw / 2, 2, W - lw - 2);
        bg += `<line class="tl-at" x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${TOP - 8}" y2="${AXIS_Y}"/>`;
        fg += `<g class="tl-flag"><rect x="${fx.toFixed(1)}" y="6" width="${lw}" height="20" rx="10"/><text x="${(fx + lw / 2).toFixed(1)}" y="20" text-anchor="middle">${esc(t('осы сәт'))} ${lbl}</text></g>`;
      } else {
        const left = x < 0;
        fg += `<g class="tl-flag is-edge" data-go="at"><rect x="${left ? 2 : W - 112}" y="6" width="110" height="20" rx="10"/><text x="${left ? 57 : W - 57}" y="20" text-anchor="middle">${left ? '◂ ' : ''}${esc(t('осы сәт'))}${left ? '' : ' ▸'}</text></g>`;
      }
    }
    // нүктелер
    const lo = lowerBound(S.rows, v0 - span * 0.03);
    let dots = '';
    for (let i = lo; i < S.rows.length; i++) {
      const r = S.rows[i];
      if (r.ms > v1 + span * 0.03) break;
      const x = X(r.ms).toFixed(1);
      const y = TOP + lanes[i] * LH + LH / 2;
      const href = `#/shk/${enc(r.id)}`;
      dots += `<a href="${href}" data-href="${href}" tabindex="-1"><circle class="${dotCls(r)}" data-i="${i}" cx="${x}" cy="${y}"/></a>`;
    }
    for (const k of [S.nearIdx, S.keyIdx]) {
      if (k < 0) continue;
      const r = S.rows[k];
      const x = X(r.ms);
      if (x < -10 || x > W + 10) continue;
      dots += `<circle class="ring" cx="${x.toFixed(1)}" cy="${TOP + lanes[k] * LH + LH / 2}" r="11" pointer-events="none"/>`;
    }
    // minimap
    const E0 = S.win[0] - fullSpan() * PAD_R;
    const E1 = S.win[1] + fullSpan() * PAD_R;
    const bins = Math.max(30, Math.floor(W / 7));
    const cnt = new Array(bins).fill(0);
    for (const r of S.rows) {
      const b = Math.floor(((r.ms - E0) / (E1 - E0)) * bins);
      if (b >= 0 && b < bins) cnt[b]++;
    }
    const mx = Math.max(1, ...cnt);
    const bw = W / bins;
    let mini = `<rect class="mn-bg" x="0" y="${MINI_Y}" width="${W}" height="${MINI_H}" rx="8"/>`;
    cnt.forEach((c, b) => {
      if (!c) return;
      const bh = Math.max(2, (c / mx) * (MINI_H - 8));
      mini += `<rect class="mn-bar" x="${(b * bw + 1).toFixed(1)}" y="${(MINI_Y + MINI_H - 3 - bh).toFixed(1)}" width="${Math.max(1, bw - 2).toFixed(1)}" height="${bh.toFixed(1)}" rx="1.5"/>`;
    });
    const mxp = (ms) => ((ms - E0) / (E1 - E0)) * W;
    const vx0 = clamp(mxp(v0), 0, W);
    const vx1 = clamp(mxp(v1), 0, W);
    mini += `<rect class="mn-view" x="${vx0.toFixed(1)}" y="${MINI_Y}" width="${Math.max(6, vx1 - vx0).toFixed(1)}" height="${MINI_H}" rx="8"/>`;
    if (S.at) mini += `<line class="mn-at" x1="${mxp(S.at).toFixed(1)}" x2="${mxp(S.at).toFixed(1)}" y1="${MINI_Y + 3}" y2="${MINI_Y + MINI_H - 3}"/>`;
    gBg.innerHTML = bg;
    gDots.innerHTML = dots;
    gFg.innerHTML = fg;
    gMini.innerHTML = mini;
    svg.__mini = { E0, E1 };
  }

  // көрсету: легенда, «ең жақын» түймесі
  function paintLegend() {
    if (isMx) {
      const top = [...S.empRank.entries()].filter(([, r]) => r < 5).map(([id]) => id);
      const cn = new Map();
      S.rows.forEach((r) => cn.set(r.emp, (cn.get(r.emp) || 0) + 1));
      fill(
        legend,
        top.map((id) => {
          const fio = S.rows.find((r) => r.emp === id)?.fio || '';
          const short = fio ? fio.split(/\s+/)[0] : id;
          return h('button.emp-key.is-btn.c' + S.empRank.get(id) + (S.onlyEmp === id ? '.is-on' : ''), { type: 'button', title: fio || id, on: { click: () => toggleEmp(id) } }, h('i'), short, h('b', String(cn.get(id) || 0)));
        }),
      );
      return nearBtn.hidden || (S.nearIdx < 0 && (nearBtn.hidden = true));
    }
    const cnt = {};
    for (const r of S.rows) cnt[famOf(r)] = (cnt[famOf(r)] || 0) + 1;
    fill(
      legend,
      Object.keys(FAM_LABEL)
        .filter((k) => cnt[k])
        .map((k) => h('span.emp-key.f-' + k, h('i'), t(FAM_LABEL[k]), h('b', String(cnt[k])))),
    );
    if (S.nearIdx >= 0) {
      const r = S.rows[S.nearIdx];
      fill(nearBtn, icon('pin', 14), t('Ең жақыны: {}', signed(r.ms - S.at)));
      nearBtn.hidden = false;
    } else nearBtn.hidden = true;
  }

  function paintAll() {
    paintHero();
    syncBar();
    paintLegend();
    paintBreak();
    paintTable();
    schedule();
  }

  // ---------- Таймлайн әрекеттері ----------
  const svgX = (e) => e.clientX - svg.getBoundingClientRect().left;
  const svgY = (e) => e.clientY - svg.getBoundingClientRect().top;
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !S.rows.length) return;
    const mini = svgY(e) >= MINI_Y - 4;
    drag = { x0: svgX(e), v: [...view], moved: false, mini };
    if (mini) {
      svg.setPointerCapture(e.pointerId);
      const { E0, E1 } = svg.__mini || {};
      const ms = E0 + (svgX(e) / W) * (E1 - E0);
      const span = view[1] - view[0];
      const inside = ms >= view[0] && ms <= view[1];
      if (!inside) setView(ms - span / 2, ms + span / 2);
      drag.v = [...view];
      drag.moved = true;
    }
    closeLens();
    lensI = null;
  });
  svg.addEventListener('pointermove', (e) => {
    if (drag) {
      const dx = svgX(e) - drag.x0;
      if (!drag.moved && Math.abs(dx) > 4) {
        drag.moved = true;
        svg.setPointerCapture(e.pointerId);
        svg.classList.add('is-drag');
      }
      if (drag.moved) {
        const span = drag.v[1] - drag.v[0];
        if (drag.mini) {
          const { E0, E1 } = svg.__mini || {};
          const dms = (dx / W) * (E1 - E0);
          setView(drag.v[0] + dms, drag.v[1] + dms);
        } else {
          const dms = -(dx / W) * span;
          setView(drag.v[0] + dms, drag.v[1] + dms);
        }
      }
      return;
    }
    const dot = e.target.closest?.('circle.dot');
    if (!dot) {
      if (lensI !== null) {
        lensI = null;
        clearTimeout(lensTimer);
        closeLens();
      }
      return;
    }
    const i = +dot.dataset.i;
    if (i === lensI) return;
    lensI = i;
    setHl(i);
    clearTimeout(lensTimer);
    lensTimer = later(() => showLens(i), 50);
  });
  const endDrag = () => {
    if (drag?.moved) dragEnd = performance.now();
    drag = null;
    svg.classList.remove('is-drag');
  };
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);
  svg.addEventListener('pointerleave', () => {
    if (drag) return;
    lensI = null;
    clearTimeout(lensTimer);
    closeLens();
    setHl(-1);
  });
  // сүйрегеннен кейінгі click-ті басып тастау (capture, сілтеме ашылмасын)
  svg.addEventListener(
    'click',
    (e) => {
      if (performance.now() - dragEnd < 80) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.target.closest?.('[data-go="at"]') && S.at) {
        e.stopPropagation();
        focusOn(S.at, Math.max(MIN, (view[1] - view[0]) / 2));
      }
    },
    true,
  );
  svg.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        e.stopPropagation();
        const f = Math.exp(e.deltaY * 0.0016);
        const span = view[1] - view[0];
        const px = clamp(svgX(e), 0, W);
        const m = view[0] + (px / W) * span;
        const ns = span * f;
        setView(m - (px / W) * ns, m + (1 - px / W) * ns);
      } else if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
        e.preventDefault();
        const span = view[1] - view[0];
        const d = ((e.deltaX || e.deltaY) / W) * span;
        setView(view[0] + d, view[1] + d);
      }
    },
    { passive: false },
  );
  svg.addEventListener('keydown', (e) => {
    const span = view[1] - view[0];
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      const d = (k === 'ArrowLeft' ? -1 : 1) * span * 0.25;
      setView(view[0] + d, view[1] + d);
    } else if (k === '+' || k === '=') zoomBy(1 / 1.6);
    else if (k === '-') zoomBy(1.6);
    else if (k === '0' || k === 'Home') fitView(true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  });

  function lensBody(r) {
    const v = S.vols.get(r.id);
    const rows = [
      [t('Уақыты'), `${r.datetime.slice(0, 10)} ${r.datetime.slice(11)}`],
      [t('ШК'), r.id + (r.sticker && r.sticker !== r.id ? ` (${r.sticker})` : '')],
      [t('Статус'), [r.status, r.desc].filter(Boolean).join(' ') || '·'],
    ];
    if (r.mx) rows.push([t('МХ'), r.mx]);
    if (r.tare) rows.push([t('Тара'), `${r.tare}${r.tareType ? ' ' + r.tareType : ''}`]);
    if (isMx && (r.fio || r.emp)) rows.push([t('Сотрудник'), r.fio ? `${r.fio} ${r.emp}` : r.emp]);
    if (v?.volume) rows.push([t('Көлем'), fmt.ml(v.volume)]);
    if (S.at) rows.push([t('Осы сәттен'), signed(r.ms - S.at)]);
    return h('div.emp-lens', h('h5', v?.name || (v === undefined ? t('Атауы жүктелуде…') : t('Тауар'))), h('dl.kv', rows.flatMap(([a, b]) => [h('dt', a), h('dd', b)])), h('div.emp-lens-go', icon('arrow', 13), t('Ашу үшін басыңыз')));
  }
  function showLens(i) {
    const r = S.rows[i];
    const el = svg.querySelector(`.dot[data-i="${i}"]`);
    if (!r || !el || lensI !== i) return;
    lens(el, lensBody(r), { side: 'top', offset: 12 });
    if (S.vols.has(r.id)) return;
    loadVols([r]).then(() => {
      if (!alive || lensI !== i) return;
      const e2 = svg.querySelector(`.dot[data-i="${i}"]`);
      e2 && lens(e2, lensBody(r), { side: 'top', offset: 12 });
    });
  }

  // ---------- Көмекшілер ----------
  /** Көрініс ішіндегі әр #/… сілтемеге data-href (app.js Ctrl / орта түйме үшін) */
  function tagLinks(rootEl) {
    for (const a of rootEl.querySelectorAll('a[href^="#/"]:not([data-href])')) a.setAttribute('data-href', a.getAttribute('href'));
  }

  const ro = new ResizeObserver(() => {
    if (outlet.hidden || !outlet.isConnected) return;
    const w = svg.clientWidth;
    if (w && w !== W) {
      laneScale = 0;
      schedule();
    }
  });
  ro.observe(svg);

  // бастапқы күй (синхронды): skeleton
  paintHero();
  syncBar();
  paintState();
  load();

  return () => {
    alive = false;
    ro.disconnect();
    cancelAnimationFrame(raf);
    cancelAnimationFrame(tween);
    clearTimeout(lensTimer);
    timers.forEach(clearTimeout);
    timers.clear();
    closeLens();
  };
}
