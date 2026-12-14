const assert=require('node:assert/strict'),fs=require('node:fs'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
// v10.55.295 — animația de intrare a cardului TV: keyframes-ul sm-broadcast-card-in,
// regula pe [data-sm-broadcast-card] și oprirea ei la prefers-reduced-motion,
// apoi randarea efectivă a unui card SUB la minutul 67 (ca în broadcast-card-a11y-test).
const html=fs.readFileSync('public/index.html','utf8');
for(const frag of[
 '@keyframes sm-broadcast-card-in',
 '[data-sm-broadcast-card]{animation:sm-broadcast-card-in',
 '@media (prefers-reduced-motion: reduce){[data-sm-broadcast-card]{animation:none}',
])assert(html.includes(frag),'lipsește: '+frag);
(async()=>{const app=await launch();try{
 assert(app.click(/Semnează Contractul/));await resolveSupercup(app);assert(app.click(/Intră în Meci/));assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,10000));
 const engine=app.window.__smEngine;assert(engine);engine.phase='LIVE';engine.minute=67;await app.sleep(250);
 const originalSnapshot=engine.getSnapshot;
 engine.getSnapshot=function(){return {...originalSnapshot.call(this),phase:'LIVE',minute:67,banner:'card tv test',
  tvBroadcastCard:{kind:'SUB',side:engine.userSide,clubName:engine.homeClub.name,clubShort:engine.homeClub.shortName,inName:'INTRAT TEST',inNum:17,inPos:'CM',outName:'IEȘIT TEST',outNum:8,min:67,timer:30}}};
 await app.sleep(700);
 const card=app.document.querySelector('[data-sm-broadcast-card="SUB"]');assert(card,'cardul TV de schimbare se randează marcat pe tip');
 assert.deepEqual(app.errors,[]);
 console.log('  ✓ animația cardului TV: keyframes, regula, oprirea la mișcare redusă și randarea SUB');
 }finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
