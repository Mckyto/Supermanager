// Sloturi de salvare (v10.55.306): slotul activ persistat, autosave doar pe slotul confirmat,
// confirmare la „Salvează Aici” pe slot ocupat, backup înainte de suprascriere.
// Parte 1: unitar, pe codul real extras din public/index.html (vm, localStorage fals).
// Parte 2: integrare, în DOM-ul real (tools/dom-harness.js).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { launch } = require('./dom-harness');
// jsdom nu are IndexedDB: scrierea IDB a autosave-ului (și pagehide) respinge promisiunea fără handler.
// Comportamentul e identic în codul original; ignorăm doar acest mesaj și păstrăm orice altă eroare.
const unexpectedRejections = [];
process.on('unhandledRejection', (err) => {
  const msg = String((err && err.message) || err);
  if (!/IndexedDB nu este disponibil/.test(msg)) unexpectedRejections.push(msg);
});
const resolveSupercup = require('./resolve-supercup-fixture');

const html = fs.readFileSync('public/index.html', 'utf8');
const SLOT = (n) => `sm2627_career_slot_${n}`;
const ACTIVE = 'sm_active_career_slot';
const BACKUP = (n) => `sm_career_backup_slot_${n}`;

// ── 1) Unitar: helperii reali din bundle ──
const helperSrc = html.slice(html.indexOf('const sh="sm2627_career_slot_";'), html.indexOf('function pE('));
const uxSrc = html.slice(html.indexOf('function ux('), html.indexOf('const t2=a=>'));
assert(helperSrc.includes('function _smBootSlot('), 'lipsește _smBootSlot');
assert(uxSrc.includes('!_smSlotOk(e)'), 'ux trebuie să refuze slot neconfirmat');

function makeStore(seed = {}) {
  const data = { ...seed };
  const writes = [];
  return {
    data, writes,
    getItem: (k) => (Object.prototype.hasOwnProperty.call(data, k) ? data[k] : null),
    setItem: (k, v) => { writes.push(k); data[k] = String(v); },
    removeItem: (k) => { writes.push('-' + k); delete data[k]; },
  };
}
function loadHelpers(store, portable) {
  const ctx = { localStorage: store, gv: 'supermanager_26_27_pro2d_v2', window: { __SM_PORTABLE_SAVE__: portable }, Date, JSON, Number, Promise, Error, Array, Object, Math, console };
  vm.createContext(ctx);
  vm.runInContext(helperSrc + '\n' + uxSrc + '\n;this.__ux=ux;this.__boot=_smBootSlot;this.__ok=_smSlotOk;', ctx);
  return ctx;
}
const rec = (name, updatedAt, clubId = 'club-a', mgr = 'Antrenor A') =>
  JSON.stringify({ userClubId: clubId, manager: { name: mgr }, season: '2026/2027', currentRound: 3, _autosaveTimestamp: updatedAt, _savedAt: name });

{
  const c = loadHelpers(makeStore());
  assert.equal(c.__ok(0), false); assert.equal(c.__ok(4), false); assert.equal(c.__ok('1'), false);
  assert.equal(c.__ok(undefined), false); assert.equal(c.__ok(1.5), false);
  assert.equal(c.__ok(1), true); assert.equal(c.__ok(3), true);
}
// ux fără slot confirmat nu scrie nimic (fără fallback la slotul 1)
{
  const store = makeStore({ [SLOT(1)]: rec('a', 100) });
  const ctx = loadHelpers(store);
  for (const bad of [undefined, 0, 4, null]) {
    const r = ctx.__ux({ userClubId: 'x' }, bad);
    assert.equal(r.localStorageSaved, false);
  }
  assert.deepEqual(store.writes, [], 'autosave fără slot confirmat nu trebuie să scrie');
}
// boot: fără nimic → neconfirmat, fără scrieri
{
  const store = makeStore();
  const r = loadHelpers(store).__boot();
  assert.equal(r.confirmed, false); assert.equal(r.career, null);
  assert.deepEqual(store.writes, []);
}
// boot: salvare veche fără cheie (v10.55.305) → migrare doar a cheii; nicio carieră rescrisă
{
  const s1 = rec('old', 100, 'club-a', 'Vechi'), s2 = rec('new', 200, 'club-b', 'Nou');
  const store = makeStore({ [SLOT(1)]: s1, [SLOT(2)]: s2 });
  const r = loadHelpers(store).__boot();
  assert.equal(r.confirmed, true); assert.equal(r.slot, 2); assert.equal(r.career.manager.name, 'Nou');
  assert.equal(store.data[ACTIVE], '2', 'cheia slotului activ trebuie persistată');
  assert.equal(store.data[SLOT(1)], s1, 'slotul 1 nu trebuie modificat');
  assert.equal(store.data[SLOT(2)], s2, 'slotul 2 nu trebuie rescris la boot');
  assert(!store.writes.some((k) => k === SLOT(1) || k === SLOT(2)), 'migrarea nu scrie în sloturi');
}
// boot: cheia salvată câștigă chiar dacă alt slot e mai nou
{
  const store = makeStore({ [ACTIVE]: '1', [SLOT(1)]: rec('a', 100, 'club-a', 'A'), [SLOT(2)]: rec('b', 999, 'club-b', 'B') });
  const r = loadHelpers(store).__boot();
  assert.equal(r.slot, 1); assert.equal(r.career.manager.name, 'A');
}
// boot: cheia indică un slot gol → derivare din cel mai recent, cheia se corectează
{
  const store = makeStore({ [ACTIVE]: '3', [SLOT(1)]: rec('a', 100), [SLOT(2)]: rec('b', 200, 'club-b', 'B') });
  const r = loadHelpers(store).__boot();
  assert.equal(r.slot, 2); assert.equal(store.data[ACTIVE], '2');
}
// boot: JSON corupt → neconfirmat, fără excepție
{
  const store = makeStore({ [SLOT(1)]: '{not json', [SLOT(2)]: '###' });
  const r = loadHelpers(store).__boot();
  assert.equal(r.confirmed, false);
}
// boot: legacy gv copiat în slot gol; în slot ocupat nu se suprascrie nimic
{
  const legacy = JSON.stringify({ userClubId: 'club-l', manager: { name: 'Legacy' }, activeSlot: 2, _autosaveTimestamp: 50 });
  const store = makeStore({ supermanager_26_27_pro2d_v2: legacy });
  const r = loadHelpers(store).__boot();
  assert.equal(r.confirmed, true); assert.equal(r.slot, 2);
  assert.equal(store.data[SLOT(2)], legacy); assert.equal(store.data.supermanager_26_27_pro2d_v2, undefined);

  const occupied = rec('ocupat', 10, 'club-o', 'Ocupat');
  const store2 = makeStore({ supermanager_26_27_pro2d_v2: legacy, [SLOT(2)]: occupied });
  const r2 = loadHelpers(store2).__boot();
  assert.equal(r2.confirmed, false, 'slot ocupat → identitatea nu e confirmată');
  assert.equal(store2.data[SLOT(2)], occupied, 'slotul ocupat rămâne neatins');
  assert.equal(store2.data.supermanager_26_27_pro2d_v2, legacy, 'legacy rămâne până la rezolvare');
}
// boot: import portabil → slot liber, idempotent (fără duplicare la a doua inițializare)
{
  const store = makeStore({ [SLOT(1)]: rec('a', 100) });
  const portable = { id: 'P1', career: { userClubId: 'club-p', manager: { name: 'Portabil' } } };
  const ctx = loadHelpers(store, portable);
  const r = ctx.__boot();
  assert.equal(r.confirmed, true); assert.equal(r.slot, 2);
  const again = ctx.__boot();
  assert.equal(again.slot, 2, 'a doua inițializare folosește același slot');
  assert.equal(store.data[SLOT(3)], undefined, 'nu se duplică importul în alt slot');
  assert.equal(store.data[ACTIVE], '2');
}
console.log('unit: ok');

// ── 2) Integrare în DOM ──
const openSlots = async (app) => {
  assert(app.click(/^Slot \d$/), 'lipsește butonul de sloturi (Slot N)');
  await app.sleep(300);
};
const saveButtons = (app) => [...app.document.querySelectorAll('button')]
  .filter((b) => /^Salvează Aici$/.test((b.textContent || '').trim()));
const clickSave = (app, slotNum) => {
  const b = saveButtons(app)[slotNum - 1];
  assert(b, `lipsește „Salvează Aici” pentru slotul ${slotNum}`);
  b.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
};
const settle = (app) => app.sleep(800);

async function withApp(seed, fn) {
  const app = await launch({ seed });
  try {
    await fn(app);
    assert.deepEqual(app.errors, [], 'erori în consolă: ' + app.errors.join(' | ').slice(0, 400));
  } finally {
    await app.close();
  }
}

// Carieră reală ca fixture (creată prin fluxul real)
let FIXTURE = null;
async function fixture() {
  if (FIXTURE) return FIXTURE;
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    await app.waitFor(/Intră în Meci/, 10000);
    await settle(app);
    FIXTURE = app.window.localStorage.getItem(SLOT(1));
    assert(FIXTURE, 'fixture: autosave trebuie să scrie în slotul 1 la o carieră nouă');
  } finally { await app.close(); }
  return FIXTURE;
}
const withName = (raw, name, ts) => {
  const o = JSON.parse(raw); o.manager = { ...(o.manager || {}), name }; o._autosaveTimestamp = ts; o._savedAt = 'fixture ' + name;
  return JSON.stringify(o);
};

(async () => {
  const base = await fixture();
  const A = withName(base, 'Antrenor A', 100);
  const B = withName(base, 'Antrenor B', 200);
  const mgrOf = (raw) => JSON.parse(raw).manager.name;

  // I1: fără cheie, slotul 2 e mai nou → activ 2, slotul 1 neatins
  await withApp({ [SLOT(1)]: A, [SLOT(2)]: B }, async (app) => {
    await settle(app);
    const ls = app.window.localStorage;
    assert.equal(ls.getItem(ACTIVE), '2');
    assert.equal(ls.getItem(SLOT(1)), A, 'autosave nu trebuie să scrie în slotul 1');
    assert.equal(mgrOf(ls.getItem(SLOT(2))), 'Antrenor B');
  });

  // I2: cheia 1 câștigă, autosave scrie doar în 1; pagehide nu atinge slotul 2
  const B2 = withName(base, 'Antrenor B', 200);
  await withApp({ [ACTIVE]: '1', [SLOT(1)]: A, [SLOT(2)]: B2 }, async (app) => {
    await settle(app);
    const ls = app.window.localStorage;
    assert.equal(ls.getItem(SLOT(2)), B2, 'autosave nu trebuie să scrie în slotul 2');
    assert.equal(mgrOf(ls.getItem(SLOT(1))), 'Antrenor A');
    app.window.dispatchEvent(new app.window.Event('pagehide'));
    await app.sleep(200);
    assert.equal(ls.getItem(SLOT(2)), B2, 'pagehide nu trebuie să atingă slotul 2');
  });

  // I3: Salvează Aici pe slot ocupat → confirmare; Escape și Anulează nu schimbă nimic
  await withApp({ [ACTIVE]: '1', [SLOT(1)]: A, [SLOT(2)]: B }, async (app) => {
    await settle(app);
    const ls = app.window.localStorage;
    const before2 = ls.getItem(SLOT(2));
    const before1 = ls.getItem(SLOT(1));
    await openSlots(app);
    clickSave(app, 2);
    await app.sleep(200);
    assert(app.document.querySelector('[data-sm-slot-confirm="2"]'), 'trebuie să apară confirmarea pentru slotul ocupat 2');
    const panel = app.document.querySelector('[data-sm-slot-confirm="2"]').textContent;
    assert(panel.includes('Antrenor B'), 'confirmarea trebuie să arate antrenorul');
    const saved = JSON.parse(B);
    assert(panel.includes('Sezon ' + saved.season) && panel.includes('Etapa ' + saved.currentRound), 'confirmarea trebuie să arate sezonul și etapa salvată');
    assert(/Salvat:/.test(panel), 'confirmarea trebuie să arate data salvării');
    assert.equal(ls.getItem(SLOT(2)), before2);

    app.window.document.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    app.window.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await app.sleep(200);
    assert.equal(app.document.querySelector('[data-sm-slot-confirm="2"]'), null, 'Escape închide confirmarea');
    assert.equal(ls.getItem(SLOT(2)), before2, 'Escape nu schimbă slotul');

    clickSave(app, 2);
    await app.sleep(150);
    assert(app.click(/^Anulează$/), 'lipsește Anulează');
    await app.sleep(150);
    assert.equal(ls.getItem(SLOT(2)), before2, 'Anulează nu schimbă slotul');
    assert.equal(ls.getItem(SLOT(1)), before1);
    assert.equal(ls.getItem(BACKUP(2)), null, 'fără suprascriere nu există backup');
    assert.equal(ls.getItem(ACTIVE), '1', 'anularea nu schimbă slotul activ');
  });

  // I4: confirmare → backup al conținutului vechi, apoi suprascriere, apoi slot activ
  await withApp({ [ACTIVE]: '1', [SLOT(1)]: A, [SLOT(2)]: B }, async (app) => {
    await settle(app);
    const ls = app.window.localStorage;
    const before2 = ls.getItem(SLOT(2));
    await openSlots(app);
    clickSave(app, 2);
    await app.sleep(150);
    assert(app.click(/^Suprascrie Slotul$/), 'lipsește butonul de confirmare');
    await settle(app);
    assert.equal(ls.getItem(BACKUP(2)), before2, 'backup-ul trebuie să conțină exact versiunea veche');
    assert.notEqual(ls.getItem(SLOT(2)), before2, 'slotul 2 trebuie suprascris după confirmare');
    assert.equal(ls.getItem(ACTIVE), '2', 'salvarea confirmată devine slotul activ');
    assert.equal(mgrOf(ls.getItem(SLOT(1))), 'Antrenor A', 'slotul 1 (activ inițial) păstrează aceeași carieră');
    assert.equal(JSON.parse(ls.getItem(SLOT(1))).userClubId, JSON.parse(A).userClubId);
  });

  // I5: slot gol → salvare directă, fără confirmare
  await withApp({ [ACTIVE]: '1', [SLOT(1)]: A }, async (app) => {
    await settle(app);
    const ls = app.window.localStorage;
    await openSlots(app);
    clickSave(app, 2);
    await app.sleep(300);
    assert.equal(app.document.querySelector('[data-sm-slot-confirm]'), null, 'slot gol nu cere confirmare');
    assert(ls.getItem(SLOT(2)), 'slotul gol trebuie să primească salvarea');
    assert.equal(ls.getItem(BACKUP(2)), null, 'slot gol nu are backup');
    assert.equal(ls.getItem(ACTIVE), '2');
  });

  // I6: carieră nouă fără sloturi → slotul 1 confirmat, autosave în el
  {
    const app = await launch();
    try {
      assert(app.click(/Semnează Contractul/));
      await resolveSupercup(app);
      await app.waitFor(/Intră în Meci/, 10000);
      await settle(app);
      const ls = app.window.localStorage;
      assert.equal(ls.getItem(ACTIVE), '1');
      assert(ls.getItem(SLOT(1)), 'carieră nouă → slotul 1');
      assert.equal(ls.getItem(SLOT(2)), null);
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  }

  // I7: „+ Carieră Nouă în Slot #2” din modalul de sloturi → cariera nouă intră în slotul ales, slotul 1 neatins (fără „Carieră Nouă” din antet, care șterge tot)
  {
    const app = await launch({ seed: { [SLOT(1)]: A } });
    try {
      await app.sleep(600);
      const ls = app.window.localStorage;
      const before1 = ls.getItem(SLOT(1));
      await openSlots(app);
      assert(app.click(/Carieră Nouă în Slot #2/), 'lipsește „+ Carieră Nouă în Slot #2”');
      await app.sleep(300);
      assert(app.click(/Semnează Contractul/));
      await resolveSupercup(app);
      await app.waitFor(/Intră în Meci/, 10000);
      await settle(app);
      assert.equal(ls.getItem(ACTIVE), '2', 'cariera nouă trebuie să aleagă slotul 2');
      assert(ls.getItem(SLOT(2)), 'cariera nouă trebuie salvată în slotul 2');
      assert.equal(ls.getItem(SLOT(1)), before1, 'slotul 1 (ocupat) rămâne neatins');
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  }

  console.log('integration: ok');
  assert.deepEqual(unexpectedRejections, [], 'promisiuni nerezolvate neașteptate');
  console.log('save-slots-test: ok');
})().catch((err) => { console.error(err); process.exit(1); }).then(() => process.exit(0));
