const resolveSupercup=require('./resolve-supercup-fixture');
const assert=require('node:assert/strict'),{launch}=require('./dom-harness');
const KEY='sm2627_career_slot_1',read=app=>JSON.parse(app.window.localStorage.getItem(KEY));
(async()=>{let app=await launch();try{
 assert(app.click(/Semnează Contractul/));
 await resolveSupercup(app);
 await app.sleep(800);
 assert(app.click(/Intră în Meci/));
 assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,10000));
 const engine=app.window.__smEngine;assert(engine);
 const side=engine.userSide,players=side==='home'?engine.homePlayers:engine.awayPlayers;
 const scorer=players.find(p=>['ST','CF'].includes(p.pos))||players[0];
 assert(scorer,'marcator în primul 11');
 scorer.goalsMatch=1;
 engine.score.home=1;engine.score.away=1;engine.minute=90;engine.phase='FULLTIME';
 assert(await app.waitFor(/Fluier Final/,8000));
 // Fără să apăsăm „Continuă în Carieră": hubul din spate trebuie să fie deja actualizat.
 let saved=null;const until=Date.now()+8000;
 while(Date.now()<until){saved=read(app);if(saved&&saved.currentRound===2)break;await app.sleep(100)}
 assert(saved,'salvare după fluierul final');
 assert.equal(saved.currentRound,2,'runda a avansat la fluierul final, nu abia la Continuă');
 const round1=saved.calendar.find(r=>r.roundNumber===1);
 const fixture=round1.fixtures.find(f=>f.homeId===saved.userClubId||f.awayId===saved.userClubId);
 assert(fixture&&fixture.played,'meciul din etapa 1 este marcat jucat la fluierul final');
 assert.equal(fixture.homeGoals,1);assert.equal(fixture.awayGoals,1);
 const club=saved.clubs.find(c=>c.id===saved.userClubId);
 const careerScorer=club.players.find(p=>p.id===scorer.id);
 assert(careerScorer,'marcatorul există în lotul din salvare');
 assert.equal(careerScorer.goals,1,'golul marcatorului este înregistrat la fluierul final');
 assert.equal(saved.newsFeed.filter(n=>n.id==='res-1').length,1,'o singură știre de rezultat după etapa 1');
 // „Continuă în Carieră" închide doar ecranul de final: rezultatul nu se aplică a doua oară.
 assert(app.click(/Continuă în Carieră/));
 await app.sleep(700);
 const after=read(app);
 assert.equal(after.currentRound,2,'runda nu avansează din nou la Continuă');
 assert.equal(after.clubs.find(c=>c.id===after.userClubId).players.find(p=>p.id===scorer.id).goals,1,'golul nu se dublează la Continuă');
 assert.equal(after.newsFeed.filter(n=>n.id==='res-1').length,1,'știrea de rezultat nu se dublează la Continuă');
 await app.openSection(/Centru Comandă/);
 const spotlight=app.document.querySelector('[data-sm-squad-spotlight]');
 assert(spotlight,'panoul Performeri Club este afișat în hub');
 assert.match(spotlight.textContent,new RegExp(scorer.name),'hubul îl arată pe marcator ca golgheter');
 assert.match(spotlight.textContent,/1 goluri/,'hubul arată 1 gol pentru marcator');
 assert.deepEqual(app.errors,[]);
 console.log('  ✓ hubul se actualizează la fluierul final, fără Continuă în Carieră, iar rezultatul nu se aplică de două ori');
}finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
