// FC27-pas2: comenzi de joc (taste Q/E/F/X/Shift/Tab + gamepad) si statistici realiste
// (posesie devreme fara 94-6, viteza de sut care scade cu distanta).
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
    const engine = app.window.__smEngine;
    assert(engine, 'motorul nu s-a creat');

    // 1) Posesie realista la inceput:282-18 devine ~73%, nu94%.
    engine.stats.homePossTicks = 282;
    engine.stats.awayPossTicks = 18;
    const snap = engine.getSnapshot();
    assert(snap.possession.home < 85, 'posesie devreme inca nerealista: ' + snap.possession.home + '%');
    assert(snap.possession.home > 60, 'posesie devreme prea echilibrata: ' + snap.possession.home + '%');
    assert.equal(snap.possession.home + snap.possession.away, 100);

    // 2) API-ul de comenzi exista si raspunde.
    assert.equal(typeof engine.userCommand, 'function');
    assert.equal(engine.userCommand('sprintOn'), true);
    assert.equal(engine._userSprint, true);
    engine.userCommand('sprintOff');
    assert.equal(engine._userSprint, false);
    assert.equal(engine.userCommand('tackle'), true);
    assert(engine._userTackleAt > Date.now(), 'fereastra de tackle nu e setata');
    assert.equal(engine.userCommand('pass'), true);
    assert(engine._userCmd && engine._userCmd.kind === 'pass', 'comanda de pasa nu e stocata');

    // 3) Purtatorul onoreaza comanda (posing forta: mingea la un jucator al echipei tale).
    engine.userSide = 'home';
    const carrier = engine.homePlayers.find((p) => !p.redCard && p.pos !== 'GK');
    assert(carrier);
    engine.ball.owner = carrier;
    engine.ball.x = carrier.x;
    engine.ball.y = carrier.y;
    for (let i = 0; i < 100 && engine._userCmd; i++) await app.sleep(50);
    assert.equal(engine._userCmd, null, 'comanda de pasa nu a fost consumata de purtator');
    assert(engine.ball.lastPasser || engine.activePass || engine.ball.owner !== carrier, 'pisa nu a fost executata');

    // 4) Tastele de joc sunt legate.
    const sel = app.document.querySelector('[data-sm-follow-camera] select');
    assert(sel, 'panelul camerei individuale lipseste');
    app.window.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    await app.sleep(200);
    assert(sel.value && sel.value.length > 0, 'Tab nu a selectat un jucator');

    // 5) Contracte sursa: gamepad, sprint pe taste, distanta-sut.
    const src = fs.readFileSync('public/index.html', 'utf8');
    assert(src.includes('userCommand(kind)'), 'API userCommand lipseste');
    assert(src.includes('getGamepads'), 'suportul gamepad lipseste');
    assert(src.includes('ev.key==="Shift"'), 'sprint-ul pe tastatura lipseste');
    assert(src.includes('u<=32?.87:.8'), 'viteza de sut nu scade cu distanta');
    assert(src.includes('(this.stats.homePossTicks+50)/e*100'), 'blend-ul de posesie lipseste');
    assert(src.includes('kind==="skill"'), 'comanda skill lipseste');
    assert(src.includes('kind:"SKILL_MOVE",timer:.5,maxTimer:.5'), 'skill-ul nu are animatie vizibila');
    assert.deepEqual(app.errors, []);
    console.log('  ✓ comenzi joc: taste+gamepad, posesie realista la start, sprint/tackle/skill, Tab');
  } finally {
    app.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
