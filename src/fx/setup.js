// hub-harness: chrome жалған объектісі, ?theme= ?lang= ?motion=off ?r= ?delay= ?seed=0, қателерді DOM-ға шығару.
import * as common from './common.js';
import * as shk from './shk.js';
import * as box from './box.js';
import * as emp from './emp.js';
// ЕСКЕРТУ: setup.js-те жоғарғы деңгейлі await болмауы керек: app.js параллель орындалып кетеді
import { kvSet } from '../lib/db.js';

const q = new URLSearchParams(location.search);

// ---- қателерді көрінетін ету (dump-dom үшін) ----
const errBox = document.createElement('pre');
errBox.id = 'hub-errors';
errBox.style.cssText = 'display:none;position:fixed;left:0;right:0;bottom:0;z-index:99999;margin:0;padding:8px;background:#400;color:#fff;font:12px/1.4 monospace;white-space:pre-wrap;max-height:30vh;overflow:auto';
const addErr = (s) => {
  if (!q.has('debug') && !/hub-harness/.test(location.pathname)) return console.warn(s);
  errBox.style.display = 'block';
  errBox.textContent += s + '\n';
};
addEventListener('error', (e) => addErr('ERROR ' + e.message + ' @ ' + (e.filename || '').split('/').pop() + ':' + e.lineno));
addEventListener('unhandledrejection', (e) => addErr('REJECT ' + (e.reason?.stack || e.reason)));
(document.body || document.documentElement).append(errBox);
const ce = console.error;
console.error = (...a) => (addErr('console.error ' + a.map((x) => x?.stack || x).join(' ')), ce.apply(console, a));

// ---- сессия (демо): ?auth=1 — сразу войти, ?auth=0 — сбросить ----
if (q.get('auth') === '1') localStorage.setItem('imag-site:session', JSON.stringify({ at: Date.now(), phone: '+7 700 000 00 00' }));
if (q.get('auth') === '0') localStorage.removeItem('imag-site:session');

// ---- баптаулар ----
const prefs = {};
if (q.get('theme')) prefs.theme = q.get('theme');
if (q.get('motion') === 'off') prefs.motion = false;
if (q.get('cursor') === 'off') prefs.cursor = false;
// сохранённые настройки (тема, роль «Смотреть как») не затираем: ?theme= / ?motion= только поверх них
let saved = {};
try {
  saved = JSON.parse(localStorage.getItem('imag-hub:prefs') || '{}');
} catch (e) {
  /* пусто */
}
localStorage.setItem('imag-hub:prefs', JSON.stringify({ theme: 'auto', cursor: true, motion: true, ...saved, ...prefs }));

if (q.get('seed') !== '0' && !localStorage.getItem('imag-hub:recent')) {
  localStorage.setItem('imag-hub:recent', JSON.stringify(['56790516772', '1002252652', '1000001', 'Сортировка в коробки МИН.2', 'mp.0a1b2c3d4e5f60718293a4b5c6d7e8f9.r']));
}
if (q.get('seed') !== '0') {
  const now = Date.now();
  kvSet('recent', [
    { shk: '56790516772', kind: 'box', itemName: 'Цифра на дверь золото 1', finishedAt: now - 8 * 60e3 },
    { shk: '52699217157', kind: 'sold', itemName: 'Органайзер для кухни бамбук', finishedAt: now - 3 * 36e5 },
    { shk: '53573784295', kind: 'repack', itemName: 'Набор контейнеров 5 шт', finishedAt: now - 26 * 36e5 },
    { shk: '58368726082', kind: 'presort', itemName: 'Плед флисовый 150x200', finishedAt: now - 3 * 864e5 },
  ]);
}

// ---- chrome жалған объектісі ----
const store = { activeAgents: q.get('noaccess') ? [] : ['hub', 'wmscam'], lang: 'ru' };
const listeners = [];
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
// демо: ответы почти мгновенные (0–40 мс), ?delay=N — фиксированная задержка
const wait = () => (q.has('delay') ? Number(q.get('delay')) : Math.floor(Math.random() * 41));

async function dispatch(msg) {
  await delay(wait());
  for (const m of [common, shk, box, emp]) {
    const r = await m.handle(msg);
    if (r !== undefined) return r;
  }
  return { ok: false, code: 'fail', error: 'жалған жауап жоқ: ' + msg?.type };
}
window.__tabs = [];
Object.defineProperty(window, "chrome", { configurable: true, writable: true, value: {
  runtime: {
    id: 'hub-test',
    lastError: undefined,
    // ?roster=1 — нақты құрам (extension/hub/roster.local.json, git-те жоқ) харнесте де
    getURL: (p) => (p.startsWith('hub/roster') && new URLSearchParams(location.search).has('roster') ? '../extension/' + p : p),
    sendMessage(msg, cb) {
      const p = dispatch(msg);
      if (typeof cb === 'function') {
        p.then((r) => cb(r));
        return undefined;
      }
      return p;
    },
  },
  storage: {
    local: {
      async get(keys) {
        if (keys == null) return { ...store };
        const ks = typeof keys === 'string' ? [keys] : Array.isArray(keys) ? keys : Object.keys(keys);
        return Object.fromEntries(ks.filter((k) => k in store).map((k) => [k, store[k]]));
      },
      async set(obj) {
        const ch = {};
        for (const [k, v] of Object.entries(obj)) {
          ch[k] = { oldValue: store[k], newValue: v };
          store[k] = v;
        }
        listeners.forEach((fn) => fn(ch, 'local'));
      },
    },
    onChanged: { addListener: (fn) => listeners.push(fn) },
  },
  tabs: { create: (o) => window.__tabs.push(o) },
} });

// ?type=текст — команда жолағына жазып, пилюляны көрсетеді; ?drop=1 — тізімді ашады
if (q.get('type') !== null) {
  const run = () => {
    const i = document.querySelector('.ls-input') || document.querySelector('.cmd-input');
    if (!i) return setTimeout(run, 100);
    i.focus();
    i.value = q.get('type');
    i.dispatchEvent(new Event('input', { bubbles: true }));
  };
  setTimeout(run, 400);
}

// ?do=submit (Enter), ?do=theme (тақырып батырмасын басу), ?rail=open (рельс ашық): тексеруге арналған ілмектер
const doit = q.get('do');
const when = (fn) => {
  const tick = () => (fn() ? null : setTimeout(tick, 100));
  setTimeout(tick, 600);
};
// ?pick=Тара — главная: выбрать тип поиска; ?lgstep=code — страница входа: перейти к вводу кода
if (q.get('pick')) when(() => { const b = [...document.querySelectorAll('.ls-chip')].find((x) => x.textContent.trim() === q.get('pick')); if (!b) return false; b.click(); return true; });
if (q.get('lgstep') === 'code') when(() => { const b = document.querySelector('.lgn-btn'); if (!b) return false; b.click(); return true; });
if (doit === 'submit') {
  when(() => {
    const i = document.querySelector('.ls-input') || document.querySelector('.cmd-input');
    if (!i || !i.value) return false;
    i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    return true;
  });
}
if (doit === 'theme') {
  when(() => {
    const b = document.querySelector('.rail-tools .rail-item');
    if (!b) return false;
    b.click();
    return true;
  });
}
if (q.get('rail') === 'open') when(() => document.querySelector('.rail')?.classList.add('is-open') || false);

// ?do=pointer: курсор сақинасын тексеру (пилюляға жақындату), нәтиже document.title-да
if (doit === 'pointer') {
  setTimeout(() => {
    const b = document.querySelector(q.get('el') || '.type-card');
    const r = b.getBoundingClientRect();
    for (let i = 0; i < 12; i++) b.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: r.left + r.width / 2 + 10, clientY: r.top + 20, pointerType: 'mouse' }));
    setTimeout(() => {
      const ring = document.querySelector('.cursor-ring');
      document.title = 'DBG hover=' + matchMedia('(hover: none)').matches + ' reduce=' + matchMedia('(prefers-reduced-motion: reduce)').matches + ' ' + document.documentElement.dataset.cursor + ' RING ' + ring.className + ' ' + ring.style.transform + ' ' + ring.style.getPropertyValue('--rw') + ' spot=' + b.closest('.spot') + ' mg=' + b.style.getPropertyValue('--mgx');
    }, 800);
  }, 800);
}

// ?click=<css>: элемент пайда болғанда оны басу (мыс. бет ішіндегі қойындыны ашу); ?scroll=<css> — сол элементке айналдыру
if (q.get('click')) {
  when(() => {
    const el = document.querySelector(q.get('click'));
    if (!el) return false;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    return true;
  });
}
if (q.get('scroll')) {
  const sel = q.get('scroll');
  setTimeout(() => when(() => {
    const el = document.querySelector(sel);
    if (!el) return false;
    el.scrollIntoView({ block: 'start' });
    return true;
  }), 1500);
}

// ?probe=1: проверка горизонтальной прокрутки (dump-dom: data-probe на <html>)
if (q.get('probe')) {
  setTimeout(() => {
    const d = document.documentElement;
    const wide = [...document.querySelectorAll('.main *')].filter((e) => e.scrollWidth > e.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(e).overflowX)).map((e) => e.className).slice(0, 5);
    d.dataset.probe = 'page=' + (d.scrollWidth > innerWidth + 1 ? 'HSCROLL ' + d.scrollWidth + '>' + innerWidth : 'ok') + ' inner=' + wide.join('|');
  }, 3500);
}
