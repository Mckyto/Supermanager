// Etapa 2 KS2027 — Mecanici & control: pasă filtrantă (through-ball) pe W/tastă+gamepad
// și zoom de cameră pe tastele +/- (multiplu pe FOV în toate modurile FIFA/TV/Pro).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

(async () => {
  const app = await launch();
  try {
    // ── 1) Contracte sursă ──
    const src = fs.readFileSync('public/index.html', 'utf8');
    const must = [
      'kind==="through"',                                    // userCommand acceptă through
      'ev.key==="w"||ev.key==="W")De.current?.userCommand("through")', // tastă W
      'for(const _b of [0,1,2,3,12])',                        // gamepad butonul 3 în poliță
      '_b===3?pe.userCommand("through")',                     // gamepad → through
      'forcedKind:"THROUGH"',                                 // consumatorul apelează _passBall cu THROUGH forțat
      'z=R||(c==="THROUGH"?"THROUGH"',                        // tip fizic THROUGH pentru pasa forțată
      'c==="THROUGH"?f*7.2',                                  // mingea e condusă în adâncime, în fața primitorului
      'ev.key==="+"||ev.key==="="){window.__smUserZoom',      // zoom + (sau =)
      'ev.key==="-"){window.__smUserZoom',                    // zoom −
    ];
    for (const f of must) assert(src.includes(f), 'lipsește contractul sursă: ' + f);
    assert(src.includes('*(window.__smUserZoom||1)'), 'FOV nu înmulțește cu zoomul utilizatorului');

    // ── 2) Pornești meciul ──
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));
    assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/, 10000));
    const engine = app.window.__smEngine;
    assert(engine, 'motorul nu s-a creat');

    // ── 3) API-ul through ──
    assert.equal(typeof engine.userCommand, 'function');
    assert.equal(engine.userCommand('through'), true);
    assert(engine._userCmd && engine._userCmd.kind === 'through', 'comanda through nu e stocată');

    // ── 4) Scenariu live: purtătorul dă pasa filtrantă spre un coechipier în adâncime ──
    engine.userSide = 'home';
    engine.phase = 'LIVE';
    const home = engine.homePlayers.filter((p) => !p.redCard && p.pos !== 'GK');
    const carrier = home[0];
    carrier.x = 44; carrier.y = 30;
    carrier.vx = 0; carrier.vy = 0;
    engine.ball.owner = carrier;
    engine.ball.x = carrier.x; engine.ball.y = carrier.y; engine.ball.z = 0;
    // primitor: un atacant în fața purtătorului, în jumătatea adversă dar în spatele liniei
    const mate = home.find((p) => ['ST', 'CF', 'AM', 'RW', 'LW'].includes(p.pos)) || home[1];
    mate.x = 51; mate.y = 34; mate.vx = 0; mate.vy = 6; // demarcare spre adâncime
    // restul coechipierilor în spate, să nu concureze la selecție
    for (const p of home) if (p !== carrier && p !== mate) { p.x = 30; p.y = 10 + (p.y % 40); p.vx = 0; p.vy = 0; }
    // apărarea adversă: linie la x=48, departe de culoarul de primire (58, ~34)
    const away = engine.awayPlayers.filter((p) => !p.redCard);
    away.forEach((p, i) => { p.pos === 'GK' ? (p.x = 1, p.y = 34) : (p.x = 48, p.y = (i % 2 ? 6 : 60)); p.vx = 0; p.vy = 0; });
    engine.offsideLines.awayDefX = 48;
    engine.offsideLines.homeDefX = 40;

    engine.userCommand('through');
    assert(engine._userCmd && engine._userCmd.kind === 'through', 'comanda through nu mai e stocată');
    for (let i = 0; i < 120 && engine._userCmd; i++) await app.sleep(40);
    assert.equal(engine._userCmd, null, 'comanda through nu a fost consumată de purtător');
    const ap = engine.activePass;
    assert(ap, 'pasa filtrantă nu a fost executată (activePass lipsă)');
    assert.equal(ap.kind, 'THROUGH', 'tipul pasei e ' + ap.kind + ', nu THROUGH');
    assert.equal(engine.ball.lastPasser && engine.ball.lastPasser.id, carrier.id, 'purtătorul nu a fost cel care a pasat');
    // mingea e condusă în fața primitorului (lead ~7.2m spre poartă), nu direct pe el
    assert(ap.toX > mate.x + 4, `toX=${ap.toX.toFixed(1)} nu e în fața primitorului (mate.x=${mate.x})`);
    assert(ap.toX < mate.x + 12, `toX=${ap.toX.toFixed(1)} e prea departe de primitor`);
    // offside: primitorul era în spatele liniei apărării → nicio semnalizare pentru pasa asta
    const badOffside = (engine.events || []).slice(0, 8)
      .some((e) => e.type === 'offside' && String(e.text || '').includes(mate.name));
    assert(!badOffside, 'offside eronat pe o pasă filtrantă legală');

    // ── 5) Zoom de cameră pe taste ──
    const key = (k) => app.window.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    assert.equal(app.window.__smUserZoom, undefined, 'zoomul trebuie să pornească neinițializat (=1 implicit)');
    key('+'); key('=');
    assert.equal(Math.round(app.window.__smUserZoom * 10), 12, 'zoom + nu a urcat la 1.2: ' + app.window.__smUserZoom);
    key('-'); key('-');
    assert.equal(Math.round(app.window.__smUserZoom * 10), 10, 'zoom − nu a revenit la 1.0: ' + app.window.__smUserZoom);
    for (let i = 0; i < 12; i++) key('-');
    assert.equal(app.window.__smUserZoom, 0.7, 'zoom nu se oprește la minimul 0.7: ' + app.window.__smUserZoom);
    for (let i = 0; i < 12; i++) key('+');
    assert.equal(app.window.__smUserZoom, 1.4, 'zoom nu se oprește la maximul 1.4: ' + app.window.__smUserZoom);

    // ── 6) Tastele Q/E/F nu au fost dereglate ──
    assert.equal(engine.userCommand('pass'), true);
    assert.equal(engine._userCmd.kind, 'pass');
    engine.userCommand('through');
    assert.equal(engine._userCmd.kind, 'through');

    console.log('  ✓ etapa 2: pasă filtrantă W/gamepad3 → THROUGH condus în adâncime + zoom cameră +/- (0.7–1.4)');
  } finally {
    await app.close();
  }
})().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
