// «Управление ролями и группами доступа» (v0.22.8, Роман Левгеров 2026-12-14). Табы: «Учётная запись», «Группы доступа».
// Демо: изменения хранятся только на этом компьютере (localStorage), на сервер ничего не уходит.
import { fill, flag, h, icon, motionOn, segmented, toast } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import { avatar, denyModal, nameOf, personBadge, roleChip } from '../people.js';

const ROLE_DESC = {
  lin: 'Работает с тикетами и списаниями своей страны. Чужие ID скрыты маской.',
  senior: 'Всё, что специалист, плюс массовые списания, сумма списаний и управление операторами своей страны.',
  curator: 'Видит контрагентов всех стран и может списывать на них. Меняет виновного в любом контуре и управляет ролями.',
  deputy: 'Права куратора плюс переоткрытие тикетов и экспорт выработки.',
  head: 'Полный доступ ко всем сервисам, группам доступа и учётным записям.',
};
const VAL_TXT = ['нет', 'да', 'по регламенту'];

const isAdmin = () => D.can('admin');
const roleLabel = (k) => D.ROLES[k]?.label || '—';
const shownId = (p) => (p.realId === false || !p.id || String(p.id).startsWith('R') ? '—' : p.id);

// ================= Учётные записи =================
let animated = false;
function stats(T) {
  const anim = motionOn() && !animated;
  animated = true;
  const per = D.ROLE_ORDER.map((k) => [k, T.all.filter((x) => x.role === k).length]);
  const ccs = {};
  for (const p of T.all) ccs[p.cc] = (ccs[p.cc] || 0) + 1;
  const tiles = per.map(([k, n], i) => {
    const b = h('b', String(n));
    if (anim) countUp(b, n, { dur: 800 });
    return h('div.rl-stat', { style: { '--i': i, '--c': D.ROLES[k].color } }, h('span.rl-dot'), h('span', h('small', D.ROLES[k].label), b));
  });
  const cc = Object.entries(ccs)
    .sort((a, b) => b[1] - a[1])
    .map(([c, n]) => h('span.rl-cc', flag(c), ' ', D.COUNTRIES[c] || c, h('i', String(n))));
  return h('div.rl-statwrap', h('div.rl-stats', tiles), h('div.rl-ccs', h('span.muted', 'Страны:'), cc));
}

function accountsTable(T, S, repaint) {
  const byId = Object.fromEntries(T.all.map((p) => [p.id, p]));
  const q = S.q.trim().toLowerCase();
  const list = T.all
    .filter((p) => (S.role === 'all' || p.role === S.role) && (!q || p.name.toLowerCase().includes(q) || String(p.id).toLowerCase().includes(q)))
    .sort((a, b) => D.ROLES[b.role].lvl - D.ROLES[a.role].lvl || a.name.localeCompare(b.name, 'ru'));
  const rows = list.map((p, i) => {
    const boss = p.boss ? byId[p.boss] : null;
    return h(
      'tr',
      { style: { '--i': Math.min(i, 14) } },
      h('td', h('span.rl-who', avatar(p, 32), h('span', h('b', nameOf(p)), h('small', p.office?.short || '')))),
      h('td.num', shownId(p) === '—' ? h('span.muted', '—') : personBadge(shownId(p), { cc: p.cc, link: false })),
      h('td', roleChip(p.role)),
      h('td', h('span.rl-c', flag(p.cc), ' ', D.COUNTRIES[p.cc] || p.cc)),
      h('td', boss ? h('a.rl-boss', { href: '#/emp/' + encodeURIComponent(boss.id) }, boss.name) : h('span.muted', '—')),
      h('td.rl-act', h('button.btn.btn-sm', { type: 'button', on: { click: () => (isAdmin() ? accountModal({ mode: 'edit', person: p }, repaint) : denyModal()) } }, icon('user', 13), 'Редактировать')),
    );
  });
  return h(
    'table.rl-tbl',
    h('thead', h('tr', ['Сотрудник', 'ID', 'Роль', 'Страна принадлежности', 'Руководитель', ''].map((x) => h('th', x)))),
    h('tbody', rows.length ? rows : h('tr', h('td', { colSpan: 6 }, h('p.muted.rl-empty', 'Никого не найдено')))),
  );
}

function accountsTab(T, S, repaint) {
  const search = h('input.input.rl-q', { type: 'search', placeholder: 'Поиск по ФИО или ID', value: S.q });
  search.addEventListener('input', () => {
    S.q = search.value;
    const box = search.closest('.rl-card')?.querySelector('.rl-scroll');
    if (box) box.replaceChildren(accountsTable(D.team(), S, repaint));
  });
  const seg = segmented({ items: [{ id: 'all', label: 'Все' }, ...D.ROLE_ORDER.map((k) => ({ id: k, label: D.ROLES[k].short }))], value: S.role, onChange: (v) => ((S.role = v), repaint()) });
  return h(
    'section.card.spot.rl-card',
    h(
      'div.rl-bar',
      h('div.rl-bar-l', search, seg),
      h(
        'div.rl-bar-r',
        h('button.btn', { type: 'button', on: { click: () => (isAdmin() ? accountModal({ mode: 'edit' }, repaint) : denyModal()) } }, icon('user', 14), 'Редактировать учётную запись'),
        h('button.btn.btn-primary', { type: 'button', on: { click: () => (isAdmin() ? accountModal({ mode: 'create' }, repaint) : denyModal()) } }, icon('plus', 14), 'Создать учётную запись'),
      ),
    ),
    h('div.card-b.rl-scroll', accountsTable(T, S, repaint)),
  );
}

// ---------- модальное окно создания / редактирования ----------
function accountModal({ mode, person }, done) {
  const T = D.team();
  const st = { sel: person || null, role: person?.role || 'lin', cc: person?.cc || D.contour(), boss: person?.boss || '', confirmDel: false };
  const back = h('div.tkd-back');
  const onKey = (e) => e.key === 'Escape' && close();
  const close = () => (document.removeEventListener('keydown', onKey), back.classList.add('out'), setTimeout(() => back.remove(), 200));
  document.addEventListener('keydown', onKey);
  const box = h('div.tkd.rl-modal', { role: 'dialog', 'aria-modal': 'true' });
  back.append(box);
  back.addEventListener('pointerdown', (e) => e.target === back && close());
  document.body.append(back);

  const pickPerson = (p) => {
    const acc = p.account !== false;
    st.sel = p;
    st.role = acc && p.role ? p.role : 'lin';
    st.cc = p.cc || D.contour();
    st.boss = acc ? p.boss || '' : T.seniors.find((s) => s.cc === st.cc)?.id || T.curator?.id || '';
    st.confirmDel = false;
    paint();
  };

  const paint = () => {
    const sel = st.sel;
    const hasAcc = !!(sel && sel.account !== false && sel.role);
    const myLvl = D.ROLES[D.access()]?.lvl || 1;
    const above = !!(hasAcc && D.ROLES[sel.role].lvl > myLvl); // нельзя править запись роли выше своей
    const input = h('input.input.rl-id', { type: 'text', placeholder: 'Введите ID или ФИО сотрудника', autocomplete: 'off', value: box.dataset.q || '' });
    const drop = h('div.rl-drop');
    const refreshDrop = () => {
      const q = input.value;
      box.dataset.q = q;
      const res = D.findPeople(q);
      drop.replaceChildren();
      if (!q.trim()) return drop.classList.remove('on');
      drop.classList.add('on');
      if (!res.length) drop.append(h('div.rl-none', 'Не найдено. Для нового сотрудника введите ID целиком (5–9 цифр).'));
      for (const p of res) {
        drop.append(
          h(
            'button.rl-opt',
            { type: 'button', on: { click: () => pickPerson(p) } },
            avatar(p, 30),
            h('span.rl-opt-t', h('b', nameOf(p)), h('small', `ID ${D.canSeePerson(p.cc) ? p.id : D.decoyId(p.id)}${p.account === false ? ' · из справочника' : ''}`)),
            p.role ? roleChip(p.role) : h('span.rl-new', 'нет записи'),
          ),
        );
      }
    };
    input.addEventListener('input', refreshDrop);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const f = D.findPeople(input.value)[0];
        if (f) pickPerson(f);
      }
    });

    const body = [];
    body.push(h('label.field', h('span', 'ID сотрудника'), h('div.rl-search', icon('search', 15), input, drop)));

    if (sel) {
      body.push(h('div.rl-picked', avatar(sel, 40), h('span', h('b', flag(sel.cc), ' ', nameOf(sel)), h('small', `ID ${D.canSeePerson(sel.cc) ? sel.id : D.decoyId(sel.id)}${sel.position ? ' · ' + sel.position : ''}`)), hasAcc ? roleChip(sel.role) : h('span.rl-new', 'учётной записи нет')));
    }
    if (above) {
      body.push(h('p.rl-hint.warn', icon('lock', 14), ` Роль «${roleLabel(sel.role)}» выше вашей. Изменить эту учётную запись нельзя.`));
    } else if (mode === 'edit' && sel && !hasAcc) {
      body.push(h('p.rl-hint.warn', icon('info', 14), ' У этого сотрудника ещё нет учётной записи. Используйте кнопку «Создать учётную запись».'));
    } else if (mode === 'create' && hasAcc) {
      body.push(h('p.rl-hint.warn', icon('info', 14), ` Учётная запись уже есть (${roleLabel(sel.role)}). Сохранение изменит её.`));
    }
    if (sel && !above && (mode === 'create' || hasAcc)) {
      body.push(
        h('div.rl-l', 'Роль'),
        h(
          'div.rl-roles',
          D.ROLE_ORDER.map((k) =>
            h(
              'button.rl-role' + (st.role === k ? '.on' : ''),
              { type: 'button', disabled: D.ROLES[k].lvl > myLvl, title: D.ROLES[k].lvl > myLvl ? 'Нельзя назначить роль выше своей' : '', style: { '--c': D.ROLES[k].color }, on: { click: () => ((st.role = k), paint()) } },
              h('b', D.ROLES[k].label),
              h('small', ROLE_DESC[k]),
              k === 'curator' || k === 'deputy' || k === 'head' ? h('i.rl-all', 'все страны') : null,
            ),
          ),
        ),
      );
      const ccSel = h('select.select', { on: { change: (e) => (st.cc = e.target.value) } }, Object.entries(D.COUNTRIES).map(([k, n]) => h('option', { value: k, selected: k === st.cc }, n)));
      const bosses = T.all.filter((x) => D.ROLES[x.role].lvl >= 2 && x.id !== sel.id);
      const bossSel = h(
        'select.select',
        { on: { change: (e) => (st.boss = e.target.value) } },
        h('option', { value: '' }, '— без руководителя —'),
        bosses.map((x) => h('option', { value: x.id, selected: x.id === st.boss }, `${x.name} · ${D.ROLES[x.role].short}`)),
      );
      body.push(h('div.rl-two', h('label.field', h('span', 'Страна принадлежности'), ccSel), h('label.field', h('span', 'Руководитель'), bossSel)));
    }

    const canSave = sel && !above && (mode === 'create' || hasAcc) && D.ROLES[st.role].lvl <= myLvl;
    const foot = h(
      'div.tkd-f.rl-foot',
      mode === 'edit' && hasAcc && !above
        ? st.confirmDel
          ? h('span.rl-del', h('span', 'Удалить доступ?'), h('button.btn.btn-sm.btn-danger', { type: 'button', on: { click: () => (D.removeAccount(sel.id), toast('Доступ сотрудника удалён (демо)', 'ok'), close(), done?.()) } }, 'Да, удалить'), h('button.btn.btn-sm', { type: 'button', on: { click: () => ((st.confirmDel = false), paint()) } }, 'Нет'))
          : h('button.btn.btn-ghost.rl-delb', { type: 'button', on: { click: () => ((st.confirmDel = true), paint()) } }, icon('x', 14), 'Удалить доступ')
        : null,
      h('span.rl-sp'),
      h('button.btn', { type: 'button', on: { click: close } }, 'Отмена'),
      h(
        'button.btn.btn-primary',
        {
          type: 'button',
          disabled: !canSave,
          on: {
            click: () => {
              if (!canSave) return;
              D.saveAccount({ id: sel.id, name: sel.name, role: st.role, cc: st.cc, boss: st.boss });
              toast(`${sel.name}: ${roleLabel(st.role)} (демо, только на этом компьютере)`, 'ok');
              close();
              done?.();
            },
          },
        },
        icon('check', 14),
        mode === 'create' ? 'Создать' : 'Сохранить',
      ),
    );
    fill(
      box,
      h('h3', icon(mode === 'create' ? 'plus' : 'user', 18), mode === 'create' ? 'Создать учётную запись' : 'Редактировать учётную запись'),
      h('p.muted.rl-sub', mode === 'create' ? 'Найдите сотрудника по ID и выберите роль.' : 'Найдите сотрудника по ID: после этого откроется выбор роли.'),
      ...body,
      h('p.rl-demo', icon('info', 12), ' Демо: изменения сохраняются только на этом компьютере.'),
      foot,
    );
    if (!sel) setTimeout(() => input.focus(), 30);
    else if (box.dataset.q) refreshDrop(), drop.classList.remove('on');
  };
  paint();
}

// ================= Группы доступа =================
function rawValue(k, role) {
  const o = D.accessOverrides()[k];
  return o && role in o ? o[role] : D.ACCESS.find((x) => x.k === k)[role];
}
function cell(a, role, svcOpen, admin) {
  const eff = D.roleValue(a.k, role);
  const raw = rawValue(a.k, role);
  const base = a[role];
  const changed = raw !== base;
  const lockout = a.k === 'admin' && (role === 'head' || role === D.access());
  const locked = lockout || (!!a.only && base === 0 && (role === 'lin' || role === 'senior'));
  const parentOff = a.parent && !svcOpen[role];
  const three = D.ROLE_ORDER.some((r) => a[r] === 2);
  const next = () => (three ? ({ 1: 0, 0: 2, 2: 1 })[raw] : raw ? 0 : 1);
  const shown = parentOff ? 0 : eff;
  const ic = shown === 1 ? icon('check', 15) : shown === 2 ? icon('shield', 14) : icon('x', 14);
  const title = lockout ? 'Нельзя отключить управление ролями у Руководителя и у своей роли' : locked ? 'Этот доступ только для Куратора и Руководителя (и Заместителя)' : parentOff ? 'Сначала включите сервис' : admin ? `Нажмите, чтобы изменить: сейчас «${VAL_TXT[raw]}»` : 'Менять группы доступа могут Куратор, Заместитель и Руководитель';
  return h(
    'td.rl-cell' + (changed ? '.chg' : ''),
    h(
      'button.rl-tg.v' + shown + (parentOff ? '.dim' : '') + (locked ? '.lock' : ''),
      {
        type: 'button',
        title,
        'aria-label': VAL_TXT[shown],
        on: {
          click: () => {
            if (!admin) return denyModal();
            if (locked || parentOff) return toast(title, '');
            D.setAccess(a.k, role, next());
          },
        },
      },
      ic,
      shown === 2 ? h('em', 'регл.') : null,
    ),
  );
}

function groupsTab(S, repaint) {
  const admin = isAdmin();
  const changedN = Object.values(D.accessOverrides()).reduce((n, o) => n + Object.keys(o).length, 0);
  const tot = D.ACCESS.length;
  const counters = D.ROLE_ORDER.map((r) => D.ACCESS.filter((a) => D.roleValue(a.k, r) >= 1).length);
  const rows = [];
  let i = 0;
  for (const sv of D.SERVICES) {
    const svA = D.ACCESS.find((x) => x.k === sv.k);
    const open = !S.collapsed.has(sv.k);
    const svcOpen = Object.fromEntries(D.ROLE_ORDER.map((r) => [r, D.roleValue(sv.k, r) >= 1]));
    rows.push(
      h(
        'tr.rl-svc',
        { style: { '--i': Math.min(i++, 16) } },
        h(
          'td.rl-name',
          h(
            'button.rl-fold',
            { type: 'button', 'aria-expanded': String(open), disabled: !sv.subs.length, on: { click: () => (S.collapsed.has(sv.k) ? S.collapsed.delete(sv.k) : S.collapsed.add(sv.k), repaint()) } },
            h('span.rl-chev' + (open ? '.open' : ''), icon('chevron', 14)),
            h('span.rl-sic', icon(sv.icon || 'layers', 16)),
            h('b', sv.label),
            sv.subs.length ? h('i.rl-n', String(sv.subs.length)) : null,
          ),
          h('small.rl-opens', 'По умолчанию открывает: ' + sv.opens.join(' · ')),
        ),
        D.ROLE_ORDER.map((r) => cell(svA, r, svcOpen, admin)),
      ),
    );
    if (open) {
      for (const sb of sv.subs) {
        const a = D.ACCESS.find((x) => x.k === sb.k);
        rows.push(
          h(
            'tr.rl-sub',
            { style: { '--i': Math.min(i++, 16) } },
            h(
              'td.rl-name',
              h('div.rl-subt', h('span.rl-br'), h('span', `${sv.label} — ${sb.label}`), sb.only ? h('span.rl-only', icon('lock', 11), sb.only) : null),
              h('ul.rl-ul', sb.opens.map((x) => h('li', x))),
            ),
            D.ROLE_ORDER.map((r) => cell(a, r, svcOpen, admin)),
          ),
        );
      }
    }
  }
  return h(
    'section.card.spot.rl-card',
    h(
      'div.rl-bar',
      h('div.rl-bar-l', h('span.rl-legend', h('span.rl-tg.v1.sm', icon('check', 12)), ' да ', h('span.rl-tg.v0.sm', icon('x', 12)), ' нет ', h('span.rl-tg.v2.sm', icon('shield', 11)), ' по регламенту (с подтверждением старшего)'), changedN ? h('span.rl-chgn', `Изменено ячеек: ${changedN}`) : null),
      h(
        'div.rl-bar-r',
        h('button.btn.btn-sm', { type: 'button', on: { click: () => (S.collapsed.size ? S.collapsed.clear() : D.SERVICES.forEach((s) => s.subs.length && S.collapsed.add(s.k)), repaint()) } }, S.collapsed.size ? 'Развернуть всё' : 'Свернуть всё'),
        h('button.btn.btn-sm', { type: 'button', disabled: !changedN, on: { click: () => (admin ? (D.resetAccess(), toast('Группы доступа сброшены к стандарту', 'ok')) : denyModal()) } }, icon('refresh', 13), 'Сбросить к стандарту'),
      ),
    ),
    !admin ? h('p.rl-ro', icon('lock', 13), ' Просмотр. Менять группы доступа могут Куратор, Заместитель и Руководитель ревизии.') : null,
    h(
      'div.card-b.rl-scroll',
      h(
        'table.rl-tbl.rl-grp',
        { 'data-nofilter': '' },
        h(
          'thead',
          h(
            'tr',
            h('th', 'Сервис и поддоступ'),
            D.ROLE_ORDER.map((r, k) => h('th.rl-rh', { style: { '--c': D.ROLES[r].color } }, h('span', D.ROLES[r].label), h('small', `${counters[k]} из ${tot}`))),
          ),
        ),
        h('tbody', rows),
      ),
    ),
    h('p.rl-demo', icon('info', 12), ' Демо: изменения сохраняются только на этом компьютере. «Панель мониторинга» — отдельная вкладка и от ролей не зависит.'),
  );
}

// ================= Страница =================
export function render(outlet, params, query, ctx) {
  ctx?.title?.('Роли и доступы');
  const S = { tab: (query?.get ? query.get('tab') : query?.tab) === 'groups' ? 'grp' : 'acc', q: '', role: 'all', collapsed: new Set() };
  const root = h('div.roles');
  outlet.append(root);
  const paint = (after) => {
    const T = D.team();
    const y = window.scrollY;
    const seg = segmented({ items: [{ id: 'acc', label: 'Учётная запись', icon: 'user' }, { id: 'grp', label: 'Группы доступа', icon: 'lock' }], value: S.tab, onChange: (v) => ((S.tab = v), paint()) });
    seg.classList.add('rl-seg');
    fill(
      root,
      h(
        'section.tk-hero.rl-hero',
        h(
          'div.tk-hero-l',
          h('span.eyebrow', icon('shield', 14), 'Администрирование'),
          h('h1', 'Управление ролями ', h('span.grad', 'и группами доступа')),
          h('p', 'Пять ролей ревизии, учётные записи сотрудников и таблица доступов по сервисам. Доступ к контрагентам любой страны есть только у Куратора и Руководителя.'),
        ),
        h('div.tk-hero-r', h('span.rl-me', roleChip(D.access()), h('small', isAdmin() ? 'Можно изменять' : 'Только просмотр'))),
      ),
      stats(T),
      seg,
      S.tab === 'acc' ? accountsTab(T, S, paint) : groupsTab(S, paint),
    );
    window.scrollTo(0, y);
    after?.();
  };
  paint();
  const off = D.onAccess(() => paint());
  return () => off();
}
