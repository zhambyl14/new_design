// iMag Платформа: адамдар, тара және списание тізбегінің ортақ UI-і (ТЗ «ID ответственного» + «Мультистрановой контур»).
// personBadge - жалауша (тултип-карточка) + ID (басса көшіреді) + «⋯» мәзірі (Фото, СКУД, Пики, История). Контурдан тыс ID / ФИО - блюр.
// tareBadge - тара нөмірі (басса көшіреді) + «⋯» (Декларации, Товары в таре, Открыть). woChain - списание тізбегі.
import * as C from './core.js';
import { flag, h, hoverLens, icon as coreIcon, router, toast } from './core.js';
import * as D from './demo.js';

const SVGNS = 'http://www.w3.org/2000/svg';
/** icon(): core-дағы жоқ «more» белгісін өзіміз саламыз */
const icon = (name, size = 18) => {
  if (name !== 'more') return coreIcon(name, size);
  const s = document.createElementNS(SVGNS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size);
  s.setAttribute('height', size);
  s.setAttribute('fill', 'currentColor');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<circle cx="5.5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="18.5" cy="12" r="1.9"/>';
  return s;
};

// ---------- Ақша: сома + валюта + ел жалаушасы ----------
const nf = (n) => Math.round(Number(n) || 0).toLocaleString('ru-RU').replace(/ /g, ' ');
export const moneyText = (amount, cc) => `${nf(amount)} ${D.curOf(cc)}`;
/** money(5000, 'kz') -> «🇰🇿 5 000 KZT» (core.money болса - сол) */
export const money = (amount, cc, o = {}) =>
  typeof C.money === 'function' ? C.money(amount, cc, o) : h('span.money', { title: D.COUNTRIES[cc] || '' }, flag(cc), h('b', moneyText(amount, cc)));
const RUB_RATE = { kz: 0.19, by: 27.5, ru: 1, kg: 1.05, am: 0.24, uz: 0.0068 };
export const moneyWithRub = (amount, cc) => h('span.money-dual', money(amount, cc, { flag: false }), h('small', `≈ ${Math.round((Number(amount) || 0) * (RUB_RATE[String(cc || '').toLowerCase()] || 1)).toLocaleString('ru-RU')} ₽`));

// ---------- Жаңа қойындыда ашу ----------
const base = () => location.href.split('#')[0];
/** Толық сілтеме (бір бет, басқа hash) - target=_blank */
export const tabHref = (hash) => base() + hash;
export const tabLink = (hash, kids, props = {}) => h('a', { href: tabHref(hash), target: '_blank', rel: 'noopener', ...props }, kids);
const q = (o) => {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v != null && v !== '' && v !== 0) u.set(k, String(v));
  const s = u.toString();
  return s ? '?' + s : '';
};

// ---------- Қалқымалы терезе (мәзір, фото, СКУД) ----------
let pop = null;
export function closePop() {
  if (!pop) return;
  const p = pop;
  pop = null;
  p.el.classList.add('is-out');
  p.anchor?.classList.remove('is-open');
  setTimeout(() => p.el.remove(), 130);
  removeEventListener('pointerdown', p.onDown, true);
  removeEventListener('keydown', p.onKey, true);
  removeEventListener('scroll', p.onScroll, true);
  removeEventListener('resize', p.onResize);
}
/** popover(anchor, content, {side:'right'|'left'|'bottom', cls}) - бір мезетте біреу ашық */
export function popover(anchor, content, { side = 'right', cls = '' } = {}) {
  closePop();
  const el = h('div.ppop' + (cls ? '.' + cls : ''), { role: 'dialog' }, content);
  document.body.append(el);
  anchor.classList.add('is-open');
  const place = () => {
    const a = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    const hh = el.offsetHeight;
    let x = side === 'left' ? a.left - w - 10 : side === 'bottom' ? a.left : a.right + 10;
    let y = side === 'bottom' ? a.bottom + 8 : a.top - 8;
    if (side !== 'bottom') {
      if (x + w > innerWidth - 8 && a.left - w - 10 > 8) x = a.left - w - 10;
      else if (x < 8 && a.right + 10 + w < innerWidth - 8) x = a.right + 10;
    } else if (y + hh > innerHeight - 8 && a.top - hh - 8 > 8) y = a.top - hh - 8;
    el.style.translate = `${Math.round(Math.min(Math.max(8, x), Math.max(8, innerWidth - w - 8)))}px ${Math.round(Math.min(Math.max(8, y), Math.max(8, innerHeight - hh - 8)))}px`;
  };
  place();
  const onDown = (e) => !el.contains(e.target) && !anchor.contains(e.target) && closePop();
  const onKey = (e) => e.key === 'Escape' && closePop();
  const onScroll = (e) => !el.contains(e.target) && closePop();
  const onResize = () => closePop();
  addEventListener('pointerdown', onDown, true);
  addEventListener('keydown', onKey, true);
  addEventListener('scroll', onScroll, { capture: true, passive: true });
  addEventListener('resize', onResize);
  pop = { el, anchor, onDown, onKey, onScroll, onResize, place };
  return { el, close: closePop, place };
}

// ---------- Аватар / фото ----------
/** Аватар (инициалдар, түсі ID бойынша) */
export function avatar(p, size = 32) {
  if (p?.cc && !D.canSeePerson(p.cc)) return h('span.dava.blurred', { style: { '--s': size + 'px', '--h': 215 } }, '?');
  const name = p?.name || '';
  const ini = name.split(' ').slice(0, 2).map((x) => x[0] || '').join('') || '?';
  const hue = p?.hue ?? (Math.abs([...String(p?.id || name)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) % 360);
  return h('span.dava', { style: { '--s': size + 'px', '--h': hue }, title: name }, ini);
}
const SKIN = ['#f3d2b8', '#e8bb97', '#d9a37b', '#c68b61', '#a86f4a', '#f6dcc7'];
const HAIR = ['#2b2118', '#4a3322', '#6b4a2f', '#1b1b1f', '#8a6a3f', '#b9873f', '#5a5a60'];
/** Фото-тәрізді SVG портрет (демо; нақты фото WMS-тен келеді) */
export function portrait(p, size = 180) {
  const id = String(p?.id ?? p?.name ?? '0');
  const r = D.rng([...id].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 11));
  const pick = (a) => a[Math.floor(r() * a.length)];
  const fem = /[ая]\s/.test((p?.name || '') + ' ') && /(а|я)$/.test((p?.name || '').split(' ')[0] || '');
  const skin = pick(SKIN);
  const hair = pick(HAIR);
  const hue = p?.hue ?? Math.floor(r() * 360);
  const shirt = `hsl(${(hue + 30) % 360} 45% ${38 + Math.floor(r() * 14)}%)`;
  const style = Math.floor(r() * 3);
  const hairBack = fem ? `<path d="M22 56c-3 30 4 52 10 58h56c6-6 13-28 10-58-2-24-20-34-38-34S24 32 22 56z" fill="${hair}"/>` : '';
  const hairTop = fem
    ? `<path d="M30 52c0-20 12-30 30-30s30 10 30 30c-10-4-20-14-26-20-6 8-18 18-34 20z" fill="${hair}"/>`
    : style === 0
      ? `<path d="M31 50c-2-20 10-30 29-30s31 10 29 30c-4-8-12-12-29-12S35 42 31 50z" fill="${hair}"/>`
      : style === 1
        ? `<path d="M30 52c-3-24 11-34 30-34s33 10 30 34c-3-12-14-18-30-18S33 40 30 52z" fill="${hair}"/><path d="M52 24c8-6 22-4 28 4-8-2-16-2-28-4z" fill="${hair}"/>`
        : `<path d="M32 46c2-18 12-26 28-26s26 8 28 26c-6-6-14-8-28-8s-22 2-28 8z" fill="${hair}"/>`;
  const beard = !fem && r() < 0.35 ? `<path d="M40 78c2 14 10 20 20 20s18-6 20-20c-6 6-12 8-20 8s-14-2-20-8z" fill="${hair}" opacity=".85"/>` : '';
  const gid = 'pg' + Math.abs(hue * 7 + id.length * 13 + (id.charCodeAt(0) || 0));
  const el = h('span.pportrait', { style: { width: size + 'px', height: size * 1.15 + 'px' } });
  el.innerHTML = `<svg viewBox="0 0 120 138" width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="${gid}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 55% 78%)"/><stop offset="1" stop-color="hsl(${(hue + 50) % 360} 55% 58%)"/></linearGradient></defs><rect width="120" height="138" fill="url(#${gid})"/><circle cx="96" cy="26" r="26" fill="#fff" opacity=".12"/>${hairBack}<path d="M10 138c2-26 22-38 50-38s48 12 50 38z" fill="${shirt}"/><path d="M47 98h26v14c-6 6-20 6-26 0z" fill="${skin}"/><path d="M47 104c4 4 22 4 26 0v6c-6 5-20 5-26 0z" fill="#000" opacity=".1"/><ellipse cx="60" cy="68" rx="25" ry="31" fill="${skin}"/><ellipse cx="34.5" cy="70" rx="4" ry="7" fill="${skin}"/><ellipse cx="85.5" cy="70" rx="4" ry="7" fill="${skin}"/>${beard}${hairTop}<ellipse cx="50" cy="68" rx="2.6" ry="3.1" fill="#2a2320"/><ellipse cx="70" cy="68" rx="2.6" ry="3.1" fill="#2a2320"/><path d="M45 61.5c3-2 7-2 9 0M66 61.5c3-2 7-2 9 0" stroke="${hair}" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M52 83c5 4.5 11 4.5 16 0" stroke="#7a3b32" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M60 70v8" stroke="#000" stroke-opacity=".15" stroke-width="2" stroke-linecap="round"/></svg>`;
  return el;
}

/** Тултип карточкасы (ТЗ 3.3) */
export function empCard(id, hint = {}) {
  const e = D.empInfo(id, hint);
  const cc = hint.cc || e.cc;
  const see = D.canSeePerson(cc);
  const shown = see ? String(id ?? '') : D.decoyId(id);
  return h(
    'div.pcard' + (e.fired ? '.fired' : ''),
    h(
      'div.pcard-h',
      see ? avatar(e, 52) : h('span.dava.blurred', { style: { '--s': '52px', '--h': 210 } }, '?'),
      h('div', h('b', flag(cc), ' ', see ? e.name : h('span.pb-bl', D.decoyName(id))), h('small', see ? `ID ${shown}` : h('span.pb-bl', `ID ${shown}`))),
    ),
    h(
      'dl.pcard-kv',
      h('dt', 'Должность'),
      h('dd', e.position),
      h('dt', 'Департамент'),
      h('dd', e.department),
      h('dt', 'Страна'),
      h('dd', D.COUNTRIES[cc] || '-'),
      h('dt', 'Договор'),
      h('dd', h('span.pc-st' + (e.fired ? '.bad' : '.ok'), e.contract)),
    ),
    see ? null : h('p.pcard-note', icon('lock', 12), ' Полный ID доступен только руководителю'),
  );
}

// ---------- СКУД (вход / выход за сутки) ----------
const p2 = (n) => String(n).padStart(2, '0');
const hm = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
const dmy = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()}`;
};
const dur = (ms) => `${Math.floor(ms / 3600e3)} ч ${p2(Math.round((ms % 3600e3) / 60e3))} мин`;
/** СКУД-карточка (поповерге): сол күннің Вход / Выход, ЛО, ел белдеуі, жалпы уақыт */
export function skudPop(id, { at, cc, office } = {}) {
  let day = at || Date.now();
  const e = D.empInfo(id, { cc });
  const ccx = cc || e.cc;
  const body = h('div.sk-body');
  const dateEl = h('b.sk-date');
  const root = h(
    'div.pp-skud',
    h('header.pp-h', h('span.pp-ic.t-arrive', icon('door2', 16)), h('div', h('b', 'СКУД · вход / выход'), h('small', `${D.COUNTRIES[ccx] || ''} · ${D.skudZone(ccx)}`))),
    h(
      'div.sk-nav',
      h('button.btn.btn-sm.btn-ghost', { type: 'button', 'aria-label': 'Предыдущий день', on: { click: () => ((day -= 864e5), paint()) } }, '‹'),
      dateEl,
      h('button.btn.btn-sm.btn-ghost', { type: 'button', 'aria-label': 'Следующий день', on: { click: () => ((day += 864e5), paint()) } }, '›'),
    ),
    body,
  );
  function paint() {
    const s = D.skud(id, day);
    const ev = s.events;
    let inside = 0;
    let out = 0;
    for (let i = 0; i < ev.length - 1; i++) (ev[i].dir === 'in' ? (inside += ev[i + 1].at - ev[i].at) : (out += ev[i + 1].at - ev[i].at));
    const span = s.to - s.from;
    const pos = (ms) => ((ms - s.from) / span) * 100;
    dateEl.textContent = dmy(day);
    body.replaceChildren(
      h(
        'div.sk-sum',
        h('div', h('small', 'Первый вход'), h('b', hm(ev[0].at))),
        h('div', h('small', 'Последний выход'), h('b', hm(ev[ev.length - 1].at))),
        h('div.t-arrive', h('small', 'На территории'), h('b', dur(inside))),
        h('div', h('small', 'Перерывы'), h('b', dur(out))),
      ),
      h('div.sk-track', ev.slice(0, -1).map((x, i) => h('i.sg-' + x.dir, { style: { left: pos(x.at) + '%', width: Math.max(0.5, pos(ev[i + 1].at) - pos(x.at)) + '%' } }))),
      h(
        'ol.sk-ev',
        ev.map((x) =>
          h(
            'li.ev-' + x.dir,
            h('span.ev-ic', icon(x.dir === 'in' ? 'arrow' : 'back', 13)),
            h('b', hm(x.at)),
            h('span.ev-d', x.dir === 'in' ? 'Вход' : 'Выход'),
            h('span.ev-g', x.gate),
          ),
        ),
      ),
      h('div.sk-foot', icon('warehouse', 13), h('span', office || e.office?.name || 'ЛО'), s.night ? h('span.sk-night', 'ночная смена') : null),
    );
    pop?.place?.();
  }
  paint();
  return root;
}

// ---------- personBadge ----------
const skudAt = (at) => (at ? Number(at) : Date.now());
const menuItem = (ic, label, props = {}, sub) => {
  const tag = props.href ? 'a' : 'button';
  return h(tag + '.pm-i', { ...(props.href ? {} : { type: 'button' }), ...props }, h('span.pm-ic', icon(ic, 15)), h('span.pm-t', label, sub ? h('small', sub) : null), props.target ? h('span.pm-x', icon('external', 12)) : null);
};

/**
 * personBadge(id, {name, cc, at, mx, shk, fio, link, sub, size, photo})
 * Флаг (тултип) + ID (басса көшіреді) + «⋯» мәзірі. Басқа ел (рөлде emp_ids жоқ) - ID мен ФИО блюр.
 * `fio:true` - empInfo-дан ФИО көрсетеді; `name` - дайын ФИО; `link:false` - «⋯» мәзірінсіз.
 */
export function personBadge(id, o = {}) {
  const e = D.empInfo(id, o);
  const cc = o.cc || e.cc;
  const see = D.canSeePerson(cc);
  const fl = h('span.pb-flag', flag(cc) || icon('globe', 14));
  hoverLens(fl, () => empCard(id, { ...o, cc }));
  const nm = o.name || (o.fio ? e.name : '');
  const sid = String(id ?? '');
  const av = o.photo ? (see ? avatar({ ...e, name: nm || e.name }, o.size || 28) : h('span.dava.blurred', { style: { '--s': (o.size || 28) + 'px', '--h': 215 } }, '?')) : null;
  if (!see) {
    const tip = 'Полный ID доступен только руководителю';
    const hid = h(
      'span.pb-bl-w',
      { title: tip, 'aria-label': tip, on: { copy: (ev) => ev.preventDefault(), contextmenu: (ev) => ev.preventDefault(), dragstart: (ev) => ev.preventDefault() } },
      h('span.pb-t', nm ? h('b.pb-bl', D.decoyName(sid)) : null, h('span.pb-id.pb-bl', D.decoyId(sid))),
      icon('lock', 11),
    );
    return h('span.pbadge.is-masked', { on: { click: (ev) => ev.stopPropagation() } }, av, fl, hid);
  }
  const idBtn = h('button.pb-id', { type: 'button', 'data-copy': sid, title: 'Скопировать ID' }, sid);
  const label = h('span.pb-t', nm ? h('b', nm) : null, idBtn);
  const kids = [av, fl, label];
  if (o.link !== false && sid) {
    const more = h('button.pb-more', { type: 'button', 'aria-label': 'Действия с сотрудником', 'aria-haspopup': 'menu', title: 'Фото, СКУД, пики, история' }, icon('more', 15));
    more.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (more.classList.contains('is-open')) return closePop();
      openPersonMenu(more, id, { ...o, cc }, e);
    });
    kids.push(more);
  }
  return h('span.pbadge', { on: { click: (ev) => ev.stopPropagation() } }, kids);
}

function openPersonMenu(anchor, id, o, e) {
  const fired = e.fired && !D.can('emp_fired');
  const guardFired = (fn) => (ev) => {
    if (fired) {
      ev?.preventDefault?.();
      closePop();
      infoModal('Сотрудник уволен', 'Сотрудник уволен. История недоступна.', 'alarm');
      return false;
    }
    return fn?.(ev);
  };
  const tabItem = (ic, label, hash, sub) => {
    const it = menuItem(ic, label, { href: tabHref(hash), target: '_blank', rel: 'noopener' }, sub);
    it.addEventListener('click', (ev) => (guardFired()(ev) === false ? null : closePop()));
    return it;
  };
  const menu = h(
    'div.pmenu',
    h('div.pm-head', avatar(e, 34), h('div', h('b', flag(o.cc), ' ', o.name || e.name), h('small', `ID ${id}${fired ? ' · уволен' : ''}`))),
    menuItem('image', 'Фото', { on: { click: () => popover(anchor, h('div.pp-photo', portrait(e, 196), h('div.pp-cap', h('b', o.name || e.name), h('small', `${e.position} · ID ${id}`))), { side: 'right', cls: 'photo' }) } }),
    menuItem('door2', 'СКУД', { on: { click: () => popover(anchor, skudPop(id, { at: skudAt(o.at), cc: o.cc }), { side: 'right', cls: 'skud' }) } }, `вход / выход · ${D.skudZone(o.cc)}`),
    tabItem('clock', 'Пики сотрудника', `#/emp/${encodeURIComponent(id)}${q({ at: o.at, mx: o.mx, shk: o.shk })}`, o.at ? 'вокруг этого времени' : ''),
    tabItem('history', 'История сотрудника', `#/emp/${encodeURIComponent(id)}${q({ tab: 'hist', at: o.at })}`),
    menuItem('copy', 'Скопировать ID', { 'data-copy': String(id), on: { click: () => setTimeout(closePop, 60) } }),
  );
  popover(anchor, menu, { side: 'right', cls: 'menu' });
}

// ---------- tareBadge ----------
/** tareBadge(tare, {type, at, shk, link}) - номер (басса көшіреді) + «⋯»: Декларации / Товары в таре / Открыть */
export function tareBadge(tare, o = {}) {
  const s = String(tare ?? '');
  const num = h('button.tb-n', { type: 'button', 'data-copy': s, title: 'Скопировать номер тары' }, s);
  const kids = [h('span.tb-ic', icon('tare', 13)), num, o.type ? h('span.tb-type', o.type) : null];
  if (o.link !== false && s) {
    const more = h('button.pb-more', { type: 'button', 'aria-label': 'Действия с тарой', 'aria-haspopup': 'menu', title: 'Декларации, товары в таре' }, icon('more', 15));
    more.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (more.classList.contains('is-open')) return closePop();
      const it = (ic, label, hash, sub) => {
        const a = menuItem(ic, label, { href: tabHref(hash), target: '_blank', rel: 'noopener' }, sub);
        a.addEventListener('click', () => setTimeout(closePop, 60));
        return a;
      };
      popover(
        more,
        h(
          'div.pmenu',
          h('div.pm-head', h('span.pm-tare', icon('tare', 18)), h('div', h('b.mono', s), h('small', o.type ? 'Тара · ' + o.type : 'Тара'))),
          it('table', 'Декларации', `#/box/${encodeURIComponent(s)}${q({ tab: 'decl', at: o.at, type: o.type, shk: o.shk })}`, 'история деклараций'),
          it('package', 'Товары в таре / пики', `#/box/${encodeURIComponent(s)}${q({ tab: 'who', at: o.at, type: o.type, shk: o.shk })}`, 'кто что положил'),
          it('box', 'Открыть тару', `#/box/${encodeURIComponent(s)}${q({ at: o.at, type: o.type, shk: o.shk })}`),
          menuItem('copy', 'Скопировать номер', { 'data-copy': s, on: { click: () => setTimeout(closePop, 60) } }),
        ),
        { side: 'right', cls: 'menu' },
      );
    });
    kids.push(more);
  }
  return h('span.tbadge', { on: { click: (ev) => ev.stopPropagation() } }, kids);
}

// ---------- woChain: Списан на 123 -> Пересписан на 124 -> Аннулирован ----------
export const WO_KIND = {
  wo: { label: 'Списан на', cls: 'k-wo', ic: 'alert' },
  rewo: { label: 'Пересписан на', cls: 'k-rewo', ic: 'refresh' },
  annul: { label: 'Аннулирован', cls: 'k-annul', ic: 'check' },
  income: { label: 'Оприходован', cls: 'k-income', ic: 'package' },
};
const dt = (ms) => `${dmy(ms)} ${hm(ms)}`;
/** woChain(events, {cc, compact}) - events: [{kind, to:{id|code,name}, amount, cc, at, by}] */
export function woChain(events, o = {}) {
  const list = (events || []).filter(Boolean);
  if (!list.length) return h('span.muted', 'Списаний нет');
  const steps = list.map((x, i) => {
    const k = WO_KIND[x.kind] || WO_KIND.wo;
    const cc = x.cc || o.cc;
    const to = x.to
      ? x.to.id
        ? personBadge(x.to.id, { cc: x.to.cc || cc, at: x.at })
        : h('span.wc-code', h('b.code', x.to.code), x.to.name ? h('small', x.to.name) : null)
      : null;
    return h(
      'li.wc-step.' + k.cls,
      { style: { '--i': i } },
      h('div.wc-top', h('span.wc-ic', icon(k.ic, 13)), h('span.wc-l', k.label)),
      to ? h('div.wc-to', to) : null,
      x.amount != null ? h('div.wc-sum', moneyWithRub(x.amount, cc)) : null,
      h('div.wc-meta', h('time', dt(x.at)), x.by ? h('span', ' · ' + x.by) : null),
    );
  });
  const ol = h('ol.wochain' + (o.compact ? '.compact' : ''));
  steps.forEach((s, i) => (i && ol.append(h('li.wc-arrow', { 'aria-hidden': 'true' }, icon('arrow', 16))), ol.append(s)));
  return ol;
}

/** Жалпы модал: бір «Понятно» батырмасымен */
export function infoModal(title, text, tone = 'alarm') {
  const back = h('div.tkd-back');
  const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
  back.append(h('div.tkd.pmodal.t-' + tone, { role: 'alertdialog' }, h('div.pm-ic', icon(tone === 'alarm' ? 'lock' : 'info', 22)), h('h3', title), h('p', text), h('div.tkd-f', h('button.btn.btn-primary', { type: 'button', on: { click: close } }, 'Понятно'))));
  back.addEventListener('pointerdown', (ev) => ev.target === back && close());
  document.body.append(back);
  setTimeout(() => back.querySelector('button')?.focus(), 30);
  return close;
}
/** ТЗ 6.8: рұқсатсыз бөлім / әрекет */
export const denyModal = () => infoModal('Данная информация недоступна', 'У вашей роли нет доступа к этому разделу или действию. Обратитесь к старшему или куратору.');
/** ТЗ 9.3: басқа елдің сотрудникі / перевозчигі */
export const countryBlock = (who, kind = 'emp') =>
  infoModal(
    'Операция недоступна',
    kind === 'carrier'
      ? `Перевозчик ${who} не принадлежит вашему контуру. Операция невозможна.`
      : `Сотрудник ${who} не является контрагентом вашей страны. Вы не можете выполнить списание на данного сотрудника.`,
  );
/** guard(k, fn): рұқсат болса - fn, әйтпесе denyModal */
export const guard = (k, fn) => (...a) => (D.can(k) ? fn(...a) : denyModal());

/** Рөл белгісі */
export function roleChip(role) {
  const r = D.ROLES[role] || D.ROLES.lin;
  return h('span.role-pill.sm', { style: { '--c': r.color } }, icon('shield', 12), r.short);
}
export { D };
export const go = (p) => router.go(p);
export const note = (msg) => toast(msg, 'ok');

/** Атау: контурдан тыс болса блюр (ФИО жарияланбайды) */
export function nameOf(p) {
  return p?.cc && !D.canSeePerson(p.cc) ? h('span.pb-bl', { title: 'Полный ID доступен только руководителю' }, D.decoyName(p.id)) : p?.name || '';
}
