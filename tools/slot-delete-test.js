// Șterge Slot (v10.55.309): dialog de confirmare în pattern-ul Zeiss-1, Anulează/Escape = zero mutație,
// confirmare = șterge DOAR slotul ţintă (localStorage + copia IndexedDB), fără reapariție la reload,
// slotul activ nu poate fi șters. Rulează în DOM-ul real (tools/dom-harness.js) cu un IndexedDB fals.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

const SLOT = (n) => `sm2627_career_slot_${n}`;
const ACTIVE = 'sm_active_career_slot';
const DEL_BACKUP = 'sm_slot_delete_backup_v1';

// IndexedDB fals (jsdom nu are). Date partajate între „reîncărcări” prin același Map.
function fakeIndexedDB(store) {
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const later = (fn) => setTimeout(fn, 0);
  const db = {
    objectStoreNames: { contains: () => true },
    close() {},
    transaction() {
      const ops = [];
      const tx = { oncomplete: null, onerror: null, onabort: null, error: null };
      const objectStore = () => ({
        get(id) { const r = { result: undefined, onsuccess: null }; ops.push(() => { r.result = store.has(id) ? clone(store.get(id)) : undefined; r.onsuccess && r.onsuccess(); }); return r; },
        put(rec) { ops.push(() => store.set(rec.id, clone(rec))); },
        delete(id) { ops.push(() => store.delete(id)); },
      });
      tx.objectStore = objectStore;
      later(() => { ops.forEach((op) => op()); tx.oncomplete && tx.oncomplete(); });
      return tx;
    },
  };
  return {
    open() {
      const r = { result: db, onsuccess: null, onupgradeneeded: null, onerror: null, onblocked: null };
      later(() => { r.onupgradeneeded && r.onupgradeneeded(); r.onsuccess && r.onsuccess(); });
      return r;
    },
  };
}

const lsSnapshot = (window) => {
  const out = {};
  for (let i = 0; i < window.localStorage.length; i += 1) {
    const k = window.localStorage.key(i);
    out[k] = window.localStorage.getItem(k);
  }
  return out;
};
const idbSnapshot = (store) => JSON.parse(JSON.stringify([...store.entries()]));

const openSlots = async (app) => {
  assert(app.click(/^Slot \d$/), 'lipsește butonul de sloturi (Slot N)');
  await app.sleep(300);
};
const deleteX = (app, n) => {
  const b = app.document.querySelector(`button[aria-label="Șterge Slot #${n}"]`);
  assert(b, `lipsește × pentru slotul ${n}`);
  b.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
};
const dialog = (app) => app.document.querySelector('[data-sm-delete-confirm]');
const buttonIn = (root, label) => [...root.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === label);

async function launchWith(seed, store) {
  return launch({ seed, setup: (w) => { w.indexedDB = fakeIndexedDB(store); } });
}

let FIXTURE = null;
async function fixture() {
  if (FIXTURE) return FIXTURE;
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    await app.waitFor(/Intră în Meci/, 10000);
    await app.sleep(800);
    FIXTURE = app.window.localStorage.getItem(SLOT(1));
    assert(FIXTURE, 'fixture: autosave trebuie să scrie în slotul 1');
  } finally { await app.close(); }
  return FIXTURE;
}
const withName = (raw, name, ts) => {
  const o = JSON.parse(raw); o.manager = { ...(o.manager || {}), name }; o._autosaveTimestamp = ts; o._savedAt = 'fixture ' + name;
  return JSON.stringify(o);
};
const mgr = (raw) => JSON.parse(raw).manager.name;

(async () => {
  const base = await fixture();
  const seed = () => ({ [SLOT(1)]: withName(base, 'Antrenor 1', 100), [SLOT(2)]: withName(base, 'Antrenor 2', 200), [SLOT(3)]: withName(base, 'Antrenor 3', 300), [ACTIVE]: '1' });
  const idbSeed = () => new Map([['latest', { id: 'latest', activeSlot: 1, career: JSON.parse(withName(base, 'Antrenor 1', 100)) }], ['slot-1', { id: 'slot-1', activeSlot: 1, career: JSON.parse(withName(base, 'Antrenor 1', 100)) }], ['slot-2', { id: 'slot-2', activeSlot: 2, career: JSON.parse(withName(base, 'Antrenor 2', 200)) }], ['slot-3', { id: 'slot-3', activeSlot: 3, career: JSON.parse(withName(base, 'Antrenor 3', 300)) }]]);

  // T1a: × deschide dialogul cu slotul corect, focus pe Anulează, fără mutație
  {
    const store = idbSeed();
    const app = await launchWith(seed(), store);
    try {
      await app.sleep(800);
      await openSlots(app);
      const before = lsSnapshot(app.window);
      const idbBefore = idbSnapshot(store);
      deleteX(app, 2);
      await app.sleep(150);
      const d = dialog(app);
      assert(d, 'după × trebuie să apară dialogul de confirmare');
      assert.equal(d.getAttribute('data-sm-delete-confirm'), '2');
      assert(/Ștergi Slotul #2\?/.test(d.textContent), 'dialogul trebuie să numească slotul 2');
      assert(/Antrenor 2/.test(d.textContent), 'dialogul trebuie să arate antrenorul slotului 2');
      assert.equal(app.document.activeElement, buttonIn(d, 'Anulează'), 'focusul trebuie să fie pe Anulează');
      assert.deepEqual(lsSnapshot(app.window), before, 'deschiderea dialogului nu trebuie să mute nimic');

      // Anulează → zero mutație
      buttonIn(d, 'Anulează').dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
      await app.sleep(150);
      assert.equal(dialog(app), null, 'Anulează închide dialogul');
      assert.deepEqual(lsSnapshot(app.window), before, 'Anulează: localStorage identic');
      assert.deepEqual(idbSnapshot(store), idbBefore, 'Anulează: IndexedDB identic');

      // Escape → zero mutație
      deleteX(app, 3);
      await app.sleep(150);
      assert(dialog(app), 'dialogul trebuie să fie deschis înainte de Escape');
      app.window.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await app.sleep(150);
      assert.equal(dialog(app), null, 'Escape închide dialogul');
      assert.deepEqual(lsSnapshot(app.window), before, 'Escape: localStorage identic');
      assert.deepEqual(idbSnapshot(store), idbBefore, 'Escape: IndexedDB identic');
      assert.equal(app.window.localStorage.getItem(DEL_BACKUP), null, 'anularea nu creează copie de siguranță');
      assert.deepEqual(app.errors, [], 'erori în consolă: ' + app.errors.join(' | ').slice(0, 300));
    } finally { await app.close(); }
    console.log('T1: ok');
  }

  // T2: confirmare slot 2 din 3 → doar slotul 2 (LS+IDB); reload nu-l reînvie; slotul activ e refuzat
  {
    const store = idbSeed();
    const s = seed();
    const app = await launchWith(s, store);
    try {
      await app.sleep(800);
      await openSlots(app);
      const slot3Before = app.window.localStorage.getItem(SLOT(3));
      deleteX(app, 2);
      await app.sleep(150);
      buttonIn(dialog(app), 'Șterge Slotul').dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
      await app.sleep(400);
      const ls = app.window.localStorage;
      assert.equal(ls.getItem(SLOT(2)), null, 'slotul 2 trebuie șters din localStorage');
      assert.equal(ls.getItem(SLOT(3)), slot3Before, 'slotul 3 trebuie neatins');
      assert(ls.getItem(SLOT(1)), 'slotul 1 trebuie să existe');
      assert.equal(mgr(ls.getItem(SLOT(3))), 'Antrenor 3');
      assert(!store.has('slot-2'), 'slot-2 trebuie șters din IndexedDB');
      assert(store.has('slot-1') && store.has('slot-3'), 'slot-1 și slot-3 din IndexedDB trebuie păstrate');
      assert(store.has('latest'), 'latest (slotul activ 1) trebuie păstrat');
      const backup = JSON.parse(ls.getItem(DEL_BACKUP));
      assert.equal(backup.slot, 2, 'copia de siguranță trebuie să conțină slotul 2');
      assert.equal(mgr(backup.ls[SLOT(2)]), 'Antrenor 2', 'copia de siguranță trebuie să păstreze datele slotului 2');
      assert(backup.idb['slot-2'], 'copia de siguranță trebuie să păstreze și copia IDB');
      assert.deepEqual(app.errors, [], 'erori în consolă: ' + app.errors.join(' | ').slice(0, 300));

      // Reload: slotul 2 nu reapare, boot-ul merge
      const afterDelete = lsSnapshot(app.window);
      app.close();
      const app2 = await launchWith(afterDelete, store);
      try {
        await app2.sleep(800);
        assert.equal(app2.window.localStorage.getItem(SLOT(2)), null, 'reload: slotul 2 nu trebuie să reapară');
        assert(app2.window.localStorage.getItem(SLOT(1)) && app2.window.localStorage.getItem(SLOT(3)), 'reload: slotul 1 și 3 rămân');
        assert(!store.has('slot-2'), 'reload: slot-2 nu trebuie să reapară în IDB');
        await openSlots(app2);
        assert(/Slot liber/.test(app2.document.body.textContent), 'reload: slotul 2 trebuie afișat ca liber');
        assert.deepEqual(app2.errors, [], 'erori după reload: ' + app2.errors.join(' | ').slice(0, 300));
      } finally { await app2.close(); }
    } finally { try { await app.close(); } catch {} }
    console.log('T2: ok');
  }

  // T2b: slotul activ nu se șterge; boot-ul rămâne intact
  {
    const store = idbSeed();
    const app = await launchWith(seed(), store);
    try {
      await app.sleep(800);
      await openSlots(app);
      const before = lsSnapshot(app.window);
      deleteX(app, 1);
      await app.sleep(150);
      assert.equal(dialog(app), null, 'slotul activ nu trebuie să deschidă dialog de ștergere');
      assert.deepEqual(lsSnapshot(app.window), before, 'slotul activ: zero mutație');
      assert(store.has('slot-1') && store.has('latest'), 'slotul activ: IDB neatins');
    } finally { await app.close(); }
    console.log('T2b: ok');
  }

  // Codul nou există în bundle (semnătura e verificabilă și în sursă)
  const html = fs.readFileSync('public/index.html', 'utf8');
  assert(html.includes('_smSlotDelete'), 'lipsește _smSlotDelete în bundle');
  console.log('slot-delete-test: ok');
})().catch((err) => { console.error(err); process.exit(1); }).then(() => process.exit(0));
