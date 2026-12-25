// FC27-etapa1 (port KS2027): aruncarea de la margine — ieșirea pe lateral NU mai
// teleportează mingea, ci OUT_BEAT → SET_PIECE THROW_IN: taker lângă linie cu mingea
// în mână (z=1.32), 2 sprijini +2 marcaje, poza de aruncare (tR) și repunere spre
// coechipier cu eveniment în feed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

process.env.SM_NO_AUTOSTART = '1';

(async () => {
  const app = await launch();
  try {
    // ---------- 1) Contracte sursă ----------
    const src = fs.readFileSync('public/index.html', 'utf8');
    assert(src.includes('pendingRestart={type:"THROW_IN"'), 'ieșirea pe lateral nu creează restart THROW_IN');
    assert(src.includes('_setupSetPiece("THROW_IN",s.side,s.x,s.y)'), 'OUT_BEAT nu consumă THROW_IN');
    assert(src.includes('_setupSetPiece(e,t,n,s){const l=e==="THROW_IN"?'), 'taker-ul THROW_IN nu e ales (cel mai apropiat)');
    assert(src.includes('["PENALTY","CORNER","FREE_KICK","THROW_IN"]'), '_ensureSetPieceTaker nu acceptă THROW_IN');
    assert(src.includes('Ea==="THROW_IN"?tR(_t,ka)'), 'renderer-ul nu are ramura de animație THROW_IN');
    assert(src.includes('function tR(a,e){'), 'poza de aruncare (tR) lipsește');
    assert(src.includes('kind:"THROW_IN",timer:.62'), 'execuția nu pune kickAnim THROW_IN');
    assert(src.includes('THROW_IN:"Aruncare pregătită"'), 'eticheta de fază lipsește');
    assert(src.includes('this.ball.z=1.32'), 'mingea nu stă în mână la pregătire');
    // vechiul teleport a dispărut
    assert(!src.includes('p&&(p.x=m,p.y=f,this.ball.x=m,this.ball.y=f,this.ball.vx=0,this.ball.vy=0,this.ball.owner=p,this.ball.lastTouchSide=u)'), 'teleportul vechi mai există');

    // ---------- 2) Start meci ----------
    assert(app.click(/Semnează Contractul/));
    await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    assert(app.click(/Intră în Meci/));
    assert(await app.waitFor(/START MECI/, 8000));
    const startBtn = app.document.querySelector('[data-sm-prematch-start]');
    assert(startBtn, 'butonul START lipsește');
    startBtn.dispatchEvent(new app.window.MouseEvent('click', { bubbles: true, cancelable: true }));
    const engine = app.window.__smEngine;
    assert(engine, 'motorul nu s-a creat');
    for (let i = 0; i < 60 && engine.phase === 'KICKOFF'; i++) await app.sleep(50);
    for (let i = 0; i < 120 && engine.phase !== 'LIVE'; i++) await app.sleep(50);
    assert.equal(engine.phase, 'LIVE', 'meciul nu a ajuns LIVE');
    await app.sleep(400);

    // ---------- 3) Ieșire pe lateral ----------
    engine.ball.owner = null;
    engine.ball.x = 50;
    engine.ball.y = 68.6; // peste linie (pragul e67.5)
    engine.ball.vx = 0;
    engine.ball.vy = 4;
    engine.ball.z = 0;
    engine.ball.vz = 0;

    // OUT_BEAT → SET_PIECE(THROW_IN)
    let sawOut = false;
    for (let i = 0; i < 80; i++) {
      await app.sleep(40);
      if (engine.phase === 'OUT_BEAT') sawOut = true;
      if (engine.phase === 'SET_PIECE' && engine.setPiece?.type === 'THROW_IN') break;
    }
    assert(sawOut, 'faza OUT_BEAT nu a apărut');
    assert.equal(engine.phase, 'SET_PIECE', 'nu am ajuns la SET_PIECE (faza: ' + engine.phase + ')');
    assert.equal(engine.setPiece.type, 'THROW_IN', 'tipul set piece-ului nu e THROW_IN');
    const side = engine.setPiece.side;
    const sx = engine.setPiece.x;
    const sy = engine.setPiece.y;
    assert(side === 'home' || side === 'away', 'side invalid');
    assert(sx >= 4 && sx <= 101 && sy >= 1.4 && sy <= 66.6, `poziție restart invalidă: ${sx},${sy}`);

    // taker lângă linie + mingea în mână
    const taker = engine._activePlayers(side).find((p) => p.id === engine.setPiece.takerId);
    assert(taker, 'taker-ul lipsește');
    assert.notEqual(taker.pos, 'GK', 'taker-ul nu poate fi portarul');
    assert(Math.hypot(taker.x - sx, taker.y - sy) < 1.2, `taker-ul nu e la linie (${taker.x},${taker.y}) vs (${sx},${sy})`);
    assert(engine.ball.z > 1, `mingea nu e în mână (z=${engine.ball.z})`);

    // ---------- 4) Execuția ----------
    const ev0 = engine.events.length;
    for (let i = 0; i < 120 && engine.phase === 'SET_PIECE'; i++) await app.sleep(40);
    assert.notEqual(engine.phase, 'SET_PIECE', 'aruncarea nu s-a executat');
    // kickAnim de aruncare (persistă .62s)
    let sawAnim = false;
    for (let i = 0; i < 16; i++) {
      if (taker.kickAnim?.kind === 'THROW_IN') { sawAnim = true; break; }
      await app.sleep(30);
    }
    assert(sawAnim, 'poza THROW_IN nu a fost pusă pe taker');
    // eveniment în feed
    const news = engine.events.slice(0, Math.max(0, ev0 - engine.events.length + 6));
    const throwEv = engine.events.find((e2) => (e2.text || '').includes('Aruncare de la margine'));
    assert(throwEv, 'evenimentul de aruncare lipsește din feed: ' + JSON.stringify(news.map((e2) => (e2.text || '').slice(0, 40))));
    assert.equal(throwEv.side, side, 'side-ul evenimentului nu e al aruncării');
    // mingea a fost repusă spre un coechipier
    assert(engine.activePass?.receiverId, 'activePass-ul aruncării lipsește');
    assert(engine.ball.vx !== 0 || engine.ball.vy !== 0, 'mingea nu a fost repusă');
    const recv = engine._activePlayers(side).find((p) => p.id === engine.activePass.receiverId);
    assert(recv && recv.pos !== 'GK', 'receiver invalid');
    assert.notEqual(recv.id, taker.id, 'taker-ul nu poate fi și receiver-ul');

    // ---------- 5) Meciul continuă normal ----------
    for (let i = 0; i < 100 && engine.phase !== 'LIVE'; i++) await app.sleep(50);
    assert.equal(engine.phase, 'LIVE', 'meciul nu a revenit în LIVE');
    const m0 = engine.minute;
    for (let i = 0; i < 120 && engine.minute <= m0; i++) await app.sleep(50);
    assert(engine.minute > m0, 'ceasul nu avansează după aruncare');
    assert.deepEqual(app.errors, []);
    console.log('  ✓ aruncare de la margine: OUT_BEAT → SET_PIECE THROW_IN (taker la linie, minge în mână, poza tR, repune spre coechipier, feed + HUD)');
  } finally {
    app.close();
  }
})()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
