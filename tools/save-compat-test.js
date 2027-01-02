// v10.55.309 — compatibilitate salvări (T8): salvările reale v10.55.307 și v10.55.308 se încarcă, se salvează
// automat și se reîncarcă păstrând identic echipa, etapa, bugetul, lotul (ID-uri, nume, poziții, număr) și OVR-urile.
// Test în DOM-ul real (tools/dom-harness.js). Salvările din tools/fixtures/ sunt generate cu codul respectiv.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./dom-harness');

const SLOT = 'sm2627_career_slot_1';
const ACTIVE = 'sm_active_career_slot';
const FIXTURES = ['slot1-307.json', 'slot1-308.json'];

// Amprenta care trebuie să rămână identică (echipă, etapă, buget, lot, OVR-uri)
const fingerprint = (career) => ({
  season: career.season,
  userClubId: career.userClubId,
  currentRound: career.currentRound,
  cash: career.manager && career.manager.cash,
  clubs: career.clubs.length,
  starters: (career.lineupIds && career.lineupIds.starters) || null,
  squads: career.clubs.map((c) => ({
    id: c.id,
    players: c.players.map((p) => [p.id, p.name, p.pos, p.number, p.ovr, p.pot]),
  })),
});
const ovrSum = (c) => c.clubs.reduce((s, cl) => s + cl.players.reduce((a, p) => a + p.ovr, 0), 0);

async function runOnce(seedValue) {
  const app = await launch({ seed: { [SLOT]: seedValue, [ACTIVE]: '1' } });
  try {
    await app.sleep(1500);
    const raw = app.window.localStorage.getItem(SLOT);
    assert(raw, 'autosave trebuie să păstreze slotul 1');
    assert.deepEqual(app.errors, [], 'erori în consolă: ' + app.errors.join(' | ').slice(0, 300));
    return JSON.parse(raw);
  } finally { app.close(); }
}

(async () => {
  const report = [];
  for (const name of FIXTURES) {
    const original = fs.readFileSync(path.join(__dirname, 'fixtures', name), 'utf8');
    const src = JSON.parse(original);
    const srcCareer = src.career || src;

    // 1) încărcare + autosave   2) reload: pornește din ceea ce a scris aplicația
    const first = await runOnce(original);
    const second = await runOnce(JSON.stringify(first));

    const expected = fingerprint(srcCareer);
    assert.deepEqual(fingerprint(first), expected, `${name}: după încărcare+salvare, echipă/etapă/buget/lot/OVR trebuie identice`);
    assert.deepEqual(fingerprint(second), expected, `${name}: după reload, identic cu salvarea originală`);
    assert.equal(ovrSum(first), ovrSum(srcCareer), `${name}: suma OVR-urilor nu trebuie să se schimbe la încărcare`);
    // Autosave-ul existent (neschimbat) ridică câmpul intern „version”; nu scade niciodată.
    assert(first.version >= srcCareer.version, `${name}: câmpul version nu trebuie să scadă`);
    report.push(`${name}: v${srcCareer.version}→v${first.version}, ${srcCareer.clubs.length} cluburi, ${srcCareer.clubs.reduce((s, c) => s + c.players.length, 0)} jucători, etapa ${srcCareer.currentRound}`);
  }
  console.log('save-compat-test: ok\n  ' + report.join('\n  '));
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
