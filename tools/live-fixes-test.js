// v10.55.305 — reparații live: statistici reale (fără pase fabricate), viteza 1x implicită,
// fluierul de start se anunță doar la START, numere de tricou unice în lot.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

const html = fs.readFileSync('public/index.html', 'utf8');
for (const frag of [
  'const PPT=.19;const fixPass=(raw,comp,ticks)=>',                  // pase estimate din posesie
  'function _smHighWater(eng,out)',                                   // statistici monotone
  'stats:_smHighWater(this,_smCalibrateMatchStats(this.stats,this.score))',
  '[A,D]=Xe.useState(1)',                                             // viteza implicită 1x
  'this._introPending=[{min:0,type:"whistle"',                        // fluierul anunțat abia la START
  'if(this._introPending&&this.phase===\"KICKOFF\")',                 // …la primul pas după START
  'function _smDedupeShirts(club)',                                   // numere unice
  'y=_smDedupeShirts(_smFixFcsbPlayers(y))',                          // aplicat la încărcarea carierei
]) assert(html.includes(frag), 'lipsește: ' + frag);
assert(!html.includes('230+hp*3.9'), 'mai există tinta fabricată de pase');

// dedupe: numai numere noi, lotul curat rămâne neatins
{
  const s = html.indexOf('function _smDedupeShirts'); const e = html.indexOf('function ec(a)', s);
  const vm = require('node:vm'); const ctx = {}; vm.createContext(ctx);
  vm.runInContext(html.slice(s, e) + ';this.d=_smDedupeShirts;', ctx);
  const club = { players: [{ name: 'A', number: 9 }, { name: 'B', number: 9 }, { name: 'C', number: 6 }, { name: 'D', number: 6 }, { name: 'E', number: 1 }] };
  const out = ctx.d(club).players.map((p) => p.number);
  assert.equal(new Set(out).size, out.length, 'numere încă duplicate: ' + out.join(','));
  assert.equal(out[0], 9); assert.equal(out[4], 1);                  // primul păstrează numărul
  const clean = { players: [{ name: 'X', number: 10 }, { name: 'Y', number: 11 }] };
  assert.equal(ctx.d(clean), clean);
}

(async () => {
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));
    // la deschiderea meciului: statistici zero (motorul apare după randare)
    for (let i = 0; i < 100 && !app.window.__smEngine; i++) await app.sleep(50);
    const e0 = app.window.__smEngine;
    assert(e0, 'motorul nu există');
    const s0 = e0.getSnapshot();
    for (const k of ['homePasses', 'awayPasses', 'homePassesCompleted', 'awayPassesCompleted', 'homeShots', 'awayShots']) {
      assert.equal(s0.stats[k], 0, `${k} nu pornește de la 0: ${s0.stats[k]}`);
    }
    assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/, 10000));
    const e = app.window.__smEngine;
    // fluierul de start: anunțat o singură dată, la primul pas al meciului (nu la crearea lui)
    const countIntro = () => e.events.filter((x) => /Începe transmisiunea/.test(x.text || '')).length;
    e.step(1 / 60, 1); e.step(1 / 60, 1);
    assert.equal(countIntro(), 1, 'fluierul de start nu e anunțat exact o dată');
    assert.equal(e._introPending, null, 'anunțul de start a rămas în așteptare');
    // statistici coerente: pase complete ≤ pase, posesia însumează 100, contoare monotone
    let prev = { homePasses: 0, awayPasses: 0 };
    for (let i = 0; i < 600; i++) {
      e.step(1 / 60, 1);
      const sn = e.getSnapshot();
      assert(sn.stats.homePassesCompleted <= sn.stats.homePasses, 'pase complete > pase');
      assert(sn.stats.awayPassesCompleted <= sn.stats.awayPasses, 'pase complete > pase (oaspeți)');
      assert(sn.stats.homePasses >= prev.homePasses && sn.stats.awayPasses >= prev.awayPasses, 'pasele scad');
      assert.equal(sn.possession.home + sn.possession.away, 100);
      prev = { homePasses: sn.stats.homePasses, awayPasses: sn.stats.awayPasses };
    }
    console.log('  ✓ reparații live: statistici de la 0 și monotone, fluier anunțat la start, viteza 1x, numere de tricou unice');
  } finally {
    await app.close();
  }
})().then(() => process.exit(0), (err) => { console.error(err); process.exit(1); });
