const assert=require('node:assert/strict'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
(async()=>{const app=await launch();try{
 assert(app.click(/Semnează Contractul/));await resolveSupercup(app);assert(app.click(/Intră în Meci/));assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,10000));
 const engine=app.window.__smEngine;assert(engine);engine.phase='LIVE';engine.minute=67;await app.sleep(250);
 // Card TV de schimbare: containerul de broadcast e anunțat accesibil (aria-live) și marcat pe tip.
 const originalSnapshot=engine.getSnapshot;
 engine.getSnapshot=function(){return {...originalSnapshot.call(this),phase:'LIVE',minute:67,banner:'card tv test',
  tvBroadcastCard:{kind:'SUB',side:engine.userSide,clubName:engine.homeClub.name,clubShort:engine.homeClub.shortName,inName:'INTRAT TEST',inNum:17,inPos:'CM',outName:'IEȘIT TEST',outNum:8,min:67,timer:30}}};
 await app.sleep(700);
 const card=app.document.querySelector('[data-sm-broadcast-card="SUB"]');assert(card,'cardul TV de schimbare se randează marcat pe tip');
 assert.equal(card.getAttribute('role'),'status','cardul TV are role=status');
 assert.equal(card.getAttribute('aria-live'),'polite','cardul TV e anunțat politicos cititoarelor de ecran');
 assert.equal(card.getAttribute('aria-label'),'Card TV: schimbare','cardul TV are etichetă în română');
 assert(card.textContent.includes('INTRAT TEST')&&card.textContent.includes('IEȘIT TEST'),'cardul arată jucătorii schimbați');
 assert.deepEqual(app.errors,[]);console.log('  ✓ cardul TV de broadcast e accesibil (aria-live, etichetă RO, marcat pe tip)');
 }finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
