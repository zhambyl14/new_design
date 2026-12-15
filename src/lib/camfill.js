// Камера бетімен жұмыс (v0.18.7): «от–до» өрістерін күнімен + уақытымен толтыру және «Скачать видео» батырмасын басу.
// `camFill` / `camDownloadClick` — chrome.scripting.executeScript({ func }) арқылы БЕТТІҢ ІШІНДЕ орындалады: сондықтан
// сыртқы айнымалыларға (closure) мүлдем сүйенбейді, барлық көмекшілері функцияның өз ішінде. Тесттелетін: mocks/mock-cam-fill.html.

/** Камера аралығы: пик уақытынан −5 с (от) … +15 с (до). panel.js («от–до», ⬇) және logic.js («наполнение» тексеруі) бірдей мәнді қолданады. */
export const CAM_BEFORE = 5;
export const CAM_AFTER = 15;

/** «ДД.ММ.ГГГГ сс:мм:сс[:мс]» ± секунд → «ДД.ММ.ГГГГ сс:мм:сс» (түн ортасынан асса — күн де ауысады). Күн жоқ болса — ''. */
export function shiftDt(datetime, sec) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/.exec(datetime || '');
  if (!m) return '';
  const d = new Date(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4], +m[5], +m[6]) + sec * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}`;
}

/** Камера бетінде: «от» / «до» күн + уақыт input-тарын толтырады. from / to: «ДД.ММ.ГГГГ сс:мм:сс» немесе тек «сс:мм:сс».
 *  → { ok, dates (күн өрістері табылып қойылды ма), wantDates (күн сұралды ма), found } */
export function camFill(from, to) {
  const TIME = /^\d{2}:\d{2}:\d{2}$/;
  const DATE = /^\d{2}\.\d{2}\.\d{4}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const all = [...document.querySelectorAll('input')];
  const isDate = (i) => !!i && (i.type === 'date' || DATE.test(i.value || '') || DATE.test(i.placeholder || '') || ISO.test(i.value || ''));
  const split = (s) => {
    const [d, t] = String(s).split(' ');
    return t ? { date: d, time: t } : { date: '', time: d };
  };
  const inputs = all.filter((i) => TIME.test(i.placeholder || '') || TIME.test(i.value || ''));
  // «от» / «до» белгісі (алдыңғы бауырлас элемент мәтіні) бойынша; болмаса — төменгі екі time input
  const labelOf = (el) => {
    let n = el;
    for (let d = 0; d < 4 && n; d++, n = n.parentElement) {
      for (let s = n.previousElementSibling; s; s = s.previousElementSibling) {
        const tx = (s.textContent || '').trim().toLowerCase();
        if (tx === 'от' || tx === 'до') return tx;
      }
    }
    return '';
  };
  let a = inputs.find((i) => labelOf(i) === 'от');
  let b = inputs.find((i) => labelOf(i) === 'до');
  if (!a || !b) {
    if (inputs.length < 2) return { ok: false, found: inputs.length };
    [a, b] = inputs.slice(-2);
  }
  // Күн өрісі — «от»/«до» уақыт өрісінің ДӘЛ алдындағы input (камерада: от [күн] [уақыт] до [күн] [уақыт])
  const dateOf = (timeEl) => {
    const prev = all[all.indexOf(timeEl) - 1];
    return isDate(prev) && !TIME.test(prev.value || '') ? prev : null;
  };
  const set = (el, v, enter = false) => {
    el.focus();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    if (enter) {
      // Ant DatePicker жазылған күнді Enter / blur кезінде ғана қабылдайды
      for (const type of ['keydown', 'keyup']) el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
    el.blur();
  };
  // «ДД.ММ.ГГГГ» → өрістің пішіміне (type=date → ГГГГ-ММ-ДД, әйтпесе беттегідей ДД.ММ.ГГГГ)
  const fmtDate = (el, ddmmyyyy) => {
    const [d, m, y] = ddmmyyyy.split('.');
    return el.type === 'date' || ISO.test(el.value || '') ? `${y}-${m}-${d}` : ddmmyyyy;
  };
  const num = (v) => {
    const s = String(v || '');
    let m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(s);
    if (m) return +(m[3] + m[2] + m[1]);
    m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? +(m[1] + m[2] + m[3]) : 0;
  };
  const f = split(from);
  const t = split(to);
  const da = f.date ? dateOf(a) : null;
  const db = t.date ? dateOf(b) : null;
  // Күндер алдымен (аралық «от > до» күй болмасын деп: жаңа күн ескіден кеш болса — «до» бірінші)
  if (da && db) {
    const later = num(t.date) > num(db.value);
    const order = later ? [[db, t.date], [da, f.date]] : [[da, f.date], [db, t.date]];
    for (const [el, d] of order) set(el, fmtDate(el, d), true);
  } else {
    if (da) set(da, fmtDate(da, f.date), true);
    if (db) set(db, fmtDate(db, t.date), true);
  }
  set(a, f.time);
  set(b, t.time);
  return { ok: true, dates: !!(da && db), wantDates: !!(f.date && t.date) };
}

/** Камера бетінде: «Скачать видео» батырмасын басады (SVG белгішесі screen-tool.js DL_ICON-мен бірдей, немесе title / aria-label).
 *  name берілсе — screen-tool.js атау СҰРАМАЙДЫ: сол атауды (жүктеу алдында) background-қа береді (user v0.18.9: ⬇ ештеңе сұрамасын).
 *  Атау белгісі `<html data-shk-dl-name>` арқылы беріледі (screen-tool.js басу кезінде бірден алып тастайды).
 *  probe=true — тек батырма бар / қосулы ма тексереді, баспайды.
 *  → { ok, ready (probe), disabled, handled (name-ді screen-tool.js алды ма) } */
export function camDownloadClick(name, probe) {
  const SIG = ['M17.1778 12.5307', 'M3.2 14.4615']; // screen-tool.js DL_ICON-мен бірдей
  const isDl = (b) => {
    const ds = [...b.querySelectorAll('svg path')].map((x) => (x.getAttribute('d') || '').trim());
    return SIG.every((s) => ds.some((d) => d.startsWith(s))) || /скачать\s*видео|download\s*video/i.test(`${b.title || ''} ${b.getAttribute('aria-label') || ''}`);
  };
  const b = [...document.querySelectorAll('button, [role="button"]')].find(isDl);
  if (!b) return { ok: false };
  if (b.disabled || b.getAttribute('aria-disabled') === 'true') return { ok: false, disabled: true };
  if (probe) return { ok: true, ready: true };
  const root = document.documentElement;
  if (name) root.dataset.shkDlName = String(name);
  b.click();
  const handled = !root.dataset.shkDlName; // screen-tool.js белгіні бірден алып тастайды
  delete root.dataset.shkDlName;
  return { ok: true, handled };
}

/** Камера бетінде: плеердің «к дате» күн + уақыт input-тарын толтырады — ойнатқышты сол сәтке апару үшін
 *  (v0.18.10: панельдегі уақыт тайлын басқанда). at: «ДД.ММ.ГГГГ сс:мм:сс[:мс]» (күнімен) немесе тек «сс:мм:сс».
 *  Уақыт өрісі: data-testid="initial-moment-time" (көрінетіні); жоқ болса — «к дате» жазуымен бір контейнердегі input.
 *  Күн өрісі (v0.18.13, user: «осы жерге қой» — <input placeholder="31.10.2026" class="ant-input … bb" style="width:110px">,
 *  data-testid ЖОҚ): уақыт өрісімен БІР қатардағы (≤ 3 input-ты ең жақын контейнер) алдыңғы күн input-ы; табылмаса —
 *  data-testid="initial-moment-date".
 *  Күнді қою: 1) таңбалап жазу + Enter → blur → мәнді ТЕКСЕРУ; 2) қабылданбаса — күнтізбе (popup): керек айға ‹ › арқылы
 *  барып, күнді басу; ай тақырыптан оқылады, болмаса болжанады, қате ай таңдалса — input-тағы нәтижеден біліп, қайталайды
 *  (3 айналым); 3) бәрібір болмаса — себебі (why) мен popup / қатардың HTML-і (snap) қайтарылады → панель диагностикаға жазады.
 *  Async: executeScript нәтижесін күтеді.
 *  → { ok, date (күн расталды ма), wantDate, time (уақыт расталды ма), how: 'typed' | 'calendar' | 'none', why, snap, field } */
export async function camAt(at, mode) {
  // v0.21.40 (user: «от / до-да дайындап отырған даталар мен уақыттар жоқ болып кетпесін»): mode === 'range' → at = [от, до],
  // «от» / «до» өрістері «к дате»-дегідей сенімді тәсілмен (таңбалап + Enter + тексеру + күнтізбе) қойылады.
  const RANGE = mode === 'range';
  const parse = (v) => /^(?:(\d{2}\.\d{2}\.\d{4})\s+)?(\d{2}:\d{2}:\d{2})/.exec(String(v || '').trim());
  const PAIRS = (RANGE ? [[at && at[0], 'от'], [at && at[1], 'до']] : [[at, 'at']]).map(([v, lab]) => {
    const x = parse(v);
    return x ? { lab, wantDate: x[1] || '', wantTime: x[2] } : null;
  });
  if (PAIRS.some((x) => !x)) return { ok: false, error: 'bad' };
  let { wantDate, wantTime } = PAIRS[0];
  const fast = RANGE; // «от–до» — тезірек (пайдаланушы күтіп отырады)
  const wait = (ms) => new Promise((r) => setTimeout(r, fast ? Math.ceil(ms * 0.55) : ms));
  const TIME = /^\d{2}:\d{2}:\d{2}$/;
  const DATE = /^\d{2}\.\d{2}\.\d{4}$/;
  const ISO = /^\d{4}-\d{2}-\d{2}$/;
  const visible = (x) => {
    if (!x || !x.isConnected || !x.getClientRects().length) return false;
    const st = getComputedStyle(x);
    return st.visibility !== 'hidden' && st.display !== 'none';
  };
  const isTime = (i) => TIME.test(i.placeholder || '') || TIME.test((i.value || '').trim());
  const isDateIn = (i) => !!i && i.tagName === 'INPUT' && (i.type === 'date' || DATE.test(i.placeholder || '') || DATE.test((i.value || '').trim()) || ISO.test((i.value || '').trim()));
  const firstVisible = (sel) => {
    const l = [...document.querySelectorAll(sel)];
    return l.find(visible) || l[0] || null;
  };

  // ---- өрістер ----
  // «от» / «до» белгісі: уақыт өрісінің алдыңғы бауырлас элементінің мәтіні (4 деңгейге дейін)
  const labelOf = (el) => {
    let n = el;
    for (let d = 0; d < 4 && n; d++, n = n.parentElement) {
      for (let s2 = n.previousElementSibling; s2; s2 = s2.previousElementSibling) {
        const tx = (s2.textContent || '').trim().toLowerCase();
        if (tx === 'от' || tx === 'до') return tx;
      }
    }
    return '';
  };
  const rowDate = (tEl) => {
    const all = [...document.querySelectorAll('input')];
    const ti = all.indexOf(tEl);
    for (let box = tEl.parentElement, d = 0; box && d < 5; box = box.parentElement, d++) {
      const ins = [...box.querySelectorAll('input')];
      if (ins.length > 3) break; // қатардан шығып кеттік (басқа өрістер де кіреді)
      const prev = ins.filter((i) => i !== tEl && all.indexOf(i) < ti && isDateIn(i));
      if (prev.length) return prev[prev.length - 1];
    }
    const prev = all[ti - 1];
    return isDateIn(prev) && !isTime(prev) ? prev : null;
  };
  const locateRange = (lab) => {
    const times = [...document.querySelectorAll('input')].filter((i) => isTime(i) && i.getAttribute('data-testid') !== 'initial-moment-time');
    let t = times.find((i) => labelOf(i) === lab && visible(i)) || times.find((i) => labelOf(i) === lab);
    if (!t && times.length >= 2) t = lab === 'от' ? times[times.length - 2] : times[times.length - 1];
    return t ? { tEl: t, dEl: rowDate(t) } : null;
  };
  if (RANGE) {
    const locs = PAIRS.map((pp) => locateRange(pp.lab));
    if (locs.some((x) => !x)) return { ok: false, found: locs.filter(Boolean).length };
    PAIRS.forEach((pp, k) => Object.assign(pp, locs[k]));
  }
  let tEl = RANGE ? PAIRS[0].tEl : firstVisible('input[data-testid="initial-moment-time"]');
  let dEl = RANGE ? PAIRS[0].dEl : null;
  if (!RANGE && !tEl) {
    // қосалқы жол: «к дате» жазуымен бір контейнердегі input-тар (басқа — «от»/«до» — өрістерге түспеу үшін ең жақын контейнер ғана)
    const lab = [...document.querySelectorAll('span, div, label, p')].find((x) => !x.children.length && /^к\s*дате$/i.test((x.textContent || '').trim()));
    for (let box = lab && lab.parentElement, d = 0; box && d < 3; box = box.parentElement, d++) {
      const ins = [...box.querySelectorAll('input')];
      if (!ins.some(isTime)) continue;
      if (ins.length > 2) break; // контейнер тым үлкен (от/до өрістері де кіреді) — тимейміз
      tEl = ins.find(isTime);
      dEl = ins[ins.indexOf(tEl) - 1] || null;
      break;
    }
  }
  if (!tEl) return { ok: false, error: 'nofield' };
  if (!RANGE) {
    if (!dEl) dEl = rowDate(tEl);
    if (!dEl) dEl = firstVisible('input[data-testid="initial-moment-date"]');
    Object.assign(PAIRS[0], { tEl, dEl });
  }

  // ---- оқиғалар ----
  const nset = (el, v) => Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v);
  const KEYS = { Enter: [13, 'Enter'], Escape: [27, 'Escape'] };
  const key = (el, type, k) => {
    const [code, name] = KEYS[k] || [0, ''];
    el.dispatchEvent(new KeyboardEvent(type, { key: k, code: name, keyCode: code, which: code, bubbles: true, cancelable: true }));
  };
  const enter = (el) => ['keydown', 'keypress', 'keyup'].forEach((ty) => key(el, ty, 'Enter'));
  const mouse = (el) => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      el.dispatchEvent(new (type.startsWith('pointer') && window.PointerEvent ? PointerEvent : MouseEvent)(type, { bubbles: true, cancelable: true, view: window }));
    }
  };
  // Бет фокуста болмаса (панельде басқан кезде) focus()/blur() оқиғалары шықпайды — қолмен жібереміз
  const focusEl = (el) => {
    el.focus();
    if (!document.hasFocus()) {
      el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      el.dispatchEvent(new FocusEvent('focus'));
    }
  };
  const blurEl = (el) => {
    const had = document.hasFocus();
    el.blur();
    if (!had) {
      el.dispatchEvent(new FocusEvent('blur'));
      el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    }
  };
  const typeInto = async (el, text) => {
    focusEl(el);
    try {
      el.select();
    } catch (e) {
      /* type=date және т.б. */
    }
    nset(el, '');
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'deleteContentBackward' }));
    let cur = '';
    for (const ch of text) {
      key(el, 'keydown', ch);
      cur += ch;
      nset(el, cur);
      el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: ch }));
      key(el, 'keyup', ch);
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const normDate = (v) => {
    const s = String(v || '').trim();
    let x = /^(\d{2})\.(\d{2})\.(\d{4})/.exec(s);
    if (x) return `${x[3]}-${x[2]}-${x[1]}`;
    x = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    return x ? `${x[1]}-${x[2]}-${x[3]}` : '';
  };
  let wantIso = wantDate ? normDate(wantDate) : '';
  const dateOk = () => !!dEl && normDate(dEl.value) === wantIso;
  const timeOk = () => (tEl.value || '').trim().slice(0, 8) === wantTime;

  // ---- күнтізбе (ашылған popup) ----
  const MONTHS = [/январ/i, /феврал/i, /март/i, /апрел/i, /ма[йя]/i, /июн/i, /июл/i, /август/i, /сентябр/i, /октябр/i, /ноябр/i, /декабр/i];
  const monthIn = (s) => MONTHS.findIndex((re) => re.test(s || ''));
  const TODAY_RE = /^(сегодня|today)$/i;
  const own = (x) => (x.textContent || '').trim();
  // Күн ұяшықтары: мәтіні 1–2 сан болатын ЕҢ ТЕРЕҢ көрінетін элемент (<td><span>5</span></td> → span; <div><i/>5</div> → div)
  const numCells = (root) => {
    const out = [];
    for (const x of root.querySelectorAll('*')) {
      const tx = own(x);
      if (!/^\d{1,2}$/.test(tx)) continue;
      if ([...x.children].some((c) => own(c) === tx)) continue;
      if (visible(x)) out.push(x);
    }
    return out;
  };
  const findPopup = () => {
    const labs = [...document.querySelectorAll('*')].filter((x) => TODAY_RE.test(own(x)) && ![...x.children].some((c) => TODAY_RE.test(own(c))) && visible(x));
    // Тек «Сегодня» жазуы бар күнтізбе: басқа сандар тізімін (мыс. камералар) кездейсоқ баспау үшін
    for (const lab of labs) for (let n = lab, d = 0; n && d < 10; n = n.parentElement, d++) if (numCells(n).length >= 28) return n;
    return null;
  };
  const viewOf = (pop) => {
    const txt = pop.innerText || pop.textContent || '';
    const mi = monthIn(txt);
    const y = /(?:^|\D)(20\d{2})(?:\D|$)/.exec(txt);
    return mi >= 0 ? { m: mi, y: y ? +y[1] : null } : null;
  };
  const navBtns = (pop, cells) => {
    const lab = (b) => `${b.getAttribute('aria-label') || ''} ${b.getAttribute('title') || ''} ${typeof b.className === 'string' ? b.className : (b.className && b.className.baseVal) || ''} ${b.textContent || ''}`;
    const topY = cells.length ? Math.min(...cells.map((c) => c.getBoundingClientRect().top)) : Infinity;
    const pointer = [...pop.querySelectorAll('*')].filter((x) => x.querySelector('svg') && !own(x) && getComputedStyle(x).cursor === 'pointer');
    let cand = [...new Set([...pop.querySelectorAll('button, [role="button"], [class*="prev" i], [class*="next" i]'), ...pointer])].filter(
      (b) =>
        visible(b) &&
        !cells.some((c) => b.contains(c) || c.contains(b)) &&
        !/\d/.test(b.textContent || '') &&
        monthIn(b.textContent) < 0 &&
        !TODAY_RE.test(own(b)) &&
        !/super|year|год|«|»|double/i.test(lab(b)) &&
        b.getBoundingClientRect().bottom <= topY + 2,
    );
    cand = cand.filter((b) => !cand.some((o) => o !== b && o.contains(b))); // ішкі белгіше емес — сыртқы батырма
    const byX = [...cand].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
    const prev = cand.find((b) => /prev|пред|назад|left|‹|<|←/i.test(lab(b))) || byX[0] || null;
    const next = cand.find((b) => /next|след|впер|right|›|>|→/i.test(lab(b))) || byX[byX.length - 1] || null;
    return { prev, next: next === prev ? null : next };
  };
  const openPopup = async () => {
    if (findPopup()) return findPopup();
    mouse(dEl);
    focusEl(dEl);
    await wait(350);
    return findPopup();
  };
  const pickFromCalendar = async () => {
    const [dd, mo, yy] = wantDate.split('.').map(Number);
    const want = yy * 12 + (mo - 1);
    const now = new Date();
    const rounds = [];
    for (let round = 0; round < 3; round++) {
      const info = {};
      rounds.push(info);
      let pop = await openPopup();
      if (!pop) {
        info.err = 'nopopup';
        return { ok: false, rounds };
      }
      // Ай: тақырыптан; оқылмаса — input-тағы (таңдалған) күннің айы (Ant күнтізбесі сол айда ашылады; v0.19.43 — бұрын
      // 0-айналымда бүгінгі ай алынатын, ай ауысқанда қателесетін), ол да жоқ болса — бүгінгі ай
      const cur = normDate(dEl.value);
      const assumed = cur ? +cur.slice(0, 4) * 12 + (+cur.slice(5, 7) - 1) : now.getFullYear() * 12 + now.getMonth();
      let shift = 0;
      for (let step = 0; step < 26; step++) {
        pop = findPopup();
        if (!pop) {
          info.err = 'closed';
          break;
        }
        const v = viewOf(pop);
        const idx = v ? (v.y ?? now.getFullYear()) * 12 + v.m : assumed + shift;
        info.view = `${idx % 12 + 1}.${Math.floor(idx / 12)}${v ? '' : '?'}`;
        const diff = want - idx;
        if (diff === 0) break;
        const nb = navBtns(pop, numCells(pop));
        const btn = diff < 0 ? nb.prev : nb.next;
        if (!btn) {
          // Басқа айға бара алмаймыз — қате күнді баспаймыз (ойнатқыш басқа күнге секірмесін)
          info.err = 'nonav';
          return { ok: false, rounds };
        }
        mouse(btn);
        shift += diff < 0 ? -1 : 1;
        info.navs = (info.navs || 0) + 1;
        await wait(250);
      }
      pop = findPopup();
      if (!pop) {
        info.err = info.err || 'closed';
        continue;
      }
      const cells = numCells(pop);
      const nums = cells.map((c) => +own(c));
      info.cells = cells.length;
      const i1 = nums.indexOf(1);
      if (i1 < 0) {
        info.err = 'nocells';
        return { ok: false, rounds };
      }
      let i2 = i1 + 1;
      while (i2 < nums.length && nums[i2] > nums[i2 - 1]) i2++;
      const k = i1 + dd - 1;
      if (k >= i2 || nums[k] !== dd) {
        info.err = 'noday';
        return { ok: false, rounds };
      }
      const before = normDate(dEl.value);
      mouse(cells[k]);
      await wait(400);
      if (dateOk()) return { ok: true, rounds };
      info.after = normDate(dEl.value) || '(бос)';
      if (info.after === before) info.err = info.err || 'nochange'; // басу қабылданбады (немесе өшірулі күн)
    }
    return { ok: false, rounds };
  };
  // Диагностика үшін: тазаланған HTML (script/style жоқ, svg сызбалары қысқартылған)
  const clean = (el, max) => {
    if (!el) return '';
    const c = el.cloneNode(true);
    c.querySelectorAll('script, style').forEach((x) => x.remove());
    c.querySelectorAll('path').forEach((p) => {
      const d = p.getAttribute('d') || '';
      if (d.length > 24) p.setAttribute('d', d.slice(0, 24) + '…');
    });
    return c.outerHTML.slice(0, max);
  };

  // ---- күн ----
  // v0.21.19 (диагностика: how=typed, бірақ соңында күн жоқ): жазылған күн өрісте бір сәт тұрады, ал уақытты Enter-мен
  // қойғанда плеер өрісті қайта салып, ескі күнге қайтарады — яғни күн қабылданбаған. Сондықтан уақыттан КЕЙІН қайта
  // тексереміз (элементтер ауысса — жаңасын табамыз); күн жоғалса — күнтізбеден басамыз (ол плеердің өз onChange-і).
  let cur = PAIRS[0];
  const refresh = () => {
    if (RANGE) {
      if ((tEl && !tEl.isConnected) || (dEl && !dEl.isConnected)) {
        const l = locateRange(cur.lab);
        if (l) ({ tEl, dEl } = l);
      }
    } else {
      if (tEl && !tEl.isConnected) tEl = firstVisible('input[data-testid="initial-moment-time"]') || tEl;
      if (dEl && !dEl.isConnected) dEl = firstVisible('input[data-testid="initial-moment-date"]') || dEl;
    }
    cur.tEl = tEl;
    cur.dEl = dEl;
  };
  // Жұпқа ауысу: ағымдағы айнымалылар (dateOk / timeOk / күнтізбе соларды қолданады)
  const use = (pp) => {
    cur = pp;
    ({ tEl, dEl, wantDate, wantTime } = pp);
    wantIso = wantDate ? normDate(wantDate) : '';
    refresh();
  };
  const settle = async () => {
    await wait(600);
    refresh();
  };
  const setTime = async () => {
    await typeInto(tEl, wantTime);
    enter(tEl);
    await wait(200);
    blurEl(tEl);
    await wait(150);
  };
  const calWhy = (c) => 'typed:' + (normDate(dEl.value) || 'бос') + ' · ' + c.rounds.map((r) => [r.err, r.view, r.navs ? 'nav' + r.navs : '', r.after].filter(Boolean).join('/')).join(' | ');
  const closePop = () => {
    if (dEl && findPopup()) {
      // күнтізбе ашық қалса — жабамыз (видеоны жауып тұрмасын)
      key(dEl, 'keydown', 'Escape');
      key(document, 'keydown', 'Escape');
    }
  };
  let how = 'none';
  let why = '';
  let cal = null;
  let lost = false;
  const setDate = async () => {
  if (wantDate && dEl) {
    if (dEl.type === 'date') {
      nset(dEl, wantIso);
      dEl.dispatchEvent(new Event('input', { bubbles: true }));
      dEl.dispatchEvent(new Event('change', { bubbles: true }));
      if (dateOk()) how = 'typed';
    } else {
      await typeInto(dEl, wantDate);
      enter(dEl);
      await wait(400);
      blurEl(dEl); // қабылданбаған мәтін осы кезде ескі күнге қайтады
      await wait(300);
      if (dateOk()) how = 'typed';
    }
    if (!dateOk()) {
      cal = await pickFromCalendar();
      if (cal.ok) how = 'calendar';
      else why = calWhy(cal);
    }
  } else if (wantDate) {
    why = 'nodatefield';
  }
  closePop();
  };
  // «от–до»: жаңа «до» күні қазіргісінен кеш болса — «до» бірінші (аралық «от > до» күйге түспесін)
  const order = [...PAIRS];
  if (RANGE && PAIRS[1].dEl && PAIRS[1].wantDate && normDate(PAIRS[1].wantDate) > normDate(PAIRS[1].dEl.value)) order.reverse();
  for (const pp of order) {
    use(pp);
    await setDate();
    await setTime();
    pp.why = why;
    pp.how = how;
    why = '';
    how = 'none';
  }
  // ---- қайта тексеру (бет өрістерді қайта салса — жоғалғанын қайта қоямыз) ----
  for (const pp of order) {
    use(pp);
    why = pp.why;
    how = pp.how;
    lost = false;
  for (let round = 0; round < 2; round++) {
    await settle();
    const dOk = !wantDate || !dEl || dateOk();
    if (dOk && timeOk()) break;
    if (!dOk) {
      if (why) break; // күнтізбе бұрын да сәтсіз болды
      lost = true; // уақыттан кейін күн ескісіне қайтты — жазу қабылданбаған
      cal = await pickFromCalendar();
      closePop();
      if (cal.ok) how = 'calendar';
      else {
        why = 'lost-after-time · ' + calWhy(cal);
        break;
      }
      await settle();
    }
    if (!timeOk()) await setTime();
  }
    pp.why = why;
    pp.how = how;
    pp.lost = lost;
  }
  if (RANGE) {
    // Соңғы тексеру: екінші жұпты қойғанда біріншісі қайта салынып кетсе — тағы бір рет
    await settle();
    for (const pp of order) {
      use(pp);
      if (!timeOk()) await setTime();
      if (wantDate && dEl && !dateOk() && !pp.why) {
        await setDate();
        await setTime();
      }
    }
    await settle();
    const res = PAIRS.map((pp) => {
      use(pp);
      return { lab: pp.lab, date: wantDate ? !!dEl && dateOk() : false, time: timeOk(), how: pp.how, why: pp.why || (wantDate && !(dEl && dateOk()) ? 'not-accepted' : '') };
    });
    closePop();
    return {
      ok: true,
      wantDates: PAIRS.every((pp) => !!pp.wantDate),
      dates: PAIRS.every((pp) => !!pp.dEl),
      date: res.every((r) => r.date),
      time: res.every((r) => r.time),
      pairs: res,
      why: res.map((r) => r.why && `${r.lab}:${r.why}`).filter(Boolean).join(' · '),
    };
  }
  use(PAIRS[0]);
  why = PAIRS[0].why || '';
  how = PAIRS[0].how || 'none';
  lost = !!PAIRS[0].lost;
  let snap = '';
  if (wantDate && !dateOk()) {
    // Келесі түзету үшін: күнтізбе мен «к дате» қатарының құрылымы
    const pop = dEl ? await openPopup() : null;
    let row = tEl;
    for (let i = 0; i < 3 && row.parentElement; i++) row = row.parentElement;
    snap = `<!-- к дате қатары -->\n${clean(row, 8000)}\n<!-- күнтізбе -->\n${pop ? clean(pop, 30000) : '(табылмады)'}`;
    if (!pop) {
      const extra = [...document.querySelectorAll('[class*="popover" i], [class*="dropdown" i], [class*="picker" i], [class*="calendar" i]')].filter(visible).slice(0, 3);
      snap += extra.map((x) => '\n<!-- popup? -->\n' + clean(x, 12000)).join('');
    }
  }
  closePop();
  const field = dEl ? { testid: dEl.getAttribute('data-testid') || '', placeholder: dEl.placeholder || '', width: dEl.style.width || '' } : null;
  return { ok: true, date: wantDate ? dateOk() : false, wantDate: !!wantDate, time: timeOk(), how, why: why || (wantDate && !dateOk() ? (lost ? 'lost-after-time' : 'not-accepted') : ''), lost, snap, field };
}
