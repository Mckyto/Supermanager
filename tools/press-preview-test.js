/**
 * Fix 8: previzualizarea din conferința de presă trebuie să listeze TOATE
 * efectele pe care opțiunea le va aplica, cu aceleași valori ca rezultatul.
 * Pentru deznodăminte aleatoare, previzualizarea spune că e aleatoriu și
 * listează fiecare variantă posibilă. Testul pică dacă un efect aplicat
 * lipsește din previzualizare.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');

const html = fs.readFileSync('public/index.html', 'utf8');
const start = html.indexOf('function _smVNChoiceInsight(choice){');
const end = html.indexOf('\nfunction nh(', start);
assert(start >= 0 && end > start, 'previzualizarea efectelor există în bundle');
const insight = new Function(`${html.slice(start, end)};return _smVNChoiceInsight;`)();

// 1. Efectele de bază sunt listate cu valoare și semn.
const base = insight({ effects: { boardConf: 3, fanSupport: -2, personalCash: 5000 } });
assert.deepEqual(base.base, ['Conducere +3%', 'Suporteri -2%', 'Cont personal +5000 €']);
assert.equal(base.variants.length, 0);
assert.equal(base.random, false);

// 2. Fiecare deznodământ aleatoriu e listat, cu efectele cumulate (bază + variantă).
const random = insight({
  effects: { boardConf: 2 },
  outcomes: [
    { title: 'A', effects: { squadMorale: 3, reputation: 1 } },
    { title: 'B', effects: { fanSupport: -4, unknownImpact: 5 } }, // cheie necunoscută: nu se aplică, deci nu se anunță
  ],
});
assert.equal(random.random, true);
assert.equal(random.variants.length, 2);
assert.deepEqual(random.variants.map((v) => v.title), ['A', 'B']);
assert.deepEqual(random.variants[0].items, ['Conducere +2%', 'Moral lot +3', 'Reputație manager +1']);
assert.deepEqual(random.variants[1].items, ['Conducere +2%', 'Suporteri -4%'], 'doar efectele pe care motorul le aplică ajung în previzualizare');
assert.equal(insight({ effects: { boardConf: 0 } }), null, 'efectele nule nu fabrică o previzualizare');

// 3. Mutațiile de jucător și rivalitatea antrenorului sunt anunțate.
const stance = insight({
  outcomes: [{ title: 'C', effects: { matchBonus: 0.5 }, playerMutation: { ovrPermanentDelta: 2 }, pressStance: 'offensive_promise' }],
});
assert.deepEqual(stance.variants[0].items, ['Impuls meciul următor +0.5', 'OVR permanent +2', 'Rivalitate antrenor -12']);

// 4. End-to-end: ce se aplică în carieră apare și în previzualizarea aleasă.
const KEY = 'sm2627_career_slot_1';
const read = (app) => JSON.parse(app.window.localStorage.getItem(KEY));
const flat = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
const snapshot = (career) => ({
  boardConfidence: career.boardConfidence,
  lockerCohesion: career.lockerCohesion,
  fanSupport: career.fanSupport,
  stress: career.manager.stress,
  reputation: career.manager.reputation,
  charisma: career.manager.charisma,
  tactical: career.manager.tactical,
  nextMatchBonus: career.manager.nextMatchBonus,
  morale: career.clubs.find((c) => c.id === career.userClubId).players.reduce((sum, p) => sum + (p.morale || 0), 0),
  rivalries: JSON.stringify(career.coachRivalries || {}),
});
const labels = {
  boardConfidence: ['Conducere', /Conducere/],
  lockerCohesion: ['Vestiar', /Vestiar/],
  fanSupport: ['Suporteri', /Suporteri/],
  stress: ['Stres', /Stres/],
  reputation: ['Reputație', /Reputație/],
  charisma: ['Carismă', /Carismă/],
  tactical: ['Tactică', /Tactică/],
  nextMatchBonus: ['Impuls meciul următor', /Impuls meciul următor/],
  morale: ['Moral lot', /Moral lot/],
  rivalries: ['Rivalitate antrenor', /Rivalitate antrenor/],
};

(async () => {
  let app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await app.sleep(700);
    const career = read(app);
    career.currentRound = 3;
    career.pressDoneRound = 0;
    career.pendingPressConference = null;
    const round = career.calendar.find((r) => r.roundNumber === 2);
    const fixture = round.fixtures.find((f) => f.homeId === career.userClubId || f.awayId === career.userClubId);
    fixture.played = true;
    fixture.homeGoals = 1;
    fixture.awayGoals = 2;
    app.close();
    app = await launch({ seed: { [KEY]: JSON.stringify(career) } });
    await app.sleep(500);
    assert(app.click(/Conferință Presă/));
    await app.sleep(200);
    for (let i = 0; i < 25 && !app.document.querySelector('[data-sm-vn-choices]'); i++) {
      const next = [...app.document.querySelectorAll('button')].find((b) => /Afișează tot|Continuă dialogul/.test(b.textContent));
      if (!next) break;
      next.click();
      await app.sleep(80);
    }
    const choices = [...app.document.querySelectorAll('[data-sm-vn-choice]:not([disabled])')];
    assert(choices.length >= 2, 'conferința are opțiuni de ales');
    assert(choices.some((c) => /Deznodământ aleatoriu/.test(flat(c))), 'previzualizarea anunță când rezultatul e aleatoriu');

    const before = snapshot(read(app));
    const chosen = choices[choices.length - 1];
    const preview = flat(chosen);
    chosen.click();
    await app.sleep(800);
    const after = snapshot(read(app));

    let applied = 0;
    for (const [key, [, pattern]] of Object.entries(labels)) {
      if (before[key] === after[key]) continue;
      applied += 1;
      assert.match(preview, pattern, `efectul aplicat „${labels[key][0]}" trebuie anunțat în previzualizare`);
      if (before[key] === 0 && typeof after[key] === 'number') {
        assert(preview.includes(String(after[key])), `valoarea aplicată ${key}=${after[key]} apare în previzualizare`);
      }
    }
    assert(applied > 0, 'alegerea aplică cel puțin un efect');

    const summary = app.document.querySelector('[data-sm-vn-resolution-summary]');
    assert(summary, 'rezultatul afișează bilanțul consecințelor');
    assert.match(flat(summary), /Tactică manager|Impuls|Rivalitate|Conducere|Suporteri|Vestiar|Moral/);
    assert.deepEqual(app.errors, []);
    console.log('  ✓ previzualizarea conferinței listează toate efectele aplicate, cu variantele aleatoare');
  } finally {
    app.close();
  }
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
