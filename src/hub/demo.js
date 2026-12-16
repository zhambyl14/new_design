// iMag Платформа — демо деректер (визуализация үшін, user 2026-12-14: «шын емес, өтірік инфо болса да — көрсету керек»).
// Барлық аттар, ID, ШК ойдан шығарылған. Нақты қызметкерлердің деректері мұнда ЖОҚ (репоға кіреді).

// ---------- Тұрақты кездейсоқ (seed бойынша — бет жаңарса да бірдей) ----------
export function rng(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const hashStr = (s) => [...String(s)].reduce((x, c) => (Math.imul(x, 31) + c.charCodeAt(0)) | 0, 7);

// ---------- Справочники ----------
const FIRST_M = ['Иван', 'Пётр', 'Алексей', 'Дмитрий', 'Сергей', 'Андрей', 'Максим', 'Артём', 'Нурлан', 'Ерлан', 'Азамат', 'Тимур', 'Арман', 'Павел', 'Олег'];
const FIRST_F = ['Анна', 'Елена', 'Мария', 'Ольга', 'Айгерим', 'Динара', 'Светлана', 'Алина', 'Жанар', 'Татьяна'];
const LAST = ['Иванов', 'Петров', 'Сидоров', 'Козлов', 'Морозов', 'Волков', 'Соколов', 'Лебедев', 'Новиков', 'Сергеев', 'Ахметов', 'Касымов', 'Жумабаев', 'Орлов', 'Павлов'];
const MID_M = ['Иванович', 'Петрович', 'Сергеевич', 'Андреевич', 'Олегович'];
const MID_F = ['Ивановна', 'Петровна', 'Сергеевна', 'Андреевна', 'Олеговна'];

export const OFFICES = [
  { name: 'СЦ Минск Щомыслицкий', short: 'Минск Щомыслицкий', cc: 'by', id: 374 },
  { name: 'СЦ Минск Привольный', short: 'Минск Привольный', cc: 'by', id: 8112 },
  { name: 'Минск 5', short: 'Минск 5', cc: 'by', id: 375 },
  { name: 'СЦ Гродно', short: 'Гродно', cc: 'by', id: 7351 },
  { name: 'Астана 2', short: 'Астана 2', cc: 'kz', id: 4513 },
  { name: 'Алматы Атакент 1', short: 'Алматы Атакент', cc: 'kz', id: 1712 },
  { name: 'Бишкек 1', short: 'Бишкек', cc: 'kg', id: 2210 },
  { name: 'Ереван 1', short: 'Ереван', cc: 'am', id: 3105 },
];
export const KINDS = [
  { id: 'box', no: 1, label: 'Коробка', color: '#2563eb' },
  { id: 'sold', no: 2, label: 'Продан → Телепорт', color: '#9333ea' },
  { id: 'repack', no: 3, label: 'Переупаковка', color: '#ea580c' },
  { id: 'presort', no: 4, label: 'Предсортировка', color: '#0891b2' },
  { id: 'net', no: 6, label: 'Сортировка в сетки', color: '#16a34a' },
];
const ITEMS = ['Сумка через плечо большая тканевая', 'Коврик придверный резиновый', 'Лампа настольная LED', 'Шторы блэкаут 2 шт', 'Подушка ортопедическая', 'Вешалка напольная металлическая', 'Наушники беспроводные', 'Кроссовки мужские', 'Термос 1 л', 'Чехол для телефона', 'Набор кастрюль 6 предметов', 'Кофемолка электрическая', 'Пуховик женский', 'Игрушка мягкая медведь 60 см'];

export function person(seed, office) {
  const r = rng(hashStr('p' + seed));
  const f = r() < 0.65;
  const ln = pick(r, LAST);
  const o = office || pick(r, OFFICES);
  return {
    id: String(seed),
    name: `${f ? ln : ln + 'а'} ${pick(r, f ? FIRST_M : FIRST_F)} ${pick(r, f ? MID_M : MID_F)}`,
    short: `${f ? ln : ln + 'а'} ${pick(r, f ? FIRST_M : FIRST_F)[0]}.`,
    cc: o.cc,
    office: o,
    hue: int(r, 0, 359),
  };
}

// ---------- Елдер (контурлар) ----------
export const COUNTRIES = { by: 'Беларусь', ru: 'Россия', kz: 'Казахстан', uz: 'Узбекистан', tj: 'Таджикистан', ge: 'Грузия', am: 'Армения', kg: 'Кыргызстан' };
export const COUNTRY_TZ = { by: 'UTC+3', ru: 'UTC+3', kz: 'UTC+5', uz: 'UTC+5', tj: 'UTC+5', ge: 'UTC+4', am: 'UTC+4', kg: 'UTC+6' };
export const GROUPS = Object.entries(COUNTRIES).map(([cc, n]) => ({ id: 'rev-' + cc, cc, label: 'Ревизия ' + n }));

// ---------- Рөлдер (v0.22.8, Роман Левгеров 2026-12-14: «Делаем 5 ролей») ----------
export const ROLES = {
  lin: { label: 'Специалист ревизии', short: 'Специалист', color: 'var(--route)', lvl: 1 },
  senior: { label: 'Старший специалист ревизии', short: 'Старший', color: 'var(--transit)', lvl: 2 },
  curator: { label: 'Куратор ревизии', short: 'Куратор', color: 'var(--sold)', lvl: 3 },
  deputy: { label: 'Заместитель руководителя ревизии', short: 'Зам. руководителя', color: '#f472b6', lvl: 4 },
  head: { label: 'Руководитель ревизии', short: 'Руководитель', color: 'var(--alarm)', lvl: 5 },
};
ROLES.emp = ROLES.lin; // ескі атау
export const ROLE_ORDER = ['lin', 'senior', 'curator', 'deputy', 'head'];

// ---------- Группы доступа: сервис → поддоступы (Роман: «табличный вид всех сервисов и подсервисы») ----------
// role: 1 — да, 0 — нет, 2 — в рамках регламента (с подтверждением старшего). opens — что открывает доступ (показывается в таблице).
const R = (lin, senior, curator, deputy, head) => ({ lin, senior, curator, deputy, head });
export const SERVICES = [
  {
    k: 'wo', label: 'Списания', icon: 'layers',
    opens: ['Поиск по ШК и поиск по стикеру', 'История ШК и списаний', 'Карточка товара и прочая информация'],
    roles: R(1, 1, 1, 1, 1),
    subs: [
      { k: 'writeoff', label: 'Списания и пересписания', opens: ['Кнопки «Списать» / «Пересписать»', 'Просмотр комментариев для списания', 'Поиск по сотруднику и таре'], roles: R(0, 1, 1, 1, 1) },
      { k: 'file', label: 'Массовые списания', opens: ['Списание и пересписание 2-х и более ШК за раз в поиске по таре / файлу / сотруднику', 'Списание ШК в заказе'], roles: R(0, 1, 1, 1, 1) },
      { k: 'dict', label: 'Редактирование комментариев', opens: ['Кнопки «Создать» и «Редактировать» в разделе комментариев'], roles: R(0, 0, 1, 1, 1) },
      { k: 'income', label: 'Оприходование и релиз', opens: ['Оприходование ШК и его релиз', 'Просмотр комментариев для оприхода'], roles: R(0, 1, 1, 1, 1) },
      { k: 'resp', label: 'Смена ответственного', opens: ['Кнопка «Сменить ответственного»', 'Кнопка «Подтвердить комментарий»'], roles: R(1, 1, 1, 1, 1) },
      { k: 'sum', label: 'Суммы списаний', opens: ['«Общая сумма списаний» в результатах поиска'], roles: R(0, 1, 1, 1, 1) },
    ],
  },
  {
    k: 'cp', label: 'Контрагенты', icon: 'users',
    opens: ['Контрагенты своей страны (контура)'],
    roles: R(1, 1, 1, 1, 1),
    subs: [
      { k: 'emp_ids', label: 'Просмотр всех контрагентов', opens: ['ID, ФИО / наименование, адрес контрагента любой страны'], roles: R(0, 0, 1, 1, 1), only: 'Только Куратор и Руководитель' },
      { k: 'cp_wo_all', label: 'Списания на всех контрагентов', opens: ['Списание на контрагента любой страны'], roles: R(0, 0, 1, 1, 1), only: 'Только Куратор и Руководитель' },
    ],
  },
  {
    k: 'tk', label: 'Работа с тикетами', icon: 'ticket',
    opens: ['Просмотр тикетов своей страны', 'История тикета'],
    roles: R(1, 1, 1, 1, 1),
    subs: [
      { k: 'tk_take', label: 'Взять в работу', opens: ['Закрепить тикет за собой, статус «В работе»'], roles: R(1, 1, 1, 1, 1) },
      { k: 'tk_comment', label: 'Комментарии и фактура', opens: ['Добавить комментарий', 'Добавить фактуру'], roles: R(1, 1, 1, 1, 1) },
      { k: 'tk_addshk', label: 'ШК из тары', opens: ['Добавить ШК в тикет из той же тары'], roles: R(1, 1, 1, 1, 1) },
      { k: 'tk_redirect', label: 'Перенаправление', opens: ['Перенаправить в другую группу / страну с фактурой'], roles: R(2, 1, 1, 1, 1) },
      { k: 'tk_guilty', label: 'Сменить виновного (свой контур)', opens: ['Смена виновного внутри своей страны'], roles: R(1, 1, 1, 1, 1) },
      { k: 'tk_guilty_x', label: 'Сменить виновного (другой контур)', opens: ['Смена виновного в другой стране'], roles: R(0, 0, 1, 1, 1) },
      { k: 'tk_close', label: 'Закрытие тикета', opens: ['Закрыть тикет с заключением'], roles: R(2, 1, 1, 1, 1) },
      { k: 'tk_assign', label: 'Управление операторами', opens: ['Закрепить тикет за сотрудником', 'Очередь своей страны'], roles: R(0, 1, 1, 1, 1) },
      { k: 'tk_stats', label: 'Статистика и SLA', opens: ['Контроль SLA по стране', 'Статистика'], roles: R(0, 1, 1, 1, 1) },
      { k: 'tk_reopen', label: 'Переоткрытие', opens: ['Переоткрыть закрытый тикет'], roles: R(0, 0, 0, 1, 1) },
    ],
  },
  {
    k: 'emp', label: 'Информация о сотруднике', icon: 'user',
    opens: ['Тултип сотрудника (ФИО, фото, должность, департамент, договор)', 'История сотрудника своей страны', 'Вход / выход на ЛО (локально)', 'Удержания по списаниям и КО (локально)', 'ШК сотрудника ±10 минут'],
    roles: R(1, 1, 1, 1, 1),
    subs: [
      { k: 'emp_all', label: 'Все страны', opens: ['Склады, вход / выход и удержания всех стран'], roles: R(0, 0, 1, 1, 1) },
      { k: 'emp_pay', label: 'Выработка', opens: ['Выработка по тарификатору за 3 месяца'], roles: R(0, 1, 1, 1, 1) },
      { k: 'emp_export', label: 'Экспорт выработки в Excel', opens: ['Экспорт по сотруднику / локации / стране'], roles: R(0, 0, 0, 1, 1) },
      { k: 'emp_fired', label: 'История уволенных', opens: ['Переход в историю уволенного сотрудника'], roles: R(0, 0, 1, 1, 1) },
    ],
  },
  {
    k: 'tare', label: 'История тары', icon: 'tare',
    opens: ['Тип, наполнение, декларации, ПЛ и перевозчик, МХ, блок, назначение'],
    roles: R(1, 1, 1, 1, 1),
    subs: [{ k: 'filters', label: 'Поиск по сотруднику / офису / таре', opens: ['Фильтры «По сотруднику», «По офису», «По таре»'], roles: R(0, 1, 1, 1, 1) }],
  },
  {
    k: 'ship', label: 'Отгрузки', icon: 'truck',
    opens: ['Поиск по передаче и ПЛ', 'Поиск по офису', 'Группировка по офисам, сборные / КГТ'],
    roles: R(1, 1, 1, 1, 1),
    subs: [{ k: 'ship_wbd', label: 'Списанные ШК на WBD', opens: ['Список списанных ШК из ПЛ'], roles: R(0, 1, 1, 1, 1) }],
  },
  {
    k: 'rid', label: 'Информация по RID', icon: 'link',
    opens: ['История RID', 'Статус товара на ПВЗ', 'Отметки брака', 'История заказов'],
    roles: R(0, 1, 1, 1, 1),
    subs: [
      { k: 'rid_client', label: 'Заказы клиента и заявки на возврат', opens: ['ID клиента', 'Заказы клиента за период', 'Заявки на возврат с медиа'], roles: R(0, 1, 1, 1, 1) },
    ],
  },
  {
    k: 'release', label: 'Заявки на релиз', icon: 'check',
    opens: ['Просмотр заявок на релиз'],
    roles: R(0, 1, 1, 1, 1),
    subs: [{ k: 'dorelease', label: 'Проведение релиза', opens: ['Кнопка «Провести релиз»'], roles: R(0, 0, 1, 1, 1) }],
  },
  {
    k: 'admin', label: 'Управление ролями и группами доступа', icon: 'shield',
    opens: ['Учётные записи: создание, роль, страна, руководитель', 'Группы доступа: изменение поддоступов ролей'],
    roles: R(0, 0, 1, 1, 1),
    subs: [],
  },
];
// Ескі тегіс тізім (views can(k) қолданады): сервис + поддоступтар
export const ACCESS = SERVICES.flatMap((sv) => [
  { g: sv.label, k: sv.k, label: sv.label, opens: sv.opens, svc: true, ...sv.roles },
  ...sv.subs.map((x) => ({ g: sv.label, k: x.k, label: `${sv.label} — ${x.label}`, short: x.label, opens: x.opens, parent: sv.k, only: x.only, ...x.roles })),
]);
// ескі кілттер → жаңалары
const ALIAS = { shk: 'wo', rewrite: 'writeoff', confirm: 'resp', tk_view: 'tk' };

// Группы доступа өзгертілсе (демо: осы компьютерде, localStorage) — рөлдің мәні ауыстырылады
const OVR = 'imag-hub-access';
export function accessOverrides() {
  try {
    return JSON.parse(localStorage.getItem(OVR) || '{}');
  } catch (e) {
    return {};
  }
}
export function setAccess(k, role, v) {
  const o = accessOverrides();
  const base = ACCESS.find((x) => x.k === k)?.[role];
  o[k] = o[k] || {};
  if (v === base) delete o[k][role];
  else o[k][role] = v;
  if (!Object.keys(o[k]).length) delete o[k];
  localStorage.setItem(OVR, JSON.stringify(o));
  emitAccess();
}
export function setAccessMany(role, v) {
  const o = accessOverrides();
  for (const a of ACCESS) {
    if (a.k === 'admin' && (role === 'head' || role === 'deputy' || role === access())) continue;
    o[a.k] = o[a.k] || {};
    if (v === a[role]) delete o[a.k][role]; else o[a.k][role] = v;
    if (!Object.keys(o[a.k]).length) delete o[a.k];
  }
  localStorage.setItem(OVR, JSON.stringify(o));
  emitAccess();
}
export function resetAccess() {
  localStorage.removeItem(OVR);
  emitAccess();
}
const accListeners = new Set();
export const onAccess = (fn) => (accListeners.add(fn), () => accListeners.delete(fn));
const emitAccess = () => accListeners.forEach((fn) => fn());
/** Рөлдің кілт бойынша мәні (1 / 0 / 2), өзгертулерді ескеріп */
export function roleValue(k, role) {
  k = ALIAS[k] || k;
  const a = ACCESS.find((x) => x.k === k);
  if (!a) return 1;
  const o = accessOverrides()[k];
  const v = o && role in o ? o[role] : a[role];
  // поддоступ сервисі жабық болса — жабық
  if (a.parent && !roleValue(a.parent, role)) return 0;
  return v ?? 0;
}

// ---------- Нақты құрам (hub/roster.local.json — git-ке кірмейді) ----------
let ROSTER = null;
export async function loadRoster() {
  if (ROSTER) return ROSTER;
  try {
    // сайт: құрам build кезінде window.__ROSTER-ге салынады (dist); әзірлеуде — extension/hub/roster.local.json
    if (window.__ROSTER) ROSTER = window.__ROSTER;
    else if (location.protocol !== 'file:' || /\/site\//.test(location.pathname)) {
      const r = await fetch(new URL('../extension/hub/roster.local.json', location.href).href);
      if (r.ok) ROSTER = await r.json();
    }
  } catch (e) {
    /* жоқ — демо құрам */
  }
  ROSTER = ROSTER || { people: [] };
  TEAM = null;
  return ROSTER;
}
const PREF = 'imag-hub:prefs'; // core.js prefs бірдей кілт (бұрын әртүрлі еді - «Смотреть как» демоға жетпейтін)
// ?role=lin&contour=by - бастапқы мән (тек сақталған таңдау болмаса)
const QP = (() => {
  try {
    const q = new URLSearchParams(location.search);
    const o = {};
    if (q.get('role')) o.role = q.get('role');
    if (q.get('contour')) o.contour = q.get('contour');
    return o;
  } catch (e) {
    return {};
  }
})();
const pref = () => {
  try {
    const st = JSON.parse(localStorage.getItem(PREF) || '{}');
    return { ...QP, ...Object.fromEntries(Object.entries(st).filter(([, v]) => v != null && v !== '')) };
  } catch (e) {
    return { ...QP };
  }
};
/** Мен (кіріп тұрған адам). Құрам болса — roster.me, әйтпесе демо */
export function me() {
  const T = team();
  return T.me;
}
/** Тиімді рұқсат деңгейі: «Смотреть как» (prefs.role) → әйтпесе менің access-ім */
export function access() {
  const r = pref().role;
  if (r && ROLES[r] && r !== 'emp') return r;
  if (r === 'emp') return 'lin';
  const m = me();
  return m.access || m.role || 'curator';
}
export function contour() {
  return pref().contour || me().cc || 'kz';
}
export const can = (k, role) => !!roleValue(k, role === 'emp' ? 'lin' : role || access());
export const canPartly = (k, role) => roleValue(k, role === 'emp' ? 'lin' : role || access()) === 2;
/** ТЗ: линейный / старший басқа елдің ID-ін маскамен көреді (***4521) */
export function maskId(id, cc) {
  const s = String(id ?? '');
  if (!s || can('emp_ids') || !cc || cc === contour()) return s;
  return '***' + s.slice(-4);
}
export const isMasked = (id, cc) => maskId(id, cc) !== String(id ?? '');
/** Блюр-ереже: ID мен ФИО толық көрінеді, егер рөлде emp_ids бар немесе сотрудник өз контурда */
export const canSeePerson = (cc) => can('emp_ids') || !cc || cc === contour();
/** Валюта елі бойынша */
export const CURRENCY = { kz: 'KZT', ru: 'RUB', by: 'BYN', kg: 'KGS', am: 'AMD', uz: 'UZS', tj: 'TJS', ge: 'GEL' };
export const curOf = (cc) => CURRENCY[cc] || 'RUB';
/** Біртекті «декоративті» ID (блюрдің астында нақты ID жарияланбасын) */
export function decoyId(id) {
  const r = rng(hashStr('d' + id));
  return String(id ?? '').replace(/\d/g, () => int(r, 0, 9));
}
export function decoyName(id) {
  return person('d' + id).name;
}
const POS = ['Специалист сортировки', 'Специалист приёмки', 'Кладовщик', 'Специалист упаковки', 'Водитель погрузчика', 'Специалист отгрузки'];
const DEP = ['Сортировочный центр', 'Склад хранения', 'Отдел приёмки', 'Отдел отгрузки', 'Возвратный отдел'];
/** Тултип мәліметі: ФИО, фото, должность, департамент, статус договора (демо) */
export function empInfo(id, hint = {}) {
  const T = team();
  const k = String(id ?? '');
  const real = T.all.find((x) => x.id === k);
  if (real) return { ...real, position: ROLES[real.role]?.label || 'Специалист ревизии', department: 'Департамент ревизии', fired: false, contract: 'Договор на оказание услуг активирован' };
  const r = rng(hashStr('e' + k));
  const p = person(k || 'x', hint.cc ? OFFICES.find((o) => o.cc === hint.cc) : null);
  const fired = r() < 0.08;
  return { ...p, name: hint.name || p.name, cc: hint.cc || p.cc, position: pick(r, POS), department: pick(r, DEP), fired, contract: fired ? 'Уволен' : 'Договор на оказание услуг активирован' };
}

// ---------- Учётные записи (v0.22.8, «Управление ролями и группами доступа» → таб «Учётная запись») ----------
// Демо: создание / редактирование сохраняются только на этом компьютере (localStorage), на сервер ничего не уходит.
const ACC = 'imag-hub-accounts';
export function accountEdits() {
  try {
    return JSON.parse(localStorage.getItem(ACC) || '{}');
  } catch (e) {
    return {};
  }
}
/** a = { id, name?, role, cc, boss } */
export function saveAccount(a) {
  const e = accountEdits();
  const id = String(a.id);
  e[id] = { ...(e[id] || {}), ...a, id, at: Date.now(), by: me()?.id || '' };
  localStorage.setItem(ACC, JSON.stringify(e));
  TEAM = null;
  emitAccess();
}
export function removeAccount(id) {
  const e = accountEdits();
  e[String(id)] = { ...(e[String(id)] || {}), id: String(id), removed: true, at: Date.now() };
  localStorage.setItem(ACC, JSON.stringify(e));
  TEAM = null;
  emitAccess();
}
function applyEdits(all, stat) {
  const e = accountEdits();
  for (const x of Object.values(e)) {
    const i = all.findIndex((p) => p.id === x.id);
    if (x.removed) {
      if (i >= 0) all.splice(i, 1);
      continue;
    }
    if (i >= 0) {
      const p = all[i];
      if (x.role) p.role = x.role;
      if (x.role && p.access && ROLES[p.access]?.lvl < ROLES[x.role]?.lvl) p.access = x.role;
      if (x.cc) p.cc = x.cc;
      if (x.boss !== undefined) (p.boss = x.boss || null), (p.bossSet = true);
      if (x.name) p.name = x.name;
    } else {
      const info = person(x.id, x.cc ? OFFICES.find((o) => o.cc === x.cc) : null);
      all.push(stat({ id: x.id, realId: true, name: x.name || info.name, short: (x.name || info.name).split(' ').map((w, j) => (j ? w[0] + '.' : w)).join(' '), cc: x.cc || info.cc, office: OFFICES.find((o) => o.cc === (x.cc || info.cc)) || info.office, role: x.role || 'lin', access: x.role || 'lin', boss: x.boss || null, bossSet: x.boss !== undefined, created: true }));
    }
  }
}
/** Автопоиск сотрудника по ID / ФИО: сначала учётные записи, затем справочник (демо — по ID) */
export function findPeople(q, limit = 8) {
  const s = String(q || '').trim().toLowerCase();
  if (!s) return [];
  const T = team();
  const own = T.all.filter((p) => p.id.toLowerCase().includes(s) || p.name.toLowerCase().includes(s)).slice(0, limit).map((p) => ({ ...p, account: true }));
  if (/^\d{5,9}$/.test(s) && !own.some((p) => p.id === s)) {
    const i = empInfo(s);
    own.push({ id: s, name: i.name, short: i.short, cc: i.cc, office: i.office, role: null, account: false, position: i.position, fired: i.fired });
  }
  return own.slice(0, limit);
}

// ---------- Команда: куратор → старшие → специалисты ----------
let TEAM = null;
export function team() {
  if (TEAM) return TEAM;
  const r = rng(42);
  const stat = (o) => ({ ...o, online: r() < 0.72, today: o.role === 'lin' ? int(r, 6, 34) : int(r, 2, 12), sla: int(r, 86, 100), week: Array.from({ length: 7 }, () => int(r, 8, 40)), hue: o.hue ?? int(r, 0, 359) });
  const people = ROSTER?.people || [];
  if (people.length) {
    let n = 0;
    const all = people.map((p) => {
      const office = OFFICES.find((o) => o.cc === p.cc) || { name: COUNTRIES[p.cc] || '', short: COUNTRIES[p.cc] || '', cc: p.cc };
      return stat({ id: p.id || 'R' + ++n, realId: !!p.id, name: p.name, short: p.name.split(' ').map((x, i) => (i ? x[0] + '.' : x)).join(' '), cc: p.cc, office, role: p.role, access: p.access || p.role });
    });
    applyEdits(all, stat);
    const heads = all.filter((x) => x.role === 'head' || x.role === 'deputy');
    const cur = all.find((x) => x.role === 'curator') || heads[0] || all[0];
    const seniors = all.filter((x) => x.role === 'senior');
    const lins = all.filter((x) => x.role === 'lin');
    for (const l of lins) {
      if (l.bossSet) continue;
      const ss = seniors.filter((s) => s.cc === l.cc);
      const s = ss.length ? ss[hashStr(l.name) % ss.length] : null;
      l.boss = s ? s.id : cur.id;
    }
    for (const s of seniors) if (!s.bossSet) s.boss = cur.id;
    for (const c of all.filter((x) => x.role === 'curator')) if (!c.bossSet) c.boss = heads[0]?.id || null;
    const meId = String(ROSTER.me || '');
    const m = all.find((x) => x.id === meId) || lins[0] || cur;
    TEAM = { heads, curator: cur, seniors, emps: lins, all, me: m, real: true };
    return TEAM;
  }
  const mk = (id, role, office, boss) => stat({ ...person(id, office), role, boss });
  const head = mk(1000000, 'head', OFFICES[0]);
  const deputy = mk(1000002, 'deputy', OFFICES[0], head.id);
  const cur = mk(1000001, 'curator', OFFICES[0], deputy.id);
  const seniors = [OFFICES[0], OFFICES[4], OFFICES[5]].map((o, i) => mk(1000100 + i, 'senior', o, cur.id));
  const emps = [];
  seniors.forEach((s, i) => {
    for (let j = 0; j < 4; j++) emps.push(mk(1001000 + i * 10 + j, 'lin', s.office, s.id));
  });
  const all = [head, deputy, cur, ...seniors, ...emps];
  applyEdits(all, stat);
  const m = { ...all.find((x) => x.id === emps[0].id), access: 'curator' };
  const heads = all.filter((x) => x.role === 'head' || x.role === 'deputy');
  TEAM = { heads, curator: all.find((x) => x.role === 'curator') || cur, seniors: all.filter((x) => x.role === 'senior'), emps: all.filter((x) => x.role === 'lin'), all, me: m, real: false };
  return TEAM;
}

// ---------- Тикеты ----------
const NOW = () => Date.now();
const STATUSES = { new: 'Новый', work: 'В работе', pinned: 'Закреплён', closed: 'Закрыт' };
export const STATUS_LABEL = STATUSES;
let seqId = 9669133;
function mkTicket(id, st) {
  const r = rng(id);
  const office = pick(r, OFFICES);
  const kind = pick(r, KINDS);
  const viol = person(int(r, 1100000, 1999999), office);
  const n = r() < 0.7 ? 1 : int(r, 2, 4);
  const created = NOW() - int(r, 1, 70) * 3600e3 - int(r, 0, 59) * 60e3;
  const tare = String(int(r, 5000000000, 5999999999));
  const shks = Array.from({ length: n }, (_, i) => {
    const pickAt = created - int(r, 2, 20) * 864e5 / 4;
    const ex = String(int(r, 40000000000, 60999999999));
    return {
      shk: String(int(r, 50000000000, 60999999999)),
      name: pick(r, ITEMS),
      price: int(r, 900, 24000),
      kind,
      lastPick: { at: pickAt, mx: `Сортировка в коробки ${office.short.slice(0, 3).toUpperCase()}.${int(r, 1, 30)}`, status: 'SMS Отсортирован в СЦ', tare, emp: viol },
      example: { shk: ex, where: r() < 0.7 ? `ПВЗ ${int(r, 200000, 399999)}` : pick(r, OFFICES).short, ok: r() < 0.85 },
      hist: histOf(r, pickAt, office, tare, viol),
      vol: int(r, 400, 9000),
    };
  });
  const comments = [
    { who: 'Система', at: created, text: 'Тикет создан автоматически: списание при инвентаризации (WOG).', sys: true },
    ...(r() < 0.6 ? [{ who: person(int(r, 1200000, 1299999), office).short, at: created + 3600e3 * 3, text: 'Добрый день. Товар не обнаружен при выгрузке, прошу провести разбор.' }] : []),
  ];
  return {
    id: String(id),
    status: st,
    created,
    deadline: created + 96 * 3600e3,
    office,
    group: 'СЦ ' + office.short,
    tare,
    viol,
    line2: st === 'new' ? '' : 'Вы',
    shks,
    comments,
    kind,
    priority: r() < 0.25,
  };
}
function histOf(r, pickAt, office, tare, viol) {
  const rows = [];
  let t = pickAt - int(r, 30, 90) * 60e3;
  const add = (code, desc, mx, tr = '', who = viol, dt = int(r, 5, 60) * 60e3) => {
    t += dt;
    rows.push({ at: t, code, desc, mx, tare: tr, emp: who, office });
  };
  add('MVC', 'Обмер на МВК', 'МВК 2');
  add('PAP', 'Предсортирован после сборки', 'Пред сортировка МП ' + office.short.slice(0, 3).toUpperCase() + '.4', '', person(1300001, office));
  add('SMS', 'Отсортирован в СЦ', 'Сортировка в коробки ' + office.short.slice(0, 3).toUpperCase() + '.6', tare, viol, int(r, 20, 50) * 60e3);
  add('', 'Выход с КС', 'Сортировка в коробки', tare, viol);
  add('', 'Погружен в машину', 'Отгрузка', tare, person(1300002, office), int(r, 2, 6) * 3600e3);
  add('WOG', 'Списан', 'Инвентаризация', '', person(1300003, office), int(r, 20, 60) * 3600e3);
  return rows;
}

let TICKETS = null;
export function tickets() {
  if (TICKETS) return TICKETS;
  TICKETS = [];
  const sts = ['work', 'pinned', 'new', 'new', 'new', 'new', 'work', 'closed', 'closed', 'new', 'new', 'closed', 'new', 'new', 'pinned', 'new', 'closed', 'new'];
  sts.forEach((st, i) => TICKETS.push(mkTicket(seqId - i * 37, st)));
  return TICKETS;
}
export function ticket(id) {
  return tickets().find((x) => x.id === String(id)) || null;
}
/** «Обновить очередь»: бір басқанда 2 тикет (закреплённых ≤ 2) */
export function takeFromQueue() {
  const list = tickets();
  const mine = list.filter((x) => x.status === 'pinned' || x.status === 'work').length;
  if (mine >= 4) return { ok: false, why: 'У вас уже 4 тикета в работе — закройте один, чтобы получить новые' };
  const got = [];
  for (let i = 0; i < 2; i++) {
    seqId += 11;
    const tk = mkTicket(seqId, 'pinned');
    tk.created = NOW() - 60e3 * (i + 1);
    tk.deadline = tk.created + 96 * 3600e3;
    tk.fresh = true;
    list.unshift(tk);
    got.push(tk);
  }
  return { ok: true, got };
}
const listeners = new Set();
export const onTickets = (fn) => (listeners.add(fn), () => listeners.delete(fn));
export const emitTickets = () => listeners.forEach((fn) => fn());

// ---------- СКУД ----------
export const TURNSTILES = ['КПП-1 · Турникет 2 (вход)', 'КПП-1 · Турникет 3 (выход)', 'Буферная зона · Турникет 7', 'КПП-2 · Турникет 1', 'Столовая · Турникет 4'];
/** skud(emp, dayMs) → события входа / выхода за сутки (+ ночная смена с предыдущего дня) */
export function skud(emp, dayMs) {
  const d = new Date(dayMs);
  d.setHours(0, 0, 0, 0);
  const r = rng(hashStr(emp + ':' + d.toDateString()));
  const night = r() < 0.3;
  const ev = [];
  let t = d.getTime() + (night ? -4 * 3600e3 : int(r, 7, 9) * 3600e3) + int(r, 0, 50) * 60e3;
  const end = t + int(r, 10, 12) * 3600e3;
  ev.push({ at: t, dir: 'in', gate: TURNSTILES[0], cam: true });
  while (t < end - 3600e3) {
    t += int(r, 90, 240) * 60e3;
    if (t > end - 1800e3) break;
    const g = pick(r, [TURNSTILES[2], TURNSTILES[4], TURNSTILES[3]]);
    ev.push({ at: t, dir: 'out', gate: g, cam: r() < 0.8 });
    t += int(r, 5, 45) * 60e3;
    ev.push({ at: t, dir: 'in', gate: g, cam: r() < 0.8 });
  }
  ev.push({ at: end, dir: 'out', gate: TURNSTILES[1], cam: true });
  return { night, events: ev, from: d.getTime() - (night ? 6 : 0) * 3600e3, to: d.getTime() + 24 * 3600e3 };
}

/** СКУД-тың уақыт белдеуі (ел бойынша) + ЛО */
export function skudZone(cc) {
  return COUNTRY_TZ[cc] || 'UTC+3';
}

// ---------- Списание тізбегі (демо): Списан на 123 -> Пересписан на 124 -> Аннулирован ----------
/** woEvents(seed, cc) -> 1-3 детерминді оқиға: {kind: wo|rewo|annul|income, to:{id?,code?,name?}, amount, cc, at, by} */
export function woEvents(seed, cc) {
  const r = rng(hashStr('wo' + seed));
  const o = OFFICES.find((x) => x.cc === cc) || pick(r, OFFICES);
  const amount = int(r, 6, 120) * 100;
  const base = NOW() - int(r, 2, 40) * 864e5;
  const n = 1 + int(r, 0, 2);
  const ev = [];
  const empId = () => String(int(r, 4000000, 6999999));
  const codes = [
    { code: 'PPV', name: 'Партнёрский ПВЗ' },
    { code: 'FPV', name: 'Фирменный ПВЗ' },
    { code: 'SEL', name: 'Продавец' },
    { code: 'WBD', name: 'Доставка WB' },
    { code: 'AWH', name: 'Администрация блока' },
  ];
  const first = r() < 0.7 ? { id: empId(), cc: o.cc } : pick(r, codes);
  ev.push({ kind: 'wo', to: first, amount, cc: o.cc, at: base, by: person(int(r, 1200000, 1299999), o).short });
  if (n >= 2) {
    const second = r() < 0.6 ? { id: empId(), cc: o.cc } : pick(r, codes);
    ev.push({ kind: 'rewo', to: second, amount, cc: o.cc, at: base + int(r, 4, 30) * 3600e3, by: person(int(r, 1200000, 1299999), o).short });
  }
  if (n >= 3) {
    const k = r() < 0.65 ? 'annul' : 'income';
    ev.push({ kind: k, to: null, amount, cc: o.cc, at: ev[ev.length - 1].at + int(r, 5, 48) * 3600e3, by: person(int(r, 1200000, 1299999), o).short });
  }
  return ev;
}
