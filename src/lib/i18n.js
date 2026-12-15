// Көптілділік: қазақша (kk, әдепкі), орысша (ru), ағылшынша (en).
// Кілт = қазақша мәтін. t('Кезекте: {}', n) — параметрлі; t(дайын мәтін) — дайын мәтінді өрнек бойынша аударады.
import { DICT } from './lang.js';

export const LANGS = { kk: 'Қазақша', ru: 'Русский', en: 'English' };
const LOCALES = { kk: 'kk-KZ', ru: 'ru-RU', en: 'en-GB' };
let lang = 'ru';

export const getLang = () => lang;
export const localeOf = () => LOCALES[lang];

export async function initI18n() {
  let l = null;
  try {
    l = (await chrome.storage.local.get('lang')).lang;
  } catch (e) {
    /* chrome.* жоқ (тест) */
  }
  if (!l) {
    const n = (navigator.language || '').slice(0, 2).toLowerCase();
    l = 'ru';
  }
  lang = l in LANGS ? l : 'ru';
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
}

/** Сақтамай тілді ауыстыру (хаб — тек орысша) */
export function forceLang(l) {
  if (!(l in LANGS)) return;
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
}

export async function setLang(l) {
  if (!(l in LANGS)) return;
  lang = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  try {
    await chrome.storage.local.set({ lang: l });
  } catch (e) {
    /* тест */
  }
}

function lookup(key) {
  const e = DICT[key];
  if (e === undefined) return null;
  if (Array.isArray(e)) return lang === 'ru' ? e[0] : lang === 'en' ? e[1] : key;
  return e[lang] ?? key;
}

const fill = (s, args) => {
  let i = 0;
  return args.length ? s.replace(/\{\}/g, () => (i < args.length ? String(args[i++]) : '{}')) : s;
};

let patterns = null;
function getPatterns() {
  if (patterns) return patterns;
  patterns = Object.keys(DICT)
    .filter((k) => k.includes('{}'))
    .map((k) => ({ key: k, re: new RegExp('^' + k.split('{}').map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)') + '$') }))
    .sort((a, b) => b.key.replace(/\{\}/g, '').length - a.key.replace(/\{\}/g, '').length);
  return patterns;
}

/** Аударма. Таппаса — түпнұсқаны қайтарады. */
export function t(key, ...args) {
  if (key == null || key === '') return '';
  key = String(key);
  if (lang === 'kk') {
    const e = DICT[key];
    return fill(e && !Array.isArray(e) && e.kk ? e.kk : key, args);
  }
  const exact = lookup(key);
  if (exact !== null) return fill(exact, args);
  if (!args.length) {
    for (const p of getPatterns()) {
      const m = key.match(p.re);
      if (m) return fill(lookup(p.key), m.slice(1).map((g) => t(g)));
    }
  }
  return fill(key, args); // v0.19.35: аудармасы жоқ кілт те «{}» орнына мәнін алсын
}

// ---------- Статикалық HTML-ды аудару ----------
const SKIP = '#view, #recentList, #queue, #agentTabs, #agentsHome, #rows, #toast, #loginMsg, #who';
const textOrig = new WeakMap();
const CYR = /[Ѐ-ӿ]/;

export function translateDom(root = document, skip = SKIP) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const p = n.parentElement;
    if (!p || /^(SCRIPT|STYLE)$/.test(p.nodeName) || p.closest('[data-i18n-html]') || p.closest(skip)) continue;
    let o = textOrig.get(n);
    if (o === undefined) {
      if (!CYR.test(n.nodeValue)) continue;
      o = n.nodeValue;
      textOrig.set(n, o);
    }
    const m = o.match(/^(\s*)([\s\S]*?)(\s*)$/);
    n.nodeValue = m[1] + t(m[2].replace(/\s+/g, ' ')) + m[3];
  }
  root.querySelectorAll('[data-i18n-html]').forEach((el) => {
    el.innerHTML = t(el.dataset.i18nHtml);
  });
  for (const [attr, store] of [['placeholder', 'kkPh'], ['title', 'kkTitle'], ['aria-label', 'kkAria']]) {
    root.querySelectorAll(`[${attr}]`).forEach((el) => {
      if (el.closest(skip)) return;
      if (el.dataset[store] === undefined) {
        if (!CYR.test(el.getAttribute(attr))) return;
        el.dataset[store] = el.getAttribute(attr);
      }
      el.setAttribute(attr, t(el.dataset[store]));
    });
  }
  if (root === document) {
    if (document.documentElement.dataset.kkTitle === undefined) document.documentElement.dataset.kkTitle = document.title;
    document.title = t(document.documentElement.dataset.kkTitle);
  }
}

/** <select> ішіне тілдерді толтырады және таңдауды ауыстыруға байлайды. */
export function bindLangSelect(sel, onChange) {
  sel.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  sel.value = lang;
  sel.addEventListener('change', async () => {
    await setLang(sel.value);
    document.querySelectorAll('select.lang-sel').forEach((s) => (s.value = lang));
    translateDom();
    onChange?.();
  });
  sel.classList.add('lang-sel');
}
