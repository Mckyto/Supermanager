/**
 * Test de echivalență la nivel de simulare (Valul 4).
 *
 * Rulează „Simulare Rapidă Etapă” pe un fixture de carieră, cu Math.random și Date fixate,
 * și compară hash-ul stării de carieră salvate cu un golden generat pe codul VECHI (v10.55.310).
 * Aceleași intrări → aceleași rezultate: optimizările nu au voie să schimbe nici o cifră.
 *
 *   node tools/perf-sim-equivalence-test.js                       → verifică golden-ul (cod curent)
 *   SM_HTML_FILE=<v310 index.html> PERF_WRITE_GOLDEN=1 node ...   → regenerează golden-ul pe codul vechi
 */
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./dom-harness');

const KEY = 'sm2627_career_slot_1';
const GOLDEN = path.join(__dirname, 'fixtures', 'perf-sim-golden.json');
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'slot1-308.json'), 'utf8'));
const career = base.career || base;
const FIXED_NOW = Date.parse('2027-01-02T10:00:00Z');

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// JSON canonic: chei sortate, ca hash-ul să nu depindă de ordinea de inserare
const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']'
  : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
    : JSON.stringify(v === undefined ? null : v));

async function simulateOneRound() {
  const seed = { [KEY]: JSON.stringify(career), sm_active_career_slot: '1' };
  const app = await launch({
    seed,
    setup: (w) => {
      const rnd = mulberry32(20260102);
      w.Math.random = () => rnd();
      const RealDate = w.Date;
      class FixedDate extends RealDate {
        constructor(...a) { if (a.length) super(...a); else super(FIXED_NOW); }
        static now() { return FIXED_NOW; }
      }
      w.Date = FixedDate;
    },
  });
  try {
    await app.sleep(800);
    const before = JSON.parse(app.window.localStorage.getItem(KEY));
    assert.ok(app.click(/Simulare Rapidă Etapă/), 'buton „Simulare Rapidă Etapă” lipsă');
    let after = null;
    for (let i = 0; i < 300 && !after; i++) {
      await app.sleep(100);
      const c = JSON.parse(app.window.localStorage.getItem(KEY) || 'null');
      if (c && c.currentRound > before.currentRound) after = c;
    }
    assert.ok(after, 'simularea nu a avansat runda');
    return { before, after };
  } finally {
    app.close();
  }
}

(async () => {
  const { before, after } = await simulateOneRound();
  const digest = crypto.createHash('sha256').update(canon(after)).digest('hex');
  const summary = {
    round: after.currentRound,
    clubs: after.clubs.length,
    standingsSample: (after.clubs || []).slice(0, 3).map((c) => [c.id, c.points ?? null, c.goalsFor ?? null]),
    ovrSum: (after.clubs || []).reduce((s, c) => s + (c.players || []).reduce((a, p) => a + (Number(p.ovr) || 0), 0), 0),
  };
  if (process.env.PERF_WRITE_GOLDEN === '1') {
    fs.writeFileSync(GOLDEN, JSON.stringify({ note: 'generat pe codul v10.55.310 (înainte de Valul 4), cu tools/perf-sim-equivalence-test.js', round: before.currentRound + 1, digest, summary }, null, 1) + '\n');
    console.log('perf-sim-equivalence-test: golden scris', digest.slice(0, 16));
    return;
  }
  const golden = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
  assert.equal(after.currentRound, golden.round, 'runda simulată diferă de golden');
  assert.equal(digest, golden.digest, 'starea de carieră după simulare diferă de codul vechi (v10.55.310)');
  console.log('perf-sim-equivalence-test: ok (runda ' + after.currentRound + ', sha256 ' + digest.slice(0, 16) + ')');
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
