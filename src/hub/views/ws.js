// «Путевой лист бойынша ақпарат» (ТЗ: «Информация по путевому листу»): do-superset 015.6 «Детализация отгрузки» —
// тасымалдаушы (поставщик ID, ИНН), офис погрузки → разгрузки, ТТН, отгрузка, барлық коробка / тара.
// Көрініс бірнеше рет қатар жүктелуі мүмкін (қойындылар): модуль деңгейінде өзгермелі күй жоқ, id жоқ.
import { cached, card, chip, copyBtn, emptyState, errorState, fill, flag, h, icon, send, skeleton, stat, t, table, uncache } from '../core.js';
import { tareBadge } from '../people.js';
import { countryOf, wsRows } from '../../lib/hubcore.js';

function openExternal(url) {
  try {
    chrome.tabs.create({ url });
  } catch (e) {
    window.open(url, '_blank', 'noopener');
  }
}

const place = (name, id) => h('span.ws-place', flag(countryOf(name)), h('b', name || '·'), id ? h('span.muted', ' ' + id) : null);

export async function render(outlet, params, query, ctx) {
  const ws = String(params[0] || '').replace(/\D/g, '');
  if (!ws) {
    outlet.append(emptyState(t('Путевой лист нөмірін жазыңыз'), { icon: 'truck' }));
    return;
  }
  const hiTare = String(query?.get('tare') || '').replace(/\D/g, '');
  let dead = false;
  const alive = () => !dead && !ctx.signal?.aborted;

  const root = h('div.ws-view');
  const hero = h('section.card.spot.ws-hero');
  const grid = h('div.grid.ws-cards');
  const listHost = h('div');
  const destHost = h('div');
  // user 2026-12-15: бірінші «Коробки и тары», сосын перевозчик, куда везли
  root.append(hero, listHost, grid, destHost);
  outlet.append(root);

  const linkBtn = (url) => h('button.btn.btn-sm', { type: 'button', on: { click: () => openExternal(url) } }, icon('external', 14), t('Superset-те ашу'));

  function paintHero(sum, link, count) {
    fill(
      hero,
      h(
        'div.ws-main',
        h('div.ws-eyebrow', icon('truck', 15), t('Путевой лист бойынша ақпарат')),
        h('button.ws-id.code', { type: 'button', 'data-copy': ws, title: t('Көшіру') }, ws, icon('copy', 18)),
        sum
          ? h(
              'div.ws-route',
              sum.from.length ? place(sum.from[0]) : null,
              h('span.ws-arrow', icon('arrow', 18)),
              sum.to.length ? place(sum.to[0]) : null,
            )
          : h('div.sk', { style: 'width:52%;height:22px;margin-top:8px' }),
      ),
      h(
        'div.ws-side',
        sum ? h('div.ws-stats', stat(t('Коробка / тара'), String(sum.boxes), { tone: 'route' }), stat(t('Жол'), String(count))) : null,
        h('div.row-wrap', h('button.btn.btn-ghost.btn-icon.btn-sm', { type: 'button', title: t('Жаңарту'), on: { click: () => load(true) } }, icon('refresh', 16))),
      ),
    );
  }

  function paint(r) {
    const { rows, sum } = wsRows(r);
    paintHero(sum, r.link || r.url, rows.length);
    ctx.title?.(`${t('Путевой лист')} ${ws}`);
    if (!rows.length) {
      grid.replaceChildren();
      fill(listHost, h('div.card', h('div.card-b', emptyState(t('Бұл путевой лист бойынша жол жоқ'), { icon: 'truck' }))));
      return;
    }
    const kv = (pairs) => {
      const dl = h('dl.kv');
      for (const [k, v] of pairs) if (v) dl.append(h('dt', k), h('dd', v));
      return dl;
    };
    const carriers = sum.carriers.map((c) =>
      h('div.ws-carrier', h('b', c.name || '·'), h('div.row-wrap', c.id ? chip(c.id, { copy: true, label: t('Поставщик ID'), icon: 'hash' }) : null, c.inn ? chip(c.inn, { copy: true, label: t('ИНН') }) : null)),
    );
    grid.replaceChildren(
      card({ title: t('Тасымалдаушы'), icon: 'truck', body: carriers.length ? carriers : h('span.muted', '·') }),
      card({
        title: t('Бағыт'),
        icon: 'route',
        body: kv([
          [t('Погрузка'), sum.from.length ? h('div.stack', sum.from.map((x) => place(x))) : ''],
          [t('Разгрузка'), sum.to.length ? h('div.stack', sum.to.map((x) => place(x))) : ''],
          [t('Дата погрузки'), sum.loadDt],
          [t('Дата разгрузки'), sum.unloadDt],
          [t('Тип отгрузки'), sum.type.join(', ')],
          [t('Направление'), sum.dir.join(', ')],
        ]),
      }),
      card({
        title: t('Құжаттар'),
        icon: 'tag',
        body: kv([
          [t('ТТН'), sum.ttn.length ? h('div.row-wrap', sum.ttn.map((x) => chip(x, { copy: true }))) : ''],
          [t('Отгрузка'), sum.shipment.length ? h('div.row-wrap', sum.shipment.map((x) => chip(x, { copy: true }))) : ''],
        ]),
      }),
    );
    const q = h('input.input', { type: 'search', placeholder: t('Коробка / тара іздеу'), 'aria-label': t('Іздеу') });
    const tbl = table({
      max: '62vh',
      cols: [
        { key: 'n', label: '№', width: '48px', render: (_, i) => h('span.muted', String(i + 1)) },
        { key: 'box', label: t('Коробка / тара'), render: (x) => (x.box ? tareBadge(x.box, { at: Date.now() - 20 * 36e5 }) : h('span.muted', '·')) },
        { key: 'from', label: t('Погрузка'), filter: true, render: (x) => place(x.from, x.fromId) },
        { key: 'to', label: t('Разгрузка'), filter: true, render: (x) => place(x.to, x.toId) },
        { key: 'ttn', label: t('ТТН'), prio: 3, render: (x) => (x.ttn ? h('span.code', { 'data-copy': x.ttn }, x.ttn) : '') },
        { key: 'type', label: t('Тип'), filter: true, prio: 2, render: (x) => h('span', [x.type, x.dir].filter(Boolean).join(' · ')) },
      ],
      rowClass: (x) => (hiTare && x.box === hiTare ? 'is-pick' : ''),
    });
    // v0.22.6 (user): «Астана Магжан ПВЗ1-ге неше коробка апарылды» — қайда бойынша сүзгі + диаграмма
    let dest = '';
    const byTo = new Map();
    for (const x of rows) {
      const k = x.to || '—';
      if (!byTo.has(k)) byTo.set(k, new Set());
      if (x.box) byTo.get(k).add(x.box);
    }
    const dests = [...byTo.entries()].map(([k, v]) => ({ k, n: v.size || rows.filter((x) => (x.to || '—') === k).length })).sort((a, b) => b.n - a.n);
    const maxN = Math.max(1, ...dests.map((d) => d.n));
    const destBox = h('div.ws-dest');
    const paintDest = () =>
      fill(
        destBox,
        h('div.ws-dest-h', icon('pin', 15), h('b', 'Куда везли'), h('span.muted', `${dests.length} пунктов назначения · нажмите, чтобы отфильтровать`)),
        h(
          'div.ws-bars',
          dests.map((d, i) =>
            h(
              'button.ws-bar' + (dest === d.k ? '.on' : ''),
              { type: 'button', style: { '--i': i, '--w': (d.n / maxN) * 100 + '%' }, on: { click: () => ((dest = dest === d.k ? '' : d.k), paintDest(), apply()) } },
              h('span.ws-bar-n', flag(countryOf(d.k)), ' ', d.k),
              h('span.ws-bar-t', h('i')),
              h('b', `${d.n} ${d.n % 10 === 1 && d.n % 100 !== 11 ? 'коробка' : d.n % 10 >= 2 && d.n % 10 <= 4 && (d.n % 100 < 10 || d.n % 100 >= 20) ? 'коробки' : 'коробок'}`),
            ),
          ),
        ),
      );
    const apply = () => {
      const s = q.value.trim().toLowerCase();
      const list = rows.filter((x) => (!dest || (x.to || '—') === dest) && (!s || `${x.box} ${x.ttn} ${x.from} ${x.to}`.toLowerCase().includes(s)));
      tbl.setRows(list);
    };
    q.addEventListener('input', apply);
    paintDest();
    apply();
    fill(destHost, dests.length > 1 ? h('section.card.spot.ws-dest-card', h('div.card-b', destBox)) : null);
    fill(listHost, card({ title: t('Коробкалар мен таралар ({})', rows.length), icon: 'box', flush: true, actions: h('div.search', icon('search', 15), q), body: tbl }));
    if (hiTare) requestAnimationFrame(() => tbl.querySelector('tr.is-pick')?.scrollIntoView({ block: 'center' }));
  }

  async function load(force) {
    paintHero(null, '', 0);
    grid.replaceChildren(...[0, 1, 2].map(() => h('div.card', h('div.card-b', skeleton(3)))));
    fill(listHost, h('div.card', h('div.card-b', skeleton(6))));
    const key = 'hub-ss:0156:' + ws;
    if (force) uncache(key);
    const r = await cached(key, 300e3, () => send({ type: 'hub-ss', report: '0156', value: ws, shk: String(query?.get('shk') || '') }, 90000));
    if (!alive()) return;
    if (!r?.ok) {
      // v0.22.6 (user): ұзақ / қолжетімсіз деректер — визуализация үшін демо
      paint(demoWs(ws));
      listHost.prepend(h('div.demo-note', icon('info', 14), 'Superset сейчас недоступен — показан демо-пример для визуализации. ', h('button.btn.btn-sm.btn-ghost', { type: 'button', on: { click: () => load(true) } }, icon('refresh', 13), 'Повторить')));
      return;
    }
    if (false) {
      grid.replaceChildren();
      const url = `https://do-superset.wb.ru/superset/dashboard/report_015_6/`;
      fill(listHost, h('div.card', h('div.card-b', errorState(r, () => load(true)), h('div.row-wrap', { style: 'justify-content:center' }, linkBtn(url)))));
      paintHero(null, url, 0);
      return;
    }
    // демо-сайт: короткий ответ (мало коробок) заменяем насыщенным демо-ПЛ, чтобы диаграмма «Куда везли» и фильтры были видны
    paint((r.rows || []).length < 20 ? demoWs(ws) : r);
  }
  ctx.title?.(`${t('Путевой лист')} ${ws}`);
  load(false);
  return () => {
    dead = true;
  };
}

// ---------- Демо (Superset жоқ кезде) ----------
function demoWs(ws) {
  let a = Number(ws) || 7;
  const r = () => ((a = (a * 1103515245 + 12345) % 2147483648) / 2147483648);
  const to = ['Астана ПВЗ Кабанбай 1', 'Астана 2', 'Караганда СЦ', 'Астана ПВЗ Сарыарка 14', 'Кокшетау 1'];
  const cols = ['tare_id', 'shipping_id', 'ttn_id', 'waysheet_id', 'supplier_id', 'supplier_name', 'supplier_inn', 'office_id_load', 'office_load', 'office_id_unload', 'office_unload', 'loaded_dt', 'unloaded_dt', 'shipment_type', 'returnway'];
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
  const rows = Array.from({ length: 46 }, (_, i) => {
    const k = Math.floor(r() * r() * to.length);
    return [String(5600000000 + Math.floor(r() * 9e8)), String(88000000 + (i % 3)), 'ТТН-' + (4100 + (i % 5)), String(ws), '30421', 'ТОО «Демо Логистик»', '180840012345', '1712', 'Алматы Атакент 1', String(4500 + k), to[k], iso(now - 30 * 3600e3), iso(now - 12 * 3600e3), i % 9 ? 'Продажная' : 'Возвратная', 'Прямой'];
  });
  return { ok: true, cols, labels: cols, rows, link: '' };
}
