const assert=require('node:assert/strict'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
(async()=>{const app=await launch();try{
 assert(app.click(/Semnează Contractul/));await resolveSupercup(app);assert(app.click(/Intră în Meci/));assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,10000));
 const engine=app.window.__smEngine;assert(engine);engine.phase='LIVE';engine.minute=67;await app.sleep(250);
 assert.equal(app.document.querySelector('[data-sm-goal-card]'),null,'fără gol, fără card TV');
 // Gol real prin motor: cardul PA_GOAL trebuie să ajungă pe ecran (înainte era exclus din randare).
 engine._registerGoal(engine.userSide,34,.9);await app.sleep(700);
 const card=app.document.querySelector('[data-sm-goal-card]');assert(card,'cardul TV de gol se randează după gol');
 assert.equal(engine.tvBroadcastCard.kind,'PA_GOAL');
 const scorer=engine.tvBroadcastCard.scorerName;assert(card.textContent.includes(scorer),'cardul arată marcatorul');
 assert(card.textContent.includes(engine.tvBroadcastCard.scoreStr),'cardul arată scorul');
 assert(card.textContent.includes(engine.tvBroadcastCard.min+"'"),'cardul arată minutul golului');
 assert(card.textContent.includes(engine.homeClub.shortName)&&card.textContent.includes(engine.awayClub.shortName),'cardul arată ambele echipe');
 assert(engine.tvBroadcastCard.goalLabel,'motorul trimite tipul golului în card');
 assert(engine.tvBroadcastCard.kmh>0,'motorul trimite viteza șutului în card');
 // Cardul expiră singur când timerul ajunge la zero.
 engine.tvBroadcastCard.timer=.01;engine.banner='expirare card test';await app.sleep(700);
 assert.equal(engine.tvBroadcastCard,null,'cardul expiră din motor');
 assert.equal(app.document.querySelector('[data-sm-goal-card]'),null,'cardul dispare de pe ecran');
 assert.deepEqual(app.errors,[]);console.log('  ✓ cardul TV de gol (lower-third) apare la gol cu marcator, scor, minut și echipe, apoi expiră');
 }finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
