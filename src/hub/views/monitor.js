// «Панель мониторинга» (v0.22.8): Роман — отдельная вкладка, реализацию продумаем позже. Пока заглушка.
import { h, icon } from '../core.js';

export function render(outlet) {
  outlet.append(
    h('section.card.mon-soon', h('div.mon-ic', icon('grid', 28)), h('h2', 'Панель мониторинга'), h('p.sec', 'Отдельная вкладка, не зависит от управления ролями. Реализацию продумаем позже.')),
  );
}
