/**
 * Fix 7: după un meci terminat, hub-ul trebuie să arate imediat rezultatul
 * (bilanț, golgheter, puncte în clasament) — fără să fie nevoie de
 * „Continuă în Carieră". Testul pică dacă statistica rămâne în urmă.
 */
const assert = require('node:assert/strict');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');
const KEY = 'sm2627_career_slot_1';
const read = (app) => JSON.parse(app.window.localStorage.getItem(KEY));
const flat = (app) => app.text().replace(/\s+/g, ' ');
// Statistica se scrie la fluierul final; așteptăm commit-ul, nu un sleep orb.
async function waitForRecord(app, timeout = 6000) {
  const limit = Date.now() + timeout;
  while (Date.now() < limit) {
    const stats = read(app).careerStats;
    if (stats && stats.matches === 1) return stats;
    await app.sleep(50);
  }
  return read(app).careerStats;
}

async function openMatch(app) {
  assert(app.click(/Semnează Contractul/));
  await resolveSupercup(app);
  await app.sleep(700);
  assert(app.click(/Intră în Meci/));
  assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/, 10000));
  await app.sleep(1200);
  return app.window.__smEngine;
}

// Forțează un 1-1 cu un marcator din echipa ta, apoi fluierul final.
async function finishDraw(app) {
  const engine = await openMatch(app);
  const side = engine.userSide;
  const other = side === 'home' ? 'away' : 'home';
  const squad = side === 'home' ? engine.homePlayers : engine.awayPlayers;
  const scorer = squad.find((p) => p.pos === 'ST') || squad.find((p) => p.pos !== 'GK');
  scorer.goalsMatch = 1;
  engine.score[side] = 1;
  engine.score[other] = 1;
  engine.minute = 90;
  engine.half = 2;
  engine.phase = 'FULLTIME';
  assert(await app.waitFor(/Fluier Final/, 10000));
  return scorer.name;
}

(async () => {
  let app = await launch();
  try {
    // A. Rezultatul se aplică la fluierul final; „Continuă" doar închide ecranul.
    const scorerName = await finishDraw(app);
    const record = await waitForRecord(app);
    const atFulltime = read(app);
    assert.deepEqual(record, { matches: 1, w: 0, d: 1, l: 0, gf: 1, ga: 1 }, 'rezultatul se aplică la fluierul final, nu la Continuă');
    assert.deepEqual(atFulltime.careerStats, record);
    assert.equal(atFulltime.currentRound, 2, 'etapa avansează la fluierul final');
    assert(app.document.querySelector('.sm-match-shell'), 'ecranul de fluier final rămâne deschis până la Continuă');

    assert(app.click(/Continuă în Carieră/));
    await app.sleep(900);
    assert.equal(app.document.querySelector('.sm-match-shell'), null, 'Continuă închide ecranul meciului');
    const afterContinue = read(app);
    assert.deepEqual(afterContinue.careerStats, { matches: 1, w: 0, d: 1, l: 0, gf: 1, ga: 1 }, 'Continuă nu aplică rezultatul a doua oară');
    assert.equal(afterContinue.currentRound, 2);

    // Hub-ul (fără reîncărcare) arată bilanțul, golgheterul și punctul din clasament.
    let hub = flat(app);
    assert.match(hub, /0V\s*•\s*1E\s*•\s*0Î/, 'bilanțul din hub reflectă remiza imediat');
    assert.match(hub, /Golaveraj 1:1/);
    assert.match(hub, new RegExp(`${scorerName}\\s*1 gol`), 'golgheterul clubului e actualizat imediat');
    const userRow = (afterContinue.standings || []).find?.((row) => row.clubId === afterContinue.userClubId) ||
      (afterContinue.clubs.find((c) => c.id === afterContinue.userClubId) || {});
    if (userRow.played !== undefined) assert.equal(userRow.played, 1, 'clasamentul contează meciul imediat');
    assert.match(hub, /Clasament/, 'clasamentul e prezent în hub');

    // Reîncărcarea păstrează statistica aplicată la fluierul final.
    const stored = JSON.stringify(read(app));
    app.close();
    app = await launch({ seed: { [KEY]: stored } });
    await app.sleep(600);
    assert.deepEqual(read(app).careerStats, { matches: 1, w: 0, d: 1, l: 0, gf: 1, ga: 1 });
    assert.deepEqual(app.errors, []);

    // B. Navigarea în hub chiar de pe ecranul de fluier final nu mai pierde meciul.
    app.close();
    app = await launch();
    await finishDraw(app);
    assert(app.click(/^Centru Comandă/));
    await app.sleep(600);
    await waitForRecord(app);
    const escaped = read(app);
    assert.deepEqual(escaped.careerStats, { matches: 1, w: 0, d: 1, l: 0, gf: 1, ga: 1 }, 'meciul rămâne înregistrat dacă jucătorul navighează din ecranul de final');
    assert.equal(escaped.currentRound, 2);
    hub = flat(app);
    assert.match(hub, /0V\s*•\s*1E\s*•\s*0Î/);
    assert.match(hub, /Golaveraj 1:1/);
    assert.deepEqual(app.errors, []);
    console.log('  ✓ hub-ul arată imediat rezultatul meciului terminat (bilanț, golgheter, clasament)');
  } finally {
    app.close();
  }
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
