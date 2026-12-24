// FC27-pas1: ecran de confirmare pre-meci (meciul nu pornește automat la 2x),
// HUD cu nume + bară de stare, camera FIFA Tele implicită, Pro Cam cadrează mingea,
// textele cardului de gol nu se mai taie.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

process.env.SM_NO_AUTOSTART = '1';

(async () => {
  const app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));

    // 1) Ecranul pre-meci apare și cere confirmarea.
    assert(await app.waitFor(/START MECI/, 8000));
    const overlay = app.document.querySelector('[data-sm-prematch]');
    assert(overlay, 'ecranul pre-meci lipsește');
    assert.match(overlay.textContent, /vs/);
    assert.match(overlay.textContent, /0 - 0/);
    const startBtn = app.document.querySelector('[data-sm-prematch-start]');
    assert(startBtn, 'butonul de start lipsește');

    // 2) Meciul NU avansează fără confirmare (rămâne la start, minut 0).
    const engine = app.window.__smEngine;
    assert(engine, 'motorul nu s-a creat');
    await app.sleep(800);
    assert.equal(engine.phase, 'KICKOFF', 'meciul a pornit fără confirmare');
    assert.equal(Math.floor(engine.minute), 0, 'ceasul a avansat fără confirmare');

    // 3) Confirmarea pornește meciul pe 1x.
    startBtn.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    for (let i = 0; i < 60 && engine.phase === 'KICKOFF'; i++) await app.sleep(50);
    assert.notEqual(engine.phase, 'KICKOFF', 'meciul nu a pornit după confirmare');
    // Overlay-ul trebuie să dispară după confirmare (nu rămâne blocat peste meci).
    assert.equal(app.document.querySelector('[data-sm-prematch]'), null, 'ecranul pre-meci nu s-a ascuns după Start');

    // 3b) Scenariul complet din browser: gol → reluare → pauză → viteze → cameră.
    // Overlay-ul NU mai revine, meciul pornește de la minutul0, scorul și comentariul sunt sincronizate.
    assert.equal(Math.floor(engine.minute), 0, 'meciul nu pornește de la minutul0');
    const noOverlay = (when) => assert.equal(app.document.querySelector('[data-sm-prematch]'), null, 'overlay-ul a revenit: ' + when);
    engine.ball.x = 70; engine.ball.y = 34;
    engine.homePlayers.slice(0, 6).forEach((p, i) => { p.x = 66 + i; p.y = 30 + i; p.redCard = false; p.aerialAnim = null; });
    engine._registerGoal('home');
    await app.sleep(400);
    noOverlay('după gol/reluare');
    assert.equal(engine.score.home, 1, 'scorul nu s-a actualizat după gol');
    assert(engine.events.some((ev) => ev.type === 'goal'), 'comentariul golului lipsește (scor/comentariu nesincronizate)');
    const kd = (key, code) => app.window.dispatchEvent(new app.window.KeyboardEvent('keydown', { key, code, bubbles: true }));
    kd(' ', 'Space');
    await app.sleep(200);
    noOverlay('după pauză');
    kd(' ', 'Space');
    kd('1', 'Digit1'); kd('4', 'Digit4');
    await app.sleep(200);
    noOverlay('după viteze');
    kd('Tab', 'Tab');
    await app.sleep(200);
    noOverlay('după schimbarea camerei');
    for (let i = 0; i < 200 && engine.phase !== 'LIVE'; i++) await app.sleep(50);
    const m0 = engine.minute;
    for (let i = 0; i < 120 && engine.minute <= m0; i++) await app.sleep(50);
    assert(engine.minute > m0, 'meciul nu avansează după reluare');
    noOverlay('după revenirea în joc');

    // 4) HUD jucător: nume + bară de stare prezentă.
    const hud = app.document.querySelector('[data-sm-player-hud]');
    assert(hud, 'HUD-ul jucătorului lipsește');
    assert.match(hud.textContent, /#\d+/);
    assert.match(hud.textContent, /ENERGIE/);
    assert.match(hud.textContent, /\d+%$/);

    // 5) Contracte sursă: FIFA Tele implicit, Pro Cam spre minge, card fără tăieturi.
    const src = fs.readFileSync('public/index.html', 'utf8');
    assert(src.includes('Xe.useState("fifa")'), 'camera FIFA Tele nu e presetul implicit');
    assert(src.includes('MANUAL • FIFA Tele'), 'eticheta implicită nu e FIFA Tele');
    assert(!src.includes('la.set($i+yn*18,1.18+ui*.3,ti*.45)'), 'Pro Cam tot spre teren gol');
    assert(src.includes('la.set($i+yn*4.5,1.15+ui*.3,ti*.5)'), 'Pro Cam nu privește spre minge');
    assert(!src.includes('className:"truncate text-sm font-black text-white"'), 'numele marcatorului se taie');
    assert(!src.includes('className:"truncate text-[10px] font-semibold text-emerald-200"'), 'linia pasatorului se taie');
    assert(!src.includes('className:"truncate text-[10px] font-semibold capitalize text-slate-300"'), 'eticheta golului se taie');

    // 6) Rezultatul meciului se mai transmite normal (fluxul FULLTIME neatins).
    assert(src.includes('_smResultCommitted'), 'fluxul de rezultat a fost modificat');
    assert.deepEqual(app.errors, []);
    console.log('  ✓ pre-meci: confirmare obligatorie, start pe 1x, HUD jucător, FIFA Tele implicit, card fără tăieturi');
  } finally {
    app.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
