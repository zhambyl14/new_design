// «Команда и роли» (демо): иерархия, матрица доступов (ТЗ 8.5), «Смотреть как», мультистрановой контур (ТЗ 9).
// Кіру беті «Вход по номеру» де осында (renderLogin) - тек визуал.
import { fill, flag, h, icon, motionOn, prefs, router, toast } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import { avatar, countryBlock } from '../people.js';

const curRole = () => D.access();

function spark(vals) {
  const max = Math.max(...vals, 1);
  const w = 84;
  const hgt = 26;
  const pts = vals.map((v, i) => `${(i / (vals.length - 1)) * w},${hgt - (v / max) * (hgt - 3) - 1.5}`).join(' ');
  const el = h('span.spark');
  el.innerHTML = `<svg viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  return el;
}

// ---- блоктар ----
function hero(onRole, onContour) {
  const r = curRole();
  const me = D.me();
  const cc = D.contour();
  const roleSeg = h(
    'div.seg.role-seg',
    D.ROLE_ORDER.map((k) => h('button', { type: 'button', 'aria-pressed': String(r === k), style: { '--c': D.ROLES[k].color }, on: { click: () => onRole(k) } }, D.ROLES[k].short)),
  );
  const ccSeg = h(
    'div.seg.cc-seg',
    Object.keys(D.COUNTRIES).map((k) => h('button', { type: 'button', title: D.COUNTRIES[k], 'aria-pressed': String(cc === k), on: { click: () => onContour(k) } }, flag(k))),
  );
  const effects = [];
  if (!D.can('emp_ids')) effects.push(`ID и ФИО исполнителей других стран размыты, видны только исполнители контура ${D.COUNTRIES[cc]}`);
  else effects.push('Видны все ID и ФИО независимо от страны');
  if (!D.can('filters')) effects.push('Скрыты фильтры по сотруднику, офису и таре');
  if (!D.can('writeoff')) effects.push('Кнопка «Списать» недоступна');
  if (!D.can('admin')) effects.push('Нет доступа к ролям и лимитам');
  return h(
    'section.tk-hero.tm-hero',
    h(
      'div.tk-hero-l',
      h('span.eyebrow', icon('shield', 14), 'Роли и доступы'),
      h('h1', 'Команда ', h('span.grad', 'ревизии')),
      h('p', 'Куратор управляет старшими и специалистами, старшие - своими специалистами. Доступ к разделам и видимость ID зависят от роли и контура страны.'),
      h('div.tm-me', h('span.tm-me-a', avatar(me, 40)), h('span', h('b', me.name), h('small', `${D.ROLES[me.role]?.label || 'Специалист ревизии'}${me.access && me.access !== me.role ? ' · доступ куратора' : ''}`)), h('span.tm-you', 'Это вы')),
    ),
    h(
      'div.tk-hero-r.tm-view',
      h('div.tm-vrow', h('span.muted', 'Смотреть как:'), roleSeg),
      h('div.tm-vrow', h('span.muted', 'Контур:'), ccSeg),
      h('ul.tm-eff', effects.map((e) => h('li', icon('info', 12), e))),
    ),
  );
}

function statTiles(T) {
  const total = T.all.reduce((a, b) => a + b.today, 0);
  const nums = [
    ['Специалистов в команде', T.all.length, 'users', ''],
    ['На смене сейчас', T.all.filter((x) => x.online).length, 'door', ''],
    ['Тикетов закрыто сегодня', total, 'check', ''],
    ['Средний SLA', Math.round(T.all.reduce((a, b) => a + b.sla, 0) / T.all.length), 'clock', '%'],
  ];
  return h(
    'div.tk-stats',
    nums.map(([l, v, ic, suf], i) => {
      const b = h('b', v + suf);
      if (motionOn()) countUp(b, v, { dur: 900, format: (n) => Math.round(n) + suf });
      return h('div.tk-stat.t-' + ['route', 'arrive', 'beacon', 'sold'][i], { style: { '--i': i } }, h('span.ic', icon(ic, 18)), h('span', h('small', l), b));
    }),
  );
}

function member(p, i) {
  const real = p.id && !String(p.id).startsWith('R');
  return h(
    'div.tm-card.r-' + p.role,
    { style: { '--i': i }, 'data-role': p.role },
    h('span.tm-ava', avatar(p, 44), h('i.on-dot' + (p.online ? '.on' : ''))),
    h(
      'span.tm-t',
      h('b', flag(p.cc), ' ', D.canSeePerson(p.cc) ? p.name : h('span.pb-bl', { title: 'Полный ID доступен только руководителю' }, D.decoyName(p.id)), p.id === D.me().id ? h('em.tm-it', 'Это вы') : null),
      h('small', `${D.ROLES[p.role].short} · ${p.office.short}`, real ? [' · ID ', D.canSeePerson(p.cc) ? String(p.id) : h('span.pb-bl', D.decoyId(p.id))] : null),
    ),
    h('span.tm-n', h('b', String(p.today)), h('small', 'сегодня')),
    spark(p.week),
    h('span.tm-sla' + (p.sla < 92 ? '.low' : ''), p.sla + '%', h('small', 'SLA')),
  );
}

function tree(T) {
  // руководитель / заместитель -> куратор -> старшие -> по странам их специалисты
  const branches = T.seniors.map((s, i) => {
    const kids = T.emps.filter((e) => e.boss === s.id);
    const byCc = {};
    for (const k of kids) (byCc[k.cc] ||= []).push(k);
    return h(
      'div.tm-branch',
      { style: { '--i': i } },
      member(s, 0),
      h(
        'div.tm-kids',
        Object.entries(byCc).map(([cc, arr]) => h('div.tm-cc', h('span.tm-ccl', flag(cc), ' ', D.COUNTRIES[cc] || cc, h('i', String(arr.length))), arr.map((e, j) => member(e, j + 1)))),
      ),
    );
  });
  const top = [...T.heads].sort((a, b) => D.ROLES[b.role].lvl - D.ROLES[a.role].lvl);
  const curs = T.all.filter((x) => x.role === 'curator');
  return h(
    'section.card.spot.tm-tree',
    h('header.card-h', h('h3', icon('users', 16), h('span', 'Иерархия'))),
    h(
      'div.card-b',
      top.length ? [h('span.tm-lvl', 'Руководство ревизии'), top.map((x, i) => member(x, i))] : null,
      h('span.tm-lvl', 'Куратор'),
      (curs.length ? curs : [T.curator]).map((x, i) => member(x, i)),
      h('span.tm-lvl', 'Старшие и их специалисты'),
      h('div.tm-branches', branches),
    ),
  );
}

function rolesLink() {
  const roleRows = D.ROLE_ORDER.map((k) => {
    const n = D.ACCESS.filter((a) => D.roleValue(a.k, k) >= 1).length;
    return h('li', { style: { '--c': D.ROLES[k].color } }, h('span.vr', D.ROLES[k].short), h('span.muted', `${n} из ${D.ACCESS.length} доступов`));
  });
  return h(
    'section.card.spot.tm-acc',
    h('header.card-h', h('h3', icon('lock', 16), h('span', 'Доступы по ролям'))),
    h(
      'div.card-b',
      h('ul.tm-rsum', roleRows),
      h('p.muted.acc-note', icon('info', 13), ' Полная таблица сервисов и поддоступов, учётные записи и выдача ролей — в разделе управления.'),
      h('a.btn.btn-primary', { href: '#/roles' }, icon('shield', 14), ' Управление ролями и группами доступа'),
    ),
  );
}

const VIS = [
  ['lin', 'Только исполнители контура', 'Другие маскируются флагом страны, которой принадлежат'],
  ['senior', 'Только исполнители контура', 'Другие маскируются флагом страны, которой принадлежат'],
  ['curator', 'Все ID и ФИО', 'Независимо от страны'],
  ['deputy', 'Все ID и ФИО', 'Независимо от страны'],
  ['head', 'Все ID и ФИО', 'Независимо от страны'],
];
const ALLOW = ['Видеть и перенаправлять тикеты своей страны', 'Менять виновного в своём контуре', 'Списывать на сотрудников своей страны', 'Видеть исполнителей других стран с маской (флаг + ***1234)'];
const DENY = ['Списать или сменить ответственного на сотрудника другой страны', 'Выбрать перевозчика другого контура', 'Увидеть полный ID и ФИО исполнителя другой страны', 'Менять виновного в другом контуре (только куратор и руководитель)'];

function contourBlock() {
  const r = curRole();
  const cc = D.contour();
  const other = Object.keys(D.COUNTRIES).find((k) => k !== cc) || 'by';
  const sample = D.maskId('4521873', other);
  const visT = h(
    'table.vis',
    h('thead', h('tr', h('th', 'Роль'), h('th', 'Видимость ID и ФИО'))),
    h('tbody', VIS.map(([k, a, b]) => h('tr' + (k === r ? '.cur' : ''), h('td', h('span.vr', { style: { '--c': D.ROLES[k].color } }, D.ROLES[k].short)), h('td', h('b', a), h('small', b))))),
  );
  const rule = (cls, ic, title, items) => h('div.rule.' + cls, h('h4', icon(ic, 15), title), h('ul', items.map((x) => h('li', x))));
  return h(
    'section.card.spot.tm-contour',
    h('header.card-h', h('h3', icon('globe', 16), h('span', 'Мультистрановой контур')), h('span.muted', `Ваш контур: `, flag(cc), ' ', D.COUNTRIES[cc])),
    h(
      'div.card-b',
      h('p.tm-lead', 'Контур - изолированная среда для пользователей, привязанных к офисам и складам определённой страны. Флаг страны стоит рядом с ID контрагента и ФИО.'),
      h(
        'div.tm-cgrid',
        h('div', visT),
        h(
          'div.tm-demo',
          h('h4', 'Как это выглядит'),
          h('div.tm-ex', h('span', 'Исполнитель вашей страны'), h('b', flag(cc), ' 1001234')),
          h('div.tm-ex', h('span', 'Исполнитель другой страны'), h('b' + (D.isMasked('4521873', other) ? '.mk' : ''), flag(other), ' ', sample)),
          h('button.btn.btn-primary', { type: 'button', on: { click: () => countryBlock(`${D.empInfo('4521873', { cc: other }).name} (${sample})`, 'emp') } }, icon('alert', 14), ' Показать «Операция недоступна»'),
          h('button.btn', { type: 'button', on: { click: () => countryBlock(`ТК «${D.COUNTRIES[other]}-Транс» (ID 77${sample.slice(-3)})`, 'carrier') } }, icon('truck', 14), ' Для перевозчика'),
        ),
      ),
      h('div.tm-rules', rule('ok', 'check', 'Разрешено', ALLOW), rule('no', 'x', 'Запрещено', DENY)),
      h('p.muted.acc-note', icon('info', 13), ' Списки контрагентов для линейного и старшего содержат только сотрудников своего контура.'),
    ),
  );
}

function countryStats(T) {
  const by = {};
  for (const p of T.all) {
    const c = (by[p.cc] ||= { cc: p.cc, n: 0, closed: 0, sla: 0, online: 0 });
    c.n++;
    c.closed += p.today;
    c.sla += p.sla;
    c.online += p.online ? 1 : 0;
  }
  const list = Object.values(by).sort((a, b) => b.closed - a.closed);
  const max = Math.max(...list.map((x) => x.closed), 1);
  return h(
    'section.card.spot.tm-cs',
    h('header.card-h', h('h3', icon('flag', 16), h('span', 'Статистика по странам'))),
    h(
      'div.card-b',
      list.length ? list.map((c, i) => {
        const sla = Math.round(c.sla / c.n);
        return h(
          'div.cs-row',
          { style: { '--i': i } },
          h('span.cs-n', flag(c.cc), ' ', D.COUNTRIES[c.cc] || c.cc),
          h('span.cs-bar', h('i', { style: { width: Math.round((c.closed / max) * 100) + '%' } })),
          h('span.cs-v', h('b', String(c.closed)), h('small', 'закрыто')),
          h('span.cs-v' + (sla < 92 ? '.low' : ''), h('b', sla + '%'), h('small', 'SLA')),
          h('span.cs-v', h('b', `${c.online}/${c.n}`), h('small', 'на смене')),
        );
      }) : h('p.muted', 'Нет данных'),
    ),
  );
}

export function render(outlet, params, query, ctx) {
  ctx.title('Команда и роли');
  const root = h('div.team');
  outlet.append(root);
  const paint = () => {
    const T = D.team();
    const y = window.scrollY;
    fill(
      root,
      hero((k) => (prefs.set({ role: k }), toast(`Режим просмотра: ${D.ROLES[k].label}`, 'ok'), paint()), (k) => (prefs.set({ contour: k }), toast(`Контур: ${D.COUNTRIES[k]}`, 'ok'), paint())),
      statTiles(T),
      h('div.team-grid', tree(T), h('div.tm-col', rolesLink(), countryStats(T))),
      contourBlock(),
    );
    window.scrollTo(0, y);
  };
  paint();
  const off = D.onAccess(() => paint());
  return () => off();
}

// ---------- «Вход по номеру» (тек визуал) ----------
const CODES = [
  { cc: 'kz', code: '+7', mask: '(___) ___-__-__', label: 'Казахстан' },
  { cc: 'ru', code: '+7', mask: '(___) ___-__-__', label: 'Россия' },
  { cc: 'by', code: '+375', mask: '(__) ___-__-__', label: 'Беларусь' },
  { cc: 'kg', code: '+996', mask: '(___) ___-___', label: 'Кыргызстан' },
  { cc: 'am', code: '+374', mask: '(__) ___-___', label: 'Армения' },
];
const applyMask = (mask, digits) => {
  if (!digits) return '';
  let i = 0;
  let out = '';
  for (const ch of mask) {
    if (ch === '_') {
      if (i >= digits.length) break;
      out += digits[i++];
    } else out += ch;
  }
  return out;
};
export function renderLogin(outlet, params, query, ctx) {
  ctx.title('Вход');
  document.documentElement.dataset.bare = '1';
  let c = CODES[0];
  let step = 'phone';
  let digits = '';
  let timer = null;
  const root = h('div.login');
  outlet.append(root);
  const paint = () => {
    clearInterval(timer);
    const card = h('div.lg-card');
    if (step === 'phone') {
      const inp = h('input.lg-phone', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: c.mask.replaceAll('_', '0'), value: applyMask(c.mask, digits) });
      const btn = h('button.btn.btn-primary.lg-go', { type: 'button', disabled: digits.length < c.mask.split('_').length - 1 }, 'Получить код', icon('arrow', 16));
      inp.addEventListener('input', () => {
        digits = inp.value.replace(/\D/g, '').slice(0, c.mask.split('_').length - 1);
        inp.value = applyMask(c.mask, digits);
        btn.disabled = digits.length < c.mask.split('_').length - 1;
      });
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && !btn.disabled && btn.click());
      btn.addEventListener('click', () => ((step = 'code'), paint()));
      const sel = h('div.lg-cc', CODES.map((x) => h('button' + (x === c ? '.on' : ''), { type: 'button', title: x.label, on: { click: () => ((c = x), (digits = ''), paint()) } }, flag(x.cc), x.code)));
      card.append(h('h2', 'Вход по номеру телефона'), h('p.muted', 'Введите рабочий номер — придёт SMS с кодом подтверждения.'), sel, h('label.lg-f', h('span', c.code), inp), btn);
      setTimeout(() => inp.focus(), 60);
    } else {
      const cells = Array.from({ length: 6 }, (_, i) => h('input.lg-cell', { type: 'text', inputmode: 'numeric', maxlength: 1, 'aria-label': 'Цифра ' + (i + 1) }));
      let sec = 59;
      const again = h('button.btn.btn-ghost.btn-sm', { type: 'button', disabled: true }, `Отправить снова через 0:${String(sec).padStart(2, '0')}`);
      timer = setInterval(() => {
        sec--;
        again.textContent = sec > 0 ? `Отправить снова через 0:${String(sec).padStart(2, '0')}` : 'Отправить код снова';
        again.disabled = sec > 0;
        if (sec <= 0) clearInterval(timer);
      }, 1000);
      const check = () => {
        if (cells.some((x) => !x.value)) return;
        card.classList.add('ok');
        setTimeout(() => {
          delete document.documentElement.dataset.bare;
          toast('Вход выполнен (демо)', 'ok');
          router.go('/');
        }, 900);
      };
      cells.forEach((x, i) => {
        x.addEventListener('input', () => {
          x.value = x.value.replace(/\D/g, '').slice(-1);
          if (x.value && cells[i + 1]) cells[i + 1].focus();
          check();
        });
        x.addEventListener('keydown', (e) => e.key === 'Backspace' && !x.value && cells[i - 1]?.focus());
        x.addEventListener('paste', (e) => {
          const d = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
          if (!d) return;
          e.preventDefault();
          d.split('').forEach((ch, j) => cells[j] && (cells[j].value = ch));
          check();
        });
      });
      card.append(
        h('button.btn.btn-ghost.btn-sm.lg-back', { type: 'button', on: { click: () => ((step = 'phone'), paint()) } }, icon('back', 14), 'Изменить номер'),
        h('h2', 'Код из SMS'),
        h('p.muted', `Отправили на ${c.code} ${applyMask(c.mask, digits)}`),
        h('div.lg-cells', cells),
        again,
        h('small.muted', 'Демо: подойдёт любой код'),
      );
      setTimeout(() => cells[0].focus(), 60);
    }
    fill(
      root,
      h('div.lg-bg', h('i'), h('i'), h('i')),
      h('div.lg-wrap', h('div.lg-brand', h('span.lg-logo', 'iM'), h('b', 'iMag'), h('span', 'Платформа ревизии')), card, h('p.lg-foot', 'Единый интерфейс для ревизии · СНГ')),
    );
  };
  paint();
  return () => (clearInterval(timer), delete document.documentElement.dataset.bare);
}
