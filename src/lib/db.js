// IndexedDB: диагностика жазбалары ('rec'), агент қателерінің журналы ('log') және үлкен деректер ('kv': соңғы
// нәтижелер, фото кэші — v0.18.0). Service worker мен панель бір origin-де — екеуі де осы базаны көреді.
// v0.18.0 (user: «кішкене лагать етеді»): «Соңғылар» (30 нәтиже) мен фото кэші бұрын chrome.storage.local-да еді — әр
// сақтау бірнеше МБ деректі барлық ашық беттерге (камера, wbjob, WMS беттеріндегі скрипттерге) таратып, сол беттер
// (камера видеосы да) сәтке қатып қалатын. IndexedDB ешкімге таратпайды.

const NAME = 'shk-agent';
let dbp = null;

function db() {
  if (!dbp) {
    dbp = new Promise((resolve, reject) => {
      const r = indexedDB.open(NAME, 2);
      r.onupgradeneeded = () => {
        for (const s of ['rec', 'log']) {
          if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, { autoIncrement: true });
        }
        if (!r.result.objectStoreNames.contains('kv')) r.result.createObjectStore('kv');
      };
      r.onsuccess = () => {
        // Жаңа нұсқа (жаңартылған кеңейту) базаны ашқысы келсе — ескі қосылымды жабамыз, бөгемейміз
        r.result.onversionchange = () => {
          r.result.close();
          dbp = null;
        };
        resolve(r.result);
      };
      r.onerror = () => {
        dbp = null;
        reject(r.error);
      };
    });
  }
  return dbp;
}

function tx(store, mode, fn) {
  return db().then(
    (d) =>
      new Promise((resolve, reject) => {
        const t = d.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => resolve(req?.result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

export const dbAdd = (store, value) => tx(store, 'readwrite', (s) => s.add(value));

// ---------- kv: кілт → мән (IndexedDB болмаса — осы беттің жадында) ----------
const mem = new Map();
let kvBroken = false;
// Ескі бет базаны ұстап тұрса (жаңарту бөгелсе), панель күтіп қатып қалмасын — 2,5 с-тан соң жадқа ауысамыз
const within = (p, ms = 2500) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('idb-timeout')), ms))]);
export async function kvGet(key) {
  if (!kvBroken) {
    try {
      const v = await within(tx('kv', 'readonly', (s) => s.get(key)));
      return v === undefined && mem.has(key) ? mem.get(key) : v;
    } catch (e) {
      kvBroken = true;
    }
  }
  return mem.get(key);
}
export async function kvSet(key, value) {
  mem.set(key, value);
  if (kvBroken) return;
  try {
    await within(tx('kv', 'readwrite', (s) => s.put(value, key)));
  } catch (e) {
    kvBroken = true;
  }
}
export const dbAll = (store) => tx(store, 'readonly', (s) => s.getAll());
export const dbCount = (store) => tx(store, 'readonly', (s) => s.count());
export const dbClear = (store) => tx(store, 'readwrite', (s) => s.clear());

/** Ең ескі жазбаларды өшіріп, тек соңғы `keep` данасын қалдыру. */
export async function dbTrim(store, keep) {
  const n = await dbCount(store);
  let extra = n - keep;
  if (extra <= 0) return;
  await tx(store, 'readwrite', (s) => {
    const c = s.openCursor();
    c.onsuccess = () => {
      const cur = c.result;
      if (cur && extra-- > 0) {
        cur.delete();
        cur.continue();
      }
    };
    return c;
  });
}
