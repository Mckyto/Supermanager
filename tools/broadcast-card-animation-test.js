const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
(async()=>{
 // Regula CSS: cardul TV intră ca lower-third (slide+fade), dar fără animație la reduced-motion.
 const html=fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8');
 assert(html.includes('@keyframes sm-broadcast-card-in'),'există keyframes pentru intrarea cardului TV');
 assert(html.includes('[data-sm-broadcast-card]{animation:sm-broadcast-card-in'),'cardul TV folosește animația de intrare');
 assert(/@media \(prefers-reduced-motion: reduce\)\{\[data-sm-broadcast-card\]\{animation:none\}\}/.test(html),'animația e oprită la prefers-reduced-motion');
 const app=await launch();try{
 assert(app.click(/Semnează Contractul/));await resolveSupercup(app);assert(app.click(/Intră în Meci/));assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,10000));
 const engine=app.window.__smEngine;assert(engine);engine.phase='LIVE';engine.minute=67;await app.sleep(250);
 const originalSnapshot=engine.getSnapshot;
 engine.getSnapshot=function(){return {...originalSnapshot.call(this),phase:'LIVE',minute:67,banner:'card tv test',
  tvBroadcastCard:{kind:'SUB',side:engine.userSide,clubName:engine.homeClub.name,clubShort:engine.homeClub.shortName,inName:'INTRAT TEST',inNum:17,inPos:'CM',outName:'IEȘIT TEST',outNum:8,min:67,timer:30}}};
 await app.sleep(700);
 const card=app.document.querySelector('[data-sm-broadcast-card="SUB"]');assert(card,'cardul TV se randează și primește animația de intrare');
 assert.deepEqual(app.errors,[]);console.log('  ✓ cardul TV intră ca lower-third (slide+fade, oprit la reduced-motion)');
 }finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
