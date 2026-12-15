// Бұрынғы плавающие окна алынды: сілтемелер жаңа қойындыда ашылады (core.js installLinks).
// Экспорттар импорттар бұзылмасын деп сақталды.
import { openTab } from './core.js';

export const WIN_ROUTES = new Set(['box', 'emp', 'mx', 'ws', 'shk', 'rid', 'ticket']);

/** openWin(path) — жаңа браузер қойындысында ашады (мыс. '/emp/1000001?at=…') */
export function openWin(path, opts = {}) {
  let p = String(path || '').replace(/^#/, '');
  if (!p.startsWith('/')) p = '/' + p;
  if (opts.at && !/[?&]at=/.test(p)) p += (p.includes('?') ? '&' : '?') + 'at=' + encodeURIComponent(opts.at);
  openTab('#' + p);
  return null;
}
export const closeAllWins = () => {};
export const winCount = () => 0;
/** initWin(env) — бұрынғы терезелер қабаты жоқ; сілтемелерді core.js өзі ұстайды */
export function initWin() {}
