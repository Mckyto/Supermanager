// v10.55.296 — Fluiditatea prezentării 3D (raportul de fluidizare):
//  1) un singur buclaj: bucla meciului conduce randarea 3D (fără două rAF nesincronizate);
//  2) interpolare de prezentare: afișatul stă ÎNTRE stările prev/curr, fața merge pe
//     drumul cel scurt (cap ~600°/snap), teleportele legitime se „lipesc” instant;
//  3) camera citește mingea interpolată, cu zonă moartă + lead + zoom lent în terenul de atac;
//  4) faza de pas derivată din distanța AFIȘATĂ (fără alunecarea picioarelor);
//  5) upgrade de calitate după ~5 s susținut, schimbările grafice doar în faze moarte.
// SIMULAREA NU E ATINSĂ: bugetul de subtick-uri, RNG-ul și pașii motorului rămân identice
// (verificat de simulation-test / shot-styles-test / 3d-performance-test / 3d-lite-test).
const assert = require('node:assert/strict'), fs = require('node:fs');
const html = fs.readFileSync('public/index.html', 'utf8');

// --- fragmente statice: cablarea regulilor de prezentare ---
for (const frag of [
  'window._smRender3D=ln',                    // 3D se înregistrează pentru bucla unică
  'window._smRender3D===ln&&(window._smRender3D=null)', // demontarea deregistrează
  'window._smRender3D(ee,1)',                 // bucla meciului conduce randarea 3D
  'const ve=1/60',                            // pas logic FIX de 1/60 s
  '_acc=Math.min(_acc+_rd,.05)',              // acumulare de timp + plafon anti-spirală
  'pe._smPresAlpha=',                         // alfa = timpul rămas / pas
  'pe.step(ve,A)',                            // motorul rămâne apelat exact ca înainte
  'function _smPresLerpAngle',                // unghi pe drumul cel scurt
  'function _smPresBall',                     // minge interpolată (snap peste 4 m)
  'function _smPresPlayer',                   // jucător interpolat (snap peste 2 m)
  '_smPresBegin(){',                          // captură prev/curr în jurul apelului extern
  '_smPresEnd(){',
  'this._smPresBegin()',
  'finally{this._smPresD--',                  // subtick-urile rămân în interior, fără captură
  'ua.strideDisp',                            // pasul din distanța AFIȘATĂ
  'ua.strideDisp*1.36',
  '10.472*Math.max(1,ht._smSpeed||1)*Wt',     // limita de întoarcere (~600°/s)
  '_fastT>=5',                                // upgrade doar după ~5 s susținut
  '_smQUp=1',                                 // schimbările grafice se amână
  'ht.phase==="KICKOFF"',                     // ...și se aplică doar în faze moarte
  'const $i=_smCamBX',                        // camera citește mingea interpolată
  '(yn*un>17.5?.94:1)',                       // zoom lent în terenul de atac
  '_smCamBX+=_cdx*.03',                       // zonă moartă: pasele scurte nu clatin camera
  'Math.hypot(dx,dy)>2',                      // prag teleport jucător
  'Math.hypot(dx,dy)>4'                       // prag teleport minge
]) assert(html.includes(frag), 'lipsește fragment: ' + frag);
assert(!html.includes('_fastW'), 'ferestrele de 1.2 s (_fastW) au fost înlocuite cu timp susținut');

// --- helperi funcționali, extrași exact ca în joc ---
const hs = html.indexOf('function _smPresLerpAngle'), he = html.indexOf('function lA(', hs);
assert(hs >= 0 && he > hs);
const api = new Function(html.slice(hs, he) + ';return {_smPresLerpAngle,_smPresBall,_smPresPlayer}')();

// fața: de la 3.0 la -3.0 trebuie să treacă prin ±π (drumul scurt), NU prin 0
const mid = api._smPresLerpAngle(3.0, -3.0, 0.5);
assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 1e-9, 'fața ia drumul cel scurt');
assert.ok(Math.abs(api._smPresLerpAngle(0, Math.PI / 2, 0.5) - Math.PI / 4) < 1e-12);
assert.ok(Math.abs(api._smPresLerpAngle(-0.2, 0.2, 1) - 0.2) < 1e-12, 'delta mic: fără wrap inutil');

// poziția AFIȘATĂ a jucătorului stă ÎNTRE cele două stări
const P = { ok: !0, hMap: new Map([['h1', 0]]), a: [10, 20], ca: [10.6, 20.8], f: [0.5], cf: [1.1] };
const at = t => api._smPresPlayer(P, t, 'h1', 999, 999);
assert.deepEqual(at(0).slice(0, 2), [10, 20], 'alpha=0 → starea prev');
assert.deepEqual(at(1).slice(0, 2), [10.6, 20.8], 'alpha=1 → starea curr');
const half = at(0.5);
assert.deepEqual(half.slice(0, 2), [10.3, 20.4], 'alpha=.5 → exact mijlocul');
assert.ok(half[0] > 10 && half[0] < 10.6 && half[1] > 20 && half[1] < 20.8,
  'afișatul stă între cele două stări');
assert.ok(Math.abs(half[2] - 0.8) < 1e-12, 'fața interpolată liniar pe drumul scurt');

// teleport >2 m → snap instant (kickoff, lovitură de start, înlocuire)
const Pt = { ok: !0, hMap: new Map([['h1', 0]]), a: [0, 0], ca: [60, 0], f: [0], cf: [0] };
const snapP = api._smPresPlayer(Pt, 0.5, 'h1', 0, 0);
assert.deepEqual(snapP.slice(0, 2), [60, 0], 'teleport >2 m → starea nouă, fără alunecare');
assert.equal(snapP[3], 1, 'steagul de snap e ridicat');
assert.equal(api._smPresPlayer(P, 0.5, 'id-inexistent', 7, 7)[3], 1,
  'jucător înlocuit (id dispărut) → snap, niciodată interpolare stâncă');

// minge: interpolare sub 4 m, snap peste
const B = c => ({ ok: !0, b: [0, 0, 1], c });
assert.deepEqual(api._smPresBall(B([3, 0, 1]), 0.5, 9, 9, 9).slice(0, 3), [1.5, 0, 1],
  'mingea afișată stă între prev și curr');
const snapB = api._smPresBall(B([9, 0, 1]), 0.5, 9, 9, 9);
assert.deepEqual(snapB.slice(0, 3), [9, 0, 1], 'teleport >4 m → snap');
assert.equal(snapB[3], 1);

// --- captura prev/curr din step (metodele motorului, ca în joc) ---
const ms = html.indexOf('_smPresBegin(){'), mg = html.indexOf('_getRenderState(){');
assert(ms > 0 && mg > ms);
const methods = new Function('return ({' +
  html.slice(ms, mg).replace('}_smPresEnd(){', '},_smPresEnd(){') + '})')();
const eng = {
  homePlayers: [{ id: 'h1', x: 10, y: 20, facing: 0.5 }, { id: 'h2', x: 30, y: 5, facing: 0 }],
  awayPlayers: [{ id: 'a1', x: 70, y: 40, facing: 2 }],
  ball: { x: 52, y: 33, z: 0.2 }
};
Object.assign(eng, methods);
eng._smPresBegin();
assert.equal(eng._smPres.ok, !1, 'după begin, starea nu e încă validă');
eng.homePlayers[0].x = 10.6; eng.homePlayers[0].y = 20.8; eng.ball.x = 55;
eng._smPresEnd();
const C = eng._smPres;
assert.equal(C.ok, !0, 'captura completă → interpolare permisă');
assert.deepEqual(C.a.slice(0, 2), [10, 20], 'prev = poziția de dinaintea pasului');
assert.deepEqual(C.ca.slice(0, 2), [10.6, 20.8], 'curr = poziția de după pas');
assert.deepEqual(C.b.slice(0, 2), [52, 33], 'prev minge');
assert.deepEqual(C.c.slice(0, 2), [55, 33], 'curr minge');
assert.equal(C.hMap.size, 3, 'toți cei 3 jucători indexați pe id');
assert.deepEqual(api._smPresPlayer(C, 0.5, 'h1', 0, 0).slice(0, 2), [10.3, 20.4],
  'interpolarea din captura reală dă mijlocul');
// identitate schimbată între begin/end (înlocuire în timpul pasului) → fără interpolare
eng._smPresBegin();
eng.homePlayers[0].id = 'hX';
eng._smPresEnd();
assert.equal(eng._smPres.ok, !1, 'array modificat în timpul pasului → snap, nu interpolare');

console.log('  ✓ interpolare 3D: afișatul între prev/curr, fața pe drumul cel scurt, teleportele se lipesc, un singur buclaj, upgrade la ~5s');
