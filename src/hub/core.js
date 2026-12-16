// iMag Платформа: ортақ көмекшілер (DOM, байланыс, роутер, баптаулар, форматтау, UI құрастырушылар).
// Барлық көрініс осыны импорттайды. Статикалық импорт ғана.
import { t, getLang, localeOf } from '../lib/i18n.js';
// fx.js өзін тіркейді (shell-дің модуль жүктегіші циклдік импортты көтермейді)
let zoomable = () => null;
export function useZoomable(fn) {
  zoomable = fn;
}

export { t };

// ---------- DOM ----------
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const SVG_NS = 'http://www.w3.org/2000/svg';

/** h('div.card.spot#id', {class, style, dataset, on:{click}, attrs…}, ...балалар) */
export function h(tag, props, ...kids) {
  const m = String(tag).match(/^([a-z0-9-]*)((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m && m[1] ? m[1] : 'div');
  if (m && m[2]) {
    for (const part of m[2].match(/[.#][\w-]+/g)) {
      if (part[0] === '.') el.classList.add(part.slice(1));
      else el.id = part.slice(1);
    }
  }
  if (props && (typeof props !== 'object' || props.nodeType || Array.isArray(props))) {
    kids.unshift(props);
    props = null;
  }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.classList.add(...String(v).split(/\s+/).filter(Boolean));
    else if (k === 'style') {
      if (typeof v === 'string') el.style.cssText += v;
      else for (const [p, val] of Object.entries(v)) p.startsWith('--') ? el.style.setProperty(p, val) : (el.style[p] = val);
    } else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) el.addEventListener(ev, fn);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'text') el.textContent = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, kids);
  return el;
}

export function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k.nodeType ? k : document.createTextNode(String(k)));
  }
  return el;
}

/** Контейнерді жаңа мазмұнмен ауыстырады */
export function fill(el, ...kids) {
  el.replaceChildren();
  return append(el, kids);
}

export const motionOn = () => prefs.get().motion !== false && !matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Иконкалар (24x24, штрих) ----------
const ICONS = {
  home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  box: '<path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z"/><path d="m3.5 7.5 8.5 4.5 8.5-4.5M12 12v9"/>',
  truck: '<path d="M2.5 6.5h11v9h-11zM13.5 9.5h4l3 3.2v2.8h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="16.5" cy="17.5" r="1.8"/>',
  tag: '<path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1 1 0 0 1 0 1.4l-7 7a1 1 0 0 1-1.4 0z"/><circle cx="8" cy="8" r="1.4"/>',
  door: '<path d="M5.5 20.5v-16a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v16M3.5 20.5h17"/><circle cx="14.5" cy="12.5" r=".9"/>',
  tare: '<path d="M4 8h16l-1.4 11.2a1.5 1.5 0 0 1-1.5 1.3H6.9a1.5 1.5 0 0 1-1.5-1.3z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/>',
  user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6"/>',
  history: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5"/><path d="M3.5 4v4.5H8"/><path d="M12 7.5V12l3 2"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>',
  cursor: '<path d="M5 3.5 18.5 10l-6 2-2 6.5z"/>',
  motion: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.4 5.7 12 3z"/>',
  copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2.5"/><path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5"/>',
  check: '<path d="m4.5 12.5 5 5L19.5 7"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.3-2h6l1.3 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.5" r="3.4"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.9-4.9M10.5 8v5M8 10.5h5"/>',
  route: '<circle cx="6" cy="18" r="2.3"/><circle cx="18" cy="6" r="2.3"/><path d="M8.3 18H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5.7"/>',
  pin: '<path d="M12 21s-6.5-5.7-6.5-11a6.5 6.5 0 0 1 13 0c0 5.3-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
  warehouse: '<path d="M3 9.5 12 4l9 5.5V20H3z"/><path d="M8 20v-6h8v6M8 16.5h8"/>',
  alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.4v.1"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  filter: '<path d="M4 5h16l-6 7.5V19l-4 1.5v-8z"/>',
  columns: '<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M9.3 5v14M14.7 5v14"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m20.5 16-5-5-8 8"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  layers: '<path d="m12 3.5 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11l-2 4 2 4h-11"/>',
  cross: '<circle cx="12" cy="12" r="9"/><path d="m8.8 8.8 6.4 6.4M15.2 8.8l-6.4 6.4"/>',
  package: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="m4 8.5 8 4.5 8-4.5M12 13v7M8 6.3l8 4.5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.1"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.2-4.5L4 8.5"/><path d="M4 4v4.5h4.5M4 13a8 8 0 0 0 14.2 4.5l1.8-2"/><path d="M20 20v-4.5h-4.5"/>',
  lock: '<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  code: '<path d="m8.5 8-4.5 4 4.5 4M15.5 8l4.5 4-4.5 4M13.5 5.5l-3 13"/>',
  hash: '<path d="M9 4 7 20M17 4l-2 18M4 9h17M3 15h17"/>',
  cart: '<path d="M3.5 4h2.4l2 11h9.6l2-8H7"/><circle cx="9.5" cy="19" r="1.4"/><circle cx="16.5" cy="19" r="1.4"/>',
  bi: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  table: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M9.5 10v9.5"/>',
  ticket: '<path d="M3.5 8a2 2 0 0 0 0 4v0a2 2 0 0 1 0 4V18a1.5 1.5 0 0 0 1.5 1.5h14A1.5 1.5 0 0 0 20.5 18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6A1.5 1.5 0 0 0 19 4.5H5A1.5 1.5 0 0 0 3.5 6z"/><path d="M14.5 5v14" stroke-dasharray="2 2"/>',
  users: '<circle cx="9" cy="8.5" r="3.3"/><path d="M3 19.5c.7-3.4 3.1-5.2 6-5.2s5.3 1.8 6 5.2"/><circle cx="17" cy="9.5" r="2.6"/><path d="M16.5 14.4c2.3.1 4 1.6 4.5 4.6"/>',
  phone: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  shield: '<path d="M12 3.2 19.5 6v5.6c0 4.4-3.1 8.2-7.5 9.2-4.4-1-7.5-4.8-7.5-9.2V6z"/><path d="m8.8 12 2.3 2.3 4.2-4.6"/>',
  msg: '<path d="M4 5.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-9l-5 3.5V17H4a1 1 0 0 1-1-1V6.5a1 1 0 0 1 1-1z"/>',
  logout: '<path d="M14 4.5h4.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M10 8 6 12l4 4M6 12h10"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  door2: '<path d="M4 20.5h16M6 20.5V4.5h9v16"/><path d="M15 9.5h3.5v11"/><circle cx="12.5" cy="12.5" r=".8"/>',
  maximize: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  restore: '<rect x="4.5" y="8.5" width="11" height="11" rx="2"/><path d="M8.5 8.5v-2a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-2"/>',
  topage: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6.5 10h.1M10 10h.1M14 10h.1M17.5 10h.1M7 14h10"/>',
};

export function icon(name, size = 18) {
  const wrap = document.createElementNS(SVG_NS, 'svg');
  wrap.setAttribute('viewBox', '0 0 24 24');
  wrap.setAttribute('width', size);
  wrap.setAttribute('height', size);
  wrap.setAttribute('fill', 'none');
  wrap.setAttribute('stroke', 'currentColor');
  wrap.setAttribute('stroke-width', '1.7');
  wrap.setAttribute('stroke-linecap', 'round');
  wrap.setAttribute('stroke-linejoin', 'round');
  wrap.setAttribute('aria-hidden', 'true');
  wrap.classList.add('i-' + name);
  wrap.innerHTML = ICONS[name] || ICONS.info;
  return wrap;
}

let logoN = 0;
/** iMag логотипі (inline SVG, градиент #2F6BFF→#10B981, ақ «i» сары нүктемен, ақ «M») */
export function logo(size = 36) {
  const id = 'imag-g' + ++logoN;
  const w = document.createElement('span');
  w.style.display = 'inline-flex';
  w.innerHTML =
    `<svg width="${size}" height="${size}" viewBox="0 0 36 36" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="#2F6BFF"/><stop offset="1" stop-color="#10B981"/></linearGradient></defs>` +
    `<rect width="36" height="36" rx="10" fill="url(#${id})"/><circle cx="10.5" cy="9.6" r="2.3" fill="#FACC15"/>` +
    `<rect x="9.1" y="14" width="2.9" height="12.6" rx="1.3" fill="#fff"/>` +
    `<path d="M16.2 26.6V12.6l5.1 7.2 5.1-7.2v14" fill="none" stroke="#fff" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return w.firstChild;
}

// ---------- Баптаулар ----------
const PREF_KEY = 'imag-hub:prefs';
const PREF_DEF = { theme: 'auto', cursor: true, motion: true };
export const prefs = {
  get() {
    try {
      return { ...PREF_DEF, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
    } catch (e) {
      return { ...PREF_DEF };
    }
  },
  set(patch) {
    const v = { ...prefs.get(), ...patch };
    try {
      localStorage.setItem(PREF_KEY, JSON.stringify(v));
    } catch (e) {
      /* жад жоқ */
    }
    applyPrefs();
    dispatchEvent(new CustomEvent('imag-prefs'));
    return v;
  },
  onChange(fn) {
    addEventListener('imag-prefs', fn);
    return () => removeEventListener('imag-prefs', fn);
  },
};

export const effTheme = () => {
  const m = prefs.get().theme;
  return m === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : m;
};

export function applyPrefs() {
  const p = prefs.get();
  const r = document.documentElement;
  r.dataset.theme = p.theme;
  r.dataset.eff = effTheme();
  r.dataset.motion = p.motion === false ? 'off' : 'on';
  r.dataset.cursor = p.cursor === false ? 'off' : 'on';
}

matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyPrefs());

/** Тақырыпты ауыстыру: батырмадан дөңгелек ашылу (View Transition) */
export async function setTheme(mode, originEl) {
  const r = document.documentElement;
  if (originEl && motionOn() && document.startViewTransition) {
    const b = originEl.getBoundingClientRect();
    const x = b.left + b.width / 2;
    const y = b.top + b.height / 2;
    r.style.setProperty('--vt-x', x + 'px');
    r.style.setProperty('--vt-y', y + 'px');
    r.style.setProperty('--vt-r', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    r.dataset.vt = 'theme';
    const vt = document.startViewTransition(() => prefs.set({ theme: mode }));
    try {
      await vt.finished;
    } catch (e) {
      /* үзілді */
    }
    delete r.dataset.vt;
  } else prefs.set({ theme: mode });
}

/** DOM жаңартуын View Transition ішінде орындайды (қозғалыс өшік болса — тікелей) */
export async function morph(update, { kind = 'route' } = {}) {
  const r = document.documentElement;
  if (!motionOn() || !document.startViewTransition || r.dataset.vt) {
    await update();
    return;
  }
  r.dataset.vt = kind;
  let applied = false;
  try {
    const vt = document.startViewTransition(async () => {
      applied = true;
      await update();
    });
    vt.ready.catch(() => {});
    vt.finished.catch(() => {}).finally(() => {
      if (r.dataset.vt === kind) delete r.dataset.vt;
    });
    await vt.updateCallbackDone;
  } catch (e) {
    // өтуі үзілсе де жаңарту бір ғана рет орындалады
    if (r.dataset.vt === kind) delete r.dataset.vt;
    if (!applied) await update();
  }
}

// ---------- Фонмен байланыс ----------
/** chrome.runtime.sendMessage + шек. Ешқашан лақтырмайды: {ok:false, code, error} қайтарады. */
export function send(msg, ms = 300000) {
  return new Promise((resolve) => {
    let done = false;
    const fin = (r) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!r || typeof r !== 'object') r = { ok: false, code: 'fail', error: t('Жауап келмеді') };
      if (r.ok === false && !r.code) r.code = 'fail';
      resolve(r);
    };
    const timer = setTimeout(() => fin({ ok: false, code: 'fail', error: t('Күту уақыты өтті'), timeout: true }), ms);
    try {
      const p = chrome.runtime.sendMessage(msg, (r) => {
        const le = chrome.runtime.lastError;
        if (le) fin({ ok: false, code: 'fail', error: String(le.message || le) });
        else fin(r);
      });
      if (p && typeof p.then === 'function') p.then(fin, (e) => fin({ ok: false, code: 'fail', error: String(e?.message || e) }));
    } catch (e) {
      fin({ ok: false, code: 'fail', error: String(e?.message || e) });
    }
  });
}

const memo = new Map();
/** Нәтиже кэші (қате нәтиже кэшке түспейді). key = жол, ttl = мс */
export function cached(key, ttl, fn) {
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttl) return hit.p;
  const p = Promise.resolve()
    .then(fn)
    .then((r) => {
      if (r && r.ok === false) memo.delete(key);
      return r;
    });
  p.catch(() => memo.delete(key));
  memo.set(key, { at: Date.now(), p });
  return p;
}
export const uncache = (key) => (key ? memo.delete(key) : memo.clear());

/** Қайталап сұрау: done(r) шынайы болғанша. {stop(), done:Promise<last>} */
export function poll(msgOrFn, { every = 1200, until = (r) => r && (r.done || r.ok === false), onUpdate, max = 600 } = {}) {
  let stopped = false;
  let timer = 0;
  let n = 0;
  const state = { stop: () => ((stopped = true), clearTimeout(timer)) };
  state.done = new Promise((resolve) => {
    const tick = async () => {
      if (stopped) return resolve(null);
      const r = await (typeof msgOrFn === 'function' ? msgOrFn() : send(msgOrFn));
      if (stopped) return resolve(r);
      try {
        onUpdate?.(r);
      } catch (e) {
        console.error(e);
      }
      if (until(r) || ++n >= max) return resolve(r);
      timer = setTimeout(tick, every);
    };
    tick();
  });
  return state;
}

// ---------- Көшіру, тост ----------
export function copy(text, el) {
  text = String(text ?? '');
  let ok = false;
  try {
    const ta = h('textarea', { style: 'position:fixed;left:-9999px;top:0;opacity:0', readonly: true });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    ok = document.execCommand('copy');
    ta.remove();
  } catch (e) {
    ok = false;
  }
  if (!ok && navigator.clipboard) {
    navigator.clipboard.writeText(text).catch(() => {});
    ok = true;
  }
  if (el) {
    el.classList.remove('is-copied');
    void el.offsetWidth;
    el.classList.add('is-copied');
    setTimeout(() => el.classList.remove('is-copied'), 1100);
  }
  toast(ok ? t('Көшірілді: {}', text.length > 40 ? text.slice(0, 40) + '…' : text) : t('Көшірілмеді'), ok ? '' : 'alarm');
  return ok;
}

let toastBox = null;
export function toast(msg, tone = '') {
  if (!toastBox || !toastBox.isConnected) toastBox = document.body.appendChild(h('div.toasts', { role: 'status', 'aria-live': 'polite' }));
  const el = h('div.toast' + (tone ? '.t-' + tone : ''), icon(tone === 'alarm' ? 'alert' : 'check', 17), h('span', msg));
  toastBox.append(el);
  setTimeout(() => {
    el.classList.add('is-out');
    setTimeout(() => el.remove(), 260);
  }, 2200);
}

// data-copy: pointerdown-қауіпсіз (қайта салынатын элементтерде click жоғалмасын)
document.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  const el = e.target.closest?.('[data-copy]');
  if (!el || el.closest('[data-no-copy]')) return;
  e.preventDefault();
  copy(el.dataset.copy, el);
});
document.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[data-copy]') && e.target.tagName !== 'BUTTON') {
    e.preventDefault();
    copy(e.target.dataset.copy, e.target);
  }
});

// ---------- Форматтау ----------
export const fmt = {
  /** 'DD.MM.YYYY HH:MM:SS:mmm' → {date, time, ms, ts} */
  dt(s) {
    const m = String(s || '').match(/(\d{2})\.(\d{2})\.(\d{4})[ T]+(\d{2}):(\d{2}):(\d{2})(?:[:.](\d{1,3}))?/);
    if (!m) return { date: String(s || ''), time: '', ms: '', ts: 0 };
    const ms = (m[7] || '').padEnd(3, '0').slice(0, 3);
    return { date: `${m[1]}.${m[2]}.${m[3]}`, time: `${m[4]}:${m[5]}:${m[6]}`, ms, ts: Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6], +(ms || 0)) };
  },
  /** мс → 'X мин бұрын' (салыстырмалы) */
  ago(ms, now = Date.now()) {
    const d = Math.max(0, now - ms);
    if (d < 45e3) return t('қазір');
    if (d < 36e5) return t('{} мин бұрын', Math.round(d / 6e4));
    if (d < 864e5) return t('{} сағ бұрын', Math.round(d / 36e5));
    return t('{} күн бұрын', Math.round(d / 864e5));
  },
  /** ұзақтық мс → '1 сағ 20 мин' */
  dur(ms) {
    const s = Math.round(Math.abs(ms) / 1000);
    if (s < 60) return t('{} с', s);
    const m = Math.floor(s / 60);
    if (m < 60) return s % 60 && m < 10 ? t('{} мин {} с', m, s % 60) : t('{} мин', m);
    const hh = Math.floor(m / 60);
    if (hh < 48) return m % 60 ? t('{} сағ {} мин', hh, m % 60) : t('{} сағ', hh);
    return t('{} күн', Math.round(hh / 24));
  },
  num(n) {
    if (n == null || n === '' || Number.isNaN(+n)) return '';
    return new Intl.NumberFormat(localeOf()).format(+n);
  },
  ml(n) {
    return n == null || n === '' || Number.isNaN(+n) ? '' : `${fmt.num(Math.round(+n))} ${t('мл')}`;
  },
};

// ---------- Түрлер ----------
const KINDS = {
  box: ['1', 'Коробка', '#2563eb'],
  sold: ['2', 'Продан → Телепорт', '#9333ea'],
  repack: ['3', 'Переупаковка', '#ea580c'],
  presort: ['4', 'Предсортировка', '#0891b2'],
  simple: ['5', 'Простой', '#64748b'],
  net: ['6', 'Сортировка в сетки', '#16a34a'],
  asm: ['7', 'Сборка', '#c026d3'],
  gws: ['8', 'Ожидает сортировки', '#ca8a04'],
  wmi: ['9', 'Заказсыз (WMI)', '#e11d48'],
  gr: ['10', 'Обновлена ГР', '#0284c7'],
  lo: ['11', 'Свой ЛО', '#65a30d'],
  ret: ['12', 'Возвратная коробка', '#0d9488'],
  acc: ['13', 'Приемка', '#4f46e5'],
  other: ['?', 'Басқа түр', '#64748b'],
};
export function kindMeta(kind) {
  const k = KINDS[kind] || KINDS.other;
  return { id: KINDS[kind] ? kind : 'other', no: k[0], label: k[1], color: k[2], title: k[0] === '?' ? t(k[1]) : `${k[0]} · ${t(k[1])}` };
}

// ---------- Роутер ----------
// Бастапқы бағыт: ?r=/shk/123 (shell режимі хэшті жібермейді), кейін хэш: #/shk/123?x=y
const routerSubs = new Set();
let curPath = null;
let curRoute = null;
let firstR = new URLSearchParams(location.search).get('r');

function readPath() {
  let p = location.hash.replace(/^#/, '');
  if (!p && firstR) p = firstR;
  if (!p.startsWith('/')) p = '/' + p;
  return p;
}
export function parsePath(p) {
  const [pathPart, qs = ''] = p.split('?');
  const parts = pathPart.split('/').filter(Boolean).map((x) => {
    try {
      return decodeURIComponent(x);
    } catch (e) {
      return x;
    }
  });
  return { path: p, name: parts[0] || 'home', params: parts.slice(1), query: new URLSearchParams(qs) };
}
async function applyRoute(force = false) {
  const p = readPath();
  if (!force && p === curPath) return;
  curPath = p;
  curRoute = parsePath(p);
  for (const fn of [...routerSubs]) {
    try {
      await fn(curRoute);
    } catch (e) {
      console.error(e);
    }
  }
}
export const router = {
  current: () => curRoute,
  onRoute(fn) {
    routerSubs.add(fn);
    return () => routerSubs.delete(fn);
  },
  /** go('/shk/123?x=1') */
  go(path) {
    if (!path.startsWith('/')) path = '/' + path;
    firstR = null;
    if (location.hash.replace(/^#/, '') !== path) {
      try {
        history.pushState(null, '', '#' + path);
      } catch (e) {
        location.hash = path;
      }
    }
    return applyRoute();
  },
  refresh: () => applyRoute(true),
  back() {
    if (history.length > 1 && curPath !== '/') history.back();
    else router.go('/');
  },
  start: () => applyRoute(true),
  href: (path) => '#' + path,
};
addEventListener('hashchange', () => applyRoute());
addEventListener('popstate', () => applyRoute());
// ---------- Сілтемелер: сущность беттері ЖАҢА браузер қойындысында ашылады ----------
const ENTITY_ROUTES = new Set(['emp', 'box', 'shk', 'ws', 'mx', 'rid', 'ticket', 'art']);
const NAV_SKIP = '.rail, .topbar, .cmd-box, .cmd-list, .cmd, nav, [data-nav], [data-same], .dr-strip, .rail-item';
/** openTab('#/emp/1000001?at=…') — сол бетті (сол ?query) жаңа браузер қойындысында ашады; жаңа қойындыда ашыла алмаса — осы қойындыда. */
export function openTab(hash) {
  let h2 = String(hash || '');
  if (!h2.startsWith('#')) h2 = '#' + (h2.startsWith('/') ? h2 : '/' + h2);
  // 'noopener' мүмкіндігі әрқашан null қайтарады — сондықтан оны жеке орнатамыз, әйтпесе қойынды да ашылып, осы бет те ауысып кетер еді
  const w = window.open(location.href.split('#')[0] + h2, '_blank');
  if (!w) router.go(h2.slice(1));
  else try { w.opener = null; } catch {}
  return w;
}
/** isEntityHref('#/emp/1') → true: emp, box, shk, ws, mx, rid, ticket сілтемелері */
export const isEntityHref = (href) => {
  const m = /^#\/([a-z]+)\/[^/?#]+/.exec(href || '');
  return !!m && ENTITY_ROUTES.has(m[1]);
};
let linksOn = false;
/**
 * Құжат деңгейіндегі басу өңдегіші (capture): беттің ішіндегі сущность сілтемесін (emp/box/shk/ws/mx/rid/ticket) жаңа қойындыда ашады;
 * навигация / іздеу сілтемелері, Ctrl / Shift / орта түйме — бұрынғыдай. Бір рет қана орнатылады (импортта автоматты).
 */
export function installLinks() {
  if (linksOn) return;
  linksOn = true;
  document.addEventListener(
    'click',
    (e) => {
      const a = e.target.closest?.('a[href^="#/"]');
      if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const href = a.getAttribute('href');
      e.preventDefault();
      if (isEntityHref(href) && !a.closest(NAV_SKIP)) {
        e.stopImmediatePropagation();
        openTab(href);
      } else router.go(href.slice(1));
    },
    true,
  );
  // орта түйме / Ctrl: браузердің өзі жаңа қойынды ашады, бірақ file:// және hash-сілтемеде толық URL керек
  document.addEventListener(
    'auxclick',
    (e) => {
      const a = e.button === 1 ? e.target.closest?.('a[href^="#/"]') : null;
      if (!a) return;
      e.preventDefault();
      openTab(a.getAttribute('href'));
    },
    true,
  );
}
installLinks();

// ---------- UI құрастырушылар ----------
export function badge(kind, { unsure = false } = {}) {
  const m = kindMeta(kind);
  return h(
    'span.badge' + (unsure ? '.is-unsure' : ''),
    { style: { '--k': m.color }, title: unsure ? t('Түрі расталмады') : m.title },
    h('span.no', m.no === '?' ? '' : m.no + ' ·'),
    t(m.label),
    unsure ? '?' : null,
  );
}

/** chip(text, {copy, tone, icon, label, title, href, onClick}) */
export function chip(text, o = {}) {
  const tag = o.href ? 'a' : o.onClick || o.copy != null ? 'button' : 'span';
  const el = h(tag + '.chip' + (o.tone ? '.t-' + o.tone : ''), {
    href: o.href,
    type: tag === 'button' ? 'button' : null,
    title: o.title,
    'data-copy': o.copy === true ? text : o.copy,
    on: o.onClick ? { click: o.onClick } : null,
  });
  if (o.icon) el.append(icon(o.icon, 13));
  if (o.label) el.append(h('span.lbl', o.label));
  el.append(h('span', text));
  return el;
}

/** card({title, icon, actions, body, zoom, cls, spot}) → el; el.body, el.setBody(...) */
export function card({ title, icon: ic, actions, body, cls = '', spot = true, flush = false, id, zoom } = {}) {
  const el = h('section.card' + (spot ? '.spot' : '') + (flush ? '.flush' : ''), { class: cls, id });
  if (title || actions) {
    const hd = h('header.card-h');
    if (title) hd.append(h('h3', ic ? icon(ic, 16) : null, h('span', title)));
    if (actions) hd.append(h('div.acts', actions));
    el.append(hd);
  }
  el.body = h('div.card-b');
  el.setBody = (...k) => fill(el.body, ...k);
  if (body != null) append(el.body, [body]);
  el.append(el.body);
  if (zoom) el.zoomDispose = zoomable(el, zoom);
  return el;
}

export function skeleton(lines = 3, cls = '') {
  const w = [100, 86, 64, 92, 48];
  return h('div.sk-lines', { class: cls, 'aria-busy': 'true' }, Array.from({ length: lines }, (_, i) => h('div.sk', { style: { width: w[i % w.length] + '%', height: i === 0 && lines > 2 ? '22px' : '14px' } })));
}

export function emptyState(msg, { icon: ic = 'search', action, title } = {}) {
  return h('div.state', h('div.st-ic', icon(ic)), title ? h('h4', title) : null, h('p', msg), action || null);
}

/** errorState(r, retry): r = send() нәтижесі {code, error} */
export function errorState(r, retry) {
  const code = r?.code || 'fail';
  const map = {
    'no-wms': [t('WMS ашық емес немесе кірмегенсің: WMS қойындысын ашып, қайта көр'), 'warehouse', 'is-lock'],
    off: [t('Рұқсат жоқ (әкімші «iMag Платформа» агентін береді)'), 'lock', 'is-lock'],
    empty: [r?.error || t('Деректер табылмады'), 'search', ''],
    login: [r?.error || t('Сайтқа кіру керек'), 'lock', 'is-lock'],
    api: [r?.error || t('WMS API жауап бермеді'), 'alert', 'is-err'],
    fail: [r?.error || t('Қате шықты'), 'alert', 'is-err'],
  };
  const [msg, ic, cls] = map[code] || map.fail;
  return h(
    'div.state' + (cls ? '.' + cls : ''),
    h('div.st-ic', icon(ic)),
    h('p', msg),
    retry ? h('button.btn.btn-sm', { type: 'button', on: { click: retry } }, icon('refresh', 15), t('Қайта көру')) : null,
  );
}

/** table({cols:[{key,label,render,cls,width,num,filter:true (колонка сүзгісі), prio:2|3 (тар болса жасырылады), nw:true (бөлінбейді)}], rows, rowClass, onRow, empty}) → .tbl-wrap; .setRows(rows) */
export function table({ cols, rows = [], rowClass, onRow, empty, max } = {}) {
  const tb = h('tbody');
  const wrap = h('div.tbl-wrap', max ? { style: { '--tbl-max': max } } : null, h('table.tbl', h('thead', h('tr', cols.map((c) => h('th', { class: c.num ? 'num' : '', style: c.width ? { width: c.width } : null, 'data-filter': c.filter ? '' : null, 'data-prio': c.prio || null, 'data-nofilter': c.nofilter ? '' : null }, c.label)))), tb));
  wrap.setRows = (rs) => {
    wrap.rows = rs;
    tb.replaceChildren();
    if (!rs.length) {
      tb.append(h('tr', h('td.tbl-empty', { colspan: cols.length }, empty || t('Жол жоқ'))));
      return;
    }
    rs.forEach((row, i) => {
      const tr = h('tr', { class: [rowClass?.(row, i) || '', onRow ? 'is-click' : ''].join(' ').trim() });
      if (onRow) tr.addEventListener('click', (e) => !e.target.closest('a,button,[data-copy]') && onRow(row, e));
      for (const c of cols) {
        const v = c.render ? c.render(row, i) : row[c.key];
        tr.append(h('td', { class: [c.num ? 'num' : '', c.nw ? 'nw' : '', c.cls || ''].join(' ').trim() }, v ?? ''));
      }
      tb.append(tr);
    });
  };
  wrap.setRows(rows);
  return wrap;
}

/** Күн-уақыт ұяшығы: күні + уақыты (әрқайсысы бөлек көшіріледі) */
export function dateCell(s) {
  const d = fmt.dt(s);
  if (!d.time) return h('span', s || '');
  return h('div.date', h('b', { 'data-copy': d.date }, d.date), ' ', h('span.t', { 'data-copy': d.time }, d.time + (d.ms ? ':' + d.ms : '')));
}

// аватар
const photoMem = new Map();
const initialsOf = (n) => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('');
/** photo(empId, {size, name}) — view-photo арқылы; болмаса инициалдар / иконка */
export function photo(empId, { size = 44, name = '' } = {}) {
  const el = h('span.ava', { style: { '--s': size + 'px' }, title: name || String(empId || '') });
  const ini = initialsOf(name);
  const fallback = () => fill(el, ini || icon('user'));
  fallback();
  if (!empId) return el;
  const key = String(empId);
  if (!photoMem.has(key)) photoMem.set(key, send({ type: 'view-photo', emp: key }, 60000).then((r) => (r?.ok && r.src ? r.src : null)));
  photoMem.get(key).then((src) => {
    if (src && el.isConnected !== false) fill(el, h('img', { src, alt: name || key }));
  });
  return el;
}

// v0.22.0: at / mx / shk — басқан жолдың уақыты (сотрудник пиктері сол уақыт төңірегінде ашылады)
const qOf = (o) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v != null && v !== '' && v !== 0) q.set(k, String(v));
  const s = q.toString();
  return s ? '?' + s : '';
};
export const personLink = (id, fio, { photo: ph = false, size = 28, at, mx, shk } = {}) =>
  h('a.person', { href: `#/emp/${encodeURIComponent(id)}${qOf({ at, mx, shk })}`, target: '_blank', rel: 'noopener' }, ph ? photo(id, { size, name: fio }) : null, h('span', fio ? [fio, ' ', h('span.muted', id)] : String(id)));
/** v0.22.0: путевой лист сілтемесі */
export const wsLink = (ws, { tare, shk } = {}) => h('a.code.ws-link', { href: `#/ws/${encodeURIComponent(ws)}${qOf({ tare, shk })}`, target: '_blank', rel: 'noopener', title: t('Путевой лист') }, icon('truck', 12), String(ws));
/** v0.22.0: кішкене көшіру батырмасы (жол бойында тара / сотрудник ID) */
export const copyBtn = (text, title) => h('button.cp', { type: 'button', 'data-copy': String(text), title: title || t('Көшіру'), 'aria-label': t('Көшіру') }, icon('copy', 12));

// ---------- v0.22.0: ел жалаушасы (кішкене SVG, сырттан ештеңе жүктелмейді) ----------
const FLAGS = {
  ru: '<rect width="16" height="4" fill="#fff"/><rect y="4" width="16" height="4" fill="#1c57a7"/><rect y="8" width="16" height="4" fill="#d52b1e"/>',
  by: '<rect width="16" height="8" fill="#c8313e"/><rect y="8" width="16" height="4" fill="#4aa657"/><rect width="2.6" height="12" fill="#fff"/><path d="M.6 1h1.4v1.4H.6zM.6 4h1.4v1.4H.6zM.6 7h1.4v1.4H.6zM.6 10h1.4v1.4H.6z" fill="#c8313e"/>',
  kz: '<rect width="16" height="12" fill="#00afca"/><circle cx="8.6" cy="5.6" r="2.3" fill="#fec50c"/><path d="M5.2 9.2q3.4 1.2 6.8 0" stroke="#fec50c" stroke-width=".9" fill="none"/><rect x="1" y="1.5" width=".8" height="9" fill="#fec50c"/>',
  am: '<rect width="16" height="4" fill="#d90012"/><rect y="4" width="16" height="4" fill="#0033a0"/><rect y="8" width="16" height="4" fill="#f2a800"/>',
  kg: '<rect width="16" height="12" fill="#e8112d"/><circle cx="8" cy="6" r="2.6" fill="#ffef00"/><circle cx="8" cy="6" r="1.4" fill="#e8112d"/>',
  uz: '<rect width="16" height="4" fill="#1eb5e7"/><rect y="4" width="16" height="4" fill="#fff"/><rect y="8" width="16" height="4" fill="#1eb53a"/><rect y="3.7" width="16" height=".5" fill="#ce1126"/><rect y="7.8" width="16" height=".5" fill="#ce1126"/>',
  tj: '<rect width="16" height="3.4" fill="#cc0000"/><rect y="3.4" width="16" height="5.2" fill="#fff"/><rect y="8.6" width="16" height="3.4" fill="#006600"/><path d="M6.6 6.6q1.4-1.6 2.8 0" stroke="#f8c300" stroke-width=".8" fill="none"/><circle cx="8" cy="5" r=".6" fill="#f8c300"/>',
  ge: '<rect width="16" height="12" fill="#fff"/><rect x="6.8" width="2.4" height="12" fill="#ff0000"/><rect y="4.8" width="16" height="2.4" fill="#ff0000"/>',
};
const COUNTRY_NAME = { ru: 'Россия', by: 'Беларусь', kz: 'Қазақстан', am: 'Армения', kg: 'Қырғызстан', uz: 'Өзбекстан', ge: 'Грузия', tj: 'Таджикистан' };
/** flag('kz') → <span.flag> (белгісіз ел — null) */
export function flag(code) {
  if (!FLAGS[code]) return null;
  const el = h('span.flag', { title: t(COUNTRY_NAME[code]), 'aria-label': t(COUNTRY_NAME[code]) });
  el.innerHTML = `<svg viewBox="0 0 16 12" width="16" height="12" aria-hidden="true">${FLAGS[code]}</svg>`;
  return el;
}
const CUR = { kz: 'KZT', ru: 'RUB', by: 'BYN', kg: 'KGS', am: 'AMD', uz: 'UZS', tj: 'TJS', ge: 'GEL' };
/** currencyOf('kz') → 'KZT' (белгісіз ел → 'RUB') */
export const currencyOf = (cc) => CUR[String(cc || '').toLowerCase()] || 'RUB';
const nfm = (n) => {
  const v = Number(n) || 0;
  const r = Math.abs(v) < 100 && v % 1 ? Math.round(v * 100) / 100 : Math.round(v);
  return r.toLocaleString('ru-RU').replace(/\s/g, '\u00a0');
};
/** moneyText(5000,'kz') → '5 000 KZT' (қарапайым мәтін) */
export const moneyText = (amount, cc) => `${nfm(amount)}\u00a0${currencyOf(cc)}`;
/** money(5000, 'kz', {flag:true}) → <span.money>🇰🇿 5 000 KZT</span> (жалауша + сома + валюта коды) */
export function money(amount, cc, { flag: withFlag = true } = {}) {
  const f = withFlag ? flag(String(cc || '').toLowerCase()) : null;
  return h('span.money', { title: currencyOf(cc) }, f, h('b', nfm(amount)), h('span.cc', currencyOf(cc)));
}
export const tareLink = (tare, { type, at, shk } = {}) => {
  const q = new URLSearchParams();
  if (type) q.set('type', type);
  if (at) q.set('at', at);
  if (shk) q.set('shk', shk);
  const qs = q.toString();
  return h('a.code', { href: `#/box/${encodeURIComponent(tare)}${qs ? '?' + qs : ''}`, target: '_blank', rel: 'noopener' }, String(tare));
};
export const shkLink = (shk, text) => h('a.code', { href: `#/shk/${encodeURIComponent(shk)}`, target: '_blank', rel: 'noopener' }, text || String(shk));

// ---------- Popover ----------
let popCur = null;
/** closePopover() — ашық поповерді жабады */
export function closePopover() {
  const p = popCur;
  if (!p) return;
  popCur = null;
  p.el.classList.add('is-out');
  p.anchor?.classList?.remove('is-open');
  setTimeout(() => p.el.remove(), 120);
  document.removeEventListener('pointerdown', p.down, true);
  document.removeEventListener('keydown', p.key, true);
  removeEventListener('scroll', p.scroll, true);
  removeEventListener('resize', p.close);
  p.onClose?.();
}
/**
 * popover(anchorEl, content, {placement:'bottom'|'top'|'right'|'left', cls, onClose, offset}) → {el, close, place}
 * Анкердің қасында ашылады, экран шетінде аударылады, сыртын басқанда / Esc / анкер контейнері айналғанда жабылады. Бір мезетте біреу.
 */
export function popover(anchor, content, { placement = 'bottom', cls = '', onClose, offset = 8 } = {}) {
  closePopover();
  const el = h('div.pop' + (cls ? '.' + cls.split(/\s+/).join('.') : ''), { role: 'dialog' }, content);
  el.style.visibility = 'hidden';
  document.body.append(el);
  anchor.classList?.add('is-open');
  const place = () => {
    const a = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const hh = el.offsetHeight;
    const M = 8;
    let side = placement;
    const fits = { bottom: a.bottom + offset + hh <= innerHeight - M, top: a.top - offset - hh >= M, right: a.right + offset + w <= innerWidth - M, left: a.left - offset - w >= M };
    if (!fits[side]) {
      const alt = { bottom: 'top', top: 'bottom', right: 'left', left: 'right' }[side];
      if (fits[alt]) side = alt;
    }
    let x;
    let y;
    if (side === 'bottom' || side === 'top') {
      x = a.left;
      y = side === 'bottom' ? a.bottom + offset : a.top - offset - hh;
    } else {
      x = side === 'right' ? a.right + offset : a.left - offset - w;
      y = a.top - 4;
    }
    x = Math.round(Math.min(Math.max(M, x), Math.max(M, innerWidth - w - M)));
    y = Math.round(Math.min(Math.max(M, y), Math.max(M, innerHeight - hh - M)));
    el.style.setProperty('--px', x + 'px');
    el.style.setProperty('--py', y + 'px');
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.setProperty('--pox', Math.round(Math.min(Math.max(0, a.left + a.width / 2 - x), w)) + 'px');
    el.style.setProperty('--poy', side === 'top' ? '100%' : '0');
    el.style.maxHeight = innerHeight - 16 + 'px';
  };
  place();
  el.style.visibility = '';
  const p = {
    el,
    anchor,
    onClose,
    close: closePopover,
    down: (e) => !el.contains(e.target) && !anchor.contains?.(e.target) && closePopover(),
    key: (e) => e.key === 'Escape' && (e.stopPropagation(), closePopover()),
    scroll: (e) => (!el.contains(e.target) && e.target.contains?.(anchor) ? closePopover() : null),
  };
  popCur = p;
  document.addEventListener('pointerdown', p.down, true);
  document.addEventListener('keydown', p.key, true);
  addEventListener('scroll', p.scroll, true);
  addEventListener('resize', p.close);
  return { el, close: closePopover, place };
}

const FAM = [
  [/^(WOG|WRO|5LR)/, 'wog'],
  [/^(ORS|ORZ)/, 'sold'],
  [/^(ORG|OPS)/, 'arrive'],
  [/^(WMI|WWE|TWR)/, 'transit'],
];
/** statusPill(code, desc): WMS статус коды + сипаттамасы */
export function statusPill(code, desc) {
  if (!code && !desc) return h('span.muted', '·');
  const fam = FAM.find(([re]) => re.test(code || ''))?.[1] || (code ? 'pick' : '');
  return h('span.pill-st', { 'data-fam': fam }, code ? h('b', code) : null, desc ? h('span', desc) : null);
}

export function stat(label, value, { tone = '' } = {}) {
  return h('div.stat' + (tone ? '.t-' + tone : ''), h('span.l', label), h('span.v', value));
}

/** tabs({items:[{id,label,count}], value, onChange}) → el; el.value, el.set(id) */
export function tabs({ items, value, onChange }) {
  const el = h('div.tabs', { role: 'tablist' });
  el.value = value ?? items[0]?.id;
  const btns = items.map((it) => h('button', { type: 'button', role: 'tab', dataset: { id: it.id }, on: { click: () => el.set(it.id, true) } }, t(it.label), it.count != null ? h('span.cnt', String(it.count)) : null));
  el.append(...btns);
  const place = () => {
    const b = btns.find((x) => x.dataset.id === String(el.value));
    btns.forEach((x) => x.setAttribute('aria-selected', x === b ? 'true' : 'false'));
    if (b) {
      el.style.setProperty('--x', b.offsetLeft + 'px');
      el.style.setProperty('--w', b.offsetWidth + 'px');
    }
  };
  el.set = (id, fire) => {
    el.value = id;
    place();
    if (fire) onChange?.(id);
  };
  el.setCount = (id, n) => {
    const b = btns.find((x) => x.dataset.id === String(id));
    const c = b?.querySelector('.cnt');
    if (c) c.textContent = String(n);
    requestAnimationFrame(place);
  };
  requestAnimationFrame(() => requestAnimationFrame(place));
  new ResizeObserver(place).observe(el);
  return el;
}

/** segmented({items:[{id,label}], value, onChange}) */
export function segmented({ items, value, onChange }) {
  const el = h('div.seg', { role: 'group' });
  el.value = value ?? items[0]?.id;
  const btns = items.map((it) => h('button', { type: 'button', dataset: { id: it.id }, on: { click: () => el.set(it.id, true) } }, it.icon ? icon(it.icon, 14) : null, it.label == null ? '' : t(it.label)));
  el.append(...btns);
  el.set = (id, fire) => {
    el.value = id;
    btns.forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === String(id) ? 'true' : 'false'));
    if (fire) onChange?.(id);
  };
  el.set(el.value);
  return el;
}

// ---------- Lens (қалқымалы түсініктеме) ----------
let activeLens = null;
export function closeLens() {
  if (!activeLens) return;
  const el = activeLens.el;
  activeLens = null;
  el.classList.add('is-out');
  setTimeout(() => el.remove(), 140);
}
/** lens(anchor, content, {side:'top'|'bottom'|'right', offset}) → {el, close} */
export function lens(anchor, content, { side = 'bottom', offset = 10 } = {}) {
  closeLens();
  const el = h('div.lens', { role: 'tooltip' }, content);
  document.body.append(el);
  const a = anchor.getBoundingClientRect();
  const w = el.offsetWidth;
  const hh = el.offsetHeight;
  let x = a.left + a.width / 2 - w / 2;
  let y = side === 'top' ? a.top - hh - offset : a.bottom + offset;
  if (side === 'right') {
    x = a.right + offset;
    y = a.top + a.height / 2 - hh / 2;
  }
  if (side === 'bottom' && y + hh > innerHeight - 8) y = a.top - hh - offset;
  if (side === 'top' && y < 8) y = a.bottom + offset;
  el.style.setProperty('--ly', y > a.top ? '-6px' : '6px');
  el.style.translate = `${Math.round(Math.min(Math.max(8, x), innerWidth - w - 8))}px ${Math.round(Math.min(Math.max(8, y), innerHeight - hh - 8))}px`;
  const inst = { el, close: () => activeLens?.el === el && closeLens() };
  activeLens = inst;
  return inst;
}
/** Hover-lens: элемент үстіне келгенде build() мазмұнын көрсетеді */
export function hoverLens(el, build, { delay = 220, side = 'bottom' } = {}) {
  let tm = 0;
  el.addEventListener('pointerenter', () => {
    clearTimeout(tm);
    tm = setTimeout(() => {
      const c = build();
      if (c) lens(el, c, { side });
    }, delay);
  });
  el.addEventListener('pointerleave', () => {
    clearTimeout(tm);
    activeLens?.el && setTimeout(() => !activeLens?.el.matches(':hover') && closeLens(), 120);
  });
}
document.addEventListener('keydown', (e) => e.key === 'Escape' && activeLens && closeLens());
addEventListener('scroll', () => activeLens && closeLens(), { capture: true, passive: true });

export { getLang, localeOf };
applyPrefs();

// ---------- Соңғы іздеулер (тек жолдар, localStorage) ----------
const RECENT_KEY = 'imag-hub:recent';
export const recent = {
  get() {
    try {
      const a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : [];
    } catch (e) {
      return [];
    }
  },
  add(q) {
    q = String(q || '').trim();
    if (!q) return;
    const a = [q, ...recent.get().filter((x) => x !== q)].slice(0, 20);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(a));
    } catch (e) {
      /* жад жоқ */
    }
  },
  clear() {
    try {
      localStorage.removeItem(RECENT_KEY);
    } catch (e) {
      /* жад жоқ */
    }
  },
};

// ---------- Іздеу түрлері (команда жолағы үшін) ----------
export const QUERY_KINDS = {
  shk: { label: 'ШК', icon: 'hash', hint: 'ШК жазыңыз (11 және одан көп цифр)' },
  tare: { label: 'Тара', icon: 'tare', hint: 'Тара нөмірін жазыңыз (9-10 цифр)' },
  emp: { label: 'Сотрудник', icon: 'user', hint: 'Сотрудник ID жазыңыз' },
  rid: { label: 'RID', icon: 'link', hint: 'RID жазыңыз (mp.… немесе eAF.…)' },
  mx: { label: 'МХ', icon: 'pin', hint: 'МХ атауын жазыңыз' },
  ws: { label: 'Путевой лист', icon: 'truck', hint: 'Путевой лист нөмірін жазыңыз (8 цифр)' },
};
/** (kind, value) → бағыт жолы */
export function routeFor(kind, value) {
  const v = encodeURIComponent(String(value));
  // По умолчанию поиск открывает сущности в ожидаемом типе: тара — CON, ШК — ШК.
  return { shk: `/shk/${v}?type=SHK`, tare: `/box/${v}?type=CON`, emp: `/emp/${v}`, mx: `/mx/${v}`, rid: `/rid/${v}`, ws: `/ws/${v}` }[kind] || '/';
}

// ---------- v0.22.6: күнтізбе (user: «дата таңдайтын жерде — үстінен басқанда күнтізбе») ----------
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const p2c = (n) => String(n).padStart(2, '0');
let calOpen = null;
/** «ДД.ММ.ГГГГ [ЧЧ:ММ[:СС]]» → {d, m, y, hh, mm, ss} */
function parseCalText(s) {
  const dm = String(s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  const tm = String(s || '').match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const n = new Date();
  return {
    d: dm ? +dm[1] : n.getDate(),
    m: dm ? +dm[2] - 1 : n.getMonth(),
    y: dm ? +dm[3] : n.getFullYear(),
    hh: tm ? +tm[1] : 0,
    mm: tm ? +tm[2] : 0,
    ss: tm ? +(tm[3] || 0) : 0,
    has: !!dm,
    hasT: !!tm,
  };
}
/**
 * attachCalendar(input, {time, onPick}) — өріске басқанда күнтізбе ашылады.
 * time: 'auto' (өрісте уақыт болса — уақыт та), true, false. Таңдалғанда input-қа жазылып, 'change' + onPick шақырылады.
 */
export function attachCalendar(input, { time = 'auto', onPick } = {}) {
  if (!input || input.__cal) return input;
  input.__cal = true;
  input.classList.add('has-cal');
  const open = () => {
    if (calOpen?.input === input) return;
    calOpen?.close();
    const v = parseCalText(input.value);
    const withT = time === true || (time === 'auto' && (v.hasT || /ЧЧ|:/.test(input.placeholder || '')));
    let view = { y: v.y, m: v.m };
    let sel = v.has ? { y: v.y, m: v.m, d: v.d } : null;
    const tm = { hh: v.hh, mm: v.mm, ss: v.ss };
    const pop = h('div.cal', { role: 'dialog', 'aria-label': 'Календарь' });
    const write = (close) => {
      if (!sel) return;
      const ds = `${p2c(sel.d)}.${p2c(sel.m + 1)}.${sel.y}`;
      input.value = withT ? `${ds} ${p2c(tm.hh)}:${p2c(tm.mm)}:${p2c(tm.ss)}` : ds;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      onPick?.(input.value);
      if (close) api.close();
    };
    const paint = () => {
      const first = new Date(view.y, view.m, 1);
      const lead = (first.getDay() + 6) % 7;
      const days = new Date(view.y, view.m + 1, 0).getDate();
      const today = new Date();
      const cells = [];
      for (let i = 0; i < lead; i++) cells.push(h('span.cal-e'));
      for (let d = 1; d <= days; d++) {
        const wd = (lead + d - 1) % 7;
        const isSel = sel && sel.y === view.y && sel.m === view.m && sel.d === d;
        const isT = today.getFullYear() === view.y && today.getMonth() === view.m && today.getDate() === d;
        cells.push(
          h(
            'button.cal-d' + (wd >= 5 ? '.we' : '') + (isSel ? '.on' : '') + (isT ? '.today' : ''),
            { type: 'button', style: { '--i': d }, on: { click: () => ((sel = { y: view.y, m: view.m, d }), paint(), write(!withT)) } },
            String(d),
          ),
        );
      }
      const spin = (k, max) =>
        h(
          'label.cal-sp',
          h('button', { type: 'button', on: { click: () => ((tm[k] = (tm[k] + 1) % max), paint(), write(false)) } }, '▲'),
          h('input', {
            type: 'text',
            value: p2c(tm[k]),
            inputmode: 'numeric',
            on: {
              change: (e) => ((tm[k] = Math.min(max - 1, Math.max(0, parseInt(e.target.value, 10) || 0))), paint(), write(false)),
              wheel: (e) => (e.preventDefault(), (tm[k] = (tm[k] + (e.deltaY < 0 ? 1 : max - 1)) % max), paint(), write(false)),
            },
          }),
          h('button', { type: 'button', on: { click: () => ((tm[k] = (tm[k] + max - 1) % max), paint(), write(false)) } }, '▼'),
        );
      fill(
        pop,
        h(
          'div.cal-h',
          h('button.cal-nav', { type: 'button', 'aria-label': 'Предыдущий месяц', on: { click: () => ((view = view.m ? { y: view.y, m: view.m - 1 } : { y: view.y - 1, m: 11 }), paint()) } }, '‹'),
          h('div.cal-mo', h('b', MONTHS[view.m]), h('span', String(view.y))),
          h('button.cal-nav', { type: 'button', 'aria-label': 'Следующий месяц', on: { click: () => ((view = view.m === 11 ? { y: view.y + 1, m: 0 } : { y: view.y, m: view.m + 1 }), paint()) } }, '›'),
        ),
        h('div.cal-g', WD.map((w, i) => h('span.cal-w' + (i >= 5 ? '.we' : ''), w)), cells),
        withT ? h('div.cal-t', icon('clock', 15), spin('hh', 24), h('b', ':'), spin('mm', 60), h('b', ':'), spin('ss', 60)) : null,
        h(
          'div.cal-f',
          h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => { const n = new Date(); sel = { y: n.getFullYear(), m: n.getMonth(), d: n.getDate() }; view = { y: sel.y, m: sel.m }; if (withT) Object.assign(tm, { hh: n.getHours(), mm: n.getMinutes(), ss: n.getSeconds() }); paint(); write(!withT); } } }, withT ? 'Сейчас' : 'Сегодня'),
          withT ? h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: () => (sel || (sel = { y: view.y, m: view.m, d: 1 }), write(true)) } }, 'Готово') : null,
        ),
      );
    };
    const place = () => {
      const r = input.getBoundingClientRect();
      const w = pop.offsetWidth || 300;
      const hgt = pop.offsetHeight || 340;
      let x = Math.min(window.innerWidth - w - 8, Math.max(8, r.left));
      let y = r.bottom + 8;
      if (y + hgt > window.innerHeight - 8 && r.top - hgt - 8 > 8) y = r.top - hgt - 8;
      pop.style.left = x + 'px';
      pop.style.top = y + 'px';
    };
    const outside = (e) => !pop.contains(e.target) && e.target !== input && api.close();
    const onKey = (e) => e.key === 'Escape' && (e.stopPropagation(), api.close());
    const api = {
      input,
      close() {
        if (calOpen !== api) return;
        calOpen = null;
        document.removeEventListener('pointerdown', outside, true);
        document.removeEventListener('keydown', onKey, true);
        removeEventListener('scroll', place, true);
        removeEventListener('resize', place);
        pop.classList.add('out');
        setTimeout(() => pop.remove(), 160);
      },
    };
    paint();
    document.body.append(pop);
    place();
    calOpen = api;
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('keydown', onKey, true);
    addEventListener('scroll', place, true);
    addEventListener('resize', place);
  };
  input.addEventListener('pointerdown', open);
  input.addEventListener('click', open);
  input.addEventListener('focus', open);
  return input;
}

// ---------- Кесте сүзгілері мен сұрыптау — WMS-тегідей (v0.22.8) ----------
// Таза бөлігі (тест үшін экспортталған): parseCellDate, cellSortKey, compareKeys, bucketOf, planRows.
// DOM бөлігі: enhanceTable(table, {key}) және autoEnhance(root, prefix) — бет аутлеттері мен терезелерге автомат қолданылады.

/** «дд.мм.гггг [чч:мм[:сс[:мс]]]» немесе ISO → «қабырға сағаты» мс (UTC ретінде), әйтпесе null */
export function parseCellDate(s) {
  s = String(s ?? '').trim();
  const tf = s.match(/^(\d{1,2}:\d{2}(?::\d{2})?(?:[:.]\d{1,3})?)\s+(\d{1,2}\.\d{1,2}\.\d{4})$/); // «чч:мм:сс дд.мм.гггг»
  if (tf) s = tf[2] + ' ' + tf[1];
  let y, mo, d, hh = 0, mi = 0, ss = 0, ms = 0;
  let m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:[ ,T]+(\d{1,2}):(\d{2})(?::(\d{2}))?(?:[:.,](\d{1,3}))?)?$/);
  if (m) {
    d = +m[1];
    mo = +m[2];
    y = +m[3];
  } else {
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?(?:[:.,](\d{1,3}))?)?(?:Z|[+-]\d{2}:?\d{2})?$/);
    if (!m) return null;
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  }
  hh = +(m[4] || 0);
  mi = +(m[5] || 0);
  ss = +(m[6] || 0);
  ms = m[7] ? +m[7].padEnd(3, '0') : 0;
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mi > 59 || ss > 59) return null;
  return Date.UTC(y, mo - 1, d, hh, mi, ss, ms);
}
const TF_NUM = /^([-+−]?\d[\d\s ]*(?:[.,]\d+)?)\s*(?:мл|ml|₽|руб\.?|%|с|сек|мин|ч|шт\.?|кг|г)?$/i;
/** Ұяшық мәтіні → сұрыптау кілті: бос → null, күн → мс, сан → number, қалғаны → кіші әріпті мәтін */
export function cellSortKey(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  const ms = parseCellDate(s);
  if (ms != null) return ms;
  const m = s.match(TF_NUM);
  if (m) {
    const n = parseFloat(m[1].replace(/[\s ]/g, '').replace('−', '-').replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return s.toLowerCase();
}
/** Бос мәндер (null) бағытқа қарамай әрқашан соңында */
export function compareKeys(a, b, dir = 1) {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  const r = typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'ru', { numeric: true });
  return r * dir;
}
/** Бағанның барлық бос емес кілті — сан (күн де сан): алғашқы басуда үлкенінен */
export const isNumericCol = (keys) => keys.some((k) => k != null) && keys.every((k) => k == null || typeof k === 'number');
/** Күн бағаны: бос емес барлық ұяшық күн ретінде оқылады */
export const isDateCol = (texts) => {
  const ne = texts.filter((x) => String(x ?? '').trim());
  return ne.length > 0 && ne.every((x) => parseCellDate(x) != null);
};
const p2 = (n) => String(n).padStart(2, '0');
/** Сүзгідегі мән: күн бағанында — тек «дд.мм.гггг» (күн бойынша), әйтпесе мәтіннің өзі */
export function bucketOf(text, isDate) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (isDate) {
    const ms = parseCellDate(s);
    if (ms != null) {
      const d = new Date(ms);
      return `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
    }
  }
  return s;
}
/**
 * planRows(texts, {filters: {col: [мәндер] | Set}, sort: {col, dir}}) → {hidden: bool[], order: индекстер[]}
 * texts — жолдар массиві, әрқайсысы ұяшық мәтіндерінің массиві.
 */
export function planRows(texts, { filters = {}, sort } = {}) {
  const nCols = texts.reduce((m, r) => Math.max(m, r.length), 0);
  const dateCols = [];
  for (let c = 0; c < nCols; c++) dateCols[c] = isDateCol(texts.map((r) => r[c]));
  const fl = Object.entries(filters instanceof Map ? Object.fromEntries(filters) : filters).map(([c, set]) => [+c, set instanceof Set ? set : new Set(set)]);
  const hidden = texts.map((r) => fl.some(([c, set]) => !set.has(bucketOf(r[c], dateCols[c]))));
  let order = texts.map((_, i) => i);
  if (sort && sort.dir && sort.col >= 0) {
    const keys = texts.map((r) => cellSortKey(r[sort.col]));
    order.sort((a, b) => compareKeys(keys[a], keys[b], sort.dir) || a - b);
  }
  return { hidden, order };
}
/** Баған бойынша келесі сұрыптау: сандық — үлкенінен → кішісінен → өшіру; мәтін — А→Я → Я→А → өшіру */
export function nextSort(cur, col, numeric) {
  const first = numeric ? -1 : 1;
  if (!cur || cur.col !== col || !cur.dir) return { col, dir: first };
  return cur.dir === first ? { col, dir: -first } : { col: -1, dir: 0 };
}

const TF_KEY = 'imag-hub:tf';
const tfStore = {
  all() {
    try {
      return JSON.parse(sessionStorage.getItem(TF_KEY) || '{}');
    } catch (e) {
      return {};
    }
  },
  get(k) {
    return this.all()[k] || null;
  },
  set(k, v) {
    const a = this.all();
    delete a[k];
    if (v) a[k] = v;
    const ks = Object.keys(a);
    if (ks.length > 60) delete a[ks[0]];
    try {
      sessionStorage.setItem(TF_KEY, JSON.stringify(a));
    } catch (e) {
      /* жад жоқ */
    }
  },
};
const TF_SKIP = '.cp, svg, script, style, .tf-skip';
/** Ұяшық мәтіні: мәтін түйіндері бос орынмен жалғанады (көшіру батырмалары, иконкалар алынады) */
export function tfCellText(td) {
  if (!td) return '';
  const parts = [];
  const walk = document.createTreeWalker(td, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement?.closest(TF_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  while (walk.nextNode()) parts.push(walk.currentNode.textContent);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}
const isSubRow = (tr) => tr.hasAttribute('data-sub') || /sub|detail/i.test(tr.className || '');

const COL_KEY = 'imag-hub:cols';
const colStore = {
  all() {
    try {
      return JSON.parse(localStorage.getItem(COL_KEY) || '{}');
    } catch (e) {
      return {};
    }
  },
  get(k) {
    return this.all()[k] || null;
  },
  set(k, v) {
    const a = this.all();
    delete a[k];
    if (v) a[k] = v;
    try {
      localStorage.setItem(COL_KEY, JSON.stringify(a));
    } catch (e) {
      /* жад жоқ */
    }
  },
};
/** th ішіндегі таза тақырып мәтіні (сүзгі / сұрыптау белгілерінсіз) */
const tfHeadText = (th) => (th.querySelector('.tf-l') || th).textContent.trim();
/** th[data-filter] ешбір бағанда жоқ кестеде сүзгі осы категориялық бағандарға ғана: статус, МХ, офис, тип, сотрудник… */
const TF_AUTO = /^(статус|мх|офис|склад|блок|тип|вид|сотрудник|исполнитель|ответственный|перевозчик|страна|линия|группа|причина)/i;
let tfPop = null;
function closeTfPop() {
  if (!tfPop) return;
  const p = tfPop;
  tfPop = null;
  p.el.classList.add('is-out');
  setTimeout(() => p.el.remove(), 130);
  document.removeEventListener('pointerdown', p.out, true);
  document.removeEventListener('keydown', p.key, true);
  removeEventListener('scroll', p.scroll, true);
  removeEventListener('resize', p.close);
  p.btn?.classList.remove('is-open');
}

/**
 * Кестеге сұрыптау (әр тақырыпты басу), th[data-filter] бағандарына сүзгі (WMS-тегідей popover), «Столбцы» таңдағышы мен авто-сыйғызу (th[data-prio=2|3] тар болса жасырылады, көлденең скролл ешқашан жоқ) қосады.
 * Жолдар DOM-да қалады — тек жасырылады (tr.f-hide) / орны ауысады; жол басу өңдегіштері бұзылмайды.
 * Күйі сессияда сақталады (key бойынша). Қайтарады: {refresh, clear, state} немесе null (қолдау жоқ кесте).
 */
const escX = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function saveBlob(name, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => (URL.revokeObjectURL(a.href), a.remove()), 1500);
}
/** Excel (.xls — HTML-кесте, Excel өзі ашады) */
export function downloadExcel(name, head, rows) {
  const tr = (r, tag = 'td') => '<tr>' + r.map((v) => `<${tag} style="mso-number-format:'\\@'">${escX(v)}</${tag}>`).join('') + '</tr>';
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"></head><body><table border="1">${tr(head, 'th')}${rows.map((r) => tr(r)).join('')}</table></body></html>`;
  saveBlob(name, new Blob(['\ufeff' + html], { type: 'application/vnd.ms-excel' }));
}
/** CSV (; бөлгіш — орысша Excel үшін, UTF-8 BOM) */
export function downloadCsvFile(name, head, rows) {
  const q = (v) => (/[";\n]/.test(String(v ?? '')) ? '"' + String(v).replace(/"/g, '""') + '"' : String(v ?? ''));
  saveBlob(name, new Blob(['\ufeff' + [head, ...rows].map((r) => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
}

export function enhanceTable(table, { key } = {}) {
  if (!table) return null;
  if (table.__tf) return table.__tf;
  const thead = table.tHead;
  const tbody = table.tBodies[0];
  if (!thead || !tbody || table.hasAttribute('data-nofilter') || !thead.rows.length) return null;
  const hr = thead.rows[thead.rows.length - 1];
  const ths = [...hr.cells];
  if (!ths.length || ths.some((th) => th.colSpan > 1 || th.rowSpan > 1)) return null;
  const nCols = ths.length;
  const k = key || table.dataset.key || 'tbl';
  const sig = ths.map((th) => th.textContent.trim()).join('|');
  const state = { filters: new Map(), sort: { col: -1, dir: 0 } };
  const saved = tfStore.get(k);
  if (saved && saved.h === sig) {
    for (const [c, vals] of Object.entries(saved.f || {})) state.filters.set(+c, new Set(vals));
    if (saved.s && saved.s.dir) state.sort = { col: +saved.s.col, dir: +saved.s.dir };
  }
  let groups = []; // [{tr, subs}] — бастапқы реті
  let busy = false;
  let wasSorted = false;
  const xBtn = h('button.btn.btn-sm.btn-ghost.tf-x', { type: 'button', title: 'Выгрузка в Excel' }, icon('table', 13), 'Excel');
  const cBtn = h('button.btn.btn-sm.btn-ghost.tf-x', { type: 'button', title: 'Выгрузка CSV' }, icon('arrow', 13), 'CSV');
  const bar = h('div.tf-tools', h('span.tf-cnt'), h('button.btn.btn-sm.btn-ghost.tf-clear', { type: 'button' }, icon('x', 13), t('Очистить табличные фильтры')), h('span.tf-sp'), xBtn, cBtn);
  // «Выгрузка в Excel / CSV» (ТЗ: везде, где табличные данные) — видимые строки и столбцы как на экране
  const exportData = () => {
    const vis = ths.map((th, i) => i).filter((i) => !ths[i].classList.contains('col-h') || ths[i].dataset.exportAlways === '1');
    const head = vis.map((i) => ths[i].dataset.label || tfHeadText(ths[i]));
    const rows = [...tbody.rows].filter((tr) => tr.cells.length === nCols && !tr.classList.contains('f-hide') && !isSubRow(tr)).map((tr) => vis.map((i) => tfCellText(tr.cells[i])));
    return { head, rows };
  };
  const fname = (ext) => (document.title.split(' · ')[0] || 'table').replace(/[\\/:*?"<>|]+/g, ' ').trim() + '.' + ext;
  xBtn.addEventListener('click', () => {
    const { head, rows } = exportData();
    downloadExcel(fname('xls'), head, rows);
  });
  cBtn.addEventListener('click', () => {
    const { head, rows } = exportData();
    downloadCsvFile(fname('csv'), head, rows);
  });
  const cnt = bar.querySelector('.tf-cnt');
  const wrapOf = () => table.closest('.tbl-wrap') || table.parentElement;
  // --- бағандар: қолмен жасырылған / авто жасырылған (тар болса), priority бойынша ---
  const hasPrio = ths.some((th) => th.dataset.prio);
  const cstore = colStore.get(k);
  const userOff = new Set(cstore && cstore.h === sig ? cstore.off : []);
  const userOn = new Set(cstore && cstore.h === sig ? cstore.on : []);
  const autoOff = new Set();
  const saveCols = () => colStore.set(k, userOff.size || userOn.size ? { h: sig, off: [...userOff], on: [...userOn] } : null);
  const applyCols = () => {
    const off = (i) => userOff.has(i) || autoOff.has(i);
    const rows = [hr, ...tbody.rows];
    for (const tr of rows) {
      if (tr.cells.length !== nCols) continue;
      for (let i = 0; i < nCols; i++) tr.cells[i].classList.toggle('col-h', off(i));
    }
  };
  const candidates = () => {
    const by = (p) => ths.map((th, i) => [th, i]).filter(([th, i]) => +th.dataset.prio === p && !userOn.has(i) && !userOff.has(i)).map(([, i]) => i).reverse();
    const c = [...by(3), ...by(2)];
    if (!hasPrio) for (let i = nCols - 1; i >= 3; i--) if (!userOn.has(i) && !userOff.has(i)) c.push(i);
    return c;
  };
  let fitRaf = 0;
  let lastW = -1;
  const fit = () => {
    fitRaf = 0;
    const wrap = wrapOf();
    if (!wrap || !table.isConnected || !wrap.clientWidth) return;
    lastW = wrap.clientWidth;
    busy = true;
    autoOff.clear();
    wrap.classList.remove('tbl-tight', 'tbl-scroll');
    applyCols();
    // user 2026-12-15: бәрі қосылғанда сығылмасын — тым тар бағандар болса, көлденең айналдыру режимі
    const squeezed = () => ths.some((th, i) => !th.classList.contains('col-h') && th.offsetWidth > 0 && th.offsetWidth < 64 && tfHeadText(th).length > 3);
    const over = () => wrap.scrollWidth > wrap.clientWidth + 1;
    if (over()) wrap.classList.add('tbl-tight'); // алдымен тығыз режим, жетпесе ғана бағандарды жасырамыз
    if (over() && !userOn.size) {
      const cands = candidates();
      let n = 0;
      while (over() && n < cands.length && (hasPrio || n < 99)) {
        autoOff.add(cands[n++]);
        applyCols();
        if (!hasPrio && !over()) break;
      }
      if (over()) wrap.classList.add('tbl-tight');
      if (over() && !hasPrio && !userOn.size) for (const c of cands.slice(n)) (autoOff.add(c), applyCols());
    }
    if (over() || (userOn.size && squeezed())) (wrap.classList.remove('tbl-tight'), wrap.classList.add('tbl-scroll'));
    colsBtn?.classList.toggle('has-auto', autoOff.size > 0);
    if (colsBtn) colsBtn.title = autoOff.size ? `${t('Столбцы')}: ${autoOff.size} ${t('скрыто автоматически')}` : t('Столбцы');
    mo.takeRecords();
    busy = false;
  };
  const scheduleFit = () => fitRaf || (fitRaf = requestAnimationFrame(fit));
  let colsBtn = null;
  if (nCols >= 4 && !table.hasAttribute('data-nocols')) {
    colsBtn = h('button.btn.btn-sm.btn-ghost.tf-cols-b', { type: 'button', title: t('Столбцы'), 'aria-label': t('Столбцы') }, icon('columns', 14), t('Столбцы'));
    colsBtn.addEventListener('click', () => {
      if (colsBtn.classList.contains('is-open')) return closePopover();
      const boxes = ths.map((th, i) => {
        const cb = h('input', { type: 'checkbox' });
        cb.checked = !(userOff.has(i) || (autoOff.has(i) && !userOn.has(i)));
        cb.addEventListener('change', () => {
          if (cb.checked) (userOff.delete(i), userOn.add(i));
          else (userOn.delete(i), userOff.add(i));
          saveCols();
          scheduleFit();
        });
        return h('label', cb, h('span', th.dataset.label || tfHeadText(th) || '#' + (i + 1)), autoOff.has(i) ? h('span.tf-auto', t('авто')) : null);
      });
      const reset = h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => (userOff.clear(), userOn.clear(), saveCols(), scheduleFit(), closePopover()) } }, t('Сбросить'));
      popover(colsBtn, h('div.tf-menu', h('div.tf-hd', t('Показывать столбцы')), boxes, reset), { placement: 'bottom', cls: 'tf-cols-pop' });
    });
    bar.append(colsBtn);
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => wrapOf() && wrapOf().clientWidth !== lastW && scheduleFit()) : null;

  const collect = () => {
    const fresh = [];
    for (const tr of tbody.rows) {
      if (tr.cells.length === nCols && !isSubRow(tr)) fresh.push({ tr, subs: [] });
      else if (fresh.length) fresh[fresh.length - 1].subs.push(tr);
    }
    const pos = new Map(groups.map((g, i) => [g.tr, i]));
    const known = fresh.filter((g) => pos.has(g.tr)).sort((a, b) => pos.get(a.tr) - pos.get(b.tr));
    groups = [...known, ...fresh.filter((g) => !pos.has(g.tr))];
  };
  const active = () => state.filters.size > 0 || state.sort.dir !== 0;
  const save = () => {
    const f = {};
    for (const [c, set] of state.filters) f[c] = [...set];
    tfStore.set(k, active() ? { h: sig, f, s: state.sort.dir ? state.sort : null } : null);
  };
  const colTexts = (c) => groups.map((g) => tfCellText(g.tr.cells[c]));

  const apply = (persist = true) => {
    busy = true;
    const texts = groups.map((g) => [...g.tr.cells].map(tfCellText));
    const plan = planRows(texts, { filters: state.filters, sort: state.sort });
    let shown = 0;
    groups.forEach((g, i) => {
      const hide = plan.hidden[i];
      g.tr.classList.toggle('f-hide', hide);
      for (const s of g.subs) s.classList.toggle('f-hide', hide);
      if (!hide) shown++;
    });
    const sorted = state.sort.dir !== 0;
    if (sorted || wasSorted) {
      const seq = [];
      for (const i of plan.order) seq.push(groups[i].tr, ...groups[i].subs);
      tbody.append(...seq);
    }
    wasSorted = sorted;
    ths.forEach((th, i) => {
      th.classList.toggle('f-on', state.filters.has(i));
      th.classList.toggle('is-sorted', state.sort.col === i && sorted);
      const ar = th.querySelector('.tf-ar');
      if (ar) ar.textContent = state.sort.col === i && sorted ? (state.sort.dir > 0 ? '↑' : '↓') : '';
    });
    const wrap = table.closest('.tbl-wrap') || table;
    const fl = state.filters.size > 0;
    bar.classList.toggle('has-f', fl);
    if (fl) cnt.textContent = `${t('Показано')} ${shown} ${t('из')} ${groups.length}`;
    if (wrap.parentNode && (bar.nextSibling !== wrap || bar.parentNode !== wrap.parentNode)) wrap.before(bar);
    applyCols();
    table.dispatchEvent(new CustomEvent('filtered', { detail: { shown, total: groups.length } }));
    if (persist) save();
    mo.takeRecords();
    busy = false;
  };

  const setSort = (col, dir) => {
    state.sort = dir ? { col, dir } : { col: -1, dir: 0 };
    apply();
  };

  const openFilter = (i, th, btn) => {
    if (tfPop && tfPop.col === i && tfPop.table === table) return closeTfPop();
    closeTfPop();
    collect();
    const texts = colTexts(i);
    const dateCol = isDateCol(texts);
    const counts = new Map();
    for (const x of texts) {
      const v = bucketOf(x, dateCol);
      counts.set(v, (counts.get(v) || 0) + 1);
    }
    const vals = [...counts.keys()].sort((a, b) => compareKeys(cellSortKey(a), cellSortKey(b), 1));
    const cur = state.filters.get(i);
    const search = h('input.tf-search', { type: 'search', placeholder: t('Поиск…'), 'aria-label': t('Поиск') });
    const list = h('div.tf-list');
    const rows = vals.map((v) => {
      const cb = h('input', { type: 'checkbox' });
      cb.checked = !cur || cur.has(v);
      const lb = h('label.tf-item', cb, h('span.tf-v', { title: v }, v || t('(пусто)')), h('span.tf-c', String(counts.get(v))));
      lb.dataset.v = v.toLowerCase();
      list.append(lb);
      return { v, cb, lb };
    });
    const all = h('input', { type: 'checkbox' });
    const vis = () => rows.filter((r) => r.lb.style.display !== 'none');
    const sync = () => {
      const vs = vis();
      const on = vs.filter((r) => r.cb.checked).length;
      all.checked = vs.length > 0 && on === vs.length;
      all.indeterminate = on > 0 && on < vs.length;
    };
    all.addEventListener('change', () => (vis().forEach((r) => (r.cb.checked = all.checked)), sync()));
    list.addEventListener('change', sync);
    search.addEventListener('input', () => {
      const s = search.value.trim().toLowerCase();
      rows.forEach((r) => (r.lb.style.display = !s || r.lb.dataset.v.includes(s) ? '' : 'none'));
      sync();
    });
    sync();
    const doApply = () => {
      const set = new Set(rows.filter((r) => r.cb.checked).map((r) => r.v));
      if (set.size === vals.length) state.filters.delete(i);
      else state.filters.set(i, set);
      closeTfPop();
      apply();
    };
    search.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), doApply()));
    const numeric = isNumericCol(groups.map((g, gi) => cellSortKey(texts[gi])));
    const sortRow = h(
      'div.tf-sort',
      h('button.tf-sb' + (state.sort.col === i && state.sort.dir === (numeric ? -1 : 1) ? '.on' : ''), { type: 'button', on: { click: () => (closeTfPop(), setSort(i, numeric ? -1 : 1)) } }, numeric ? '↓ ' + t('По убыванию') : '↑ ' + t('А → Я')),
      h('button.tf-sb' + (state.sort.col === i && state.sort.dir === (numeric ? 1 : -1) ? '.on' : ''), { type: 'button', on: { click: () => (closeTfPop(), setSort(i, numeric ? 1 : -1)) } }, numeric ? '↑ ' + t('По возрастанию') : '↓ ' + t('Я → А')),
    );
    const el = h(
      'div.tf-pop',
      { role: 'dialog', 'aria-label': t('Фильтр') },
      sortRow,
      search,
      h('label.tf-item.tf-all', all, h('span.tf-v', t('Все')), h('span.tf-c', String(groups.length))),
      list,
      h(
        'div.tf-btns',
        h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => (state.filters.delete(i), closeTfPop(), apply()) } }, t('Очистить')),
        h('span.tf-sp'),
        h('button.btn.btn-sm', { type: 'button', on: { click: closeTfPop } }, t('Отмена')),
        h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: doApply } }, t('Применить')),
      ),
    );
    document.body.append(el);
    const r = th.getBoundingClientRect();
    const w = el.offsetWidth;
    const left = Math.max(8, Math.min(r.left, innerWidth - w - 8));
    let top = r.bottom + 4;
    const room = innerHeight - top - 8;
    if (room < 300 && r.top > room) top = Math.max(8, r.top - 4 - Math.min(el.offsetHeight, r.top - 12));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.style.setProperty('--tf-lh', Math.max(110, Math.min(260, (top > r.top ? room : r.top - 12) - 168)) + 'px');
    btn.classList.add('is-open');
    const p = {
      el,
      col: i,
      table,
      btn,
      close: closeTfPop,
      out: (e) => !el.contains(e.target) && !e.target.closest?.('.tf-b') && closeTfPop(),
      key: (e) => e.key === 'Escape' && (e.stopPropagation(), e.preventDefault(), closeTfPop()),
      scroll: (e) => !el.contains(e.target) && closeTfPop(),
    };
    tfPop = p;
    document.addEventListener('pointerdown', p.out, true);
    document.addEventListener('keydown', p.key, true);
    addEventListener('scroll', p.scroll, true);
    addEventListener('resize', p.close);
    search.focus();
  };

  const anyFilter = ths.some((th) => th.hasAttribute('data-filter'));
  ths.forEach((th, i) => {
    if (!th.textContent.trim() || th.hasAttribute('data-nofilter')) return;
    const lb = h('span.tf-l', { title: t('Сортировка') });
    lb.append(...th.childNodes);
    const filt = th.hasAttribute('data-filter') || (!anyFilter && TF_AUTO.test(th.textContent.trim()));
    const fb = filt ? h('button.tf-b', { type: 'button', title: t('Фильтр'), 'aria-label': t('Фильтр') }, icon('filter', 11)) : null;
    th.dataset.label = th.textContent.trim();
    th.classList.add('tf-th');
    th.append(h('div.tf-h', lb, h('span.tf-ar'), fb));
    lb.addEventListener('click', (e) => {
      if (e.target.closest('a, button, input')) return;
      collect();
      const numeric = isNumericCol(colTexts(i).map(cellSortKey));
      state.sort = nextSort(state.sort, i, numeric);
      apply();
    });
    fb?.addEventListener('click', (e) => (e.stopPropagation(), openFilter(i, th, fb)));
  });
  bar.querySelector('.tf-clear').addEventListener('click', () => api.clear());

  const mo = new MutationObserver(() => {
    if (busy || !table.isConnected) return;
    collect();
    apply(false);
    scheduleFit();
  });
  mo.observe(tbody, { childList: true });
  const w0 = wrapOf();
  if (ro && w0) ro.observe(w0);
  scheduleFit();
  const api = {
    state,
    refresh: () => (collect(), apply(false), scheduleFit()),
    fit: scheduleFit,
    clear() {
      state.filters.clear();
      state.sort = { col: -1, dir: 0 };
      apply();
    },
  };
  table.__tf = api;
  table.dataset.tf = '1';
  collect();
  apply(false);
  return api;
}

/**
 * root ішіндегі барлық кестеге (thead бар, ≥ 2 жол, data-nofilter жоқ) автомат сүзгі қосады;
 * кейін қосылған / қайта салынған кестелерді де қадағалайды. Тоқтату функциясын қайтарады.
 */
export function autoEnhance(root, prefix = '') {
  let tm = 0;
  const scan = () => {
    tm = 0;
    root.querySelectorAll('table').forEach((tb, idx) => {
      if (tb.__tf || tb.hasAttribute('data-nofilter') || tb.closest('[data-nofilter]') || !tb.tHead || !tb.tBodies[0]) return;
      if (tb.tBodies[0].rows.length < 2) return;
      enhanceTable(tb, { key: (typeof prefix === 'function' ? prefix() : prefix) + '#' + (tb.dataset.key || idx) });
    });
  };
  const mo = new MutationObserver(() => {
    if (!tm) tm = setTimeout(scan, 40);
  });
  mo.observe(root, { childList: true, subtree: true });
  scan();
  return () => {
    mo.disconnect();
    clearTimeout(tm);
  };
}
