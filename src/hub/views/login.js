// Вход в iMag (демо: любой ввод пускает), сессия в localStorage, новогодний слой (снег + гирлянда).
import { h, icon, motionOn, prefs, router, flag } from '../core.js';
import { ROLES, ROLE_ORDER, COUNTRIES } from '../demo.js';

const SKEY = 'imag-site:session';
export function getSession() {
  try {
    return JSON.parse(localStorage.getItem(SKEY) || 'null');
  } catch (e) {
    return null;
  }
}
export function setSession(s) {
  try {
    localStorage.setItem(SKEY, JSON.stringify({ at: Date.now(), ...s }));
  } catch (e) {
    /* нет хранилища */
  }
}
export function clearSession() {
  try {
    localStorage.removeItem(SKEY);
  } catch (e) {
    /* нет хранилища */
  }
}

// ---------- Новогодний слой: снег + гирлянда ----------
const BULBS = ['#ff5d6c', '#ffc83d', '#34d399', '#5b8cff', '#c084fc'];
const SVGNS = 'http://www.w3.org/2000/svg';
const sv = (tag, attrs = {}) => {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
};

function drawGarland(svg) {
  const W = Math.max(320, innerWidth - (parseFloat(getComputedStyle(svg.parentNode).left) || 0));
  svg.setAttribute('viewBox', `0 0 ${W} 58`);
  svg.setAttribute('width', W);
  svg.setAttribute('height', 58);
  svg.replaceChildren();
  const defs = sv('defs');
  BULBS.forEach((c, i) => {
    const g = sv('radialGradient', { id: 'gl' + i });
    g.append(sv('stop', { offset: '0', 'stop-color': c, 'stop-opacity': '.85' }), sv('stop', { offset: '1', 'stop-color': c, 'stop-opacity': '0' }));
    defs.append(g);
  });
  svg.append(defs);
  const seg = Math.max(150, Math.min(220, W / 7));
  const n = Math.ceil(W / seg);
  const sw = W / n;
  let k = 0;
  const wire = sv('path', { class: 'fg-wire', fill: 'none' });
  let d = '';
  const bulbs = sv('g');
  for (let i = 0; i < n; i++) {
    const x0 = i * sw;
    const x1 = x0 + sw;
    const y0 = 2;
    const sag = 20;
    d += `M${x0},${y0} Q${(x0 + x1) / 2},${y0 + sag * 2} ${x1},${y0} `;
    for (const t of [0.14, 0.32, 0.5, 0.68, 0.86]) {
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
      const y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (y0 + sag * 2) + t * t * y0;
      const c = k % BULBS.length;
      const g = sv('g', { class: 'fg-b', style: `animation-duration:${3.4 + (k % 5) * 0.7}s;animation-delay:${-(k * 0.83) % 5}s` });
      g.append(sv('circle', { cx: x, cy: y + 9, r: 11, fill: `url(#gl${c})` }), sv('rect', { x: x - 1.6, y: y - 1, width: 3.2, height: 4, rx: 1, fill: '#475569' }), sv('ellipse', { cx: x, cy: y + 8, rx: 3.2, ry: 4.6, fill: BULBS[c] }));
      bulbs.append(g);
      k++;
    }
  }
  wire.setAttribute('d', d);
  svg.append(wire, bulbs);
}

/** Снег + гирлянда в body. opts.app — сдвиг под навигацию. Возвращает destroy(). */
export function mountFestive({ app = false } = {}) {
  const host = h('div.festive.fest-snow-host' + (app ? '.is-app' : ''), { 'aria-hidden': 'true' });
  const canvas = h('canvas.fest-snow');
  const gar = h('div.festive.fest-garland' + (app ? '.is-app' : ''), { 'aria-hidden': 'true' });
  const svg = document.createElementNS(SVGNS, 'svg');
  gar.append(svg);
  host.append(canvas);
  // user 2026-12-15: жаңа жылдық эффектті қосу / өшіру — оң жақ жоғарыда кішкентай, байқалмайтын батырма
  const isOn = () => prefs.get().fest !== false;
  const tog = h('button.fest-tog', { type: 'button', title: 'Новогодний эффект: вкл / выкл', 'aria-label': 'Новогодний эффект' }, '❄');
  const sync = () => {
    const on = isOn();
    document.documentElement.dataset.fest = on ? 'on' : 'off';
    tog.classList.toggle('off', !on);
    tog.setAttribute('aria-pressed', String(on));
  };
  tog.addEventListener('click', () => (prefs.set({ fest: !isOn() }), sync(), start()));
  sync();
  document.body.append(host, gar, tog);

  let flakes = [];
  let raf = 0;
  let last = 0;
  let w = 0;
  let hgt = 0;
  const ctx = canvas.getContext('2d');
  const size = () => {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    w = innerWidth;
    hgt = innerHeight;
    canvas.width = w * dpr;
    canvas.height = hgt * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(80, Math.round(w / 18));
    flakes = Array.from({ length: n }, () => mk(true));
    drawGarland(svg);
  };
  const mk = (any) => ({ x: Math.random() * w, y: any ? Math.random() * hgt : -10, r: 1 + Math.random() * 2.6, v: 14 + Math.random() * 26, ph: Math.random() * 6.28, sw: 8 + Math.random() * 16, a: 0.35 + Math.random() * 0.5 });
  const frame = (ts) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (ts - (last || ts)) / 1000);
    last = ts;
    ctx.clearRect(0, 0, w, hgt);
    const dark = document.documentElement.dataset.eff === 'dark';
    for (const f of flakes) {
      f.y += f.v * dt;
      f.ph += dt * 0.9;
      const x = f.x + Math.sin(f.ph) * f.sw;
      if (f.y > hgt + 8) Object.assign(f, mk(false), { x: Math.random() * w });
      ctx.beginPath();
      ctx.fillStyle = dark ? `rgba(255,255,255,${f.a})` : `rgba(96,130,205,${f.a * 0.75})`;
      ctx.arc(x, f.y, f.r, 0, 6.283);
      ctx.fill();
    }
  };
  const still = () => {
    ctx.clearRect(0, 0, w, hgt);
    const dark = document.documentElement.dataset.eff === 'dark';
    for (const f of flakes) {
      ctx.beginPath();
      ctx.fillStyle = dark ? `rgba(255,255,255,${f.a})` : `rgba(96,130,205,${f.a * 0.7})`;
      ctx.arc(f.x, f.y, f.r, 0, 6.283);
      ctx.fill();
    }
  };
  const start = () => {
    cancelAnimationFrame(raf);
    last = 0;
    if (!isOn()) return ctx.clearRect(0, 0, w, hgt);
    if (motionOn() && !document.hidden) raf = requestAnimationFrame(frame);
    else still();
  };
  let rt = 0;
  const onResize = () => (clearTimeout(rt), (rt = setTimeout(() => (size(), start()), 150)));
  const onVis = () => start();
  addEventListener('resize', onResize);
  document.addEventListener('visibilitychange', onVis);
  addEventListener('imag-prefs', onVis);
  addEventListener('imag-layout', onResize);
  size();
  start();
  return () => {
    cancelAnimationFrame(raf);
    clearTimeout(rt);
    removeEventListener('resize', onResize);
    removeEventListener('imag-prefs', onVis);
    removeEventListener('imag-layout', onResize);
    document.removeEventListener('visibilitychange', onVis);
    host.remove();
    gar.remove();
    tog.remove();
  };
}

/** Большой анимированный логотип iMag */
export function bigLogo(size = 112) {
  const w = document.createElement('div');
  w.className = 'lg-logo';
  w.style.setProperty('--s', size + 'px');
  w.innerHTML =
    `<svg viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="lgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2F6BFF"/><stop offset="1" stop-color="#10B981"/></linearGradient></defs>` +
    `<rect class="lg-sq" width="36" height="36" rx="10" fill="url(#lgg)"/><circle class="lg-dot" cx="10.5" cy="9.6" r="2.3" fill="#FACC15"/>` +
    `<rect class="lg-i" x="9.1" y="14" width="2.9" height="12.6" rx="1.3" fill="#fff"/>` +
    `<path class="lg-m" d="M16.2 26.6V12.6l5.1 7.2 5.1-7.2v14" fill="none" stroke="#fff" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round" pathLength="1"/></svg>` +
    `<i class="lg-ring"></i>`;
  return w;
}

// ---------- Страница входа ----------
const CODES = [
  { code: '+7', cc: 'kz', mask: '(___) ___-__-__' },
  { code: '+375', cc: 'by', mask: '(__) ___-__-__' },
  { code: '+996', cc: 'kg', mask: '(___) ___-___' },
  { code: '+374', cc: 'am', mask: '(__) ___-___' },
  { code: '+998', cc: 'uz', mask: '(__) ___-__-__' },
];
const applyMask = (mask, d) => {
  let i = 0;
  let out = '';
  for (const ch of mask) {
    if (ch === '_') {
      if (i >= d.length) break;
      out += d[i++];
    } else if (i < d.length || out) out += ch;
  }
  return out.replace(/[\s\-()]+$/, '');
};

export function render(outlet, params, query) {
  document.title = 'Вход · iMag';
  const next = query?.get('next') || '/';
  const stop = mountFestive();
  let c = CODES[0];
  let step = 'phone';
  let digits = '';
  let timer = 0;
  const card = h('div.lgn-card');
  const root = h(
    'div.lgn',
    h('div.lgn-bg', h('i.b1'), h('i.b2'), h('i.b3')),
    h('div.lgn-in', bigLogo(120), h('h1.lgn-t', 'Вход в ', h('span.grad', 'iMag')), h('p.lgn-s', 'Единый интерфейс ревизии'), card, h('p.lgn-f', 'Демо-версия · любой номер и любой код подходят')),
  );
  outlet.append(root);

  // user 2026-12-15: кодтан кейін рөл таңдалады; бүкіл сайт сол рөлдің доступымен жұмыс істейді
  const ROLE_DESC = {
    lin: ['История ШК, тары, сотрудника', 'Тикеты своей страны', 'ID и ФИО других стран скрыты'],
    senior: ['Всё, что у специалиста', 'Списания, контроль специалистов', 'BI и заявки на релиз, статистика'],
    curator: ['Все страны, полные ID и ФИО', 'Перенаправление тикетов между странами', 'Смена виновного в другом контуре'],
    deputy: ['Всё, что у куратора', 'Выработка сотрудников и экспорт в Excel', 'Переоткрытие тикетов'],
    head: ['Полный доступ', 'Управление ролями и группами доступа', 'Административные функции'],
  };
  let roleK = prefs.get().role && ROLES[prefs.get().role] ? prefs.get().role : 'lin';
  const enter = () => {
    clearInterval(timer);
    prefs.set({ role: roleK, contour: c.cc });
    setSession({ phone: c.code + digits, name: '', role: roleK });
    card.classList.add('ok');
    card.replaceChildren(h('div.lgn-done', h('span.chk', icon('check', 30)), h('b', 'Добро пожаловать!'), h('span', 'Загружаем рабочее место…')));
    setTimeout(() => router.go(next.startsWith('/') ? next : '/'), motionOn() ? 650 : 0);
  };

  const paint = () => {
    clearInterval(timer);
    card.replaceChildren();
    if (step === 'role') {
      const list = h(
        'div.lgn-roles',
        ROLE_ORDER.map((k) =>
          h(
            'button.lgn-role' + (k === roleK ? '.on' : ''),
            { type: 'button', style: { '--c': ROLES[k].color }, on: { click: () => ((roleK = k), paint()), dblclick: enter } },
            h('i.dot'),
            h('span.rl-t', h('b', ROLES[k].label), h('span', ROLE_DESC[k].join(' · '))),
            h('span.rl-ck', icon('check', 16)),
          ),
        ),
      );
      card.append(
        h('h2', 'Выберите роль'),
        h('p.lgn-h', 'Для демонстрации: интерфейс и доступы будут как у выбранной роли. ', flag(c.cc), ' ', COUNTRIES[c.cc] || ''),
        list,
        h('button.lgn-btn', { type: 'button', on: { click: enter } }, 'Войти как ' + ROLES[roleK].short, icon('arrow', 18)),
        h('button.lgn-link', { type: 'button', on: { click: () => ((step = 'code'), paint()) } }, 'Назад'),
      );
      return;
    }
    if (step === 'phone') {
      const inp = h('input.lgn-in-f', { type: 'tel', inputmode: 'numeric', autocomplete: 'tel', placeholder: applyMask(c.mask, '9001234567'.padEnd(12, '0')).replace(/\d/g, '0'), value: applyMask(c.mask, digits), 'aria-label': 'Номер телефона' });
      const max = c.mask.split('_').length - 1;
      inp.addEventListener('input', () => {
        digits = inp.value.replace(/\D/g, '').slice(0, max);
        inp.value = applyMask(c.mask, digits);
      });
      const go = h('button.lgn-btn', { type: 'button', on: { click: () => ((step = 'code'), paint()) } }, 'Получить код', icon('arrow', 18));
      inp.addEventListener('keydown', (e) => e.key === 'Enter' && go.click());
      const sel = h('div.lgn-cc', CODES.map((x) => h('button' + (x === c ? '.on' : ''), { type: 'button', title: x.code, on: { click: () => ((c = x), (digits = ''), paint()) } }, flag(x.cc), x.code)));
      card.append(h('h2', 'Номер телефона'), h('p.lgn-h', 'Введите рабочий номер, мы отправим код подтверждения.'), sel, h('label.lgn-fld', h('span.pre', c.code), inp), go);
      setTimeout(() => inp.focus(), 80);
    } else {
      const code = h('input.lgn-code', { type: 'text', inputmode: 'numeric', maxlength: 6, autocomplete: 'one-time-code', placeholder: '••••••', 'aria-label': 'Код подтверждения' });
      code.addEventListener('input', () => (code.value = code.value.replace(/\D/g, '').slice(0, 6)));
      const go = h('button.lgn-btn', { type: 'button', on: { click: () => ((step = 'role'), paint()) } }, 'Продолжить', icon('arrow', 18));
      code.addEventListener('keydown', (e) => e.key === 'Enter' && go.click());
      let sec = 30;
      const again = h('button.lgn-link', { type: 'button', disabled: true }, 'Отправить код снова через 0:30');
      timer = setInterval(() => {
        sec--;
        again.textContent = sec > 0 ? `Отправить код снова через 0:${String(sec).padStart(2, '0')}` : 'Отправить код снова';
        again.disabled = sec > 0;
        if (sec <= 0) clearInterval(timer);
      }, 1000);
      again.addEventListener('click', () => ((sec = 30), (again.disabled = true)));
      card.append(
        h('h2', 'Код подтверждения'),
        h('p.lgn-h', icon('phone', 14), ` ${c.code} ${applyMask(c.mask, digits) || 'ваш номер'} · `, h('button.lgn-link.inl', { type: 'button', on: { click: () => ((step = 'phone'), paint()) } }, 'изменить')),
        h('div.lgn-note', icon('info', 15), 'Код придёт в приложение WMS'),
        code,
        go,
        again,
      );
      setTimeout(() => code.focus(), 80);
    }
  };
  paint();
  return () => {
    clearInterval(timer);
    stop();
  };
}
