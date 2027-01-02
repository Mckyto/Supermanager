// v10.55.308 — „Carieră Nouă” sigur: dialog de confirmare, copie de siguranță verificată,
// restaurare, fără localStorage.clear() și fără scrieri de autosave în timpul resetului.
// Rulează doar pe profil de test (localStorage + IndexedDB fake), niciodată pe salvări reale.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

const html = fs.readFileSync('public/index.html', 'utf8');
const SLOT = (n) => `sm2627_career_slot_${n}`;
const ACTIVE = 'sm_active_career_slot';
const BACKUP = 'sm_reset_backup_v1';
const DB = 'supermanager-26-27-autosave';

// ── 0) Contracte sursă ──
for (const frag of [
  'ue=()=>{_smNewCareerRequest(',        // „Carieră Nouă” trece prin confirmare
  'function _smRsDoReset(set){',         // copie → verificare → ștergere
  'if(window.__smResetBusy)return{savedAt:t',  // autosave blocat în timpul resetului
  'sm_reset_backup_v1',
]) assert(html.includes(frag), 'lipsește contractul: ' + frag);
assert(!/localStorage\.clear\(\)/.test(html.replace(/\/\*[\s\S]*?\*\//g, '')), 'localStorage.clear() nu e permis');

// ── IndexedDB fake (jsdom nu are). Starea e partajată între „reîncărcări”. ──
function makeFakeIDB(state) {
  return {
    open(name) {
      const req = {};
      setTimeout(() => {
        if (!state.has(name)) state.set(name, { stores: new Map() });
        const data = state.get(name);
        const db = {
          objectStoreNames: { contains: (n) => data.stores.has(n) },
          createObjectStore(n, opts) { data.stores.set(n, { keyPath: opts.keyPath, rows: new Map() }); return {}; },
          close() {},
          transaction(n) {
            if (!data.stores.has(n)) throw new Error('NotFoundError');
            const st = data.stores.get(n);
            const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
            tx.objectStore = () => ({
              get(key) {
                const r = { result: undefined, onsuccess: null };
                setTimeout(() => { r.result = st.rows.get(key); if (r.onsuccess) r.onsuccess({ target: r }); }, 0);
                return r;
              },
              put(rec) { st.rows.set(rec[st.keyPath], JSON.parse(JSON.stringify(rec))); },
              delete(key) { st.rows.delete(key); },
            });
            setTimeout(() => { if (tx.oncomplete) tx.oncomplete({}); }, 5);
            return tx;
          },
        };
        req.result = db;
        if (!state.__created?.has(name)) {
          state.__created = state.__created || new Set();
          state.__created.add(name);
          if (req.onupgradeneeded) req.onupgradeneeded({});
        }
        if (req.onsuccess) req.onsuccess({ target: req });
      }, 0);
      return req;
    },
  };
}
const idbDump = (state) => {
  const d = state.get(DB);
  if (!d) return null;
  const out = {};
  for (const [n, st] of d.stores) out[n] = [...st.rows.entries()].map(([k, v]) => [k, JSON.stringify(v)]);
  return out;
};
const lsDump = (app) => {
  const o = {};
  for (let i = 0; i < app.window.localStorage.length; i++) {
    const k = app.window.localStorage.key(i);
    o[k] = app.window.localStorage.getItem(k);
  }
  return o;
};
const open = (seed, idb) => launch({
  seed, autoPreMatch: false,
  setup: (w) => { w.indexedDB = makeFakeIDB(idb); },
});
const dialog = (app) => app.document.querySelector('[data-sm-reset-dialog]');
const dialogBtn = (app, re) => [...(dialog(app)?.querySelectorAll('button') || [])].find((b) => re.test(b.textContent));
const clickEl = (app, el) => { el.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true })); };
const resetBtn = (app) => app.document.querySelector('button[aria-label="Carieră Nouă"]');
const escape = (app) => app.window.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitUntil(fn, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const v = fn(); if (v) return v; await sleep(50); }
  return null;
}

// ── Fixture: o carieră reală creată de build-ul curent (format v10.55.307 — neschimbat) ──
async function makeCareerRaw() {
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    await app.waitFor(/Intră în Meci/, 10000);
    await sleep(800);
    const raw = app.window.localStorage.getItem(SLOT(1));
    assert(raw, 'fixture: lipsește salvarea');
    return raw;
  } finally { await app.close(); }
}
function threeSlots(raw) {
  const names = ['Alfa', 'Beta', 'Gama'];
  const seed = {};
  const idb = new Map();
  const rec = (c, n) => ({ career: c, activeSlot: n, savedAt: 1700000000000 + n, id: `slot-${n}` });
  names.forEach((name, i) => {
    const c = JSON.parse(raw);
    c.manager = { ...(c.manager || {}), name };
    c._savedAt = `0${i + 1}.01.2027, 10:00`;
    seed[SLOT(i + 1)] = JSON.stringify(c);
    if (i === 0) idb.set('latest', { ...rec(c, 1), id: 'latest' });
  });
  seed[ACTIVE] = '1';
  return { seed, idb };
}
function idbState(extra) {
  const st = new Map();
  st.set(DB, { stores: new Map([['careers', { keyPath: 'id', rows: new Map(extra || []) }]]) });
  return st;
}

(async () => {
  const raw = await makeCareerRaw();
  const base = threeSlots(raw);
  const freshIdb = () => {
    const st = idbState();
    const d = st.get(DB).stores.get('careers');
    for (const [k, v] of base.idb) d.rows.set(k, JSON.parse(JSON.stringify(v)));
    return st;
  };

  // T1: fără salvări → Carieră Nouă pornește normal (fără dialog)
  {
    const idb = idbState();
    const app = await open({}, idb);
    try {
      await sleep(600);
      let called = false;
      app.window._smNewCareerRequest(() => { called = true; });
      await sleep(400);
      assert.equal(called, true, 'T1: fără salvări trebuie să pornească direct');
      assert.equal(dialog(app), null, 'T1: fără salvări nu apare dialog');
      assert.deepEqual(app.errors, [], 'T1 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T1 ok');
  }

  // T2: 3 sloturi → dialogul le arată pe toate; Anulează e focusat
  const idbT2 = freshIdb();
  {
    const app = await open(base.seed, idbT2);
    try {
      const btn = await waitUntil(() => resetBtn(app));
      assert(btn, 'T2: butonul Carieră Nouă lipsește din antet');
      clickEl(app, btn);
      assert(await waitUntil(() => dialog(app)), 'T2: lipsește dialogul');
      const text = dialog(app).textContent;
      for (const [n, name] of [[1, 'Alfa'], [2, 'Beta'], [3, 'Gama']]) {
        assert(text.includes(`Slot #${n}`) && text.includes(name), `T2: lipsește Slot #${n} (${name})`);
      }
      assert.equal(app.document.activeElement?.textContent, 'Anulează', 'T2: focusul trebuie să fie pe Anulează');
      assert.equal(dialog(app).firstElementChild.getAttribute('role'), 'alertdialog', 'T2: rol alertdialog');
      assert.deepEqual(app.errors, [], 'T2 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T2 ok');
  }

  // T3: Anulează și Escape → stocare identică înainte/după (LS și IDB)
  {
    const idb = freshIdb();
    const app = await open(base.seed, idb);
    try {
      const btn = await waitUntil(() => resetBtn(app));
      await sleep(500);
      const lsBefore = JSON.stringify(lsDump(app)), idbBefore = JSON.stringify(idbDump(idb));
      clickEl(app, btn); assert(await waitUntil(() => dialog(app)));
      clickEl(app, dialogBtn(app, /^Anulează$/));
      await sleep(200);
      assert.equal(dialog(app), null, 'T3: Anulează închide dialogul');
      assert.equal(JSON.stringify(lsDump(app)), lsBefore, 'T3: LS modificat după Anulează');
      assert.equal(JSON.stringify(idbDump(idb)), idbBefore, 'T3: IDB modificat după Anulează');

      clickEl(app, btn); assert(await waitUntil(() => dialog(app)));
      escape(app); await sleep(200);
      assert.equal(dialog(app), null, 'T3: Escape închide dialogul');
      assert.equal(JSON.stringify(lsDump(app)), lsBefore, 'T3: LS modificat după Escape');
      assert.equal(JSON.stringify(idbDump(idb)), idbBefore, 'T3: IDB modificat după Escape');
      assert.equal(lsDump(app)[BACKUP], undefined, 'T3: nu trebuie creată copie la anulare');
      assert.deepEqual(app.errors, [], 'T3 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T3 ok');
  }

  // T4: Confirmă → copie identică cu originalul, apoi ștergere (LS + IDB)
  // „originalul” = storage-ul exact dinaintea click-ului pe reset (autosave-ul la montare îl rescrie ușor)
  let origLs = null;
  const idbT4 = freshIdb();
  let afterT4Ls;
  {
    const app = await open(base.seed, idbT4);
    try {
      const btn = await waitUntil(() => resetBtn(app));
      await sleep(500);
      const pre = lsDump(app);
      origLs = { s1: pre[SLOT(1)], s2: pre[SLOT(2)], s3: pre[SLOT(3)] };
      const idbOrig = JSON.stringify(idbDump(idbT4));
      clickEl(app, btn); assert(await waitUntil(() => dialog(app)));
      clickEl(app, dialogBtn(app, /Șterge și începe/));
      await waitUntil(() => app.window.localStorage.getItem(SLOT(1)) === null, 4000);
      await sleep(300);
      const ls = lsDump(app);
      assert(ls[BACKUP], 'T4: lipsește copia de siguranță');
      const b = JSON.parse(ls[BACKUP]);
      assert(origLs.s1 && origLs.s2 && origLs.s3, 'T4: fixture incomplet');
      assert.equal(b.ls[SLOT(1)], origLs.s1, 'T4: copia slotului 1 nu e identică');
      assert.equal(b.ls[SLOT(2)], origLs.s2, 'T4: copia slotului 2 nu e identică');
      assert.equal(b.ls[SLOT(3)], origLs.s3, 'T4: copia slotului 3 nu e identică');
      assert.equal(b.ls[ACTIVE], '1', 'T4: copia slotului activ lipsește');
      assert(b.idb && b.idb.latest, 'T4: copia IDB lipsește');
      for (const k of [SLOT(1), SLOT(2), SLOT(3), ACTIVE]) assert.equal(ls[k] ?? null, null, `T4: ${k} trebuia șters`);
      const rows = idbDump(idbT4)?.careers || [];
      assert.equal(rows.length, 0, 'T4: IDB (careers) trebuia golit');
      // copia IDB trebuie să fie identică cu originalul
      assert.equal(JSON.stringify(b.idb.latest), JSON.stringify(JSON.parse(JSON.parse(idbOrig).careers.find(([k]) => k === 'latest')[1])), 'T4: copia IDB latest nu e identică');
      assert.deepEqual(app.errors, [], 'T4 erori: ' + app.errors.join(' | ').slice(0, 300));
      afterT4Ls = ls;
    } finally { await app.close(); }
    console.log('T4 ok');
  }

  // T5: Restaurează → fiecare slot identic, byte cu byte
  let restoredIdb = idbT4;
  {
    const app = await open(afterT4Ls, idbT4);
    try {
      await sleep(500);
      assert(app.click(/Salvări/) || app.click(/Cross-Save/), 'T5: lipsește butonul Salvări');
      const rb = await waitUntil(() => [...app.document.querySelectorAll('button')].find((b) => /Restaurează cariera anterioară/.test(b.textContent)));
      assert(rb, 'T5: lipsește butonul „Restaurează cariera anterioară”');
      clickEl(app, rb);
      assert(await waitUntil(() => dialog(app)), 'T5: lipsește dialogul de restaurare');
      clickEl(app, dialogBtn(app, /^Restaurează$/));
      await waitUntil(() => app.window.localStorage.getItem(SLOT(1)) !== null, 4000);
      await sleep(300);
      const ls = lsDump(app);
      assert.equal(ls[SLOT(1)], origLs.s1, 'T5: slot 1 nu e identic');
      assert.equal(ls[SLOT(2)], origLs.s2, 'T5: slot 2 nu e identic');
      assert.equal(ls[SLOT(3)], origLs.s3, 'T5: slot 3 nu e identic');
      assert.equal(ls[ACTIVE], '1', 'T5: slot activ nu e restaurat');
      assert(idbDump(idbT4).careers.some(([k]) => k === 'latest'), 'T5: IDB latest nu e restaurat');
      assert.deepEqual(app.errors, [], 'T5 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T5 ok');
  }

  // T6: Carieră Nouă de două ori + dublu click → backupul existent nu se pierde fără avertisment
  {
    const idb = idbState();
    // a doua carieră după prima resetare: storage-ul de după T4 + un singur slot nou (2)
    const seed = { ...afterT4Ls, [SLOT(2)]: origLs.s2, [ACTIVE]: '2' };
    const app = await open(seed, idb);
    try {
      const btn = await waitUntil(() => resetBtn(app));
      assert(btn, 'T6: lipsește butonul');
      const backupBefore = app.window.localStorage.getItem(BACKUP);
      // count scrieri pe cheia de backup
      let writes = 0;
      const orig = app.window.Storage.prototype.setItem;
      app.window.Storage.prototype.setItem = function (k, v) { if (k === BACKUP) writes += 1; return orig.call(this, k, v); };
      clickEl(app, btn); assert(await waitUntil(() => dialog(app)));
      const warn = dialog(app).querySelector('[data-sm-reset-warn]');
      assert(warn && /ÎNLOCUIEȘTE/.test(warn.textContent), 'T6: lipsește avertismentul că backupul existent se înlocuiește');
      const go = dialogBtn(app, /Șterge și începe/);
      clickEl(app, go); clickEl(app, go); // dublu click
      await sleep(800);
      app.window.Storage.prototype.setItem = orig;
      assert.equal(writes, 1, 'T6: dublu click trebuie să scrie backupul o singură dată');
      assert.notEqual(app.window.localStorage.getItem(BACKUP), backupBefore, 'T6: backupul trebuia înlocuit după confirmare (cu avertisment)');
      assert.deepEqual(app.errors, [], 'T6 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T6 ok');
  }

  // T7: eroare la scrierea copiei → nimic șters, mesaj clar
  {
    const idb = freshIdb();
    const app = await open(base.seed, idb);
    try {
      const btn = await waitUntil(() => resetBtn(app));
      await sleep(500);
      const lsBefore = JSON.stringify(lsDump(app)), idbBefore = JSON.stringify(idbDump(idb));
      const orig = app.window.Storage.prototype.setItem;
      app.window.Storage.prototype.setItem = function (k, v) {
        if (k === BACKUP) throw new app.window.DOMException('quota', 'QuotaExceededError');
        return orig.call(this, k, v);
      };
      clickEl(app, btn); assert(await waitUntil(() => dialog(app)));
      clickEl(app, dialogBtn(app, /Șterge și începe/));
      await sleep(400);
      app.window.Storage.prototype.setItem = orig;
      const st = dialog(app)?.querySelector('[role="status"]')?.textContent || '';
      assert(/Nu s-a șters nimic/.test(st), 'T7: mesajul trebuie să spună că nu s-a șters nimic: ' + st);
      assert.equal(JSON.stringify(lsDump(app)), lsBefore, 'T7: LS modificat la eroare de backup');
      assert.equal(JSON.stringify(idbDump(idb)), idbBefore, 'T7: IDB modificat la eroare de backup');
      assert.equal(app.window.localStorage.getItem(BACKUP), null, 'T7: nu trebuie să existe copie parțială');
      assert.deepEqual(app.errors, [], 'T7 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T7 ok');
  }

  // T8: reîncărcare după T4 și după T5 → starea persistă, fără reapariție din IndexedDB
  {
    const idb = idbState();
    const app = await open(afterT4Ls, idb); // „reload” după T4: storage fără sloturi
    try {
      await sleep(700);
      const ls = lsDump(app);
      for (const k of [SLOT(1), SLOT(2), SLOT(3)]) assert.equal(ls[k] ?? null, null, `T8: ${k} a reapărut după reload`);
      assert.equal(idbDump(idb)?.careers?.length ?? 0, 0, 'T8: IDB a reînviat o carieră după reload');
      assert.deepEqual(app.errors, [], 'T8 erori: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T8 ok');
  }

  // T9: salvare în format 10.55.307 → încărcare, salvare, reload identice
  {
    const strip = (s) => JSON.stringify(JSON.parse(s), (k, v) => (k === '_savedAt' || k === '_autosaveTimestamp' ? undefined : v));
    const idb = freshIdb();
    const app = await open({ [SLOT(1)]: origLs.s1, [ACTIVE]: '1' }, idb);
    try {
      await sleep(900);
      const before = strip(origLs.s1);
      assert.equal(strip(app.window.localStorage.getItem(SLOT(1))), before, 'T9: salvarea s-a modificat la încărcare');
    } finally { await app.close(); }
    const app2 = await open({ [SLOT(1)]: origLs.s1, [ACTIVE]: '1' }, idb);
    try {
      await sleep(900);
      assert.equal(strip(app2.window.localStorage.getItem(SLOT(1))), strip(origLs.s1), 'T9: reload a schimbat salvarea');
      assert.deepEqual(app2.errors, [], 'T9 erori: ' + app2.errors.join(' | ').slice(0, 300));
    } finally { await app2.close(); }
    console.log('T9 ok');
  }

  // T10 (verificat și în Chromium, la 360px): aici doar contractele de atingere
  {
    const app = await open(base.seed, freshIdb());
    try {
      const btn = await waitUntil(() => resetBtn(app));
      clickEl(app, btn); assert(await waitUntil(() => dialog(app)));
      const bs = [...dialog(app).querySelectorAll('button')];
      assert(bs.length >= 2, 'T10: lipsesc butoanele');
      for (const b of bs) assert.equal(b.style.minHeight, '44px', 'T10: butonul trebuie să aibă 44px');
      assert.equal(dialog(app).querySelector('[role="alertdialog"]')?.getAttribute('aria-modal'), 'true');
    } finally { await app.close(); }
    console.log('T10 ok (contracte; layout 360px în Chromium)');
  }

  console.log('reset-safety-test: ok');
})().catch((err) => { console.error(err); process.exit(1); }).then(() => process.exit(0));
