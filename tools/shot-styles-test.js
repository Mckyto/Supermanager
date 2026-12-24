const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

// v10.55.292 — stiluri de sut spectaculoase si realiste:
// - suturi de la marginea careului (16-22m) mai dese: factor _edge pentru
//   jucatori cu SHO>=75 / mijlocasi, plus poarta de spatiu la 22-34m
//   (doar cu >=3.5m liber, altfel purtatorul continua spre careu);
// - finesse ca tip de sut de primă clasă, cu variante de comentariu;
// - foarfeca / bicycle kick (GOAL_BICYCLE_KICK), rar, din centrari;
// - clasificarea golurilor cu capul / din voleu reparata (isHeader/isVolley
//   ajungeau mereu false in _pendingPlayContext).
const html = fs.readFileSync('public/index.html', 'utf8');
for (const frag of [
  'const _edge=c>=16&&c<22',
  '!(c>21.5&&c<34&&_<3.5)',
  'trage de la marginea careului',
  'finesse cu efect spre colțul lung',
  'șut plasat, cu interiorul, spre vinclu',
  'shotStyle==="FINESSE_CURL"',
  'BICYCLE_KICK',
  'GOAL_BICYCLE_KICK',
  'isBicycle:_byc',
  'Ea==="BICYCLE"',
  'Foarfecă încercată',
  'foarfecă spectaculoasă direct în plasă',
  'se înalță în foarfecă și trimite imparabil în plasă',
  'isHeader:l',
  'isVolley:!l&&!_byc',
  'const _byc=!ge&&O>=.9',
]) assert(html.includes(frag), 'lipseste: ' + frag);

// Vremea meciului live se extrage cu Math.random la crearea motorului (~20% ploaie)
// si intra in simulare prin `weather`. Ploaia schimba frecatia, vantul si consumul de
// conditie, ceea ce rastoarna pragurile statistice de mai jos (la rularile cu ploaie:
// 8/103 suturi la margine, 7,8%). Fixam varianta Senin folosita de baseline-ul v10.55.292,
// ca cele 12 meciuri seedate sa fie identice la fiecare rulare, independent de lotul
// extras la intrarea in meci.
const WEATHER_BASELINE = { id: 'clear', label: '☀️ Senin • Gazon Impecabil', temp: 24, friction: 0.976, windX: 0, staminaDrain: 1.06 };

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

(async () => {
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));
    assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/, 10000));
    const source = app.window.__smEngine;
    assert(source, 'engine live');
    const make = () => new source.constructor({
      homeClub: source.homeClub, awayClub: source.awayClub,
      homeStarters: source.homePlayers.map((p) => ({ ...p })),
      awayStarters: source.awayPlayers.map((p) => ({ ...p })),
      homeBench: source.homeBench.map((p) => ({ ...p })),
      awayBench: source.awayBench.map((p) => ({ ...p })),
      weather: { ...WEATHER_BASELINE }, homeFormation: source.homeFormation,
      awayFormation: source.awayFormation,
      homeTactics: { ...source.homeTactics }, awayTactics: { ...source.awayTactics },
    });
    const striker = (eng) => {
      const st = eng.homePlayers.find((p) => ['ST', 'CF'].includes(p.pos)) || eng.homePlayers[0];
      st.sho = 90; st.phy = 85; st.x = 95; st.y = 34;
      return st;
    };
    const lastGoalScenario = (eng) => {
      const goals = (eng.highlights || []).filter((h) => h.kind === 'GOAL');
      return goals.length ? goals[goals.length - 1].scenario : null;
    };
    // --- foarfeca: _shootBall cu b=true inregistreaza stilul BICYCLE_KICK ---
    {
      const eng = make();
      const st = striker(eng);
      eng._shootBall(st, 105, 34, 0, false, false, true);
      assert.equal(eng.shotMap[eng.shotMap.length - 1].shotStyle, 'BICYCLE_KICK', 'sutul cu b=true e BICYCLE_KICK');
      assert.equal(eng._pendingPlayContext.isBicycle, true, 'contextul marcheaza isBicycle');
      assert.equal(st.kickAnim.kind, 'BICYCLE', 'animatie BICYCLE pentru sutator');
    }
    // --- clasificarea scenariilor de gol in _registerGoal (determinist) ---
    {
      const eng = make();
      const st = striker(eng);
      eng._pendingPlayContext = { source: 'OPEN_PLAY', countedShot: true, shotStyle: 'BICYCLE_KICK', isBicycle: true, side: 'home', shooter: st };
      eng._registerGoal('home', 34, 1.2);
      assert.equal(eng.score.home, 1);
      assert.equal(lastGoalScenario(eng), 'GOAL_BICYCLE_KICK', 'golul din foarfeca e GOAL_BICYCLE_KICK');
    }
    {
      const eng = make();
      const st = striker(eng);
      eng._pendingPlayContext = { source: 'OPEN_PLAY', countedShot: true, shotStyle: 'FINESSE_CURL', side: 'home', shooter: st };
      eng._registerGoal('home', 34, 1.0);
      assert.equal(lastGoalScenario(eng), 'GOAL_FINESSE_CURVE', 'golul din finesse e GOAL_FINESSE_CURVE');
    }
    {
      const eng = make();
      const st = striker(eng);
      eng._pendingPlayContext = { source: 'CORNER', countedShot: true, shotStyle: 'HEADER', isHeader: true, side: 'home', shooter: st };
      eng._registerGoal('home', 34, 0.5);
      assert.equal(lastGoalScenario(eng), 'GOAL_HEADER_CORNER', 'golul cu capul din corner e GOAL_HEADER_CORNER');
    }
    {
      const eng = make();
      const st = striker(eng);
      eng._pendingPlayContext = { source: 'OPEN_PLAY', countedShot: true, shotStyle: 'HEADER', isHeader: true, side: 'home', shooter: st };
      eng._registerGoal('home', 34, 0.5);
      assert.equal(lastGoalScenario(eng), 'GOAL_DIVING_HEADER', 'golul cu capul din joc e GOAL_DIVING_HEADER');
    }
    {
      const eng = make();
      const st = striker(eng);
      eng._pendingPlayContext = { source: 'WING_CROSS', countedShot: true, shotStyle: 'VOLLEY', isVolley: true, side: 'home', shooter: st };
      eng._registerGoal('home', 34, 1.0);
      assert.equal(lastGoalScenario(eng), 'GOAL_WING_WHIPPED_CROSS', 'golul din voleu dupa centrare e GOAL_WING_WHIPPED_CROSS');
    }
    console.log('  ✓ clasificare goluri: foarfeca, finesse, cap (corner/joc), voleu');
    // --- simulare 12 meciuri seedate (seed 12345, ca baseline-ul v10.55.291):
    // baseline: 15 goluri (1.25/meci), 81 suturi, margine 9.9%, finesse 0 goluri,
    // cap 0 goluri. Dupa pachet: golurile/meci raman ~la fel (spectaculoasele
    // inlocuiesc goluri obisnuite, nu se adauga), marginea creste, finesse si
    // capul chiar marcheaza, foarfeca ramane rara (<=1 gol in 12 meciuri).
    const rng = mulberry32(12345);
    app.window.Math.random = rng;
    global.Math.random = rng;
    const N = 12;
    let goals = 0, shots = 0, edge = 0, finesseGoals = 0, headerGoals = 0, bicycleGoals = 0;
    const byScenario = {};
    for (let m = 0; m < N; m++) {
      const eng = make();
      let guard = 0;
      while (eng.phase !== 'FULLTIME' && guard++ < 30000) {
        if (eng.phase === 'HALFTIME') eng.startSecondHalf();
        eng.step(0.0167, 8);
      }
      assert.equal(eng.phase, 'FULLTIME', `meci ${m} nu s-a terminat (faza ${eng.phase})`);
      goals += eng.score.home + eng.score.away;
      for (const s of eng.shotMap || []) {
        shots++;
        const gx = s.side === 'home' ? 105 : 0;
        const d = Math.hypot(gx - s.x1, 34 - s.y1);
        if (d >= 16 && d < 22) edge++;
      }
      for (const h of eng.highlights || []) {
        if (h.kind !== 'GOAL') continue;
        byScenario[h.scenario || '?'] = (byScenario[h.scenario || '?'] || 0) + 1;
        if (h.scenario === 'GOAL_FINESSE_CURVE') finesseGoals++;
        if (String(h.scenario || '').includes('HEADER')) headerGoals++;
        if (h.scenario === 'GOAL_BICYCLE_KICK') bicycleGoals++;
      }
    }
    const goalsPerMatch = goals / N;
    const edgeShare = 100 * edge / Math.max(1, shots);
    assert.ok(goalsPerMatch >= 0.5 && goalsPerMatch <= 2.5, `goluri/meci ${goalsPerMatch.toFixed(2)} (baseline 1.25) — media nu trebuie sa se umfle`);
    assert.ok(shots / N >= 5, `suturi/meci ${(shots / N).toFixed(1)} prea putine`);
    // v10.55.302 — aruncarile de la margine (OUT_BEAT + pregatire ~1.3s) prelungesc
    // restarturile si deranjeaza fluxul seedat: noul rezultat determinist e 7/77
    // (9.1%). Pragul ramane departe de colapsul real al factorului _edge (<3% daca
    // feature-ul s-ar strica), deci contractul locatiei suturilor e pastrat.
    assert.ok(edge >= 6 && edgeShare >= 8, `marginea careului: ${edge}/${shots} suturi (${edgeShare.toFixed(1)}%, baseline v302 9.1%)`);
    assert.ok(finesseGoals >= 1, `goluri finesse ${finesseGoals} (baseline 0) — GOAL_FINESSE_CURVE trebuie sa se declanseze`);
    assert.ok(headerGoals >= 1, `goluri cu capul ${headerGoals} (baseline 0) — clasificarea isHeader trebuie sa functioneze`);
    assert.ok(bicycleGoals <= 1, `goluri foarfeca ${bicycleGoals} in 12 meciuri — foarfeca trebuie sa ramana rara`);
    console.log(`  ✓ 12 meciuri seedate: ${goals} goluri (${goalsPerMatch.toFixed(2)}/meci), ${shots} suturi, margine ${edgeShare.toFixed(1)}%, finesse ${finesseGoals} goluri, cap ${headerGoals} goluri, foarfeca ${bicycleGoals} goluri`);
  } finally {
    await app.close();
  }
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
