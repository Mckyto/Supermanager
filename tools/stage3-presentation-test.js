// Etapa 3 KS2027 — Prezentare grafică: antrenorii de pe margine sunt figuri animate
// (respirație, pași pe linia de margine urmărind mingea, sărituri la gol, mâini pe cap la gol primit).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const html = fs.readFileSync('public/index.html', 'utf8');

// ── 1) Contracte sursă: cablare în scena 3D și în bucla de randare ──
for (const frag of [
  'window._smCoachRigTick=function(eng,t,dt){',          // updater global, definit o singură dată
  'window._smCoachRigs=[Ke,we];',                        // antrenorii înregistrați la construcția scenei
  'window._smCoachRigTick&&window._smCoachRigTick(ht,sa,Wt);', // apelat din bucla de randare, per cadru
  'if(st.ls<0){st.ls=cur;st.la=conc}',                   // scorul de start nu declanșează sărbătoare
  'st.cel=2.2;',                                         // sărbătoare la gol marcat
  'st.hurt=1.6;',                                        // mâini pe cap la gol primit
  'Math.max(-14,Math.min(14,(bx-52.5)*.28))',           // urmărește mingea pe margine, limitat
]) assert(html.includes(frag), 'lipsește contractul: ' + frag);
// antrenorul nu mai e doar static: nu scrie Z (rămâne pe linia de margine)
const tickSrc = html.slice(html.indexOf('window._smCoachRigTick=function'), html.indexOf('function Yl(a={},e=void 0'));
assert(!/root\.position\.z\s*=/.test(tickSrc), 'antrenorul nu trebuie mutat pe Z (linia de margine)');

// ── 2) Comportament: rulăm updater-ul real pe rig-uri de test ──
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(tickSrc, ctx);
const tick = ctx.window._smCoachRigTick;
assert.equal(typeof tick, 'function');

const mkJoint = () => ({ rotation: { x: 0, y: 0, z: 0 } });
const mkRig = (x) => ({
  root: { position: { x, y: 0, z: -35.2 } }, body: { position: { y: 0 } },
  spinePivot: mkJoint(), headPivot: mkJoint(),
  armL: { shoulder: mkJoint(), elbow: mkJoint() }, armR: { shoulder: mkJoint(), elbow: mkJoint() },
  legL: { hip: mkJoint(), knee: mkJoint() }, legR: { hip: mkJoint(), knee: mkJoint() },
});
const rigs = [mkRig(-9.5), mkRig(9.5)];
ctx.window._smCoachRigs = rigs;
const eng = { score: { home: 0, away: 0 }, ball: { x: 52.5, owner: null } };
const DT = 1 / 60;

// a) fără rig-uri / engine lipsă → nu aruncă
assert.doesNotThrow(() => tick(null, 0, DT));

// b) respirație: poza se schimbă în timp, Z nu se mișcă
let t = 0; for (let i = 0; i < 30; i++) { t += DT; tick(eng, t, DT); }
const sp1 = rigs[0].spinePivot.rotation.x;
for (let i = 0; i < 30; i++) { t += DT; tick(eng, t, DT); }
assert.notEqual(rigs[0].spinePivot.rotation.x, sp1, 'antrenorul stă nemișcat (fără respirație)');
assert.equal(rigs[0].root.position.z, -35.2);

// c) urmărește mingea pe margine: mingea la x=80 → țintă ≈ -9.5+7.7 și pas limitat (≤3.2 m/s)
eng.ball = { x: 80, owner: null };
const x0 = rigs[0].root.position.x;
for (let i = 0; i < 600; i++) {
  t += DT; const before = rigs[0].root.position.x; tick(eng, t, DT);
  assert(Math.abs(rigs[0].root.position.x - before) <= 3.2 * DT + 1e-9, 'pas prea mare (teleport)');
}
const want = -9.5 + Math.max(-14, Math.min(14, (80 - 52.5) * 0.28));
assert(Math.abs(rigs[0].root.position.x - want) < 0.05, `antrenorul nu ajunge la țintă: ${rigs[0].root.position.x} vs ${want}`);
assert(rigs[0].root.position.x > x0 + 5, 'antrenorul nu s-a deplasat pe margine');
// limita: mingea în colț nu scoate antrenorul din zona băncii
eng.ball = { x: 105, owner: null };
for (let i = 0; i < 900; i++) { t += DT; tick(eng, t, DT); }
assert(rigs[0].root.position.x <= -9.5 + 14 + 1e-6, 'antrenorul a ieșit din zona băncii');

// d) gol marcat de echipa gazdă → sărbătoare: brațe sus + săritură
eng.ball = { x: 52.5, owner: null };
for (let i = 0; i < 120; i++) { t += DT; tick(eng, t, DT); }
eng.score = { home: 1, away: 0 };
let celebrated = false, hopped = false;
for (let i = 0; i < 60; i++) {
  t += DT; tick(eng, t, DT);
  if (rigs[0].armL.shoulder.rotation.x < -2.5) celebrated = true;
  if (rigs[0].root.position.y > 0.1) hopped = true;
}
assert(celebrated, 'gazdele nu sărbătoresc golul');
assert(hopped, 'antrenorul gazdelor nu sare la gol');
// oaspeții au primit golul → mâini pe cap
let hands = false;
for (let i = 0; i < 30; i++) { t += DT; tick(eng, t, DT); if (rigs[1].armL.elbow.rotation.x < -1.8) hands = true; }
assert(hands, 'antrenorul oaspeților nu are reacția de gol primit');

// e) scorul nu declanșează sărbătoarea la un simplu cadru fără schimbare
for (let i = 0; i < 200; i++) { t += DT; tick(eng, t, DT); }
const stable = rigs[0].armL.shoulder.rotation.x;
t += DT; tick(eng, t, DT);
assert(Math.abs(rigs[0].armL.shoulder.rotation.x - stable) < 0.5, 'reacție fără gol');

console.log('  ✓ etapa 3: antrenorii de pe margine respiră, urmăresc mingea pe linie (fără teleport, în zona băncii), sar la gol și au reacție la gol primit');
