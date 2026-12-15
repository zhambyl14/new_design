// Бөлімдерге ортақ кесте көмекшілері: core.enhanceTable ережелеріне белгі қою (th[data-filter], th[data-prio]).
// Енге сыйғызу, «Столбцы» таңдауы, сұрыптау, сүзгі — core.enhanceTable-де; бұл жерде тек қай баған екінші қатарлы / сүзгілі екені.
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Сүзгі тек осы бағандарда (th[data-filter]) */
export function markFilters(wrap, labels = []) {
  const want = labels.map(norm);
  wrap.querySelectorAll('thead th').forEach((th) => {
    const l = norm(th.textContent);
    if (want.some((w) => l === w || l.startsWith(w))) th.setAttribute('data-filter', '');
  });
  return wrap;
}

/** Екінші қатарлы бағандар: тар болса аз маңыздысынан бастап жасырылады (prio 3 - бірінші, 2 - кейін) */
export function markPrio(wrap, labels = []) {
  const half = Math.ceil(labels.length / 2);
  labels.forEach((lab, i) => {
    const w = norm(lab);
    wrap.querySelectorAll('thead th').forEach((th) => {
      const l = norm(th.textContent);
      if (l === w || l.startsWith(w)) th.setAttribute('data-prio', i < half ? '3' : '2');
    });
  });
  return wrap;
}

/** fitTable(wrap, {sec, filters}) - сыйғызу ережесі core-да; мұнда тек белгілер */
export function fitTable(wrap, { sec = [], filters = [] } = {}) {
  markPrio(wrap, sec);
  markFilters(wrap, filters);
  return wrap;
}

export { money } from '../people.js';
