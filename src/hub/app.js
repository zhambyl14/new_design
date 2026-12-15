// iMag Платформа: қаңқа (навигация рельсі, команда жолағы, роутер, рұқсат тексерісі).
import {
  $, applyPrefs, card, chip, copy, effTheme, emptyState, errorState, fill, h, icon, logo, morph, motionOn, prefs, QUERY_KINDS, recent, router, routeFor, setTheme, t, toast, closeLens, autoEnhance,
} from './core.js';
import { initFx } from './fx.js';
import { initI18n, forceLang } from '../lib/i18n.js';
import { classifyQuery } from '../lib/hubcore.js';
import * as main from './views/main.js';
import * as login from './views/login.js';
import * as shk from './views/shk.js';
import * as box from './views/box.js';
import * as emp from './views/emp.js';
import * as ws from './views/ws.js';
import * as tickets from './views/tickets.js';
import * as team from './views/team.js';
import * as wo from './views/wo.js';
import * as ship from './views/ship.js';
import * as roles from './views/roles.js';
import * as ridv from './views/rid.js';
import * as monitor from './views/monitor.js';
import { applyLayout, checkQuery, getLayout, LAYOUTS, setLayout, focusSearch } from './views/main.js';
import { can, ROLES, access, me, loadRoster, onAccess } from './demo.js';

applyPrefs(); // тақырып жыпылықтамасын (flash) болдырмау үшін бірінші жолдарда

const HINTS = { shk: 'Введите ШК (11–13 цифр)', tare: 'Введите номер тары', emp: 'Введите ID сотрудника', rid: 'Введите RID (mp.… или eAF.…)', mx: 'Введите название МХ', ws: 'Введите номер путевого листа' };
const BI_URL = 'https://bi.wb.ru/env/all/dashboards/6364?sheetId=543';
const VIEWS = { home: main.render, search: main.render, tickets: tickets.render, ticket: tickets.renderTicket, team: team.render, wo: wo.render, ship: ship.render, login: login.render, shk: shk.render, box: box.render, emp: emp.render, mx: emp.renderMx, rid: ridv.render, ws: ws.render, roles: roles.render, monitor: monitor.render };
// Разделы по ТЗ («Единый интерфейс для ревизии»): ШК / РИД / коробка (тара) / путевой лист / сотрудник
const NAV = [
  { id: 'home', icon: 'home', label: 'Главная', href: '#/', group: 'Главное' },
  { id: 'shk', icon: 'hash', label: 'Информация по ШК', hint: 'shk', group: 'Информация' },
  { id: 'rid', icon: 'link', label: 'Информация по РИД', hint: 'rid', need: 'rid', group: 'Информация' },
  { id: 'box', icon: 'box', label: 'Информация по коробке (таре)', hint: 'tare', group: 'Информация' },
  { id: 'ws', icon: 'truck', label: 'Информация по путевому листу', hint: 'ws', group: 'Информация' },
  { id: 'emp', icon: 'user', label: 'Информация о сотруднике', hint: 'emp', group: 'Информация' },
  { id: 'tickets', icon: 'ticket', label: 'Работа с тикетами', href: '#/tickets', group: 'Работа' },
  { id: 'wo', icon: 'layers', label: 'Списания и поиск', href: '#/wo', group: 'Работа' },
  { id: 'ship', icon: 'route', label: 'Отгрузки', href: '#/ship', group: 'Работа' },
  { id: 'team', icon: 'users', label: 'Команда', href: '#/team', group: 'Управление' },
  { id: 'roles', icon: 'shield', label: 'Управление ролями и группами доступа', href: '#/roles', need: 'admin', group: 'Управление' },
  { id: 'monitor', icon: 'grid', label: 'Панель мониторинга', href: '#/monitor', group: 'Управление' },
];
const navCur = (n, route) => n.id === route.name || (n.id === 'emp' && route.name === 'mx') || (n.id === 'tickets' && route.name === 'ticket') || (n.id === 'home' && route.name === 'search');

let ui = null; // {root, main, topbar, crumb, dock, rail}
let cmd = null; // команда жолағы (бір DOM түйіні, бет аралық көшеді)

// ---------- Команда жолағы ----------
function createCmd() {
  let hint = '';
  let override = '';
  let sel = -1;
  let items = [];
  const input = h('input.cmd-input', { type: 'text', spellcheck: 'false', autocomplete: 'off', placeholder: 'ШК, тара, сотрудник ID, МХ или RID', 'aria-label': 'Поиск' });
  const pill = h('button.cmd-pill', { type: 'button', tabindex: '-1', title: 'Сменить тип: Alt + ↑ / ↓' });
  const clear = h('button.cmd-clear', { type: 'button', 'aria-label': 'Очистить', tabindex: '-1' }, icon('x', 16));
  const go = h('button.cmd-go', { type: 'button', 'aria-label': 'Открыть', 'data-magnet': '' }, icon('arrow', 18));
  const drop = h('div.cmd-drop', { role: 'listbox' });
  input.setAttribute('role', 'combobox');
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  const bar = h('div.cmd-box', h('span.cmd-ico', icon('search', 18)), input, pill, clear, h('kbd.cmd-kbd', '/'), go);
  const el = h('div.cmd', bar, drop);

  const info = () => {
    const raw = input.value.trim();
    const c = classifyQuery(raw);
    let kind = c.kind;
    let value = c.value;
    const opts = [c.kind, ...(c.alts || [])].filter(Boolean);
    if (override && (opts.includes(override) || (raw && /^[\d\s]+$/.test(raw)))) {
      kind = override;
      value = raw.replace(/\s+/g, '');
    } else if (!raw && hint) kind = hint;
    else if (raw && hint && /^[\d\s]+$/.test(raw)) {
      kind = hint;
      value = raw.replace(/\s+/g, '');
    }
    return { raw, kind, value, alts: opts.filter((k) => k !== kind), cls: c };
  };

  let lastKind = null;
  const paint = () => {
    const i = info();
    el.classList.toggle('has-text', !!i.raw);
    el.classList.toggle('idle', !i.raw && !i.kind);
    bar.classList.toggle('has-text', !!i.raw);
    pill.dataset.kind = i.kind || '';
    const key = i.kind + '|' + i.alts.length;
    const k = QUERY_KINDS[i.kind];
    fill(pill, icon(k ? k.icon : 'search', 15), h('span', k ? k.label : i.raw ? '?' : 'Поиск'), i.alts.length ? h('span.alts', '⇄') : null);
    if (key !== lastKind && motionOn()) {
      pill.classList.remove('pop');
      void pill.offsetWidth;
      pill.classList.add('pop');
    }
    lastKind = key;
    go.disabled = !i.kind || !i.value;
    input.placeholder = hint ? HINTS[hint] : 'ШК, тара, сотрудник ID, МХ или RID';
    return i;
  };

  const kindOf = (q) => classifyQuery(q).kind;
  const renderDrop = () => {
    const raw = input.value.trim().toLowerCase();
    const rec = recent.get().filter((q) => !raw || q.toLowerCase().includes(raw)).slice(0, 8);
    // бір сан бірнеше нәрсе болуы мүмкін — түрін таңдау бірінші
    const ii = info();
    const ask = ii.cls.ambig && !override && !hint ? [ii.kind, ...ii.alts] : [];
    items = [...ask.map((k) => ({ pick: k })), ...rec];
    sel = ask.length ? 0 : -1;
    drop.replaceChildren();
    if (!items.length || document.activeElement !== input) return drop.classList.remove('open');
    if (ask.length) {
      drop.append(h('h6', 'Что это за номер?'));
      ask.forEach((k, i) => {
        const kk = QUERY_KINDS[k];
        drop.append(
          h('button.cmd-opt.cmd-kind', { type: 'button', role: 'option', dataset: { i }, on: { pointerdown: (e) => (e.preventDefault(), pick(k)) } }, h('span.ic', icon(kk.icon, 15)), h('span.v', t(kk.label)), h('span.k', ii.value)),
        );
      });
      mark();
    }
    if (rec.length) drop.append(h('h6', 'Недавние запросы'));
    rec.forEach((q, j) => {
      const i = j + ask.length;
      const k = QUERY_KINDS[kindOf(q)];
      drop.append(
        h('button.cmd-opt', { type: 'button', role: 'option', dataset: { i }, on: { pointerdown: (e) => (e.preventDefault(), run(q)) } }, h('span.ic', icon(k ? k.icon : 'search', 15)), h('span.v', q), h('span.k', k ? k.label : '')),
      );
    });
    drop.classList.add('open');
    input.setAttribute('aria-expanded', 'true');
  };
  const mark = () => $$opts().forEach((b, i) => b.setAttribute('aria-selected', i === sel ? 'true' : 'false'));
  const $$opts = () => [...drop.querySelectorAll('.cmd-opt')];

  function run(q) {
    if (q && typeof q === 'object') return pick(q.pick);
    input.value = q;
    submit();
  }
  function pick(k) {
    override = k;
    submit(true);
  }
  function submit(chosen) {
    const i = paint();
    if (!chosen && i.cls.ambig && !override && !hint && i.raw && /^[\d\s]+$/.test(i.raw)) {
      input.focus();
      renderDrop();
      return;
    }
    if (!i.kind || !i.value) {
      toast('Тип не определён', 'alarm');
      bar.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 260 });
      return;
    }
    const forcedKind = hint || override;
    const chk = checkQuery(i.kind, i.value);
    if (!chk.ok) {
      toast(chk.code === 'notfound' ? `${chk.title}` : chk.title + '. ' + chk.msg, 'alarm');
      bar.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }], { duration: 260 });
      return;
    }
    void forcedKind;
    drop.classList.remove('open');
    input.blur();
    hint = '';
    override = '';
    recent.add(chk.value);
    router.go(routeFor(i.kind, chk.value));
  }

  input.addEventListener('input', () => (paint(), renderDrop()));
  input.addEventListener('focus', () => renderDrop());
  input.addEventListener('blur', () => setTimeout(() => (drop.classList.remove('open'), !input.value && (hint = ''), paint()), 120));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (e.altKey) {
        const i = info();
        const ring = [i.kind, ...i.alts];
        if (ring.length > 1) {
          override = ring[(ring.indexOf(i.kind) + (e.key === 'ArrowDown' ? 1 : ring.length - 1)) % ring.length];
          paint();
        }
      } else if (items.length) {
        if (!drop.classList.contains('open')) renderDrop();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + items.length + 1) % (items.length + 1);
        if (sel === items.length) sel = -1;
        mark();
      }
      e.preventDefault();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      sel >= 0 && items[sel] ? run(items[sel]) : submit();
      return;
    } else if (e.key === 'Escape') {
      if (drop.classList.contains('open') || input.value) {
        drop.classList.remove('open');
        e.preventDefault();
        e.stopPropagation();
      }
      input.blur();
    }
  });
  pill.addEventListener('click', () => {
    const i = info();
    const ring = [i.kind, ...i.alts];
    if (ring.length > 1) override = ring[1];
    paint();
    input.focus();
  });
  clear.addEventListener('click', () => {
    input.value = '';
    override = '';
    paint();
    input.focus();
    renderDrop();
  });
  go.addEventListener('click', () => submit());
  paint();

  return {
    el,
    input,
    focus({ hint: hk, select = true } = {}) {
      if (hk !== undefined) hint = hk;
      if (hk) input.value = '';
      paint();
      input.focus();
      if (select) input.select();
      renderDrop();
    },
    setValue(v) {
      input.value = v ?? '';
      override = '';
      paint();
    },
    mount(slot, hero = false) {
      slot.append(el);
      el.toggleAttribute('data-hero', hero);
    },
    dock() {
      ui?.dock.append(el);
      el.removeAttribute('data-hero');
    },
  };
}

// ---------- Қаңқа ----------
const OPEN_NEW = (p) => window.open(location.pathname + location.search + '#' + p, '_blank', 'noopener');
const sameGo = (p) => router.go(p);

function roleMenu(anchor) {
  document.querySelector('.role-menu')?.remove();
  const cur = access();
  const r = anchor.getBoundingClientRect();
  const menu = h(
    'div.role-menu',
    { role: 'menu', style: { left: Math.max(8, Math.min(r.right + 8, innerWidth - 270)) + 'px', top: Math.max(8, Math.min(r.top - 8, innerHeight - 330)) + 'px' } },
    h('h6', 'Смотреть как'),
    ...D_ROLES().map((k) =>
      h('button.rm-i' + (k === cur ? '.on' : ''), { type: 'button', role: 'menuitemradio', 'aria-checked': String(k === cur), on: { click: () => (prefs.set({ role: k }), menu.remove()) } }, h('span.role-dot', { style: { '--c': ROLES[k].color } }), h('span', ROLES[k].label), k === cur ? icon('check', 15) : null),
    ),
    h('a.rm-i.rm-l', { href: '#/team', on: { click: () => menu.remove() } }, icon('users', 15), h('span', 'Команда и роли')),
  );
  document.body.append(menu);
  const off = (e) => {
    if (menu.contains(e.target) || anchor.contains(e.target)) return;
    menu.remove();
    document.removeEventListener('pointerdown', off, true);
  };
  setTimeout(() => document.addEventListener('pointerdown', off, true));
  menu.addEventListener('keydown', (e) => e.key === 'Escape' && menu.remove());
}
const D_ROLES = () => ['lin', 'senior', 'curator', 'deputy', 'head'];

function buildRail(route) {
  const nav = h('nav.rail-nav', { 'aria-label': 'Навигация' });
  let lastGroup = '';
  for (const n of NAV) {
    if (n.group !== lastGroup) {
      lastGroup = n.group;
      nav.append(h('div.rail-group', n.group));
    }
    const cur = navCur(n, route);
    const locked = n.need && !can(n.need);
    const kids = [icon(locked ? 'lock' : n.icon, 20), h('span.rail-lbl', n.label)];
    const props = { class: 'rail-item' + (locked ? ' is-lock' : ''), 'aria-current': cur ? 'page' : null, 'data-tip': n.label };
    if (locked) nav.append(h('button', { ...props, type: 'button', on: { click: () => toast('Раздел доступен старшему и куратору', 'alarm') } }, kids));
    else if (n.href) nav.append(h('a', { ...props, href: n.href }, kids));
    else
      nav.append(
        h('button', { ...props, type: 'button', on: { click: () => (router.current()?.name === 'home' ? focusSearch({ hint: n.hint }) : router.go('/?t=' + n.hint)) } }, kids),
      );
  }
  const themeBtn = h(
    'button.rail-item',
    { type: 'button', 'data-tip': 'Тема', on: { click: (e) => setTheme(effTheme() === 'dark' ? 'light' : 'dark', e.currentTarget) } },
    h('span.theme-ico', icon('sun', 20), icon('moon', 20)),
    h('span.rail-lbl', 'Тема'),
  );
  const toggle = (key, ico, label) => {
    const b = h('button.rail-item.rail-tog' + (prefs.get()[key] === false ? '.is-off' : ''), { type: 'button', 'aria-pressed': String(prefs.get()[key] !== false) }, icon(ico, 20), h('span.rail-lbl', label), h('span.tog.rail-lbl'));
    b.addEventListener('click', () => {
      const on = prefs.get()[key] === false;
      prefs.set({ [key]: on });
      b.classList.toggle('is-off', !on);
      b.setAttribute('aria-pressed', String(on));
    });
    return b;
  };
  const layBtn = h('button.rail-item.rail-lay', { type: 'button', 'data-tip': 'Вариант интерфейса', title: 'Вариант интерфейса' }, icon('layers', 20), h('span.rail-lbl', 'Вариант ', h('b.lay-n', String(getLayout())), ' · ', LAYOUTS[getLayout() - 1].name));
  layBtn.addEventListener('click', () => setLayout((getLayout() % 3) + 1));
  const r = access();
  const m = me();
  const roleBtn = h('button.rail-item.rail-role', { type: 'button', 'data-tip': 'Смотреть как', title: `${m.name} · смотреть как: ${ROLES[r].label}`, on: { click: (e) => roleMenu(e.currentTarget) } }, h('span.role-dot', { style: { '--c': ROLES[r].color } }), h('span.rail-lbl', m.name, h('small', ROLES[r].label)));
  const out = h('button.rail-item', { type: 'button', 'data-tip': 'Выйти', on: { click: logout } }, icon('logout', 20), h('span.rail-lbl', 'Выйти'));
  return h(
    'aside.rail',
    h('a.rail-logo', { href: '#/', 'aria-label': 'iMag' }, logo(36), h('span.rail-brand.rail-lbl', 'iMag', h('small', 'Платформа'))),
    nav,
    h('div.rail-sp'),
    h('div.rail-tools', roleBtn, layBtn, themeBtn, toggle('cursor', 'cursor', 'Эффект курсора'), toggle('motion', 'motion', 'Анимация'), out),
  );
}

function mountShell() {
  const app = $('#app');
  const prevVal = cmd?.input.value || '';
  cmd = createCmd();
  cmd.setValue(prevVal);
  const dock = h('div.cmd-dock');
  const crumb = h('div.crumb');
  const topbar = h('header.topbar', h('div.topbar-in', crumb, dock, h('div.top-hint', h('kbd', 'Ctrl'), h('kbd', 'K'), 'поиск')));
  const main = h('main.main', { id: 'main' });
  ui = { main, topbar, crumb, dock, rail: buildRail(router.current() || { name: 'home' }) };
  fill(app, h('div.shell', h('div.rail-slot', ui.rail), h('div.col', topbar, main)));
  cmd.dock();
}
function logout() {
  login.clearSession();
  teardownShell();
  router.go('/login');
}
function teardownShell() {
  dropPage();
  ui = null;
  $('#app').replaceChildren();
}

// ---------- Доступ ----------
async function hasAccess() {
  try {
    const r = await chrome.storage.local.get('activeAgents');
    return Array.isArray(r.activeAgents) && r.activeAgents.includes('hub');
  } catch (e) {
    return true;
  }
}

function buildCtx({ signal, setTitle }) {
  return {
    signal,
    cmd: { focus: (o) => cmdFocus(o), mount() {}, dock() {} },
    router,
    go: router.go,
    openTab: OPEN_NEW,
    title: setTitle,
    morph,
    recent,
    routeFor,
    bi: BI_URL,
    win: false,
  };
}
function cmdFocus(o) {
  const n = router.current()?.name;
  if (n === 'home' || n === 'search') return focusSearch(o);
  cmd?.focus(o);
}

// ---------- Роутер: бір бет, ссылки на сущности открываются в новой вкладке браузера ----------
let seq = 0;
let page = null; // {outlet, cleanup, ctl}
let loginCleanup = null;
const ROUTE_ICON = { ticket: 'ticket', tickets: 'ticket', home: 'home', search: 'search', shk: 'hash', box: 'box', emp: 'user', mx: 'pin', rid: 'link', ws: 'truck', team: 'users', wo: 'layers', ship: 'route', roles: 'shield', monitor: 'grid' };
const TITLES = {
  home: () => 'Главная',
  search: () => 'Главная',
  tickets: () => 'Работа с тикетами',
  shk: (p) => `ШК ${p[0] || ''}`,
  box: (p) => `Тара ${p[0] || ''}`,
  emp: (p) => `Сотрудник ${p[0] || ''}`,
  mx: (p) => `МХ ${p[0] || ''}`,
  rid: (p) => `RID ${p[0] || ''}`,
  ticket: (p) => `Тикет ${p[0] || ''}`,
  ws: (p) => `Путевой лист ${p[0] || ''}`,
  team: () => 'Команда',
  roles: () => 'Роли и доступы',
  monitor: () => 'Панель мониторинга',
  wo: () => 'Списания',
  ship: () => 'Отгрузки',
};
function dropPage() {
  if (!page) return;
  page.ctl.abort();
  page.stopTf?.();
  try {
    page.cleanup?.();
  } catch (e) {
    console.error(e);
  }
  page.outlet.remove();
  page = null;
}

router.onRoute(async (route) => {
  const my = ++seq;
  closeLens();
  document.querySelector('.role-menu')?.remove();
  // ---- вход ----
  if (route.name === 'login') {
    if (login.getSession()) return router.go(route.query.get('next') || '/');
    dropPage();
    ui = null;
    loginCleanup?.();
    document.documentElement.setAttribute('data-bare', '1');
    const app = $('#app');
    app.replaceChildren();
    const outlet = h('section.view', { dataset: { view: 'login' } });
    app.append(outlet);
    const fn = login.render(outlet, route.params, route.query, {});
    loginCleanup = typeof fn === 'function' ? fn : null;
    return;
  }
  if (!login.getSession()) {
    return router.go('/login?next=' + encodeURIComponent(route.path || '/'));
  }
  loginCleanup?.();
  loginCleanup = null;
  document.documentElement.removeAttribute('data-bare');
  if (!ui) mountShell();
  const access = await hasAccess();
  if (my !== seq) return;
  const view = VIEWS[route.name];
  const title = (TITLES[route.name] || (() => 'iMag'))(route.params);
  const outlet = h('section.view.tab-in', { dataset: { view: route.name } });
  const ctl = new AbortController();
  const setTitle = (txt) => {
    const tt = txt === 'iMag Платформа' ? title : txt;
    document.title = `${tt} · iMag`;
    if (ui && page?.outlet === outlet) fill(ui.crumb, [icon(ROUTE_ICON[route.name] || 'route', 15), h('b', tt)]);
  };
  const ctx = buildCtx({ signal: ctl.signal, setTitle });
  let pr = null;
  await morph(() => {
    dropPage();
    page = { outlet, cleanup: null, ctl };
    page.stopTf = autoEnhance(outlet, () => 'pg:' + (route.path || route.name));
    ui.main.append(outlet);
    ui.main.dataset.route = route.name;
    const isHome = route.name === 'home' || route.name === 'search';
    ui.topbar.toggleAttribute('data-home', isHome);
    document.documentElement.toggleAttribute('data-home', isHome);
    setTitle(title);
    ui.rail.querySelectorAll('.rail-nav .rail-item').forEach((b, i) => (navCur(NAV[i], route) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    if (!access) outlet.append(h('div.card', { style: 'max-width:560px;margin:10vh auto 0' }, h('div.card-b', emptyState('Для этой страницы нет доступа. Обратитесь к администратору.', { icon: 'lock', title: 'Нет доступа' }))));
    else if (!view) outlet.append(emptyState('Такой страницы нет', { icon: 'search', action: h('a.btn.btn-sm', { href: '#/' }, 'На главную') }));
    else {
      if (!['home', 'search', 'team', 'login', 'ticket', 'tickets', 'wo', 'ship', 'roles', 'monitor'].includes(route.name) && route.params[0]) recent.add(route.params[0]);
      try {
        pr = Promise.resolve(view(outlet, route.params, route.query, ctx));
      } catch (e) {
        pr = Promise.reject(e);
      }
    }
  });
  window.scrollTo({ top: 0 });
  pr?.then(
    (fn) => {
      if (page?.outlet === outlet) page.cleanup = typeof fn === 'function' ? fn : null;
      else typeof fn === 'function' && fn();
    },
    (err) => {
      console.error(err);
      if (page?.outlet === outlet) fill(outlet, errorState({ code: 'fail', error: String(err?.message || err) }, () => router.refresh()));
    },
  );
});

// ---------- Пернетақта ----------
const inField = (el) => el && (el.matches?.('input, textarea, select, [contenteditable="true"]') || el.closest?.('[contenteditable="true"]'));
document.addEventListener('keydown', (e) => {
  if (!ui) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    cmdFocus({ hint: '' });
  } else if (e.key === '/' && !inField(e.target) && !e.ctrlKey && !e.altKey) {
    e.preventDefault();
    cmdFocus({ hint: '' });
  } else if (e.key === 'Escape' && !e.defaultPrevented && !inField(e.target) && router.current()?.name !== 'home') {
    router.back();
  }
});

let lastRole = (prefs.get().role || '') + '|' + (prefs.get().contour || '');
function rebuildRail() {
  if (!ui) return;
  const nr = buildRail(router.current() || { name: 'home' });
  ui.rail.replaceWith(nr);
  ui.rail = nr;
}
// ---------- Запуск ----------
async function boot() {
  await initI18n();
  await loadRoster();
  forceLang('ru');
  applyPrefs();
  applyLayout();
  initFx();
  addEventListener('imag-layout', rebuildRail);
  router.start();
  try {
    onAccess(() => rebuildRail());
  } catch (e) {
    /* demo.js */
  }
  prefs.onChange?.(() => {
    const rr = (prefs.get().role || '') + '|' + (prefs.get().contour || '');
    if (rr !== lastRole) {
      lastRole = rr;
      rebuildRail();
      if (ui && router.current()?.name !== 'team') router.refresh();
    }
  });
}
boot();
