// СКУД карточкасы (демо, ТЗ 3.5): вход / выход за сутки, таймлайн смены, камера турникета, ночная смена.
import { attachCalendar, fill, h, icon, toast } from '../core.js';
import * as D from '../demo.js';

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

export function skudCard(emp, atMs) {
  let day = atMs || Date.now();
  const el = h('section.card.spot.skud');
  const inp = h('input.input.input-sm.skud-d', { type: 'text', value: dmy(day), placeholder: 'ДД.ММ.ГГГГ', 'aria-label': 'Дата' });
  attachCalendar(inp, {
    time: false,
    onPick: (v) => {
      const m = v.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      if (m) ((day = new Date(+m[3], +m[2] - 1, +m[1], 12).getTime()), paint());
    },
  });
  const shift = (d) => ((day += d * 864e5), (inp.value = dmy(day)), paint());
  const body = h('div.card-b');
  el.append(
    h(
      'header.card-h',
      h('h3', icon('door2', 16), h('span', 'СКУД · вход / выход')),
      h('div.acts', h('button.btn.btn-sm.btn-ghost', { type: 'button', title: 'Предыдущий день', on: { click: () => shift(-1) } }, '‹'), inp, h('button.btn.btn-sm.btn-ghost', { type: 'button', title: 'Следующий день', on: { click: () => shift(1) } }, '›')),
    ),
    body,
  );
  function paint() {
    const s = D.skud(emp, day);
    const ev = s.events;
    let inside = 0;
    let breaks = 0;
    const segs = [];
    for (let i = 0; i < ev.length - 1; i++) {
      const a = ev[i];
      const b = ev[i + 1];
      if (a.dir === 'in') (inside += b.at - a.at), segs.push({ a: a.at, b: b.at, k: 'in' });
      else (breaks += b.at - a.at), segs.push({ a: a.at, b: b.at, k: 'out' });
    }
    const span = s.to - s.from;
    const pos = (ms) => ((ms - s.from) / span) * 100;
    const hours = [];
    for (let t = Math.ceil(s.from / 3600e3) * 3600e3; t <= s.to; t += 3 * 3600e3) hours.push(h('span.skud-hr', { style: { left: pos(t) + '%' } }, hm(t)));
    fill(
      body,
      h(
        'div.skud-sum',
        h('div', h('small', 'Первый вход'), h('b', hm(ev[0].at))),
        h('div', h('small', 'Последний выход'), h('b', hm(ev[ev.length - 1].at))),
        h('div.t-arrive', h('small', 'На территории'), h('b', dur(inside))),
        h('div.t-transit', h('small', 'Перерывы / выходы'), h('b', dur(breaks))),
        s.night ? h('div.t-sold', h('small', 'Смена'), h('b', 'Ночная (с прошлого дня)')) : h('div', h('small', 'Смена'), h('b', 'Дневная')),
      ),
      h(
        'div.skud-tl',
        h('div.skud-track', segs.map((g, i) => h('i.sg-' + g.k, { style: { left: pos(g.a) + '%', width: Math.max(0.4, pos(g.b) - pos(g.a)) + '%', '--i': i }, title: `${g.k === 'in' ? 'На территории' : 'Вне территории'}: ${hm(g.a)} → ${hm(g.b)}` }))),
        h('div.skud-hrs', hours),
      ),
      h(
        'ol.skud-ev',
        ev.map((e, i) =>
          h(
            'li.ev-' + e.dir,
            { style: { '--i': i } },
            h('span.ev-ic', icon(e.dir === 'in' ? 'arrow' : 'back', 14)),
            h('b', hm(e.at)),
            h('span', e.dir === 'in' ? 'Вход' : 'Выход'),
            h('span.muted', e.gate),
            e.cam ? h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => toast(`Камера турникета: ${e.gate}, ${hm(e.at)} (демо)`, 'ok') } }, icon('camera', 13), 'Видео') : h('span.muted.small', 'нет камеры'),
          ),
        ),
      ),
      h('div.demo-note', icon('info', 14), 'Демо-данные СКУД. Ночная смена показывается с предыдущего дня.'),
    );
  }
  paint();
  return el;
}
