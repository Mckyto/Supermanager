// v10.55.309 — bug 8 (display): fiecare cifră OVR are eticheta ei; textul bonusului adversar spune regula reală.
// Calculul nu se schimbă. Valorile afișate sunt comparate cu cele calculate din salvarea reală (FCSB):
//   „Lot OVR”        = media întregului lot (73)        — card club (ecranul de creare) și antet de lot
//   „Medie titulari” = media celor 11 titulari aleși (75) — ecranul Lot, Tabla XI
//   „OVR top-11”     = media celor 11 cei mai buni (76)   — hub / meci
// Bonusul: „bază +1.40, adaptiv +X” din starea reală; „evaluare după N meci/meciuri”; regula completă.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./dom-harness');

const SLOT = 'sm2627_career_slot_1';
const base = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'slot1-308.json'), 'utf8'));
const career0 = base.career || base;
const fcsb = career0.clubs.find((c) => c.id === 'fcsb');
const ovr = (p) => p.ovr || 70;
const expAll = Math.round(fcsb.players.reduce((s, p) => s + ovr(p), 0) / fcsb.players.length);
const starters = new Set(career0.lineupIds.starters);
const xi = fcsb.players.filter((p) => starters.has(p.id));
assert.equal(xi.length, 11, 'salvarea trebuie să aibă 11 titulari');
const expXI = Math.round(xi.reduce((s, p) => s + ovr(p), 0) / 11);
const expTop = Math.round([...fcsb.players].sort((a, b) => ovr(b) - ovr(a)).slice(0, 11).reduce((s, p) => s + ovr(p), 0) / 11);
assert.equal(expAll, 73); assert.equal(expXI, 75); assert.equal(expTop, 76); // cifrele din audit

const win = (n) => Array.from({ length: n }, (_, i) => ({ points: i % 2 ? 1 : 3, live: i % 2 === 0 }));
async function boot(adaptiveDifficulty) {
  const app = await launch({ seed: { [SLOT]: JSON.stringify({ ...career0, adaptiveDifficulty }), sm_active_career_slot: '1' } });
  await app.sleep(1200);
  return app;
}
// Textul randat (fără <script>, care conține bundle-ul minificat).
const text = (app) => {
  const d = app.document.body.cloneNode(true);
  d.querySelectorAll('script,style').forEach((n) => n.remove());
  return d.textContent.replace(/\s+/g, ' ');
};

(async () => {
  // A1) ecranul de creare: cardul clubului afișează media lotului, etichetată „Lot OVR”
  {
    const wiz = await launch();
    try {
      await wiz.sleep(1500);
      const t = text(wiz);
      const card = new RegExp('FCSB★★FCSB[^]{0,60}?Lot OVR ' + expAll + '(?!\\d)');
      assert(card.test(t), `cardul FCSB trebuie să spună „Lot OVR ${expAll}”`);
      assert(!/FCSB★★FCSB[^]{0,60}?OVR \d/.test(t.replace(/Lot OVR \d+/g, '')), 'cardul FCSB nu trebuie să aibă OVR fără etichetă');
    } finally { wiz.close(); }
  }

  // A2) ecranul de lot: titulari (75) etichetat „Medie titulari”; hubul: top-11 (76) etichetat „OVR top-11”
  {
    const app = await boot({ step: 0, window: win(4) });
    try {
      assert(/OVR top-11 76\b/.test(text(app)), 'lipsește „OVR top-11 76” pe hub');
      assert(app.click(/Lot, Tabla XI/), 'lipsește ecranul Lot, Tabla XI');
      await app.sleep(400);
      const t = text(app);
      assert(new RegExp('Medie titulari: ' + expXI + ' OVR').test(t), `lipsește „Medie titulari: ${expXI} OVR”`);
      assert(!/Medie XI: /.test(t), 'eticheta veche „Medie XI” trebuie înlocuită cu „Medie titulari”');
      assert.deepEqual(app.errors, [], 'erori în consolă: ' + app.errors.join(' | ').slice(0, 300));
    } finally { app.close(); }
    console.log(`  ✓ OVR: lot ${expAll} („Lot OVR”), titulari ${expXI} („Medie titulari”), top-11 ${expTop} („OVR top-11”)`);
  }

  // B) Bonus: pas adaptiv 0 → „+0.00”; 4 intrări în fereastră → „1 meci”; regula completă
  {
    const app = await boot({ step: 0, window: win(4) });
    try {
      const t = text(app);
      assert(/bonus adversar \+1\.40 \(bază \+1\.40, adaptiv \+0\.00\) • evaluare după 1 meci de campionat/.test(t), 'text bonus/plural greșit (1 meci, adaptiv 0)');
      assert(/Crește la ≥10 pct din ultimele 5 meciuri de campionat · scade la ≤4 pct/.test(t), 'regula completă lipsește');
    } finally { app.close(); }
  }

  // C) Fără intrări: „5 meciuri”; pas 3 → adaptiv +0.15, bonus +1.55
  {
    const app = await boot({ step: 3, window: [] });
    try {
      assert(/bonus adversar \+1\.55 \(bază \+1\.40, adaptiv \+0\.15\) • evaluare după 5 meciuri de campionat/.test(text(app)), 'text pentru pas 3 / 5 meciuri greșit');
    } finally { app.close(); }
  }

  // D) Două intrări → „3 meciuri” (plural)
  {
    const app = await boot({ step: 0, window: win(2) });
    try {
      assert(/evaluare după 3 meciuri de campionat/.test(text(app)), 'plural greșit pentru 3 meciuri');
    } finally { app.close(); }
  }

  console.log('bug8-display-test: ok');
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
