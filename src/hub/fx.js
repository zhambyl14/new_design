// iMag Платформа: әсерлер. Курсор сақинасы, магнит, spotlight, zoomable, countUp, ripple.
// Барлығы transform / CSS-айнымалы арқылы (layout тербелтпейді), rAF-пен.
import { h, icon, motionOn, prefs, t, useZoomable } from './core.js';

const MAGNET_SEL = '[data-magnet], button:not([disabled]), a[href], .chip, [role="button"], .zoomable, .rail-item, .type-card';
const TEXT_SEL = 'input, textarea, select, [contenteditable="true"], .tbl td';

let started = false;

export function initFx() {
  if (started) return;
  started = true;
  initCursor();
  initSpotlight();
  initMagnetic();
  initRipple();
}

// ---------- Курсор сақинасы ----------
function initCursor() {
  if (matchMedia('(hover: none)').matches) return;
  const ring = h('div.cursor-ring', { 'aria-hidden': 'true' });
  document.body.append(ring);
  let tx = -100;
  let ty = -100; // мақсат (курсор немесе магнит орталығы)
  let x = -100;
  let y = -100; // ағымдағы
  let raf = 0;
  let snapped = null;
  let first = true;
  const live = () => prefs.get().cursor !== false && motionOn();

  const frame = () => {
    raf = 0;
    const k = snapped ? 0.28 : 0.34;
    x += (tx - x) * k;
    y += (ty - y) * k;
    ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    if (Math.abs(tx - x) > 0.3 || Math.abs(ty - y) > 0.3) raf = requestAnimationFrame(frame);
  };
  const kick = () => raf || (raf = requestAnimationFrame(frame));

  const unsnap = () => {
    if (!snapped) return;
    snapped = null;
    ring.classList.remove('snap');
    ring.style.removeProperty('--rw');
    ring.style.removeProperty('--rh');
    ring.style.removeProperty('--rr');
  };

  addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType === 'touch' || !live()) return ring.classList.remove('on');
      ring.classList.add('on');
      const over = e.target.closest?.(TEXT_SEL);
      ring.classList.toggle('hide', !!over && over.matches('input, textarea, select, [contenteditable="true"]'));
      const mg = e.target.closest?.(MAGNET_SEL);
      // бірінші қозғалыста сақина бұрыштан ұшып келмейді
      if (first) {
        x = e.clientX;
        y = e.clientY;
        first = false;
      }
      if (mg && !mg.closest('.cursor-ring') && !mg.hasAttribute('data-no-magnet')) {
        const r = mg.getBoundingClientRect();
        if (r.width < 520 && r.height < 120) {
          // кішкентай басқару элементіне жабысады: орталық + өлшем
          tx = r.left + r.width / 2 + (e.clientX - (r.left + r.width / 2)) * 0.12;
          ty = r.top + r.height / 2 + (e.clientY - (r.top + r.height / 2)) * 0.18;
          if (snapped !== mg) {
            snapped = mg;
            ring.classList.add('snap');
            ring.style.setProperty('--rw', Math.round(r.width + 10) + 'px');
            ring.style.setProperty('--rh', Math.round(r.height + 10) + 'px');
            ring.style.setProperty('--rr', (parseFloat(getComputedStyle(mg).borderRadius) || 10) + 5 + 'px');
          }
          return kick();
        }
      }
      unsnap();
      tx = e.clientX;
      ty = e.clientY;
      kick();
    },
    { passive: true },
  );
  addEventListener('pointerdown', () => ring.classList.add('press'), { passive: true });
  addEventListener('pointerup', () => ring.classList.remove('press'), { passive: true });
  document.addEventListener('pointerleave', () => ring.classList.remove('on'));
  document.documentElement.addEventListener('mouseleave', () => ring.classList.remove('on'));
}

// ---------- Spotlight: .spot үшін --mx / --my ----------
function initSpotlight() {
  let raf = 0;
  let last = null;
  addEventListener(
    'pointermove',
    (e) => {
      last = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const el = last.target.closest?.('.spot');
        if (!el) return;
        const r = el.getBoundingClientRect();
        el.style.setProperty('--mx', last.clientX - r.left + 'px');
        el.style.setProperty('--my', last.clientY - r.top + 'px');
      });
    },
    { passive: true },
  );
}

// ---------- Магнитті батырмалар (≤ 3 px) ----------
function initMagnetic() {
  let cur = null;
  const reset = (el) => {
    el.style.removeProperty('--mgx');
    el.style.removeProperty('--mgy');
  };
  let ev = null;
  let raf = 0;
  const run = () => {
    raf = 0;
    const e = ev;
    const el = motionOn() ? e.target.closest?.('[data-magnet], .btn') : null;
    if (cur && cur !== el) reset(cur);
    cur = el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    el.style.setProperty('--mgx', Math.max(-3, Math.min(3, dx * 3)).toFixed(1) + 'px');
    el.style.setProperty('--mgy', Math.max(-3, Math.min(3, dy * 3)).toFixed(1) + 'px');
  };
  // rAF-пен жиіленбейді (бір кадрға бір рет)
  addEventListener(
    'pointermove',
    (e) => {
      ev = e;
      if (!raf) raf = requestAnimationFrame(run);
    },
    { passive: true },
  );
  document.addEventListener('pointerleave', () => cur && reset(cur));
}

// ---------- Ripple ----------
function initRipple() {
  document.addEventListener(
    'pointerdown',
    (e) => {
      const b = motionOn() ? e.target.closest?.('.btn, [data-ripple]') : null;
      if (!b || b.disabled) return;
      const r = b.getBoundingClientRect();
      const d = Math.max(r.width, r.height) * 2;
      const s = h('span.ripple', { style: { width: d + 'px', height: d + 'px', left: e.clientX - r.left - d / 2 + 'px', top: e.clientY - r.top - d / 2 + 'px' } });
      b.append(s);
      s.addEventListener('animationend', () => s.remove(), { once: true });
    },
    { passive: true },
  );
}

// ---------- Zoomable ----------
/** zoomable(el, {onPeek, onOpen, dwell=550, label}) → dispose()
 *  Hover 550 мс → peek (onPeek бір рет); click / Enter / Ctrl+дөңгелек жоғары → onOpen. */
export function zoomable(el, { onPeek, onOpen, dwell = 550, label } = {}) {
  el.classList.add('zoomable');
  if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
  if (!el.getAttribute('role')) el.setAttribute('role', 'button');
  if (label) el.setAttribute('aria-label', label);
  const hint = h('span.zoom-hint', { 'aria-hidden': 'true' }, icon('zoom', 15));
  el.append(hint);
  let tm = 0;
  let peeked = false;
  const peek = () => {
    el.classList.add('is-peek');
    if (!peeked) {
      peeked = true;
      try {
        onPeek?.();
      } catch (e) {
        console.error(e);
      }
    }
  };
  const open = (ev) => {
    clearTimeout(tm);
    el.classList.remove('is-peek');
    el.classList.add('is-opening');
    if (!peeked) {
      peeked = true;
      try {
        onPeek?.();
      } catch (e) {
        console.error(e);
      }
    }
    ev?.preventDefault?.();
    setTimeout(() => el.classList.remove('is-opening'), 400);
    onOpen?.();
  };
  const on = {
    pointerenter: () => {
      clearTimeout(tm);
      tm = setTimeout(peek, dwell);
    },
    pointerleave: () => {
      clearTimeout(tm);
      el.classList.remove('is-peek');
    },
    focus: () => {
      clearTimeout(tm);
      tm = setTimeout(peek, dwell);
    },
    blur: () => {
      clearTimeout(tm);
      el.classList.remove('is-peek');
    },
    click: (e) => {
      if (e.target.closest('a, button, input, select, [data-no-zoom], [data-copy]')) return;
      open(e);
    },
    keydown: (e) => {
      if (e.target === el && (e.key === 'Enter' || e.key === ' ')) open(e);
    },
    wheel: (e) => {
      if (e.ctrlKey && e.deltaY < 0) open(e);
    },
  };
  for (const [k, fn] of Object.entries(on)) el.addEventListener(k, fn, k === 'wheel' ? { passive: false } : undefined);
  return () => {
    clearTimeout(tm);
    for (const [k, fn] of Object.entries(on)) el.removeEventListener(k, fn);
    hint.remove();
    el.classList.remove('zoomable', 'is-peek');
  };
}

// ---------- countUp ----------
/** countUp(el, to, {from=0, dur=700, format}) — санның өсуі */
export function countUp(el, to, { from = 0, dur = 700, format = (n) => String(Math.round(n)) } = {}) {
  to = Number(to) || 0;
  if (!motionOn() || from === to) {
    el.textContent = format(to);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = format(from + (to - from) * e);
    if (p < 1 && el.isConnected) requestAnimationFrame(step);
    else el.textContent = format(to);
  };
  requestAnimationFrame(step);
}

export const fxHint = () => t('Ашу үшін басыңыз');

useZoomable(zoomable);
