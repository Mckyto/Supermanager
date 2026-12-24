// FC27-pas3: unghiuri de reluare, sarbatoare la gol, setare grafica Low/Medium/High/Ultra.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

(async () => {
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));
    assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/, 10000));

    // 1) Panoul de calitate cu cele4 optiuni.
    const panel = app.document.querySelector('[data-sm-3d-quality]');
    assert(panel, 'panoul Grafica 3D lipseste');
    const select = app.document.querySelector('[data-sm-3d-quality-select]');
    assert(select, 'selectorul de calitate lipseste');
    const opts = [...select.options].map((o) => o.value);
    assert.deepEqual(opts, ['low', 'medium', 'high', 'ultra'], 'optiunile de calitate nu sunt Low/Medium/High/Ultra');

    // 2) Schimbarea calitatii se salveaza si reporneste scena3D.
    select.value = 'ultra';
    select.dispatchEvent(new app.window.Event('change', { bubbles: true }));
    await app.sleep(250);
    assert.equal(app.window.localStorage.getItem('sm2627_3d_q_v1'), 'ultra', 'preferinta nu s-a salvat');
    select.value = 'medium';
    select.dispatchEvent(new app.window.Event('change', { bubbles: true }));
    await app.sleep(250);
    assert.equal(app.window.localStorage.getItem('sm2627_3d_q_v1'), 'medium');

    // 3) Sarbatoare: la gol, jucatorii gazdei de langa minge primesc saritura.
    const engine = app.window.__smEngine;
    assert(engine);
    engine.ball.x = 70;
    engine.ball.y = 34;
    engine.homePlayers.slice(0, 6).forEach((p, i) => {
      p.x = 66 + i;
      p.y = 30 + i;
      p.redCard = false;
      p.aerialAnim = null;
    });
    engine._registerGoal('home');
    assert.equal(engine.phase, 'GOAL_CELEBRATION', 'faza de sarbatoare nu s-a activat');
    const jumpers = engine.homePlayers.filter((p) => p.aerialAnim && p.aerialAnim.timer > 0).length;
    assert(jumpers > 0, 'jucatorii nu sar la gol');

    // 4) Contracte sursa: unghiuri de reluare, cheie de remount, tier dupa pref, sarituri.
    const src = fs.readFileSync('public/index.html', 'utf8');
    assert(src.includes('_smReplayAngRef.current>0'), 'override-ul de unghi la reluare lipseste');
    assert(src.includes('Unghi de reluare'), 'butonul de unghi lipseste');
    assert(src.includes('"3d-"+_smQKey'), 'remount-ul scenei3D la schimbarea calitatii lipseste');
    assert(src.includes('_q3d==="ultra"?0:_q3d==="high"'), 'tier-ul nu urmeaza preferinta');
    assert(src.includes('_cel[_ci].aerialAnim={timer:_ci===0?1.15:.8+(_ci%5)*.12'), 'sariturile la gol lipsesc');
    assert(src.includes('_smReplayNRef.current%3'), 'unghiul nu avanseaza automat per reluare');
    assert(src.includes('timer:_ci===0?1.15'), 'marcatorul nu are bucurie proprie');
    assert(src.includes('la.set($i+yn*4.5'), 'Pro Cam pastrat');

    // 5) Preferinta Low reduce modul lite (PC slab).
    app.window.localStorage.setItem('sm2627_3d_q_v1', 'low');
    const liteContract = src.includes('_q3d==="low"||_q3d==="medium"');
    assert(liteContract, 'maparea low/medium -> lite lipseste');
    app.window.localStorage.removeItem('sm2627_3d_q_v1');

    assert.deepEqual(app.errors, []);
    console.log('  ✓ prezentare: unghiuri reluare, sarbatoare gol, grafica Low/Medium/High/Ultra');
  } finally {
    app.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
