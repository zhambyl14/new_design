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
    const grantedBy = p.grantedBy || 'Ахметов Пётр Олегович · ID 1000001';
    const grantedAt = p.grantedAt || '15.12.2026 09:42';
    const auditBy = h('span.rl-audit', h('b', grantedBy.split(' · ')[0]), h('small', grantedBy.split(' · ')[1] || ''));
    const auditAt = h('span.rl-audit', h('b', grantedAt.split(' ')[0]), h('small', grantedAt.split(' ').slice(1).join(' ')));
    return h(
      'tr',
      { style: { '--i': Math.min(i, 14) } },
      h('td', h('span.rl-who', avatar(p, 32), h('span', h('b', nameOf(p)), h('small', p.office?.short || '')))),
      h('td.num', shownId(p) === '—' ? h('span.muted', '—') : personBadge(shownId(p), { cc: p.cc, link: false })),
      h('td', roleChip(p.role)),
      h('td', h('span.rl-c', flag(p.cc), ' ', D.COUNTRIES[p.cc] || p.cc)),
      h('td', boss ? h('a.rl-boss', { href: '#/emp/' + encodeURIComponent(boss.id) }, boss.name) : h('span.muted', '—')),
      h('td', auditBy),
      h('td', auditAt),
      h('td.rl-act', h('button.btn.btn-sm', { type: 'button', on: { click: () => (isAdmin() ? accountModal({ mode: 'edit', person: p }, repaint) : denyModal()) } }, icon('user', 13), 'Редактировать')),
    );
  });
  return h(
    'table.rl-tbl',
    h('thead', h('tr', ['Сотрудник', 'ID', 'Роль', 'Страна принадлежности', 'Руководитель', 'Доступ выдал', 'Дата изменения', ''].map((x) => h('th', x)))),
    h('tbody', rows.length ? rows : h('tr', h('td', { colSpan: 8 }, h('p.muted.rl-empty', 'Никого не найдено')))),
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
        h('button.btn', { type: 'button', on: { click: () => (isAdmin() ? bulkImportModal(repaint) : denyModal()) } }, icon('upload', 14), 'Импорт Excel / CSV'),
      ),
    ),
    h('div.card-b.rl-scroll', accountsTable(T, S, repaint)),
  );
}

async function readImportFile(file) {
  if (!file.name.toLowerCase().endsWith('.xlsx')) {
    const text = (await file.text()).replace(/^\uFEFF/, '');
    const lines = text.split(/\r?\n/).filter((x) => x.trim());
    const sep = lines[0]?.includes('\t') ? '\t' : lines[0]?.includes(';') ? ';' : ',';
    return lines.map((line) => {
      const out = []; let value = ''; let quoted = false;
      for (let i = 0; i < line.length; i++) { const c = line[i]; if (c === '"' && line[i + 1] === '"' && quoted) { value += '"'; i++; } else if (c === '"') quoted = !quoted; else if (c === sep && !quoted) { out.push(value.trim()); value = ''; } else value += c; }
      out.push(value.trim()); return out;
    });
  }
  const buf = await file.arrayBuffer();
  const dv = new DataView(buf); const bytes = new Uint8Array(buf);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65558); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('Не удалось прочитать структуру XLSX');
  const count = dv.getUint16(eocd + 10, true); let ptr = dv.getUint32(eocd + 16, true); const files = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(ptr, true) !== 0x02014b50) break;
    const method = dv.getUint16(ptr + 10, true), size = dv.getUint32(ptr + 24, true), nl = dv.getUint16(ptr + 28, true), el = dv.getUint16(ptr + 30, true), cl = dv.getUint16(ptr + 32, true), off = dv.getUint32(ptr + 42, true);
    const name = new TextDecoder().decode(bytes.slice(ptr + 46, ptr + 46 + nl));
    if (/^(xl\/sharedStrings\.xml|xl\/worksheets\/sheet\d+\.xml)$/.test(name)) {
      const lo = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true); let data = bytes.slice(lo, lo + size);
      if (method === 8) data = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
      files[name] = new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml');
    }
    ptr += 46 + nl + el + cl;
  }
  const strings = [...(files['xl/sharedStrings.xml']?.getElementsByTagName('si') || [])].map((si) => [...si.getElementsByTagName('t')].map((t) => t.textContent || '').join(''));
  const sheet = Object.entries(files).find(([k]) => k.startsWith('xl/worksheets/sheet'))?.[1];
  if (!sheet) throw new Error('В книге не найден лист с данными');
  const colNo = (ref) => [...ref.match(/^[A-Z]+/i)[0].toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return [...sheet.getElementsByTagName('row')].map((row) => {
    const out = [];
    for (const cell of row.children) if (cell.tagName === 'c') { const v = cell.getElementsByTagName('v')[0]?.textContent || ''; out[colNo(cell.getAttribute('r') || 'A1')] = cell.getAttribute('t') === 's' ? (strings[Number(v)] || '') : cell.getAttribute('t') === 'inlineStr' ? cell.getElementsByTagName('t')[0]?.textContent || '' : v; }
    return out.map((x) => String(x || '').trim());
  });
}

function bulkImportModal(done) {
  const back = h('div.tkd-back');
  const box = h('div.tkd.rl-modal.rl-import', { role: 'dialog', 'aria-modal': 'true' });
  const rows = [];
  let error = '';
  const close = () => back.remove();
  const repaint = () => {
    const ids = new Set();
    rows.forEach((r) => { r.duplicate = ids.has(r.id) || !!D.team().all.find((p) => String(p.id) === String(r.id)); ids.add(r.id); r.valid = /^\d{4,12}$/.test(r.id) && !!r.name.trim() && !!D.COUNTRIES[r.cc] && !!D.ROLES[r.role] && !r.duplicate; });
    const preview = rows.length ? h('div.rl-import-list', rows.map((r, i) => h('div.rl-import-row' + (!r.valid ? '.invalid' : ''),
      h('input.input', { value: r.id, 'aria-label': 'ID', on: { change: (e) => { r.id = e.target.value.trim(); repaint(); } } }),
      h('input.input', { value: r.name, 'aria-label': 'ФИО', on: { change: (e) => { r.name = e.target.value; repaint(); } } }),
      h('select.select', { value: r.role, 'aria-label': 'Роль', on: { change: (e) => { r.role = e.target.value; repaint(); } } }, D.ROLE_ORDER.map((k) => h('option', { value: k, selected: k === r.role }, D.ROLES[k].short))),
      h('select.select', { value: r.cc, 'aria-label': 'Страна', on: { change: (e) => { r.cc = e.target.value; repaint(); } } }, Object.entries(D.COUNTRIES).map(([k, n]) => h('option', { value: k, selected: k === r.cc }, n))),
      h('span.rl-import-state' + (r.valid ? '.ok' : '.bad'), r.duplicate ? 'ID уже есть / повторяется' : r.valid ? 'Готово' : 'Проверьте поля'),
      h('button.btn.btn-sm.btn-ghost', { type: 'button', title: 'Удалить строку', on: { click: () => (rows.splice(i, 1), repaint()) } }, icon('x', 14))))) : h('p.muted', 'Выбери CSV/TSV файл. Учётки появятся только после подтверждения импорта.');
    fill(box, h('h3', icon('upload', 18), 'Предпросмотр импорта'), h('p.muted.rl-sub', 'Поддерживаются XLSX и CSV. Колонки: ID, ФИО, роль, страна. Строкаларды тексеріп, түзетіп не өшіріп болған соң ғана «Создать» басыңыз.'), h('input.input', { type: 'file', accept: '.xlsx,.csv,.tsv,.txt', on: { change: async (e) => {
      const file = e.target.files?.[0]; if (!file) return;
      let matrix; try { matrix = await readImportFile(file); } catch (err) { error = err.message || 'Не удалось прочитать файл'; repaint(); return; }
      const first = (matrix[0] || []).map((x) => String(x || '').toLowerCase());
      const header = first.some((x) => /id|фио|name|role|роль|страна|country/.test(x));
      const index = (rx, fallback) => { const i = first.findIndex((x) => rx.test(x)); return i >= 0 ? i : fallback; };
      rows.splice(0);
      matrix.slice(header ? 1 : 0).forEach((c) => { const id = String(c[index(/^id$|employee.?id/,0)] || '').trim(); const name = String(c[index(/фио|name|full.?name/,1)] || '').trim(); const rawRole = String(c[index(/role|роль/,2)] || 'lin').toLowerCase().trim(); const roleMap = { specialist:'lin', линейный:'lin', 'специалист ревизии':'lin', старший:'senior', 'старший специалист':'senior', 'старший специалист ревизии':'senior', куратор:'curator', заместитель:'deputy', 'заместитель руководителя':'deputy', руководитель:'head', 'руководитель ревизии':'head' }; const role = D.ROLES[rawRole] ? rawRole : roleMap[rawRole] || rawRole; const rawCc = String(c[index(/страна|country|контур/,3)] || D.contour()).toLowerCase().trim(); const ccMap = { беларусь:'by', казахстан:'kz', россия:'ru', кыргызстан:'kg', армения:'am', узбекистан:'uz', таджикистан:'tj', грузия:'ge' }; const cc = ccMap[rawCc] || rawCc; if (id || name) rows.push({ id, name, role, cc }); });
      error = '';
      repaint();
    } } }), error ? h('p.rl-hint.warn', error) : null, preview, h('div.tkd-f.rl-foot', h('span.rl-sp'), h('button.btn', { type: 'button', on: { click: close } }, 'Закрыть'), h('button.btn.btn-primary', { type: 'button', disabled: !rows.length || rows.some((r) => !r.valid), on: { click: () => { rows.forEach((r) => D.saveAccount(r)); toast(`Импортировано учётных записей: ${rows.length}`, 'ok'); close(); done?.(); } } }, `Создать ${rows.length} учёток`)));
  };
  back.append(box); document.body.append(back); repaint();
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

function addRole() {
  const label = window.prompt('Название новой роли');
  if (!label?.trim()) return;
  const id = `custom_${Date.now().toString(36)}`;
  const inherits = window.prompt('Наследовать доступы роли: lin, senior, curator, deputy или head', 'lin') || 'lin';
  if (!D.ROLES[inherits]) return toast('Укажите существующую роль для наследования', '');
  const role = { id, label: label.trim(), short: label.trim(), color: 'var(--route)', lvl: D.ROLES[inherits].lvl, inherits };
  D.ROLES[id] = role;
  D.ROLE_ORDER.push(id);
  D.ACCESS.forEach((a) => { a[id] = D.roleValue(a.k, inherits); });
  localStorage.setItem('imag-hub-custom-roles', JSON.stringify([...JSON.parse(localStorage.getItem('imag-hub-custom-roles') || '[]'), role]));
  toast(`Роль «${role.label}» создана`, 'ok');
}

function addAccessType() {
  const service = window.prompt('Ключ сервиса, куда добавить доступ:\n' + D.SERVICES.map((s) => `${s.k} — ${s.label}`).join('\n'), 'emp');
  const sv = D.SERVICES.find((s) => s.k === service?.trim());
  if (!sv) return toast('Сервис с таким ключом не найден', '');
  const label = window.prompt('Название нового поддоступа');
  if (!label?.trim()) return;
  const k = `custom_${Date.now().toString(36)}`;
  const item = { k, label: label.trim(), opens: [label.trim()], roles: Object.fromEntries(D.ROLE_ORDER.map((r) => [r, 0])) };
  sv.subs.push(item);
  const flat = { g: sv.label, k, label: `${sv.label} — ${item.label}`, short: item.label, opens: item.opens, parent: sv.k, ...item.roles };
  D.ACCESS.push(flat);
  localStorage.setItem('imag-hub-custom-access', JSON.stringify([...JSON.parse(localStorage.getItem('imag-hub-custom-access') || '[]'), { service: sv.k, item }]));
  toast(`Доступ «${item.label}» добавлен`, 'ok');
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
        admin ? h('select.select.rl-bulk-role', { 'aria-label': 'Роль для массового изменения', on: { change: (e) => (S.bulkRole = e.target.value) } }, D.ROLE_ORDER.map((r) => h('option', { value: r, selected: (S.bulkRole || 'lin') === r }, D.ROLES[r].short))) : null,
        admin ? h('button.btn.btn-sm', { type: 'button', on: { click: () => { const r = S.bulkRole || 'lin'; if (window.confirm(`Выдать все доступы роли «${D.ROLES[r].label}»?`)) D.setAccessMany(r, 1); } } }, icon('check', 13), 'Выдать все') : null,
        admin ? h('button.btn.btn-sm', { type: 'button', on: { click: () => { const r = S.bulkRole || 'lin'; if (window.confirm(`Снять доступы роли «${D.ROLES[r].label}»?`)) D.setAccessMany(r, 0); } } }, icon('x', 13), 'Снять все') : null,
        admin ? h('button.btn.btn-sm', { type: 'button', on: { click: () => (addRole(), repaint()) } }, icon('plus', 13), 'Создать роль') : null,
        admin ? h('button.btn.btn-sm', { type: 'button', on: { click: () => (addAccessType(), repaint()) } }, icon('plus', 13), 'Новый доступ') : null,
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
  try {
    for (const entry of JSON.parse(localStorage.getItem('imag-hub-custom-access') || '[]')) {
      const sv = D.SERVICES.find((s) => s.k === entry.service);
      if (!sv || sv.subs.some((x) => x.k === entry.item.k)) continue;
      sv.subs.push(entry.item);
      D.ACCESS.push({ g: sv.label, k: entry.item.k, label: `${sv.label} — ${entry.item.label}`, short: entry.item.label, opens: entry.item.opens || [], parent: sv.k, ...entry.item.roles });
    }
    for (const role of JSON.parse(localStorage.getItem('imag-hub-custom-roles') || '[]')) if (!D.ROLES[role.id]) { D.ROLES[role.id] = role; D.ROLE_ORDER.push(role.id); D.ACCESS.forEach((a) => { a[role.id] = a[role.id] ?? D.roleValue(a.k, role.inherits) ?? 0; }); }
    for (const a of D.ACCESS) for (const role of D.ROLE_ORDER) a[role] ??= 0;
  } catch {}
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
