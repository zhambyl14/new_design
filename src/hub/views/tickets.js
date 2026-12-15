// «Работа с тикетами» — iMag Платформаның басты беті (демо, ТЗ стр. 14-25): реестр, карточка тикета, «Товары в тикете»,
// перенаправление / смена виновного / закрытие, история действий, контроль SLA и ограничения по странам.
// Деректер — hub/demo.js (ойдан шығарылған). Ештеңе wbjob-ке кетпейді.
import { attachCalendar, closeLens, fill, flag, h, icon, lens, motionOn, toast } from '../core.js';
import { countUp } from '../fx.js';
import * as D from '../demo.js';
import { avatar, countryBlock, denyModal, infoModal, money as pmoney, personBadge, tareBadge, woChain } from '../people.js';

// ---------- ортақ көмекшілер ----------
const p2 = (n) => String(n).padStart(2, '0');
const dt = (ms) => {
  const d = new Date(ms);
  return `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
};
const dts = (ms) => `${dt(ms)}:${p2(new Date(ms).getSeconds())}`;
const hms = (ms) => dts(ms).slice(11);
const HR = 3600e3;
const pick = (r, a) => a[Math.floor(r() * a.length)];
const int = (r, a, b) => a + Math.floor(r() * (b - a + 1));
const SYS = { id: '', name: 'Система', short: 'Система', sys: true };
const role = () => D.access();
const isLin = () => role() === 'lin';
const canConfirm = () => role() !== 'lin';
const grpOf = (cc) => D.GROUPS.find((g) => g.cc === cc) || { id: 'rev-' + cc, cc, label: 'Ревизия ' + (D.COUNTRIES[cc] || cc) };
const demoNote = () => h('div.demo-note', icon('info', 14), 'Демо-режим: данные условные, для визуализации. Никакие действия не уходят в wbjob.');

/** Сома + валюта + жалауша (people.money -> core.money) */
const pm = (v, cc) => pmoney(v, cc);

/** История действий: таблица без горизонтального скролла */
function auditCard(tk) {
  const rows = [...tk.audit].sort((a, b) => b.at - a.at);
  return h(
    'section.card.spot.tx-hist',
    h('header.tx-gh', h('div.tx-gt', h('h3', icon('history', 16), 'История тикета'), h('small.muted', 'Кто, когда и что сделал: полный путь от создания до закрытия'))),
    h(
      'div.tx-hscroll',
      h(
        'table.tx-aud-t',
        { 'data-nofilter': '' },
        h('thead', h('tr', ['Дата и время', 'Кто', 'Действие', 'Описание'].map((x) => h('th', x)))),
        h(
          'tbody',
          rows.map((a) => {
            const [ic, tone] = AUD[a.kind] || AUD.comment;
            return h('tr.ax-' + tone, h('td.nw', dts(a.at)), h('td', h('b', a.who?.name || 'Система')), h('td.nw', h('span.ax-pill', icon(ic, 13), AUDL[a.kind] || a.kind)), h('td.ax-d', a.text));
          }),
        ),
      ),
    ),
  );
}
const chainBlock = (tk) => h('div.tx-chain', h('div.tx-chain-h', icon('refresh', 14), h('b', 'Цепочка списания'), h('small', 'Кому списано и каждое пересписание: дата, автор, сумма')), woChain(tk.chain, { cc: tk.cc }));

export function ava(p, size = 32) {
  return avatar(p, size);
}

// валюта по стране (ТЗ: BYN, KZT, RUB, KGS, AMD, TJS, UZS, GEL); k — курс к BYN
const CUR = { by: ['BYN', 1], kz: ['KZT', 150], ru: ['RUB', 28], kg: ['KGS', 30], am: ['AMD', 130], tj: ['TJS', 3.4], uz: ['UZS', 3900], ge: ['GEL', 0.9] };
const money = (v, cur) => {
  const small = ['BYN', 'GEL', 'TJS'].includes(cur);
  return v.toLocaleString('ru-RU', { minimumFractionDigits: 0, maximumFractionDigits: small ? 2 : 0 }) + ' ' + cur;
};
const TYPES = ['Сотрудник', 'ПВЗ', 'Перевозчик', 'Продавец', 'Блок'];
const TARE_TYPES = ['TBX', 'CON', 'MPB', 'PLT', 'BOX']; // аббревиатуры типов тары
const ITEMS = ['Сумка через плечо большая тканевая', 'Коврик придверный резиновый', 'Лампа настольная LED', 'Шторы блэкаут 2 шт', 'Подушка ортопедическая', 'Вешалка напольная металлическая', 'Наушники беспроводные', 'Кроссовки мужские', 'Термос 1 л', 'Чехол для телефона', 'Набор кастрюль 6 предметов', 'Кофемолка электрическая', 'Пуховик женский', 'Игрушка мягкая медведь 60 см'];
const CONCL = [
  'Вина сотрудника подтверждена по камере: товар не вложен в тару, пример вложенного ШК найден.',
  'Товар вложен в тару и отгружен, этап утери в другой группе. Фактура приложена.',
  'Пример ШК дошёл до ПВЗ в той же таре. Неразложенный товар на ПВЗ.',
];
const VERDICTS = [
  { id: 'keep', label: 'Оставить на сотруднике', sub: 'Вина подтверждена: товар не вложен / не передан', tone: 'alarm', tpl: 'Вина сотрудника подтверждена по камере: товар не вложен в тару {tare}, пример вложенного ШК {ex}.' },
  { id: 'pvz', label: 'Перевесить на ПВЗ', sub: 'Пример дошёл до ПВЗ в той же таре', tone: 'arrive', tpl: 'Неразложенный товар на ПВЗ. Номер передачи {tare}, стикер {ex}.' },
  { id: 'cancel', label: 'На аннулирование', sub: 'Товар продан / оприходован', tone: 'route', tpl: 'Товар был продан, стикер имеет статус продажи. Прошу провести аннулирование.' },
  { id: 'carrier', label: 'Списать на перевозчика', sub: 'Тара не доехала до ПВЗ', tone: 'sold', tpl: 'Коробка {tare} не доехала до ПВЗ, вина перевозчика подтверждена по видео.' },
];
const VERD_ID = { 'Оставить на сотруднике': 'keep', 'Перевесить на ПВЗ': 'pvzmove', 'На аннулирование': 'cancel', 'Списать на перевозчика': 'carrier' };
const REASONS = ['Необходим разбор на своём ЛО', 'Этап утери в другой стране', 'Нет доступа к видеоматериалу', 'Товар отгружен в другой контур', 'Другое'];
const GUILTY_REASONS = ['Ошибочно определён виновный', 'Найден фактический исполнитель по камере', 'Этап утери на другом участке', 'Другое'];

// ---------- дерек: тикетті байыту (бір рет, ID бойынша детерминді) ----------
const ev = (at, who, kind, text, extra) => ({ at, who, kind, text, extra });
function histFor(r, pickAt, office, tare, viol) {
  const rows = [];
  let t = pickAt - int(r, 30, 90) * 60e3;
  const add = (code, desc, mx, tr, who, d) => {
    t += d;
    rows.push({ at: t, code, desc, mx, tare: tr, emp: who, office });
  };
  const o3 = office.short.slice(0, 3).toUpperCase();
  add('MVC', 'Обмер на МВК', 'МВК 2', '', viol, int(r, 5, 60) * 60e3);
  add('PAP', 'Предсортирован после сборки', 'Пред сортировка МП ' + o3 + '.4', '', D.person(1300001 + int(r, 0, 9), office), int(r, 5, 60) * 60e3);
  add('SMS', 'Отсортирован в СЦ', 'Сортировка в коробки ' + o3 + '.6', tare, viol, int(r, 20, 50) * 60e3);
  add('', 'Выход с КС', 'Сортировка в коробки', tare, viol, int(r, 5, 60) * 60e3);
  add('', 'Погружен в машину', 'Отгрузка', tare, D.person(1300002, office), int(r, 2, 6) * HR);
  add('WOG', 'Списан', 'Инвентаризация', '', D.person(1300003, office), int(r, 20, 60) * HR);
  return rows;
}
function enrich(tk) {
  if (tk._x) return tk;
  tk._x = 1;
  const r = D.rng((+tk.id || 7) * 7 + 3);
  const now = Date.now();
  const cc = tk.office.cc;
  const [cur, k] = CUR[cc] || CUR.by;
  const T = D.team();
  const me = D.me();
  tk.cc = cc;
  tk.groupCc = cc;
  tk.line = r() < 0.55 ? 2 : 1;
  tk.type = pick(r, TYPES);
  tk.cur = cur;
  tk.k = k;
  tk.tareType = tk.kind.id === 'box' ? 'TBX' : tk.kind.id === 'net' || tk.kind.id === 'presort' ? 'CON' : pick(r, TARE_TYPES);
  tk.sum = Math.round((tk.shks.reduce((a, s) => a + s.price, 0) / 150) * k * (k < 5 ? 100 : 1)) / (k < 5 ? 100 : 1);
  tk.prevExec = [];
  tk.facts = [];
  if (tk.status === 'work' && r() < 0.4) tk.created = Math.min(tk.created, now - int(r, 60, 98) * HR);
  if (tk.status !== 'closed' && r() < 0.12) tk.created = now - int(r, 98, 120) * HR; // просрочен
  tk.deadline = tk.created + 96 * HR;
  const pool = T.all.filter((x) => x.cc === cc && x.role !== 'curator');
  const rest = pool.length ? pool : T.all;
  if (tk.status === 'new') tk.executor = null;
  else if (tk.status === 'closed') tk.executor = r() < 0.4 ? me : pick(r, rest);
  else tk.executor = tk.line2 === 'Вы' && r() < 0.5 ? me : pick(r, rest);
  tk.line2 = tk.executor ? tk.executor.short : '';
  if (tk.status !== 'new') tk.takenAt = Math.min(now - 600e3, tk.created + int(r, 1, 20) * HR);
  if (tk.status === 'closed') {
    tk.closedAt = Math.min(now - 300e3, tk.takenAt + int(r, 1, 9) * HR);
    tk.concl = pick(r, CONCL);
    tk.verdict = pick(r, VERDICTS).label;
    tk.finalSum = tk.sum;
  }
  tk.shks.forEach((s) => {
    s.check = tk.status === 'closed' ? 'ok' : r() < 0.25 ? 'ok' : 'pending';
    s.priceC = Math.round(((s.price / 150) * k) * 100) / 100;
    // WOG тикет құрылғаннан кейін болмауы керек: тарихты ауыстырамыз
    const w = (s.hist || []).find((x) => x.code === 'WOG');
    if (w && w.at > tk.created - 120e3) {
      const d = w.at - (tk.created - 300e3);
      s.hist.forEach((x) => (x.at -= d));
      if (s.lastPick) s.lastPick.at -= d;
    }
  });
  {
    const w = (tk.shks[0].hist || []).find((x) => x.code === 'WOG');
    const wogAt = w ? w.at : tk.created - 300e3;
    tk.chain = [];
    if (r() < 0.35) {
      const pre = D.person(1300040 + int(r, 0, 40), tk.office);
      tk.chain.push({ kind: 'wo', to: { id: pre.id, cc }, amount: tk.sum, cc, at: wogAt, by: 'Система' });
      tk.chain.push({ kind: 'rewo', to: { id: tk.viol.id, cc: tk.viol.cc }, amount: tk.sum, cc, at: wogAt + int(r, 2, 20) * HR, by: pick(r, rest).short });
    } else tk.chain.push({ kind: 'wo', to: { id: tk.viol.id, cc: tk.viol.cc }, amount: tk.sum, cc, at: wogAt, by: 'Система' });
    if (tk.status === 'closed') {
      const e = chainFor(tk, VERD_ID[tk.verdict] === 'pvzmove' ? 'pvzmove' : VERD_ID[tk.verdict], tk.closedAt || Date.now() - 600e3, (tk.executor || me).short);
      if (e) tk.chain.push(e);
    }
  }
  tk.audit = [ev(tk.created, SYS, 'create', 'Тикет создан автоматически: списание при инвентаризации (WOG)')];
  tk.comments.filter((c) => !c.sys).forEach((c) => tk.audit.push(ev(c.at, { name: c.who, short: c.who }, 'comment', c.text)));
  if (tk.takenAt) tk.audit.push(ev(tk.takenAt, tk.executor, 'take', 'Тикет взят в работу, исполнитель зафиксирован'));
  if (tk.closedAt) tk.audit.push(ev(tk.closedAt, tk.executor, 'close', `Закрыт: ${tk.verdict}. Заключение: ${tk.concl}`));
  tk.audit.sort((a, b) => a.at - b.at);
  return tk;
}
const all = () => D.tickets().map(enrich);
const visible = (tk) => role() === 'curator' || role() === 'head' || tk.cc === D.contour() || tk.groupCc === D.contour();
const slaMs = (tk) => tk.deadline - Date.now();
const isHot = (tk) => tk.status !== 'closed' && slaMs(tk) < 12 * HR;
const isLong = (tk) => (tk.status === 'work' || tk.status === 'pinned') && tk.takenAt && Date.now() - tk.takenAt > 48 * HR;

function log(tk, kind, text, extra) {
  tk.audit.push(ev(Date.now(), D.me(), kind, text, extra));
}
function setExec(tk, p) {
  tk.executor = p;
  tk.line2 = p ? p.short : '';
}

// ---------- SLA (тірі) ----------
function leftTxt(ms) {
  const s = Math.abs(Math.round(ms / 1000));
  return `${Math.floor(s / 3600)}:${p2(Math.floor((s % 3600) / 60))}:${p2(s % 60)}`;
}
function liveTimers(root) {
  const tick = () => {
    for (const el of root.querySelectorAll('[data-dl]')) {
      const ms = +el.dataset.dl;
      const rest = ms - Date.now();
      const tx = el.querySelector('.sla-t');
      if (tx) tx.textContent = rest < 0 ? 'Просрочен ' + leftTxt(rest) : leftTxt(rest) + ' осталось';
      const bar = el.querySelector('.sla-b i');
      if (bar) bar.style.width = (rest < 0 ? 100 : Math.max(2, Math.min(100, (rest / (96 * HR)) * 100))) + '%';
      el.classList.toggle('hot', rest >= 0 && rest < 12 * HR);
      el.classList.toggle('over', rest < 0);
    }
  };
  tick();
  const id = setInterval(tick, 1000);
  return () => clearInterval(id);
}
const sla = (tk) =>
  tk.status === 'closed'
    ? h('span.sla.done', icon('check', 13), 'Закрыт ' + dt(tk.closedAt).slice(0, 10))
    : h('span.sla', { dataset: { dl: tk.deadline } }, h('span.sla-t', leftTxt(slaMs(tk))), h('span.sla-b', h('i')));

const kindBadge = (k) => h('span.dkind', { style: { '--k': k.color } }, h('b', k.no), k.label);
const statusChip = (st) => h('span.dst.st-' + st, D.STATUS_LABEL[st]);
const execCell = (p, size = 26) => (p ? h('span.dwho', avatar(p, size), h('span.dwho-t', h('b', flag(p.cc), ' ', p.short), h('small', D.ROLES[p.role]?.short || 'Специалист'))) : h('span.tx-free', icon('user', 13), 'Не назначен'));
const violBadge = (p, size = 26) => personBadge(p.id, { name: p.short || p.name, cc: p.cc, photo: true, size });

// ---------- форма-көмекшілер ----------
const sel = (opts, val) => {
  const s = h('select.select.tx-sel', opts.map((o) => (Array.isArray(o) ? h('option', { value: o[0] }, o[1]) : h('option', { value: o }, o))));
  if (val != null) s.value = val;
  return s;
};
const fld = (label, ctl, { req, hint, cls = '' } = {}) => h('label.tx-f' + cls, h('span.tx-fl', label, req ? h('i.req', '*') : null), ctl, hint ? h('small.tx-fh', hint) : null);
const ta = (ph, rows = 4) => h('textarea.input.tx-ta', { rows, placeholder: ph });

/** Фактура: ссылки (видео, скрин, Яндекс Диск) и файлы; в демо файлы хранятся только по имени */
function factsInput() {
  const items = [];
  const list = h('div.tx-fchips');
  const link = h('input.input', { placeholder: 'Ссылка: видео, скриншот, Яндекс Диск' });
  const fileIn = h('input', { type: 'file', multiple: true, hidden: true });
  const addBtn = h('button.btn.btn-sm', { type: 'button', on: { click: () => add(link.value.trim(), 'link') } }, icon('link', 13), 'Добавить ссылку');
  const el = h('div.tx-facts', h('div.tx-fadd', link, addBtn, h('button.btn.btn-sm', { type: 'button', on: { click: () => fileIn.click() } }, icon('plus', 13), 'Файл'), fileIn), list);
  const paint = () => {
    fill(list, items.map((f, i) => h('span.tx-fchip.k-' + f.kind, icon(f.kind === 'file' ? 'package' : 'link', 12), f.name, h('button', { type: 'button', title: 'Убрать', on: { click: () => (items.splice(i, 1), paint(), el.dispatchEvent(new Event('change', { bubbles: true }))) } }, icon('x', 11)))));
  };
  function add(name, kind) {
    if (!name || items.some((x) => x.name === name)) return;
    items.push({ name, kind });
    link.value = '';
    paint();
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  link.addEventListener('keydown', (e) => e.key === 'Enter' && (e.preventDefault(), add(link.value.trim(), 'link')));
  fileIn.addEventListener('change', () => ([...fileIn.files].forEach((f) => add(f.name, 'file')), (fileIn.value = '')));
  paint();
  return { el, items: () => items.slice(), flush: () => add(link.value.trim(), 'link') };
}

/** Диалог: required өрістер толмайынша «submit» өшік (ТЗ p18/p19) */
function modal({ title, ic = 'ticket', tone, sub, body, submit, valid, onSubmit, note }) {
  const back = h('div.tkd-back');
  const close = () => {
    document.removeEventListener('keydown', onKey);
    back.classList.add('out');
    setTimeout(() => back.remove(), 200);
  };
  const onKey = (e) => e.key === 'Escape' && close();
  const btn = h('button.btn.btn-primary', { type: 'button' }, icon(ic === 'ticket' ? 'check' : ic, 15), submit);
  btn.disabled = true;
  const chk = () => (btn.disabled = !valid());
  btn.addEventListener('click', () => !btn.disabled && onSubmit(close, btn));
  const dlg = h(
    'div.tkd.tx-dlg' + (tone ? '.t-' + tone : ''),
    { role: 'dialog' },
    h('h3', icon(ic, 18), title),
    sub ? h('p.muted.tx-sub', sub) : null,
    body,
    note ? h('div.tx-note', icon('info', 14), note) : null,
    h('div.tkd-f', h('button.btn.btn-ghost', { type: 'button', on: { click: close } }, 'Отмена'), btn),
  );
  dlg.addEventListener('input', chk);
  dlg.addEventListener('change', chk);
  back.append(dlg);
  back.addEventListener('pointerdown', (e) => e.target === back && close());
  document.addEventListener('keydown', onKey);
  document.body.append(back);
  chk();
  return { close, chk, dlg };
}

// ---------- «Закрепить за…» (старший / куратор) ----------
function assignMenu(anchor, tk, done) {
  const T = D.team();
  let people = [...T.seniors, ...T.emps];
  if (role() === 'senior') people = people.filter((p) => p.cc === D.contour());
  const q = h('input.input.input-sm', { placeholder: 'Поиск сотрудника…' });
  const list = h('div.asg-list');
  const paint = () => {
    const s = q.value.trim().toLowerCase();
    fill(
      list,
      people
        .filter((p) => !s || (p.name + p.id).toLowerCase().includes(s))
        .map((p) =>
          h(
            'button.asg-it',
            {
              type: 'button',
              on: {
                click: () => {
                  setExec(tk, p);
                  if (tk.status === 'new') tk.status = 'pinned';
                  log(tk, 'assign', `Тикет закреплён за исполнителем: ${p.name}`);
                  closeLens();
                  D.emitTickets();
                  toast(`Тикет ${tk.id} закреплён за ${p.short}`, 'ok');
                  done?.();
                },
              },
            },
            avatar(p, 26),
            h('span', h('b', flag(p.cc), ' ', p.name), h('small', `${D.ROLES[p.role].short} · ${p.office.short} · сегодня ${p.today}`)),
            h('i.on-dot' + (p.online ? '.on' : '')),
          ),
        ),
    );
  };
  q.addEventListener('input', paint);
  paint();
  lens(anchor, h('div.asg', h('h6', icon('users', 14), 'Закрепить тикет за сотрудником'), q, list), { side: 'bottom' });
  setTimeout(() => q.focus(), 30);
}

// ============================================================
//  ПВЗ-тикеттер: «Тикеты ПВЗ» және «Тикеты ПВЗ (брак)» (демо-деректер, ID бойынша детерминді)
// ============================================================
const SECS = [
  { id: 'lo', label: 'Тикеты ЛО (2-я линия)', sub: 'Списания, утери, разбор по ШК и таре', icon: 'ticket' },
  { id: 'pvz', label: 'Тикеты ПВЗ', sub: 'Обращения пунктов выдачи и клиентов', icon: 'pin' },
  { id: 'defect', label: 'Тикеты ПВЗ (брак)', sub: 'Заявки на брак с фото от ПВЗ', icon: 'alert' },
];
const STREETS = ['ул. Ленина', 'пр. Мира', 'ул. Советская', 'ул. Центральная', 'пр. Независимости', 'ул. Победы', 'ул. Гагарина', 'ул. Садовая'];
const PVZ_REASONS = ['Клиент не получил заказ: товар не поступил на ПВЗ', 'Недовложение: в коробке не тот товар', 'Пересорт: выдан другой товар', 'Потерян на ПВЗ при приёмке', 'Товар не вернулся на склад после отказа клиента', 'Расхождение по количеству в отгрузке'];
const DEFECT_TYPES = ['Повреждена упаковка', 'Следы эксплуатации', 'Брак шва / поломка', 'Некомплект', 'Не соответствует описанию', 'Бой / трещины'];
const PVZ_VERDICTS = [
  { id: 'keep', label: 'Оставить на ПВЗ', sub: 'Вина ПВЗ подтверждена по приёмке', tpl: 'Вина ПВЗ подтверждена: товар принят по акту, при выдаче не найден.' },
  { id: 'emp', label: 'Пересписать на сотрудника СЦ', sub: 'Этап утери на СЦ, фактура приложена', tpl: 'Товар не вложен в тару на СЦ, пример вложенного ШК приложен. Пересписываем на сотрудника.' },
  { id: 'carrier', label: 'Списать на перевозчика', sub: 'Тара не доехала до ПВЗ', tpl: 'Тара не доехала до ПВЗ, вина перевозчика подтверждена по видео.' },
  { id: 'cancel', label: 'Аннулировать списание', sub: 'Товар найден / продан', tpl: 'Товар найден на ПВЗ, списание аннулируется.' },
];
const DEFECT_VERDICTS = [
  { id: 'seller', label: 'Брак подтверждён: вернуть продавцу', sub: 'Заводской брак по фото', tpl: 'Брак подтверждён по фото ПВЗ. Списание на продавца.' },
  { id: 'pvz', label: 'Списать на ПВЗ', sub: 'Повреждение при хранении или выдаче', tpl: 'Повреждение возникло на ПВЗ, фото до выдачи отсутствует.' },
  { id: 'carrier', label: 'Списать на перевозчика', sub: 'Повреждение в пути', tpl: 'Повреждение упаковки при перевозке, акт приёмки с замечаниями приложен.' },
  { id: 'cancel', label: 'Брак не подтверждён: аннулировать', sub: 'Дефект не виден на фото', tpl: 'Брак не подтверждён по представленным фото, списание аннулируется.' },
];
const HOLDERS = { 'Сотрудник СЦ': 'EMP', 'ПВЗ': 'PVZ', 'Перевозчик': 'DRV', 'Продавец': 'SEL' };

let PVZ_DB = null;
let pvzSeq = 0;
function mkPvz(sec, seed, st) {
  const id = String(seed);
  const r = D.rng(seed);
  const now = Date.now();
  const office = pick(r, D.OFFICES);
  const cc = office.cc;
  const [cur, k] = CUR[cc] || CUR.by;
  const town = office.short.split(' ')[0];
  const T = D.team();
  const pool = T.all.filter((x) => x.cc === cc && x.role !== 'curator');
  const rest = pool.length ? pool : T.all;
  const me = D.me();
  const created = now - int(r, 2, 80) * HR - int(r, 0, 59) * 60e3;
  const price = int(r, 900, 24000);
  const small = k < 5;
  const sum = Math.round((price / 150) * k * (small ? 100 : 1)) / (small ? 100 : 1);
  const pvzType = r() < 0.6 ? 'PPV' : 'FPV';
  const pvz = { id: String(int(r, 50100000, 50999999)), type: pvzType, typeName: pvzType === 'PPV' ? 'Партнёрский ПВЗ' : 'Фирменный ПВЗ', addr: `${town}, ${pick(r, STREETS)} ${int(r, 1, 120)}` };
  const clientF = pick(r, ['Анна', 'Елена', 'Мария', 'Ольга', 'Дмитрий', 'Сергей', 'Айгерим', 'Нурлан']);
  const client = { name: `${clientF} ${pick(r, ['К.', 'М.', 'Т.', 'Л.', 'В.', 'Ж.'])}`, phone: `+${cc === 'kz' || cc === 'ru' ? 7 : cc === 'by' ? 375 : 374} *** ***-${int(r, 10, 99)}-${int(r, 10, 99)}` };
  const tk = {
    id,
    sec,
    status: st,
    created,
    deadline: created + 96 * HR,
    cc,
    groupCc: cc,
    office,
    pvz,
    client,
    shk: String(int(r, 50000000000, 60999999999)),
    name: pick(r, ITEMS),
    price,
    sum,
    cur,
    k,
    tare: String(int(r, 5000000000, 5999999999)),
    reason: sec === 'pvz' ? pick(r, PVZ_REASONS) : pick(r, DEFECT_TYPES),
    defect: sec === 'defect' ? pick(r, DEFECT_TYPES) : '',
    photos: sec === 'defect' ? int(r, 2, 4) : 0,
    seed: seed,
    prevExec: [],
    facts: [],
    comments: [{ who: 'Система', at: created, text: sec === 'pvz' ? 'Тикет создан по обращению ПВЗ.' : 'Заявка на брак создана ПВЗ: фото приложены.', sys: true }],
    priority: r() < 0.2,
    line: 2,
    pending: null,
    redirected: 0,
  };
  if (st === 'work' && r() < 0.4) tk.created = Math.min(tk.created, now - int(r, 60, 98) * HR);
  if (st !== 'closed' && r() < 0.12) tk.created = now - int(r, 98, 120) * HR;
  tk.deadline = tk.created + 96 * HR;
  tk.executor = st === 'new' ? null : st === 'closed' ? (r() < 0.4 ? me : pick(r, rest)) : r() < 0.4 ? me : pick(r, rest);
  tk.line2 = tk.executor ? tk.executor.short : '';
  if (st !== 'new') tk.takenAt = Math.min(now - 600e3, tk.created + int(r, 1, 20) * HR);
  tk.chain = [{ kind: 'wo', to: { code: pvz.type, name: `${pvz.typeName} ${pvz.id}` }, amount: sum, cc, at: tk.created - int(r, 2, 6) * HR, by: 'Система' }];
  if (r() < 0.3) tk.chain.push({ kind: 'rewo', to: { code: 'SEL', name: 'Продавец' }, amount: sum, cc, at: tk.created - HR, by: pick(r, rest).short });
  tk.audit = [ev(tk.created, SYS, 'create', sec === 'pvz' ? 'Тикет создан автоматически по обращению ПВЗ' : 'Заявка на брак принята от ПВЗ, фото загружены')];
  if (tk.takenAt) tk.audit.push(ev(tk.takenAt, tk.executor, 'take', 'Тикет взят в работу, исполнитель зафиксирован'));
  if (st === 'closed') {
    const vs = sec === 'pvz' ? PVZ_VERDICTS : DEFECT_VERDICTS;
    const v = pick(r, vs);
    tk.closedAt = Math.min(now - 300e3, tk.takenAt + int(r, 1, 9) * HR);
    tk.verdict = v.label;
    tk.concl = v.tpl;
    tk.finalSum = v.id === 'cancel' ? 0 : sum;
    const e = chainFor(tk, v.id, tk.closedAt, tk.executor.short);
    if (e) tk.chain.push(e);
    tk.audit.push(ev(tk.closedAt, tk.executor, 'close', `Закрыт: ${v.label}. Заключение: ${v.tpl}`));
  }
  return tk;
}
function chainFor(tk, vid, at, by) {
  if (vid === 'pvzmove') return { kind: 'rewo', to: { code: 'FPV', name: 'Фирменный ПВЗ' }, amount: tk.sum, cc: tk.cc, at, by };
  if (vid === 'cancel') return { kind: 'annul', to: null, amount: tk.sum, cc: tk.cc, at, by };
  if (vid === 'carrier') return { kind: 'rewo', to: { code: 'DRV', name: 'Перевозчик' }, amount: tk.sum, cc: tk.cc, at, by };
  if (vid === 'seller') return { kind: 'rewo', to: { code: 'SEL', name: 'Продавец' }, amount: tk.sum, cc: tk.cc, at, by };
  if (vid === 'emp') return { kind: 'rewo', to: { id: String(1300500 + (+tk.id % 90)), cc: tk.cc }, amount: tk.sum, cc: tk.cc, at, by };
  return null;
}
function pvzDb() {
  if (PVZ_DB) return PVZ_DB;
  PVZ_DB = [];
  const sts = ['work', 'new', 'pinned', 'new', 'closed', 'new', 'work', 'new', 'closed', 'new', 'pinned', 'new', 'closed', 'new'];
  sts.forEach((st, i) => PVZ_DB.push(mkPvz('pvz', 7140200 + i * 37, st)));
  sts.slice(0, 12).reverse().forEach((st, i) => PVZ_DB.push(mkPvz('defect', 7260100 + i * 41, st)));
  return PVZ_DB;
}
const findPvz = (id) => pvzDb().find((x) => x.id === String(id)) || null;
function takePvz(sec) {
  const mine = pvzDb().filter((x) => x.sec === sec && (x.status === 'pinned' || x.status === 'work')).length;
  if (mine >= 4) return { ok: false, why: 'У вас уже 4 тикета в работе: закройте один, чтобы получить новые' };
  const got = [];
  for (let i = 0; i < 2; i++) {
    pvzSeq += 13;
    const tk = mkPvz(sec, (sec === 'pvz' ? 7149000 : 7269000) + pvzSeq, 'pinned');
    tk.created = Date.now() - 60e3 * (i + 1);
    tk.deadline = tk.created + 96 * HR;
    tk.executor = D.me();
    tk.line2 = tk.executor.short;
    tk.takenAt = null;
    tk.fresh = true;
    tk.audit = [ev(tk.created, SYS, 'create', 'Тикет получен из очереди'), ev(tk.created, D.me(), 'assign', 'Тикет закреплён автоматически')];
    pvzDb().unshift(tk);
    got.push(tk);
  }
  return { ok: true, got };
}

// ============================================================
//  РЕЕСТР
// ============================================================
const secData = (sec) => (sec === 'lo' ? all() : pvzDb().filter((x) => x.sec === sec));
const hayOf = (tk) => `${tk.id} ${tk.tare} ${tk.viol ? tk.viol.id + ' ' + tk.viol.name : ''} ${tk.pvz ? tk.pvz.id + ' ' + tk.pvz.addr : ''} ${tk.shk || ''} ${tk.executor?.name || ''} ${(tk.shks || []).map((s) => s.shk).join(' ')}`.toLowerCase();
const moneyCell = (tk) => {
  const closed = tk.status === 'closed';
  const v = closed ? tk.finalSum : tk.sum;
  const n = tk.chain ? tk.chain.filter((x) => x.kind !== 'annul').length : 0;
  return h('span.tx-sum', pm(v, tk.cc), h('small', closed ? (v === 0 ? 'аннулировано' : 'итог') : 'к списанию', n > 1 ? h('i.tx-rech', { title: 'Пересписано: ' + (n - 1) + ' раз' }, icon('refresh', 10), String(n - 1)) : null));
};
const idCell = (tk) =>
  h('span.tx-num', h('span.tx-cf', flag(tk.cc)), h('span.tx-nt', h('span.tx-idl', h('a.tx-id', { href: '#/ticket/' + tk.id }, tk.id), tk.priority ? h('i.prio-dot', { title: 'Приоритет' }) : null, tk.redirected ? h('i.tx-redir', { title: 'Перенаправлен' }, icon('arrow', 11)) : null), h('small', D.COUNTRIES[tk.cc])));
const dateCell = (tk) => h('span.tx-date', h('b', dt(tk.created).slice(0, 10)), h('small', dt(tk.created).slice(11)));
const pvzCell = (tk) => h('span.tx-pvz', h('b', tk.pvz.id), h('small', `${tk.pvz.type} · ${tk.pvz.addr}`));
const itemCell = (tk) => h('span.tx-item', h('b', tk.name), h('small', h('a.code', { href: '#/shk/' + tk.shk, target: '_blank', rel: 'noopener', onclick: (e) => e.stopPropagation() }, tk.shk)));
const COLS = {
  lo: [
    { l: 'Тикет · страна разбора', pri: 0, r: idCell },
    { l: 'Статус', pri: 0, f: 1, r: (tk) => statusChip(tk.status) },
    { l: 'SLA', pri: 2, r: sla },
    { l: 'Линия', pri: 5, f: 1, r: (tk) => h('span.tx-line.l' + tk.line, tk.line + ' линия') },
    { l: 'Создан', pri: 4, r: dateCell },
    { l: 'ID нарушителя', pri: 0, r: (tk) => personBadge(tk.viol.id, { name: tk.viol.short, cc: tk.viol.cc, at: tk.created }) },
    { l: 'Сумма списания', pri: 0, r: moneyCell },
    { l: 'Тип списания', pri: 3, f: 1, r: (tk) => h('span.tx-type', h('b', tk.type), h('small', `${tk.shks.length} ШК · ${tk.tareType}`)) },
    { l: 'Исполнитель', pri: 1, f: 1, r: (tk) => execCell(tk.executor, 24) },
  ],
  pvz: [
    { l: 'Тикет · страна разбора', pri: 0, r: idCell },
    { l: 'Статус', pri: 0, f: 1, r: (tk) => statusChip(tk.status) },
    { l: 'SLA', pri: 2, r: sla },
    { l: 'Создан', pri: 5, r: dateCell },
    { l: 'ПВЗ', pri: 0, f: 1, r: pvzCell },
    { l: 'Клиент', pri: 4, r: (tk) => h('span.tx-type', h('b', tk.client.name), h('small', tk.client.phone)) },
    { l: 'Товар', pri: 1, r: itemCell },
    { l: 'Причина обращения', pri: 3, f: 1, r: (tk) => h('span.tx-reason', tk.reason) },
    { l: 'Сумма списания', pri: 0, r: moneyCell },
    { l: 'Исполнитель', pri: 2, f: 1, r: (tk) => execCell(tk.executor, 24) },
  ],
  defect: [
    { l: 'Тикет · страна разбора', pri: 0, r: idCell },
    { l: 'Статус', pri: 0, f: 1, r: (tk) => statusChip(tk.status) },
    { l: 'SLA', pri: 2, r: sla },
    { l: 'Создан', pri: 5, r: dateCell },
    { l: 'ПВЗ', pri: 5, f: 1, r: pvzCell },
    { l: 'Товар', pri: 1, r: itemCell },
    { l: 'Вид брака', pri: 0, f: 1, r: (tk) => h('span.tx-defect', icon('alert', 12), tk.defect) },
    { l: 'Фото', pri: 2, r: (tk) => h('span.tx-phs', Array.from({ length: Math.min(tk.photos, 3) }, (_, i) => h('i.tx-ph', { style: { '--h': (tk.seed * 7 + i * 53) % 360 } }, icon('image', 12))), tk.photos > 3 ? h('small', '+' + (tk.photos - 3)) : null) },
    { l: 'Сумма списания', pri: 0, r: moneyCell },
    { l: 'Исполнитель', pri: 2, f: 1, r: (tk) => execCell(tk.executor, 24) },
  ],
};

export function render(outlet, params, query, ctx) {
  ctx.title('Работа с тикетами');
  const S = { sec: SECS.some((s) => s.id === query?.get?.('s')) ? query.get('s') : 'lo', q: '', cc: '', st: '', ex: '', long: false, hot: false, from: 0 };
  const limited = role() === 'lin' || role() === 'senior';
  if (limited) S.cc = D.contour();
  const statsEl = h('div.tk-stats');
  const secsEl = h('div.tx-secs', { role: 'tablist' });
  const filtersEl = h('div.tx-filters');
  const longEl = h('div.tx-long');
  const listEl = h('div.tx-list');
  const heroP = h('p');
  const upd = h(
    'button.btn.btn-primary.tk-upd',
    {
      type: 'button',
      on: {
        click: (e) => {
          const b = e.currentTarget;
          b.classList.add('spin');
          setTimeout(() => {
            b.classList.remove('spin');
            const res = S.sec === 'lo' ? D.takeFromQueue() : takePvz(S.sec);
            if (!res.ok) return toast(res.why, 'alarm');
            if (limited) {
              res.got.forEach((tk) => {
                const o = D.OFFICES.filter((x) => x.cc === D.contour());
                if (o.length) {
                  tk.office = o[Math.floor(Math.random() * o.length)];
                  tk.cc = tk.groupCc = tk.office.cc;
                  if (tk.viol) {
                    tk.group = 'СЦ ' + tk.office.short;
                    tk.viol = D.person(tk.viol.id, tk.office);
                  }
                }
              });
            }
            if (S.sec === 'lo') {
              res.got.forEach((tk) => {
                enrich(tk);
                setExec(tk, D.me());
                tk.takenAt = null;
                tk.created = Date.now() - 60e3;
                tk.deadline = tk.created + 96 * HR;
                log(tk, 'assign', 'Тикет получен из очереди и закреплён автоматически');
              });
            }
            toast(`Из очереди получено ${res.got.length} тикета`, 'ok');
            D.emitTickets();
          }, 650);
        },
      },
    },
    icon('refresh', 16),
    'Обновить очередь',
  );
  const roleP = h('span.role-pill', { style: { '--c': D.ROLES[role()].color } }, icon('shield', 14), D.ROLES[role()].label);
  const hero = h(
    'section.tk-hero',
    h('div.tk-hero-l', h('span.eyebrow', icon('ticket', 14), 'wbjob · Ревизия'), h('h1', 'Работа с ', h('span.grad', 'тикетами')), heroP),
    h('div.tk-hero-r', roleP, h('span.tx-contour', icon(limited ? 'lock' : 'globe', 13), limited ? 'Контур: ' + (D.COUNTRIES[D.contour()] || '') : 'Все доступные страны'), upd),
  );
  outlet.append(h('div.tk.tx', hero, secsEl, statsEl, filtersEl, longEl, listEl, demoNote()));

  const scope = () => secData(S.sec).filter(visible);
  const matches = (tk) => {
    if (S.cc && tk.cc !== S.cc && tk.groupCc !== S.cc) return false;
    if (S.st && tk.status !== S.st && !(S.st === 'work' && tk.status === 'pinned')) return false;
    if (S.ex === '-') {
      if (tk.executor) return false;
    } else if (S.ex === 'me') {
      if (tk.executor?.id !== D.me().id) return false;
    } else if (S.ex && tk.executor?.id !== S.ex) return false;
    if (S.from && tk.created < S.from) return false;
    if (S.long && !isLong(tk)) return false;
    if (S.hot && !(isHot(tk) || (tk.status !== 'closed' && slaMs(tk) < 0))) return false;
    if (S.q && !hayOf(tk).includes(S.q)) return false;
    return true;
  };

  let first = true;
  function paintSecs() {
    fill(
      secsEl,
      SECS.map((s) => {
        const list = secData(s.id).filter(visible);
        const open = list.filter((x) => x.status !== 'closed').length;
        const hot = list.filter((x) => x.status !== 'closed' && slaMs(x) < 12 * HR).length;
        return h(
          'button.tx-sec' + (S.sec === s.id ? '.on' : ''),
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(S.sec === s.id),
            on: {
              click: () => {
                if (S.sec === s.id) return;
                S.sec = s.id;
                Object.assign(S, { q: '', st: '', ex: '', long: false, hot: false, from: 0 });
                try {
                  history.replaceState(null, '', location.href.split('#')[0] + '#/' + (location.hash.startsWith('#/tickets') ? 'tickets' : '') + (s.id === 'lo' ? '' : '?s=' + s.id));
                } catch (e) {}
                paintAll();
              },
            },
          },
          h('span.tx-sec-ic', icon(s.icon, 18)),
          h('span.tx-sec-t', h('b', s.label), h('small', s.sub)),
          h('span.tx-sec-n', h('b', String(open)), h('small', 'открыто'), hot ? h('i', { title: 'Горят SLA' }, String(hot)) : null),
        );
      }),
    );
    heroP.textContent = { lo: 'Реестр, карточка тикета, история действий и контроль SLA в одном окне. Разбор идёт внутри своей страны, перенаправление между контурами - с фактурой и причиной.', pvz: 'Обращения пунктов выдачи и клиентов: товар не получен, недовложение, пересорт. Цепочка списания и фактура сохраняются в тикете.', defect: 'Заявки ПВЗ на брак с фотографиями: проверка дефекта, решение о списании на продавца, ПВЗ или перевозчика.' }[S.sec];
  }
  function paintStats() {
    const sc = scope();
    const open = sc.filter((x) => x.status !== 'closed');
    const hot = open.filter((x) => slaMs(x) < 12 * HR);
    const tile = (l, v, tone, ic, key, val, sub) => {
      const n = h('b', String(v));
      if (first && motionOn()) countUp(n, v, { dur: 900 });
      const on = key === 'hot' ? S.hot : S.st === val;
      return h(
        'button.tk-stat.tx-tile.t-' + tone + (on ? '.on' : ''),
        {
          type: 'button',
          on: {
            click: () => {
              if (key === 'hot') S.hot = !S.hot;
              else S.st = S.st === val ? '' : val;
              paintStats(), paintFilters(), paintList();
            },
          },
        },
        h('span.ic', icon(ic, 18)),
        h('span', h('small', l), n, sub ? h('em', sub) : null),
      );
    };
    const over = open.filter((x) => slaMs(x) < 0).length;
    fill(statsEl, [
      tile('Новые', sc.filter((x) => x.status === 'new').length, 'beacon', 'layers', 'st', 'new'),
      tile('В работе', sc.filter((x) => x.status === 'pinned' || x.status === 'work').length, 'route', 'motion', 'st', 'work'),
      tile('Закрытые', sc.filter((x) => x.status === 'closed').length, 'arrive', 'check', 'st', 'closed'),
      tile('Горят SLA', hot.length, 'alarm', 'alert', 'hot', null, over ? `в т.ч. просрочено: ${over}` : 'до 12 часов'),
    ]);
  }
  function paintFilters() {
    const sc = scope();
    const q = h('input.input', { placeholder: S.sec === 'lo' ? 'Номер тикета, ШК, ID сотрудника…' : 'Номер тикета, ШК, ID ПВЗ…', value: S.q, on: { input: (e) => ((S.q = e.target.value.trim().toLowerCase()), paintList()) } });
    const ccs = limited ? [D.contour()] : Object.keys(D.COUNTRIES);
    const cSel = sel([['', 'Все страны'], ...ccs.map((c) => [c, D.COUNTRIES[c]])], S.cc);
    cSel.disabled = limited;
    cSel.addEventListener('change', () => ((S.cc = cSel.value), paintAll()));
    const execs = new Map();
    sc.forEach((x) => x.executor && execs.set(x.executor.id, x.executor.short));
    const eSel = sel([['', 'Любой исполнитель'], ['me', 'Мои тикеты'], ['-', 'Не назначен'], ...[...execs].map(([id, n]) => [id, n])], S.ex);
    eSel.addEventListener('change', () => ((S.ex = eSel.value), paintAll()));
    const dIn = h('input.input.tx-din', { placeholder: 'Создан с: ДД.ММ.ГГГГ', value: S.from ? dt(S.from).slice(0, 10) : '' });
    attachCalendar(dIn, { time: false });
    dIn.addEventListener('change', () => {
      const m = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(dIn.value.trim());
      S.from = m ? new Date(+m[3], +m[2] - 1, +m[1]).getTime() : 0;
      paintStats(), paintLong(), paintList();
    });
    const longN = sc.filter(isLong).length;
    const dirty = S.q || S.st || S.ex || S.long || S.hot || S.from || (!limited && S.cc);
    fill(
      filtersEl,
      h('div.search.tx-q', icon('search', 15), q),
      h('div.tx-selw', icon('globe', 14), cSel),
      h('div.tx-selw', icon('user', 14), eSel),
      h('div.tx-selw.tx-dt', icon('calendar', 14), dIn),
      h('button.gchip.tx-longchip' + (S.long ? '.on' : ''), { type: 'button', title: 'В работе дольше 48 часов', on: { click: () => ((S.long = !S.long), paintAll()) } }, icon('clock', 13), 'Долго в работе', h('span.n', String(longN))),
      dirty ? h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => (Object.assign(S, { q: '', st: '', ex: '', long: false, hot: false, from: 0 }, limited ? {} : { cc: '' }), paintAll()) } }, icon('x', 13), 'Сбросить') : null,
    );
  }
  function paintLong() {
    const lg = scope().filter(isLong).sort((a, b) => a.takenAt - b.takenAt).slice(0, 4);
    if (!lg.length || S.long) return fill(longEl);
    fill(
      longEl,
      h('span.tx-lt', icon('clock', 14), 'Долго в работе'),
      lg.map((x) => h('a.tx-lc', { href: '#/ticket/' + x.id }, h('b', x.id), h('small', `${Math.round((Date.now() - x.takenAt) / HR)} ч · ${x.executor?.short || ''}`))),
      h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => ((S.long = true), paintAll()) } }, 'Показать все', icon('chevron', 13)),
    );
  }
  function row(tk, i, cols) {
    const over = tk.status !== 'closed' && slaMs(tk) < 0;
    const isLo = S.sec === 'lo';
    const tr = h(
      'tr.tx-row' + (tk.fresh ? '.fresh' : '') + (over ? '.over' : isHot(tk) ? '.hot' : '') + (tk.status === 'closed' ? '.closed' : ''),
      {
        style: { '--i': Math.min(i, 14) },
        on: {
          click: (e) => {
            if (e.target.closest('a,button,[data-copy],.pbadge,.tbadge')) return;
            if (e.ctrlKey || e.metaKey) return window.open(location.href.split('#')[0] + '#/ticket/' + tk.id, '_blank', 'noopener');
            location.hash = '#/ticket/' + tk.id;
          },
        },
      },
      cols.map((c) => h('td', c.r(tk, i))),
    );
    const last = h('td.tx-acts-td', h('span.tx-acts', D.can('tk_assign') && tk.status !== 'closed' ? h('button.btn.btn-sm.btn-ghost', { type: 'button', title: 'Закрепить за сотрудником', on: { click: (e) => (e.stopPropagation(), assignMenu(e.currentTarget, tk)) } }, icon('users', 14)) : null, icon('chevron', 16)));
    tr.append(last);
    return tr;
  }
  function paintList() {
    const rows = scope()
      .filter(matches)
      .sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || (a.status === 'closed' ? b.created - a.created : a.deadline - b.deadline));
    if (!rows.length) {
      return fill(listEl, h('div.tk-empty', icon('ticket', 34), h('b', 'Тикетов нет'), h('span', 'Измените фильтры или нажмите «Обновить очередь»: придут 2 новых тикета')));
    }
    const cols = COLS[S.sec];
    const th = (c) => h('th', { 'data-filter': c.f ? '' : null, 'data-prio': c.pri >= 4 ? 3 : c.pri >= 1 ? 2 : null }, c.l);
    const tbl = h('table.tx-tbl', { 'data-key': 'tx-' + S.sec }, h('thead', h('tr', cols.map(th), h('th', { 'data-nofilter': '', 'data-label': 'Действия' }, ''))), h('tbody', rows.map((tk, i) => row(tk, i, cols))));
    fill(listEl, h('div.tx-fit', tbl), h('div.tx-count', `Показано ${rows.length} из ${scope().length}`));
    secData(S.sec).forEach((x) => (x.fresh = false));
  }
  const paintAll = () => (paintSecs(), paintStats(), paintFilters(), paintLong(), paintList(), (first = false));
  paintAll();
  const off = D.onTickets(paintAll);
  const offT = liveTimers(outlet);
  return () => (off(), offT());
}

// ============================================================
//  КАРТОЧКА ТИКЕТА
// ============================================================
const AUD = {
  create: ['ticket', 'route'], take: ['motion', 'route'], assign: ['users', 'sold'], comment: ['msg', 'ink'], request: ['shield', 'beacon'],
  redirect: ['arrow', 'sold'], fact: ['link', 'route'], guilty: ['user', 'alarm'], addshk: ['plus', 'arrive'], close: ['check', 'arrive'], reopen: ['refresh', 'beacon'], reject: ['x', 'alarm'], check: ['check', 'route'],
};
const FLOW = [
  ['Создание тикета', 'Поддержка / обращение сотрудника'],
  ['Новый', 'Поступает в очередь страны разбора'],
  ['Взятие в работу', 'Назначение исполнителя'],
  ['Разбор тикета', 'Проверка ШК, тары, сбор видео, фактуры'],
  ['Принятие решения', 'Определение виновного и суммы списания'],
];
const AUDL = { create: 'создание', take: 'взят в работу', assign: 'закреплён', comment: 'комментарий', fact: 'фактура', request: 'подтверждение', redirect: 'перенаправление', guilty: 'смена виновного', addshk: 'добавлен ШК', close: 'закрытие', reopen: 'переоткрытие', reject: 'отклонено', check: 'проверка ШК' };
const flowIdx = (tk) => (tk.status === 'closed' ? 5 : tk.status === 'work' ? 3 : tk.status === 'pinned' ? 2 : 1);

export function renderTicket(outlet, params, query, ctx) {
  const tk0 = D.ticket(params[0]);
  const pv = !tk0 && findPvz(params[0]);
  if (pv) return renderPvzTicket(outlet, params, query, ctx, pv);
  if (!tk0) return outlet.append(h('div.tk-empty', icon('ticket', 34), h('b', 'Тикет не найден'), h('a.btn.btn-sm', { href: '#/tickets' }, 'К тикетам')));
  const tk = enrich(tk0);
  ctx.title('Тикет ' + tk.id);
  if (!visible(tk)) {
    return outlet.append(h('div.tk-empty', icon('lock', 34), h('b', 'Данная информация недоступна'), h('span', `Тикет страны «${D.COUNTRIES[tk.cc]}» вне вашего контура. Разбор и сбор видео другой страны запрещены.`), h('a.btn.btn-sm', { href: '#/tickets' }, 'К тикетам')));
  }
  const root = h('div.tkv.tx');
  outlet.append(root);
  const ST = { tab: 'goods', open: new Set([0]) };
  const fillT = (s) => s.replaceAll('{tare}', tk.tare).replaceAll('{ex}', tk.shks[0].example.shk);
  const me = () => D.me();
  const mine = () => tk.executor?.id === me().id;

  // ----- әрекеттер -----
  function take() {
    if (!D.can('tk_take')) return denyModal();
    if (tk.executor && !mine() && !D.can('tk_assign')) return infoModal('Тикет закреплён за другим сотрудником', `Исполнитель: ${tk.executor.name}. Повторно взять закреплённый тикет нельзя без соответствующих прав.`, 'alarm');
    setExec(tk, me());
    tk.status = 'work';
    tk.takenAt = Date.now();
    log(tk, 'take', `Тикет взят в работу: исполнитель ${me().name}, ${dts(tk.takenAt)}`);
    D.emitTickets();
    toast('Тикет взят в работу', 'ok');
  }
  function applyRedirect(p, by) {
    if (tk.executor) tk.prevExec.push(tk.executor);
    const from = grpOf(tk.groupCc);
    const to = D.GROUPS.find((g) => g.id === p.dest);
    tk.groupCc = to.cc;
    tk.status = 'new';
    setExec(tk, null);
    tk.takenAt = null;
    tk.redirected = (tk.redirected || 0) + 1;
    (p.facts || []).forEach((f) => !tk.facts.some((x) => x.name === f.name) && tk.facts.push({ ...f, who: by.short || by.name, at: Date.now() }));
    tk.audit.push(ev(Date.now(), by, 'redirect', `${from.label} → ${to.label}. Причина: ${p.reason}. ${p.text}${p.facts?.length ? ` Фактура: ${p.facts.map((f) => f.name).join(', ')}.` : ''}`, { from: from.label, to: to.label }));
    D.emitTickets();
    toast(`Тикет перенаправлен: ${to.label}`, 'ok');
  }
  function applyClose(p, by) {
    tk.status = 'closed';
    tk.closedAt = Date.now();
    tk.verdict = p.verdict;
    tk.concl = p.text;
    tk.finalSum = p.sum;
    const ce = chainFor(tk, VERD_ID[p.verdict], tk.closedAt, by.short || by.name);
    if (ce) tk.chain.push(ce);
    tk.audit.push(ev(tk.closedAt, by, 'close', `Закрыт: ${p.verdict}. Сумма: ${money(p.sum, tk.cur)}. Заключение: ${p.text}`));
    D.emitTickets();
    toast(`Тикет ${tk.id} закрыт: ${p.verdict}`, 'ok');
  }
  function redirectDialog() {
    if (!D.can('tk_redirect')) return denyModal();
    const partly = D.canPartly('tk_redirect');
    const cur = grpOf(tk.groupCc);
    const dest = sel([['', 'Выберите группу'], ...D.GROUPS.filter((g) => g.id !== cur.id).map((g) => [g.id, g.label])]);
    const reason = sel([['', 'Выберите причину'], ...REASONS]);
    const text = ta('Укажите основание перенаправления, собранные материалы и необходимое действие...');
    const F = factsInput();
    const hint = h('div.tx-hint');
    dest.addEventListener('change', () => {
      const g = D.GROUPS.find((x) => x.id === dest.value);
      fill(hint, g ? [icon('info', 13), g.cc === tk.cc ? ' Внутри своей страны. Ответственный за списание сохраняется.' : ` Страна разбора «${D.COUNTRIES[tk.cc]}» сохранится, ответственный за списание не меняется (смена только в своём контуре).`] : []);
    });
    modal({
      title: 'Перенаправление тикета',
      ic: 'arrow',
      sub: 'Передаются комментарии и собранная фактура. Новый исполнитель получит тикет в своей очереди.',
      body: h('div.tx-form', fld('Текущая группа', h('div.tx-ro', flag(cur.cc), ' ', cur.label)), fld('Группа назначения', dest, { req: 1 }), hint, fld('Причина перенаправления', reason, { req: 1 }), fld('Комментарий', text, { req: 1 }), fld('Фактура (обязательна по регламенту)', F.el, { req: 1, hint: 'Видео, скриншоты, ссылки на папку Яндекс Диска. Собранная фактура передаётся принимающей группе.' })),
      submit: partly ? 'Отправить старшему на подтверждение' : 'Перенаправить тикет',
      note: partly ? 'По регламенту: ваши полномочия ограничены, перенаправление требует подтверждения старшего.' : 'Пример диалогового окна. Отправка доступна после заполнения обязательных полей.',
      valid: () => dest.value && reason.value && text.value.trim().length >= 10 && F.items().length > 0,
      onSubmit: (close) => {
        F.flush();
        const p = { dest: dest.value, reason: reason.value, text: text.value.trim(), facts: F.items() };
        close();
        if (partly) {
          tk.pending = { kind: 'redirect', payload: p, by: me(), at: Date.now() };
          log(tk, 'request', `Запрос на перенаправление в «${D.GROUPS.find((g) => g.id === p.dest).label}» отправлен старшему на подтверждение`);
          D.emitTickets();
          return toast('Отправлено старшему на подтверждение', 'ok');
        }
        applyRedirect(p, me());
      },
    });
  }
  function closeDialog() {
    if (!D.can('tk_close')) return denyModal();
    const partly = D.canPartly('tk_close');
    const lin = isLin();
    const verdict = sel(VERDICTS.map((x) => [x.label, x.label]));
    let auto = true;
    const text = ta('Заключение по результатам разбора: что установлено и на чём основано решение...', 5);
    const setTpl = () => ((auto || !text.value.trim()) && (text.value = fillT(VERDICTS.find((x) => x.label === verdict.value).tpl)), (auto = true));
    verdict.addEventListener('change', () => {
      setTpl();
      if (!lin) sum.value = verdict.value === 'На аннулирование' ? 0 : tk.sum;
    });
    text.addEventListener('input', () => (auto = false));
    const sum = h('input.input', { type: 'number', min: 0, step: 'any', value: String(tk.sum) });
    sum.readOnly = lin;
    const unchecked = tk.shks.filter((s) => s.check !== 'ok').length;
    setTpl();
    modal({
      title: 'Закрытие тикета ' + tk.id,
      ic: 'check',
      sub: 'Без итогового заключения закрыть тикет нельзя. Все действия останутся в истории.',
      body: h(
        'div.tx-form',
        fld('Итоговое решение', verdict, { req: 1 }),
        h('div.tx-two', fld('ID виновного', h('div.tx-ro', violBadge(tk.viol, 24))), fld(`Сумма списания, ${tk.cur}`, sum, { hint: lin ? 'Финансовое решение линейный сотрудник самостоятельно не меняет' : null })),
        fld('Заключение', text, { req: 1 }),
        unchecked ? h('div.tx-warn', icon('alert', 14), `Не проверено ШК: ${unchecked} из ${tk.shks.length}. Закрыть можно, но лучше проверить каждый ШК.`) : null,
      ),
      submit: partly ? 'Отправить старшему на подтверждение' : 'Закрыть тикет',
      note: partly ? 'По регламенту: закрытие для вашей роли требует подтверждения старшего сотрудника.' : null,
      valid: () => text.value.trim().length >= 10 && sum.value !== '' && +sum.value >= 0,
      onSubmit: (close, btn) => {
        const p = { verdict: verdict.value, text: text.value.trim(), sum: +sum.value };
        close();
        if (partly) {
          tk.pending = { kind: 'close', payload: p, by: me(), at: Date.now() };
          log(tk, 'request', `Запрос на закрытие (${p.verdict}) отправлен старшему на подтверждение`);
          D.emitTickets();
          return toast('Отправлено старшему на подтверждение', 'ok');
        }
        burst(btn);
        applyClose(p, me());
      },
    });
  }
  // Смена виновного: блок по стране (ТЗ п.7, p22)
  function findId(own) {
    for (let n = 1500000; n < 1500400; n++) if ((D.empInfo(String(n), {}).cc === tk.cc) === own) return String(n);
    return '1500001';
  }
  function guiltyDialog() {
    if (!D.can('tk_guilty')) return denyModal();
    const id = h('input.input', { placeholder: 'ID или ФИО сотрудника', autocomplete: 'off' });
    const sug = h('div.tx-sug');
    const type = sel(TYPES, tk.type);
    const reason = sel([['', 'Выберите причину'], ...GUILTY_REASONS]);
    const text = ta('Обоснование смены виновного...', 3);
    const prev = h('div.tx-prev');
    const info = () => (id.value.trim().length >= 4 ? D.empInfo(id.value.trim(), {}) : null);
    const crossOf = (e) => e && (type.value === 'Сотрудник' || type.value === 'Перевозчик') && e.cc !== D.contour();
    const paintPrev = () => {
      const e = info();
      if (!e) return fill(prev);
      const x = crossOf(e);
      const shown = D.maskId(id.value.trim(), e.cc);
      fill(prev, h('div.tx-pv' + (x ? '.bad' : e.fired ? '.warn' : '.ok'), avatar(e, 30), h('span', h('b', flag(e.cc), ' ', D.isMasked(id.value.trim(), e.cc) ? 'Сотрудник другой страны' : e.name), h('small', `ID ${shown} · ${D.COUNTRIES[e.cc]} · ${e.position}`)), h('em', x ? (D.can('tk_guilty_x') && D.can('cp_wo_all') ? 'Другой контур (доступно куратору)' : 'Другой контур: списание запрещено') : e.fired ? 'Уволен' : 'Свой контур')));
    };
    const paintSug = () => {
      const v = id.value.trim();
      const res = v.length >= 2 && !/^\d{5,9}$/.test(v) ? D.findPeople(v, 6) : [];
      fill(sug, res.map((p) => h('button.asg-it', { type: 'button', on: { click: () => ((id.value = p.id), fill(sug), paintPrev(), id.dispatchEvent(new Event('input', { bubbles: true }))) } }, avatar(p, 24), h('span', h('b', flag(p.cc), ' ', D.isMasked(p.id, p.cc) ? 'Сотрудник другой страны' : p.name), h('small', `ID ${D.maskId(p.id, p.cc)} · ${p.office?.short || ''}`)))));
    };
    id.addEventListener('input', () => (paintSug(), paintPrev()));
    type.addEventListener('change', paintPrev);
    const demo = h('div.tx-demo', h('small', 'Демо-примеры:'), h('button.gchip', { type: 'button', on: { click: () => ((id.value = findId(true)), paintPrev(), id.dispatchEvent(new Event('input', { bubbles: true }))) } }, 'ID своей страны'), h('button.gchip', { type: 'button', on: { click: () => ((id.value = findId(false)), paintPrev(), id.dispatchEvent(new Event('input', { bubbles: true }))) } }, 'ID другой страны'));
    modal({
      title: 'Смена виновного',
      ic: 'user',
      sub: 'Смена допускается только внутри своей страны (контура). Старое и новое значение сохранятся в истории.',
      body: h('div.tx-form', h('div.tx-two', fld('Текущий виновный (ID)', h('div.tx-ro', violBadge(tk.viol, 24))), fld('Тип виновного', type, { req: 1 })), fld('Новый виновный (ID или ФИО)', id, { req: 1, hint: 'Начните вводить: подсказки появятся ниже' }), sug, prev, demo, fld('Причина изменения', reason, { req: 1 }), fld('Комментарий с обоснованием', text, { req: 1 })),
      submit: 'Сменить виновного',
      valid: () => /^\d{4,}$/.test(id.value.trim()) && id.value.trim() !== tk.viol.id && reason.value && text.value.trim().length >= 5,
      onSubmit: (close) => {
        const e = info();
        if (crossOf(e) && !(D.can('tk_guilty_x') && D.can('cp_wo_all'))) return countryBlock(D.isMasked(id.value.trim(), e.cc) ? 'другой страны' : e.name, type.value === 'Перевозчик' ? 'carrier' : 'emp');
        const old = tk.viol;
        const nv = type.value === 'Сотрудник' ? { ...e, short: e.short || e.name } : { ...e, name: `${type.value} ${id.value.trim()}`, short: `${type.value} ${id.value.trim()}`, cc: tk.cc };
        tk.viol = nv;
        tk.type = type.value;
        tk.chain.push({ kind: 'rewo', to: type.value === 'Сотрудник' ? { id: nv.id, cc: nv.cc } : { code: 'SEL', name: nv.name }, amount: tk.sum, cc: tk.cc, at: Date.now(), by: me().short });
        tk.audit.push(ev(Date.now(), me(), 'guilty', `Виновный изменён: ${old.id} → ${nv.id}. Причина: ${reason.value}. ${text.value.trim()}`, { from: old, to: nv }));
        close();
        D.emitTickets();
        toast('Виновный изменён, запись сохранена в истории', 'ok');
      },
    });
  }
  // ШК из той же тары, которые не оспаривались (ТЗ п.11)
  function addShkDialog() {
    if (!D.can('tk_addshk')) return denyModal();
    const r = D.rng((+tk.id || 1) * 31 + tk.shks.length);
    const cands = Array.from({ length: 4 }, () => ({ shk: String(int(r, 50000000000, 60999999999)), name: pick(r, ITEMS), vol: int(r, 300, 8000), price: int(r, 900, 24000), seed: int(r, 1, 99999) }));
    const chosen = new Set();
    const list = h('div.tx-cands');
    const paint = () =>
      fill(
        list,
        cands.map((c) =>
          h(
            'button.tx-cand' + (chosen.has(c.shk) ? '.on' : ''),
            { type: 'button', on: { click: () => (chosen.has(c.shk) ? chosen.delete(c.shk) : chosen.add(c.shk), paint(), list.dispatchEvent(new Event('change', { bubbles: true }))) } },
            h('i', chosen.has(c.shk) ? icon('check', 13) : null),
            h('span', h('b.code', c.shk), h('small', `${c.name} · ${c.vol} мл`)),
            h('em', 'не оспаривался'),
          ),
        ),
      );
    paint();
    modal({
      title: 'Добавить ШК из тары',
      ic: 'plus',
      sub: `Тара ${tk.tare}: товары, которые не оспаривались. Тикет остаётся единым обращением.`,
      body: h('div.tx-form', list),
      submit: 'Добавить в тикет',
      valid: () => chosen.size > 0,
      onSubmit: (close) => {
        const added = cands.filter((c) => chosen.has(c.shk));
        added.forEach((c) => {
          const rr = D.rng(c.seed);
          const pickAt = tk.shks[0].lastPick.at + int(rr, 1, 30) * 60e3;
          tk.shks.push({
            shk: c.shk, name: c.name, price: c.price, priceC: Math.round((c.price / 150) * tk.k * 100) / 100, kind: tk.kind, vol: c.vol, check: 'pending', fromTare: true,
            lastPick: { ...tk.shks[0].lastPick, at: pickAt },
            example: { shk: String(int(rr, 40000000000, 60999999999)), where: `ПВЗ ${int(rr, 200000, 399999)}`, ok: rr() < 0.85 },
            hist: histFor(rr, pickAt, tk.office, tk.tare, tk.viol),
          });
        });
        tk.sum = Math.round((tk.sum + added.reduce((a, c) => a + (c.price / 150) * tk.k, 0)) * 100) / 100;
        log(tk, 'addshk', `Добавлены ШК из тары ${tk.tare}: ${added.map((c) => c.shk).join(', ')}`);
        close();
        D.emitTickets();
        toast(`Добавлено ШК: ${added.length}`, 'ok');
      },
    });
  }
  function factDialog() {
    if (!D.can('tk_comment')) return denyModal();
    const F = factsInput();
    const text = ta('Что подтверждает эта фактура (необязательно)...', 2);
    modal({
      title: 'Добавить фактуру',
      ic: 'link',
      sub: 'Видео, скриншоты, ссылки на папку Яндекс Диска. Фактура остаётся в тикете и передаётся при перенаправлении.',
      body: h('div.tx-form', fld('Фактура', F.el, { req: 1 }), fld('Пояснение', text)),
      submit: 'Добавить фактуру',
      valid: () => F.items().length > 0,
      onSubmit: (close) => {
        F.flush();
        const its = F.items();
        its.forEach((f) => tk.facts.push({ ...f, who: me().short || me().name, at: Date.now(), note: text.value.trim() }));
        log(tk, 'fact', `Добавлена фактура: ${its.map((f) => f.name).join(', ')}${text.value.trim() ? '. ' + text.value.trim() : ''}`);
        close();
        D.emitTickets();
        toast(`Фактура добавлена: ${its.length}`, 'ok');
      },
    });
  }
  function reopen() {
    if (!D.can('tk_reopen')) return denyModal();
    tk.status = 'work';
    tk.closedAt = null;
    log(tk, 'reopen', 'Тикет переоткрыт куратором');
    D.emitTickets();
    toast('Тикет переоткрыт', 'ok');
  }
  function resolvePending(ok) {
    const pd = tk.pending;
    tk.pending = null;
    if (!ok) {
      log(tk, 'reject', `Запрос отклонён (${pd.kind === 'close' ? 'закрытие' : 'перенаправление'}), инициатор ${pd.by.name}`);
      D.emitTickets();
      return toast('Запрос отклонён', 'ok');
    }
    log(tk, 'request', `Запрос подтверждён старшим (${pd.kind === 'close' ? 'закрытие' : 'перенаправление'}), инициатор ${pd.by.name}`);
    pd.kind === 'close' ? applyClose(pd.payload, me()) : applyRedirect(pd.payload, me());
  }

  // ----- сурет салу -----
  const checkShk = (s, v) => {
    s.check = s.check === v ? 'pending' : v;
    log(tk, 'check', `ШК ${s.shk}: ${s.check === 'ok' ? 'проверен' : s.check === 'need' ? 'требуется дополнительная проверка' : 'отметка снята'}`);
    paint();
  };
  function shkCard(s, i) {
    const open = ST.open.has(i);
    const lp = s.lastPick;
    const toggle = () => (open ? ST.open.delete(i) : ST.open.add(i), paint());
    const ck = { ok: ['Проверен', 'arrive'], need: ['Нужна проверка', 'beacon'], pending: ['Не проверен', 'mute'] }[s.check];
    return h(
      'article.tx-shk' + (open ? '.open' : '') + '.ck-' + s.check,
      { style: { '--i': i } },
      h(
        'header.tx-shk-h',
        { on: { click: (e) => !e.target.closest('a,button') && toggle() } },
        h('span.tx-n', String(i + 1)),
        h('div.tks-img', icon('package', 22)),
        h(
          'div.tx-shk-t',
          h('div.tks-shk', h('a.code', { href: '#/shk/' + s.shk, target: '_blank', rel: 'noopener', title: 'Полная история ШК (новая вкладка)' }, s.shk), h('button.cp', { type: 'button', 'data-copy': s.shk, title: 'Копировать' }, icon('copy', 12)), h('span.tx-intare', icon('box', 12), 'В таре'), s.fromTare ? h('span.tx-add', 'добавлен из тары') : null),
          h('b', s.name),
          h('small.muted', pm(s.priceC, tk.cc), ` · ${s.vol} мл`),
        ),
        h('span.tx-ck.t-' + ck[1], ck[0]),
        h('div.tx-ckb', h('button.btn.btn-sm' + (s.check === 'ok' ? '.btn-primary' : ''), { type: 'button', title: 'Отметить как проверенный', on: { click: () => checkShk(s, 'ok') } }, icon('check', 14)), h('button.btn.btn-sm' + (s.check === 'need' ? '.on-warn' : ''), { type: 'button', title: 'Требуется проверка', on: { click: () => checkShk(s, 'need') } }, icon('alert', 14))),
        h('span.tx-chev', icon('chevron', 16)),
      ),
      open
        ? h(
            'div.tx-shk-b',
            h(
              'div.tks-ins',
              h('div.ins.t-route', h('small', 'Последний пик'), h('b', hms(lp.at)), h('span', dt(lp.at).slice(0, 10), ' · ', lp.mx), h('span', lp.status)),
              h('div.ins.t-beacon', h('small', 'Тара'), h('b', tareBadge(lp.tare, { type: tk.tareType, at: lp.at, shk: s.shk })), h('span', tk.tareType + ' · коробка ' + lp.mx.split('.').pop())),
              h('div.ins.t-' + (s.example.ok ? 'arrive' : 'alarm'), h('small', 'Пример ШК → где доехал'), h('b', h('a.code', { href: '#/shk/' + s.example.shk, target: '_blank', rel: 'noopener' }, s.example.shk)), h('span', s.example.ok ? icon('check', 12) : icon('alert', 12), ' ', s.example.where)),
              h('div.ins.t-' + (s.example.ok ? 'arrive' : 'transit'), h('small', 'Подсказка'), h('b', s.example.ok ? 'Пример дошёл' : 'Проверить камеру'), h('span', s.example.ok ? 'Товар не вложен: штраф на сотруднике' : 'Пример не подтверждён')),
            ),
            h(
              'div.tx-tl',
              h('h6', icon('history', 14), 'История ШК'),
              h(
                'ol',
                s.hist.map((x, j) =>
                  h(
                    'li.tl-' + (x.code === 'WOG' ? 'wog' : x.desc.includes('Погружен') ? 'load' : x.code ? 'st' : 'mv') + (x.code === 'SMS' ? '.last' : ''),
                    { style: { '--i': j } },
                    h('span.tl-t', dts(x.at)),
                    h('span.tl-dot'),
                    h('span.tl-b', h('b', x.code ? h('span.code-chip', x.code) : null, ' ', x.desc, x.code === 'SMS' ? h('em.tx-lp', 'последний пик') : null), h('small', x.mx, x.tare ? ' · тара ' + x.tare : '')),
                    personBadge(x.emp.id, { name: x.emp.short, cc: x.emp.cc }),
                  ),
                ),
              ),
              h('div.tx-shk-f', h('a.btn.btn-sm', { href: '#/shk/' + s.shk, target: '_blank', rel: 'noopener' }, icon('external', 14), 'Полная история ШК'), h('a.btn.btn-sm.btn-ghost', { href: '#/box/' + lp.tare, target: '_blank', rel: 'noopener' }, icon('box', 14), 'Содержимое тары')),
            ),
          )
        : null,
    );
  }
  function goodsTab() {
    const done = tk.shks.filter((s) => s.check === 'ok').length;
    const pct = (done / tk.shks.length) * 100;
    return h(
      'section.card.spot.tx-goods',
      h(
        'header.tx-gh',
        h('div.tx-gt', h('h3', icon('box', 16), 'Товары в тикете'), h('small.muted', 'Единое обращение: общее заключение по тикету, но каждый ШК проверяется отдельно')),
        h('div.tx-gk', h('div', h('small', 'Номер тары'), h('b', tareBadge(tk.tare, { at: tk.shks[0].lastPick.at }), ' ', h('span.tx-tt', { title: 'Тип тары: аббревиатура (TBX, CON, MPB, PLT, BOX)' }, tk.tareType))), h('div', h('small', 'Товаров в тикете'), h('b.tx-cnt', String(tk.shks.length)))),
      ),
      h('div.tx-prog', h('span', `Проверено ${done} из ${tk.shks.length}`), h('span.tx-pb', h('i', { style: { width: pct + '%' } })), h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => (tk.shks.forEach((s) => (s.check = 'ok')), log(tk, 'check', 'Все ШК отмечены как проверенные'), paint()) } }, icon('check', 13), 'Проверить все'), h('button.btn.btn-sm', { type: 'button', disabled: tk.status === 'closed', on: { click: addShkDialog } }, icon('plus', 14), 'Добавить ШК из тары')),
      h('div.tx-shks', tk.shks.map(shkCard)),
    );
  }
  function commentsTab() {
    const cm = tk.comments;
    const text = ta('Написать комментарий...', 3);
    const fact = h('input.input', { placeholder: 'Ссылка на фактуру (видео, скрин, Яндекс Диск) - необязательно' });
    const tpls = ['Добрый день. Прошу провести разбор на своём ЛО.', 'Товар вложен в низ сетки {tare}, пример ШК {ex}.', 'Не обработан товар, пример обработанного товара {ex}.'];
    const send = () => {
      if (!D.can('tk_comment')) return denyModal();
      if (!text.value.trim()) return;
      const f = fact.value.trim();
      cm.push({ who: me().name, at: Date.now(), text: text.value.trim(), mine: true, fact: f });
      log(tk, 'comment', text.value.trim() + (f ? ` [фактура: ${f}]` : ''));
      paint();
    };
    return h(
      'section.card.spot.tx-cm',
      h('header.tx-gh', h('div.tx-gt', h('h3', icon('msg', 16), 'Комментарии и фактура'), h('small.muted', `${cm.length} записей`))),
      tk.facts.length ? h('div.tx-factlist', h('h6', icon('link', 13), `Фактура (${tk.facts.length})`), tk.facts.map((f) => h('span.tx-fchip.k-' + f.kind, icon(f.kind === 'file' ? 'package' : 'link', 12), /^https?:/.test(f.name) ? h('a', { href: f.name, target: '_blank', rel: 'noopener' }, f.name) : f.name, f.who ? h('small', f.who) : null))) : null,
      h('div.cm-list', cm.map((c, i) => h('div.cm' + (c.sys ? '.sys' : c.mine ? '.mine' : ''), { style: { '--i': i } }, h('div.cm-h', h('b', c.who), h('small', dts(c.at))), h('p', c.text), c.fact ? h('a.tx-fact', { href: /^https?:\/\//i.test(c.fact) ? c.fact : '#', target: '_blank', rel: 'noopener' }, icon('link', 12), c.fact) : null))),
      h('div.tx-compose', h('div.cm-tpl', tpls.map((x) => h('button.gchip', { type: 'button', on: { click: () => (text.value = fillT(x)) } }, fillT(x).slice(0, 38) + '...'))), text, fact, h('button.btn.btn-primary.btn-sm', { type: 'button', on: { click: send } }, icon('msg', 14), 'Добавить комментарий')),
    );
  }
  function paint() {
    const act = [];
    const closed = tk.status === 'closed';
    if (!closed && (tk.status === 'new' || tk.status === 'pinned' || !mine())) act.push(h('button.btn.btn-primary', { type: 'button', on: { click: take } }, icon('motion', 15), 'Взять в работу'));
    if (!closed && !tk.pending) act.push(h('button.btn', { type: 'button', on: { click: redirectDialog } }, icon('arrow', 15), 'Перенаправить'));
    act.push(h('button.btn', { type: 'button', on: { click: () => (D.can('tk_comment') ? ((ST.tab = 'cm'), paint(), setTimeout(() => root.querySelector('.tx-compose textarea')?.focus(), 30)) : denyModal()) } }, icon('msg', 15), 'Добавить комментарий'));
    act.push(h('button.btn', { type: 'button', on: { click: factDialog } }, icon('link', 15), 'Добавить фактуру'));
    if (!closed) act.push(h('button.btn', { type: 'button', on: { click: guiltyDialog } }, icon('user', 15), 'Сменить виновного'));
    if (!closed && D.can('tk_assign')) act.push(h('button.btn', { type: 'button', on: { click: (e) => assignMenu(e.currentTarget, tk, paint) } }, icon('users', 15), 'Закрепить за…'));
    if (!closed && !tk.pending) act.push(h('button.btn.btn-close', { type: 'button', on: { click: closeDialog } }, icon('check', 15), 'Закрыть тикет'));
    if (closed) act.push(h('button.btn' + (D.can('tk_reopen') ? '' : '.locked'), { type: 'button', title: D.can('tk_reopen') ? '' : 'Доступно куратору', on: { click: reopen } }, icon(D.can('tk_reopen') ? 'refresh' : 'lock', 15), 'Переоткрыть'));
    const pend = tk.pending
      ? h(
          'div.tx-pend',
          icon('shield', 18),
          h('div', h('b', 'Ожидает подтверждения старшего: ' + (tk.pending.kind === 'close' ? 'закрытие тикета' : 'перенаправление')), h('small', `Инициатор: ${tk.pending.by.name} · ${dts(tk.pending.at)}`)),
          canConfirm() ? h('div.tx-pa', h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: () => resolvePending(true) } }, icon('check', 13), 'Подтвердить'), h('button.btn.btn-sm', { type: 'button', on: { click: () => resolvePending(false) } }, icon('x', 13), 'Отклонить')) : null,
        )
      : null;
    const kv = [
      ['Страна разбора', h('span.tx-kvf', flag(tk.cc), ' ', D.COUNTRIES[tk.cc])],
      ['Группа', h('span.tx-kvf', flag(grpOf(tk.groupCc).cc), ' ', grpOf(tk.groupCc).label, tk.redirected ? h('i.tx-redir', icon('arrow', 11)) : null)],
      ['Линия обращения', h('span.tx-line.l' + tk.line, tk.line + ' линия')],
      ['Дата создания', dts(tk.created)],
      ['SLA', closed ? h('span.sla.done', icon('check', 13), 'Закрыт ' + dt(tk.closedAt)) : h('span.sla', { dataset: { dl: tk.deadline } }, h('span.sla-t', leftTxt(slaMs(tk))), h('span.sla-b', h('i')))],
      ['ID нарушителя', violBadge(tk.viol, 30)],
      ['Сумма списания', h('span.tx-big', pm(closed ? tk.finalSum : tk.sum, tk.cc))],
      ['Тип списания', tk.type],
      ['Исполнитель', h('span.tx-exec', execCell(tk.executor, 28), tk.takenAt ? h('small', 'взят ' + dts(tk.takenAt)) : null)],
      ...(tk.prevExec.length ? [['Предыдущие исполнители', h('span.tx-prevx', tk.prevExec.map((p) => h('span.tx-px', avatar(p, 20), p.short)))]] : []),
    ];
    fill(
      root,
      h(
        'section.tkv-hero.tx-hero',
        h('div.tkv-top', h('a.btn.btn-sm.btn-ghost', { href: '#/tickets' }, icon('back', 14), 'Тикеты'), h('h1', 'Тикет ', h('span.grad', tk.id)), statusChip(tk.status), kindBadge(tk.kind), tk.redirected ? h('span.tx-rtag', icon('arrow', 12), 'Перенаправлен') : null),
        pend,
        h('div.tx-kv', kv.map(([k, v], i) => h('div', { style: { '--i': i } }, h('small', k), h('b', v)))),
        chainBlock(tk),
        h('div.tkv-acts', act),
      ),
      h(
        'div.tkv-grid',
        h(
          'div.tkv-main',
          h('div.tk-tabs.tx-tabs', [['goods', 'Товары и разбор', tk.shks.length], ['cm', 'Комментарии и фактура', tk.comments.length + tk.facts.length], ['hist', 'История', tk.audit.length]].map(([id, l, n]) => h('button.tk-tab' + (ST.tab === id ? '.on' : ''), { type: 'button', on: { click: () => ((ST.tab = id), paint()) } }, l, h('span.n', String(n))))),
          ST.tab === 'goods' ? goodsTab() : ST.tab === 'cm' ? commentsTab() : auditCard(tk),
        ),
        h('aside.tkv-side', asideFlow(tk), asideRights(tk), demoNote()),
      ),
    );
  }
  paint();
  const off = D.onTickets(() => root.isConnected && paint());
  const offT = liveTimers(root);
  return () => (off(), offT());
}

function asideFlow(tk) {
  const fi = flowIdx(tk);
  return h(
    'section.card.spot.tx-flow',
    h('header.tx-gh', h('div.tx-gt', h('h3', icon('route', 16), 'Движение тикета'))),
    h(
      'ol',
      FLOW.map((x, i) => h('li' + (i < fi ? '.done' : i === fi ? '.cur' : ''), h('i', i < fi ? icon('check', 12) : String(i + 1)), h('span', h('b', x[0]), h('small', x[1])))),
      h('li.tx-fork', h('div.fk.ok' + (tk.status === 'closed' ? '.cur' : ''), icon('check', 13), h('b', 'Закрытие'), h('small', 'Заключение и итог')), h('div.fk.go' + (tk.redirected ? '.cur' : ''), icon('arrow', 13), h('b', 'Перенаправление'), h('small', 'С фактурой в другую группу'))),
    ),
    h('p.tx-fn', 'Перенаправленный тикет возвращается в очередь принимающей группы. Все предыдущие действия сохраняются.'),
  );
}
function asideRights(tk) {
  const items = [
    ['tk_take', 'Взять в работу'],
    ['tk_redirect', 'Перенаправить'],
    ['tk_guilty', 'Сменить виновного (свой контур)'],
    ['tk_guilty_x', 'Сменить виновного (другой контур)'],
    ['tk_close', 'Закрыть тикет'],
    ['tk_assign', 'Закрепить исполнителя'],
    ['tk_reopen', 'Переоткрыть'],
  ];
  return h(
    'section.card.spot.tx-rights',
    h('header.tx-gh', h('div.tx-gt', h('h3', icon('shield', 16), 'Ваши права'), h('small.muted', D.ROLES[role()].label))),
    h('ul', items.map(([k, l]) => h('li.' + (D.canPartly(k) ? 'part' : D.can(k) ? 'yes' : 'no'), icon(D.canPartly(k) ? 'info' : D.can(k) ? 'check' : 'lock', 13), l, D.canPartly(k) ? h('em', 'по регламенту') : null))),
    h('p.tx-fn', `Страна разбора: ${D.COUNTRIES[tk.cc]}. Контур пользователя: ${D.COUNTRIES[D.contour()]}.`),
  );
}


// ============================================================
//  КАРТОЧКА ПВЗ-ТИКЕТА (ПВЗ и ПВЗ-брак)
// ============================================================
function zoomPhoto(tk, i) {
  const back = h('div.tkd-back');
  const close = () => (back.classList.add('out'), setTimeout(() => back.remove(), 200));
  back.append(h('div.tx-zph', { style: { '--h': (tk.seed * 7 + i * 53) % 360 } }, icon('image', 96), h('span', `Фото ${i + 1} из ${tk.photos}: ${tk.defect}`), h('small', `ПВЗ ${tk.pvz.id}, загружено ${dt(tk.created)}`)));
  back.addEventListener('pointerdown', close);
  document.body.append(back);
}
function pvzClose(tk, me, done) {
  const vs = tk.sec === 'pvz' ? PVZ_VERDICTS : DEFECT_VERDICTS;
  const partly = D.canPartly('tk_close');
  const lin = isLin();
  const verdict = sel(vs.map((x) => [x.id, x.label]));
  const text = ta('Заключение по результатам разбора: что установлено и на чём основано решение...', 5);
  let auto = true;
  const sum = h('input.input', { type: 'number', min: 0, step: 'any', value: String(tk.sum) });
  sum.readOnly = lin;
  const setTpl = () => ((auto || !text.value.trim()) && (text.value = vs.find((x) => x.id === verdict.value).tpl), (auto = true));
  verdict.addEventListener('change', () => (setTpl(), !lin && (sum.value = verdict.value === 'cancel' ? 0 : tk.sum)));
  text.addEventListener('input', () => (auto = false));
  setTpl();
  modal({
    title: 'Закрытие тикета ' + tk.id,
    ic: 'check',
    sub: 'Без итогового заключения закрыть тикет нельзя. Все действия останутся в истории.',
    body: h('div.tx-form', fld('Итоговое решение', verdict, { req: 1 }), h('div.tx-two', fld('Текущий держатель списания', h('div.tx-ro', tk.chain.length ? holderOf(tk.chain[tk.chain.length - 1]) : '')), fld(`Сумма списания, ${tk.cur}`, sum, { hint: lin ? 'Финансовое решение линейный сотрудник самостоятельно не меняет' : null })), fld('Заключение', text, { req: 1 })),
    submit: partly ? 'Отправить старшему на подтверждение' : 'Закрыть тикет',
    note: partly ? 'По регламенту: закрытие для вашей роли требует подтверждения старшего сотрудника.' : null,
    valid: () => text.value.trim().length >= 10 && sum.value !== '' && +sum.value >= 0,
    onSubmit: (close, btn) => {
      const v = vs.find((x) => x.id === verdict.value);
      const p = { v, text: text.value.trim(), sum: +sum.value };
      close();
      if (partly) {
        tk.pending = { kind: 'close', payload: p, by: me(), at: Date.now() };
        log(tk, 'request', `Запрос на закрытие (${v.label}) отправлен старшему на подтверждение`);
        D.emitTickets();
        return toast('Отправлено старшему на подтверждение', 'ok');
      }
      burst(btn);
      done(p, me());
    },
  });
}
const holderOf = (e) => (e.to ? (e.to.id ? personBadge(e.to.id, { cc: e.to.cc || e.cc, link: false }) : h('span.wc-code', h('b.code', e.to.code), ' ', e.to.name)) : h('span.muted', 'Аннулировано'));

export function renderPvzTicket(outlet, params, query, ctx, tk) {
  ctx.title('Тикет ' + tk.id);
  if (!visible(tk)) {
    return outlet.append(h('div.tk-empty', icon('lock', 34), h('b', 'Данная информация недоступна'), h('span', `Тикет страны «${D.COUNTRIES[tk.cc]}» вне вашего контура. Разбор и сбор видео другой страны запрещены.`), h('a.btn.btn-sm', { href: '#/tickets' }, 'К тикетам')));
  }
  const root = h('div.tkv.tx');
  outlet.append(root);
  const ST = { tab: 'work' };
  const me = () => D.me();
  const mine = () => tk.executor?.id === me().id;
  const isDef = tk.sec === 'defect';
  function take() {
    if (!D.can('tk_take')) return denyModal();
    if (tk.executor && !mine() && !D.can('tk_assign')) return infoModal('Тикет закреплён за другим сотрудником', `Исполнитель: ${tk.executor.name}. Повторно взять закреплённый тикет нельзя без соответствующих прав.`, 'alarm');
    setExec(tk, me());
    tk.status = 'work';
    tk.takenAt = Date.now();
    log(tk, 'take', `Тикет взят в работу: исполнитель ${me().name}, ${dts(tk.takenAt)}`);
    D.emitTickets();
    toast('Тикет взят в работу', 'ok');
  }
  function applyClose(p, by) {
    tk.status = 'closed';
    tk.closedAt = Date.now();
    tk.verdict = p.v.label;
    tk.concl = p.text;
    tk.finalSum = p.v.id === 'cancel' ? 0 : p.sum;
    const e = chainFor(tk, p.v.id, tk.closedAt, by.short || by.name);
    if (e) tk.chain.push(e);
    tk.audit.push(ev(tk.closedAt, by, 'close', `Закрыт: ${p.v.label}. Сумма: ${money(tk.finalSum, tk.cur)}. Заключение: ${p.text}`));
    D.emitTickets();
    toast(`Тикет ${tk.id} закрыт: ${p.v.label}`, 'ok');
  }
  function redirectDialog() {
    if (!D.can('tk_redirect')) return denyModal();
    const partly = D.canPartly('tk_redirect');
    const cur = grpOf(tk.groupCc);
    const dest = sel([['', 'Выберите группу'], ...D.GROUPS.filter((g) => g.id !== cur.id).map((g) => [g.id, g.label])]);
    const reason = sel([['', 'Выберите причину'], ...REASONS]);
    const text = ta('Укажите основание перенаправления, собранные материалы и необходимое действие...');
    const F = factsInput();
    modal({
      title: 'Перенаправление тикета',
      ic: 'arrow',
      sub: 'Передаются комментарии и собранная фактура. Новый исполнитель получит тикет в своей очереди.',
      body: h('div.tx-form', fld('Текущая группа', h('div.tx-ro', flag(cur.cc), ' ', cur.label)), fld('Группа назначения', dest, { req: 1 }), fld('Причина перенаправления', reason, { req: 1 }), fld('Комментарий', text, { req: 1 }), fld('Фактура (обязательна по регламенту)', F.el, { req: 1, hint: 'Видео, скриншоты, ссылки на папку Яндекс Диска.' })),
      submit: partly ? 'Отправить старшему на подтверждение' : 'Перенаправить тикет',
      valid: () => dest.value && reason.value && text.value.trim().length >= 10 && F.items().length > 0,
      onSubmit: (close) => {
        F.flush();
        const to = D.GROUPS.find((g) => g.id === dest.value);
        const facts = F.items();
        close();
        if (partly) {
          tk.pending = { kind: 'redirect', payload: { to, facts, reason: reason.value, text: text.value.trim() }, by: me(), at: Date.now() };
          log(tk, 'request', `Запрос на перенаправление в «${to.label}» отправлен старшему на подтверждение`);
          D.emitTickets();
          return toast('Отправлено старшему на подтверждение', 'ok');
        }
        applyRedirect({ to, facts, reason: reason.value, text: text.value.trim() }, me());
      },
    });
  }
  function applyRedirect(p, by) {
    const from = grpOf(tk.groupCc);
    if (tk.executor) tk.prevExec.push(tk.executor);
    tk.groupCc = p.to.cc;
    tk.status = 'new';
    setExec(tk, null);
    tk.takenAt = null;
    tk.redirected = (tk.redirected || 0) + 1;
    p.facts.forEach((f) => tk.facts.push({ ...f, who: by.short || by.name, at: Date.now() }));
    tk.audit.push(ev(Date.now(), by, 'redirect', `${from.label} → ${p.to.label}. Причина: ${p.reason}. ${p.text}`));
    D.emitTickets();
    toast(`Тикет перенаправлен: ${p.to.label}`, 'ok');
  }
  // «Пересписать на…»: смена держателя списания (внутри своего контура)
  function reownDialog() {
    if (!D.can('tk_guilty')) return denyModal();
    const type = sel(Object.keys(HOLDERS), 'Сотрудник СЦ');
    const id = h('input.input', { placeholder: 'ID сотрудника, ПВЗ, перевозчика или продавца', autocomplete: 'off' });
    const reason = sel([['', 'Выберите причину'], ...GUILTY_REASONS]);
    const text = ta('Обоснование пересписания...', 3);
    const prev = h('div.tx-prev');
    const info = () => (type.value === 'Сотрудник СЦ' && id.value.trim().length >= 4 ? D.empInfo(id.value.trim(), {}) : null);
    const paintPrev = () => {
      const e = info();
      if (!e) return fill(prev);
      const x = e.cc !== D.contour();
      fill(prev, h('div.tx-pv' + (x ? '.bad' : '.ok'), avatar(e, 30), h('span', h('b', flag(e.cc), ' ', D.isMasked(id.value.trim(), e.cc) ? 'Сотрудник другой страны' : e.name), h('small', `ID ${D.maskId(id.value.trim(), e.cc)} · ${D.COUNTRIES[e.cc]}`)), h('em', x ? (D.can('tk_guilty_x') && D.can('cp_wo_all') ? 'Другой контур (доступно куратору)' : 'Другой контур: списание запрещено') : 'Свой контур')));
    };
    id.addEventListener('input', paintPrev);
    type.addEventListener('change', paintPrev);
    modal({
      title: 'Пересписать на другого держателя',
      ic: 'refresh',
      sub: 'Старое и новое значение сохранятся в цепочке списания. Сотрудников другой страны выбрать нельзя.',
      body: h('div.tx-form', h('div.tx-two', fld('Сейчас списано на', h('div.tx-ro', holderOf(tk.chain[tk.chain.length - 1]))), fld('Тип нового держателя', type, { req: 1 })), fld('Новый ID', id, { req: 1 }), prev, fld('Причина', reason, { req: 1 }), fld('Комментарий с обоснованием', text, { req: 1 })),
      submit: 'Пересписать',
      valid: () => /^\d{4,}$/.test(id.value.trim()) && reason.value && text.value.trim().length >= 5,
      onSubmit: (close) => {
        const e = info();
        if (e && e.cc !== D.contour() && !(D.can('tk_guilty_x') && D.can('cp_wo_all'))) return countryBlock(D.isMasked(id.value.trim(), e.cc) ? 'другой страны' : e.name, 'emp');
        const to = e ? { id: id.value.trim(), cc: e.cc } : { code: HOLDERS[type.value], name: `${type.value} ${id.value.trim()}` };
        tk.chain.push({ kind: 'rewo', to, amount: tk.sum, cc: tk.cc, at: Date.now(), by: me().short });
        tk.audit.push(ev(Date.now(), me(), 'guilty', `Пересписано на: ${type.value} ${id.value.trim()}. Причина: ${reason.value}. ${text.value.trim()}`));
        close();
        D.emitTickets();
        toast('Списание пересписано, запись добавлена в цепочку', 'ok');
      },
    });
  }
  function factDialog() {
    if (!D.can('tk_comment')) return denyModal();
    const F = factsInput();
    const text = ta('Что подтверждает эта фактура (необязательно)...', 2);
    modal({
      title: 'Добавить фактуру',
      ic: 'link',
      sub: 'Видео, скриншоты, ссылки на папку Яндекс Диска. Фактура остаётся в тикете.',
      body: h('div.tx-form', fld('Фактура', F.el, { req: 1 }), fld('Пояснение', text)),
      submit: 'Добавить фактуру',
      valid: () => F.items().length > 0,
      onSubmit: (close) => {
        F.flush();
        const its = F.items();
        its.forEach((f) => tk.facts.push({ ...f, who: me().short || me().name, at: Date.now(), note: text.value.trim() }));
        log(tk, 'fact', `Добавлена фактура: ${its.map((f) => f.name).join(', ')}`);
        close();
        D.emitTickets();
        toast(`Фактура добавлена: ${its.length}`, 'ok');
      },
    });
  }
  function resolvePending(ok) {
    const pd = tk.pending;
    tk.pending = null;
    if (!ok) {
      log(tk, 'reject', `Запрос отклонён (${pd.kind === 'close' ? 'закрытие' : 'перенаправление'}), инициатор ${pd.by.name}`);
      D.emitTickets();
      return toast('Запрос отклонён', 'ok');
    }
    log(tk, 'request', `Запрос подтверждён старшим (${pd.kind === 'close' ? 'закрытие' : 'перенаправление'}), инициатор ${pd.by.name}`);
    pd.kind === 'close' ? applyClose(pd.payload, me()) : applyRedirect(pd.payload, me());
  }
  const tpls = isDef ? ['Фото приложены, брак виден на снимке {n}.', 'Прошу запросить фото упаковки до выдачи.', 'Дефект подтверждён, возврат продавцу.'] : ['Добрый день. Товар не поступал на ПВЗ, прошу провести разбор.', 'Товар найден на ПВЗ, прошу аннулировать списание.', 'Тара {tare} не доехала до ПВЗ, видео приложено.'];
  function commentsCard() {
    const cm = tk.comments;
    const text = ta('Написать комментарий...', 3);
    const send = () => {
      if (!D.can('tk_comment')) return denyModal();
      if (!text.value.trim()) return;
      cm.push({ who: me().name, at: Date.now(), text: text.value.trim(), mine: true });
      log(tk, 'comment', text.value.trim());
      paint();
    };
    return h(
      'section.card.spot.tx-cm',
      h('header.tx-gh', h('div.tx-gt', h('h3', icon('msg', 16), 'Комментарии и фактура'), h('small.muted', `${cm.length} записей`))),
      tk.facts.length ? h('div.tx-factlist', h('h6', icon('link', 13), `Фактура (${tk.facts.length})`), tk.facts.map((f) => h('span.tx-fchip.k-' + f.kind, icon(f.kind === 'file' ? 'package' : 'link', 12), f.name, f.who ? h('small', f.who) : null))) : null,
      h('div.cm-list', cm.map((c, i) => h('div.cm' + (c.sys ? '.sys' : c.mine ? '.mine' : ''), { style: { '--i': i } }, h('div.cm-h', h('b', c.who), h('small', dts(c.at))), h('p', c.text)))),
      h('div.tx-compose', h('div.cm-tpl', tpls.map((x) => h('button.gchip', { type: 'button', on: { click: () => (text.value = x.replace('{tare}', tk.tare).replace('{n}', '1')) } }, x.replace('{tare}', tk.tare).replace('{n}', '1').slice(0, 38) + '...'))), text, h('button.btn.btn-primary.btn-sm', { type: 'button', on: { click: send } }, icon('msg', 14), 'Добавить комментарий')),
    );
  }
  function workCard() {
    return h(
      'section.card.spot.tx-goods',
      h('header.tx-gh', h('div.tx-gt', h('h3', icon('box', 16), isDef ? 'Товар и фото брака' : 'Товар в обращении'), h('small.muted', isDef ? 'Проверьте дефект по фото и примите решение о списании' : 'Проверьте приёмку на ПВЗ и путь товара до пункта выдачи'))),
      h(
        'div.tx-pitem',
        h('div.tks-img', icon('package', 26)),
        h('div.tx-pitem-t', h('div.tks-shk', h('a.code', { href: '#/shk/' + tk.shk, target: '_blank', rel: 'noopener', title: 'Полная история ШК (новая вкладка)' }, tk.shk), h('button.cp', { type: 'button', 'data-copy': tk.shk, title: 'Копировать' }, icon('copy', 12))), h('b', tk.name), h('small.muted', pm(tk.price / 150 * tk.k, tk.cc), ` · тара ${tk.tare}`)),
        h('div.tx-pitem-a', h('a.btn.btn-sm', { href: '#/shk/' + tk.shk, target: '_blank', rel: 'noopener' }, icon('external', 14), 'История ШК'), h('a.btn.btn-sm.btn-ghost', { href: '#/box/' + tk.tare, target: '_blank', rel: 'noopener' }, icon('box', 14), 'Тара')),
      ),
      isDef
        ? h('div.tx-gal', h('h6', icon('image', 14), `Фото брака (${tk.photos})`), h('div.tx-gal-g', Array.from({ length: tk.photos }, (_, i) => h('button.tx-gph', { type: 'button', style: { '--h': (tk.seed * 7 + i * 53) % 360 }, title: 'Увеличить', on: { click: () => zoomPhoto(tk, i) } }, icon('image', 28), h('span', `Фото ${i + 1}`), h('em.tx-gz', icon('zoom', 13))))), h('div.tx-gdef', icon('alert', 14), h('b', tk.defect), h('small', 'вид брака, указанный ПВЗ')))
        : h('div.tx-gal', h('h6', icon('msg', 14), 'Обращение'), h('p.tx-gcl', tk.reason), h('div.tx-gdef', icon('user', 14), h('b', tk.client.name), h('small', tk.client.phone + ' · данные клиента скрыты'))),
      chainBlock(tk),
    );
  }
  function paint() {
    const closed = tk.status === 'closed';
    const act = [];
    if (!closed && (tk.status === 'new' || tk.status === 'pinned' || !mine())) act.push(h('button.btn.btn-primary', { type: 'button', on: { click: take } }, icon('motion', 15), 'Взять в работу'));
    if (!closed && !tk.pending) act.push(h('button.btn', { type: 'button', on: { click: redirectDialog } }, icon('arrow', 15), 'Перенаправить'));
    act.push(h('button.btn', { type: 'button', on: { click: () => (D.can('tk_comment') ? ((ST.tab = 'cm'), paint()) : denyModal()) } }, icon('msg', 15), 'Добавить комментарий'));
    act.push(h('button.btn', { type: 'button', on: { click: factDialog } }, icon('link', 15), 'Добавить фактуру'));
    if (!closed) act.push(h('button.btn', { type: 'button', on: { click: reownDialog } }, icon('refresh', 15), 'Пересписать на…'));
    if (!closed && D.can('tk_assign')) act.push(h('button.btn', { type: 'button', on: { click: (e) => assignMenu(e.currentTarget, tk, paint) } }, icon('users', 15), 'Закрепить за…'));
    if (!closed && !tk.pending) act.push(h('button.btn.btn-close', { type: 'button', on: { click: () => pvzClose(tk, me, applyClose) } }, icon('check', 15), 'Закрыть тикет'));
    const pend = tk.pending
      ? h('div.tx-pend', icon('shield', 18), h('div', h('b', 'Ожидает подтверждения старшего: ' + (tk.pending.kind === 'close' ? 'закрытие тикета' : 'перенаправление')), h('small', `Инициатор: ${tk.pending.by.name} · ${dts(tk.pending.at)}`)), canConfirm() ? h('div.tx-pa', h('button.btn.btn-sm.btn-primary', { type: 'button', on: { click: () => resolvePending(true) } }, icon('check', 13), 'Подтвердить'), h('button.btn.btn-sm', { type: 'button', on: { click: () => resolvePending(false) } }, icon('x', 13), 'Отклонить')) : null)
      : null;
    const kv = [
      ['Страна разбора', h('span.tx-kvf', flag(tk.cc), ' ', D.COUNTRIES[tk.cc])],
      ['ПВЗ', h('span.tx-pvz', h('b', tk.pvz.id), h('small', `${tk.pvz.typeName} · ${tk.pvz.addr}`))],
      isDef ? ['Вид брака', h('span.tx-defect', icon('alert', 12), tk.defect)] : ['Клиент', h('span.tx-pvz', h('b', tk.client.name), h('small', tk.client.phone))],
      ['Дата создания', dts(tk.created)],
      ['SLA', closed ? h('span.sla.done', icon('check', 13), 'Закрыт ' + dt(tk.closedAt)) : h('span.sla', { dataset: { dl: tk.deadline } }, h('span.sla-t', leftTxt(slaMs(tk))), h('span.sla-b', h('i')))],
      ['Сумма списания', h('span.tx-big', pm(closed ? tk.finalSum : tk.sum, tk.cc))],
      ['Исполнитель', h('span.tx-exec', execCell(tk.executor, 28), tk.takenAt ? h('small', 'взят ' + dts(tk.takenAt)) : null)],
      ...(closed ? [['Решение', tk.verdict]] : []),
    ];
    fill(
      root,
      h(
        'section.tkv-hero.tx-hero',
        h('div.tkv-top', h('a.btn.btn-sm.btn-ghost', { href: '#/tickets' + (tk.sec === 'lo' ? '' : '?s=' + tk.sec) }, icon('back', 14), 'Тикеты'), h('h1', 'Тикет ', h('span.grad', tk.id)), statusChip(tk.status), h('span.dkind', { style: { '--k': isDef ? '#e5484d' : '#0891b2' } }, h('b', isDef ? 'Б' : 'П'), isDef ? 'ПВЗ · брак' : 'ПВЗ'), tk.redirected ? h('span.tx-rtag', icon('arrow', 12), 'Перенаправлен') : null),
        pend,
        h('div.tx-kv', kv.map(([k, v], i) => h('div', { style: { '--i': i } }, h('small', k), h('b', v)))),
        h('div.tkv-acts', act),
      ),
      h(
        'div.tkv-grid',
        h('div.tkv-main', h('div.tk-tabs.tx-tabs', [['work', 'Разбор', 0], ['cm', 'Комментарии и фактура', tk.comments.length + tk.facts.length], ['hist', 'История', tk.audit.length]].map(([id, l, n]) => h('button.tk-tab' + (ST.tab === id ? '.on' : ''), { type: 'button', on: { click: () => ((ST.tab = id), paint()) } }, l, n ? h('span.n', String(n)) : null))), ST.tab === 'work' ? workCard() : ST.tab === 'cm' ? commentsCard() : auditCard(tk)),
        h('aside.tkv-side', asideFlow(tk), asideRights(tk), demoNote()),
      ),
    );
  }
  paint();
  const off = D.onTickets(() => root.isConnected && paint());
  const offT = liveTimers(root);
  return () => (off(), offT());
}

// жабылғанда — кішкене «конфетти»
function burst(el) {
  if (!motionOn() || !el) return;
  const r = el.getBoundingClientRect();
  const cols = ['#3D6BFF', '#10B981', '#F2B200', '#8B5CF6', '#E5484D'];
  for (let i = 0; i < 28; i++) {
    const p = h('i.confetti', { style: { left: r.left + r.width / 2 + 'px', top: r.top + 'px', background: cols[i % cols.length], '--dx': (Math.random() * 2 - 1) * 220 + 'px', '--dy': -(Math.random() * 220 + 80) + 'px', '--r': Math.random() * 720 + 'deg' } });
    document.body.append(p);
    setTimeout(() => p.remove(), 1100);
  }
}
export { attachCalendar };
