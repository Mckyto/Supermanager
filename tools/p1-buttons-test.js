// PRIORITATEA 1 — reparații butoane moarte/gresite (v10.55.295):
// 1) automatizare staff: buton blocat -> explicație vizibilă; 2) promovare U19 -> toast;
// 3) momentul din calendar personal -> card în Agendă cu dată; 4) Tur/Sezon: mesaj explicit când simularea se oprește la o decizie;
// 5) birou: opțiunile rămân după schimbarea planului/rolului; 6) „Joacă Live 3D" deschide direct vederea 3D.
// (7 — perechea recomandată la pauză rămâne cea afișată — e verificată în halftime-test.js.)
const assert=require('node:assert/strict'),fs=require('node:fs'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
const KEY='sm2627_career_slot_1',read=app=>JSON.parse(app.window.localStorage.getItem(KEY));
const toastText=app=>[...app.document.querySelectorAll('.sm-toast-in,[role="status"]')].map(e=>e.textContent).join(' | ');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 let app;
 try{
  // ---- 1) automatizare staff: explicație când butonul e blocat ----
  app=await launch();assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(400);
  assert(app.click(/Lot, Tabla XI/));await app.sleep(200);
  assert(app.click(/Staff & Bază/));await app.sleep(300);
  let panel=app.document.querySelector('[data-sm-staff-delegate]');assert(panel);
  let btn=[...panel.querySelectorAll('button')].find(b=>b.textContent==='Activează automatizarea');
  assert(btn&&!btn.disabled,'butonul automatizare e activ când titularii sunt apti');
  assert(!panel.querySelector('[data-sm-staff-auto-blocked]'),'fără mesaj de blocare când e apt');
  let state=read(app);
  const starterId=state.lineupIds.starters[0];
  state.clubs.find(c=>c.id===state.userClubId).players.find(p=>p.id===starterId).injuredWeeks=1;
  app.close();app=await launch({seed:{[KEY]:JSON.stringify(state)}});await app.sleep(500);
  assert(app.click(/Lot, Tabla XI/));await app.sleep(200);
  assert(app.click(/Staff & Bază/));await app.sleep(300);
  panel=app.document.querySelector('[data-sm-staff-delegate]');
  btn=[...panel.querySelectorAll('button')].find(b=>b.textContent==='Activează automatizarea');
  assert(btn&&btn.disabled,'butonul e dezactivat când un titular e accidentat');
  const blocked=panel.querySelector('[data-sm-staff-auto-blocked]');
  assert(blocked&&/prim 11 complet și apt/.test(blocked.textContent),'explicația blocajului: '+(blocked?blocked.textContent:'lipsă'));
  assert.deepEqual(app.errors,[]);
  app.close();

  // ---- 2) promovare U19: toast + jucător vizibil în lot ----
  app=await launch();assert(app.click(/Semnează Contractul/));await app.sleep(500);
  assert(app.click(/Academie & Club/));await app.sleep(400);
  const before=read(app),prospect=before.academyProspects[0];assert(prospect,'există un prospect U19');
  app.window.confirm=()=>true;
  const promo=app.document.querySelector('[data-sm-academy-promotion] button');
  assert(promo&&!promo.disabled,'butonul de promovare U19 e activ');
  promo.click();
  let toasted=false;
  for(let i=0;i<50&&!toasted;i++){toasted=/promovat în prima echipă/.test(toastText(app));if(!toasted)await app.sleep(100);}
  assert(toasted,'toast după promovarea U19: '+toastText(app));
  const after=read(app);
  assert(!after.academyProspects.some(p=>p.id===prospect.id),'juniorul a părăsit academia');
  assert(after.clubs.find(c=>c.id===after.userClubId).players.some(p=>p.id===prospect.id),'juniorul e în lot');
  assert.deepEqual(app.errors,[]);
  app.close();

  // ---- 3) momentul din calendar personal apare în Agendă cu dată ----
  app=await launch();assert(app.click(/Semnează Contractul/));await app.sleep(500);
  state=read(app);
  state.relationships=state.relationships||{};
  state.relationships.andreea={...(state.relationships.andreea||{}),initiated:true};
  const planRound=state.currentRound+1;
  const planFx=state.calendar.find(r=>r.roundNumber===planRound).fixtures.find(f=>f.homeId===state.userClubId||f.awayId===state.userClubId);
  assert(planFx,'etapa ' + planRound + ' are meci de campionat');
  state.personalCalendarPlan={partnerId:'andreea',clubId:state.userClubId,season:state.season,round:planRound,venue:planFx.homeId===state.userClubId?'home':'away',travelAware:true,strictVenue:true,strictTrips:true,status:'planned'};
  app.close();app=await launch({seed:{[KEY]:JSON.stringify(state)}});await app.sleep(500);
  await app.openSection(/Viață/);await app.sleep(600);
  assert(app.click(/Agendă Personală/));await app.sleep(500);
  const card=app.document.querySelector('[data-sm-agenda-calendar-plan]');
  assert(card,'cardul momentului programat există în Agendă');
  assert.match(card.textContent,/Moment programat/);
  assert.ok(card.textContent.includes('etapa '+planRound),'etapa afișată: '+card.textContent);
  assert.ok(/acasă|deplasare/.test(card.textContent),'locul meciului afișat');
  assert.ok(/Programat|Disponibil acum/.test(card.textContent),'starea afișată');
  assert.deepEqual(app.errors,[]);
  app.close();

  // ---- 4) Tur: simularea se oprește la o decizie de poveste cu mesaj explicit ----
  app=await launch();assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(400);
  app.window.confirm=()=>true;
  const quick=[...app.document.querySelectorAll('button')].find(b=>/Simulare Rapidă Etapă/.test(b.textContent));
  assert(quick,'butonul de simulare rapidă');
  quick.click();
  let decided=null;
  for(let i=0;i<250&&!decided;i++){const c=read(app);if(c.pendingStoryEvent&&Array.isArray(c.pendingStoryEvent.choices)&&c.pendingStoryEvent.choices.length)decided=c;else await app.sleep(100);}
  assert(decided,'a apărut o decizie de poveste în salvare');
  const tur=[...app.document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Tur');
  assert(tur,'butonul Tur prezent');
  assert(!tur.disabled,'butonul Tur nu e blocat');
  tur.click();
  let notice=null;
  for(let i=0;i<50&&!notice;i++){const n=app.document.querySelector('[data-sm-bulk-notice]');if(n&&/o decizie de poveste/.test(n.textContent))notice=n;else await app.sleep(100);}
  assert(notice,'mesajul de oprire la decizie: '+(notice?notice.textContent:'lipsă'));
  assert.deepEqual(app.errors,[]);
  app.close();

  // ---- 5) birou: opțiunile rămân vizibile după schimbarea planului ----
  app=await launch();assert(app.click(/Semnează Contractul/));await app.sleep(500);
  assert(app.click(/Lot, Tabla XI/));await app.sleep(200);
  assert(app.click(/Lot Complet/));await app.sleep(300);
  const roster=app.document.querySelector('[data-sm-roster]');assert(roster);
  const officeCards=[...roster.children].filter(c=>c.textContent.includes('💬 Birou'));
  const card2=officeCards.find(c=>!/GKROU/.test(c.textContent))||officeCards[0];
  assert(card2,'card cu buton Birou');
  [...card2.querySelectorAll('button')].find(b=>b.textContent.trim()==='💬 Birou').click();
  await app.sleep(250);
  const hasOffice=()=>!![...app.document.querySelectorAll('button')].find(b=>b.textContent.includes('👏 Laudă'));
  assert(hasOffice(),'opțiunile de birou vizibile la deschidere');
  const planSel=[...app.document.querySelectorAll('select')].find(s=>(s.previousElementSibling&&s.previousElementSibling.textContent||'').includes('Plan individual'));
  assert(planSel,'selectul planului individual');
  Object.getOwnPropertyDescriptor(app.window.HTMLSelectElement.prototype,'value').set.call(planSel,'technical');
  planSel.dispatchEvent(new app.window.Event('change',{bubbles:true}));
  await app.sleep(300);
  assert.match(app.document.body.textContent,/Plan de antrenament actualizat/,'confirmarea schimbării planului');
  assert(hasOffice(),'opțiunile de birou rămân după schimbarea planului');
  // și după schimbarea rolului tactic
  const roleSel=[...app.document.querySelectorAll('select')].find(s=>(s.previousElementSibling&&s.previousElementSibling.textContent||'').includes('Rol Tactic Individual'));
  assert(roleSel,'selectul rolului tactic');
  const roleOpt=[...roleSel.options].find(o=>o.value&&o.value!=='');
  if(roleOpt){Object.getOwnPropertyDescriptor(app.window.HTMLSelectElement.prototype,'value').set.call(roleSel,roleOpt.value);roleSel.dispatchEvent(new app.window.Event('change',{bubbles:true}));await app.sleep(300);
    assert.match(app.document.body.textContent,/Rol tactic actualizat/,'confirmarea schimbării rolului');
    assert(hasOffice(),'opțiunile de birou rămân după schimbarea rolului');}
  assert.deepEqual(app.errors,[]);
  app.close();

  // ---- 6) „Joacă Live 3D" deschide direct vederea 3D (meci european) ----
  const html=fs.readFileSync('public/index.html','utf8');
  const hi=html.indexOf('function _smLeagueDatePlan('),hj=html.indexOf('function _SmLeagueCalendar(',hi);
  assert(hi>=0&&hj>hi);
  const {date}=new Function(html.slice(hi,hj)+';return {date:_smDateEuropeanGroup}')();
  app=await launch();assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(400);
  state=read(app);
  const user=state.userClubId,others=state.clubs.filter(c=>c.id!==user).slice(0,7),ids=[user,...others.map(c=>c.id)];
  state.currentRound=3;state.manager.clubSharesPct=100;state.europeanQualificationTier='UEL';state.calendarEuropeanGroup=true;
  const euFixtures=Array.from({length:4},(_,i)=>({id:`eu3d-${i}`,homeId:ids[i*2],awayId:ids[i*2+1],played:false}));
  state.europeanCup=date({tier:'UEL',phase:'league',title:'Europa League',participantIds:ids,matchdays:[{md:1,unlockRound:3,label:'Etapa 1',fixtures:euFixtures}],winPrize:500000,drawPrize:150000,history:[]},state.season);
  app.close();app=await launch({seed:{[KEY]:JSON.stringify(state)}});await app.sleep(600);
  assert(app.click(/Cupe, Europa/));await app.sleep(300);
  const play3d=[...app.document.querySelectorAll('button')].find(b=>b.textContent.includes('Joacă Live 3D'));
  assert(play3d,'butonul Joacă Live 3D');
  assert(!play3d.disabled,'butonul e disponibil');
  play3d.click();
  assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,12000),'ecranul de meci s-a deschis');
  const view3d=[...app.document.querySelectorAll('button')].find(b=>b.textContent.includes('🎥 3D'));
  assert(view3d,'butonul de vedere 3D');
  assert.equal(view3d.getAttribute('aria-pressed'),'true','meciul pornește direct în 3D');
  const view2d=[...app.document.querySelectorAll('button')].find(b=>b.textContent.includes('📐 2D Tactic'));
  assert(view2d,'butonul 2D prezent');
  assert.equal(view2d.getAttribute('aria-pressed'),'false');
  assert.deepEqual(app.errors,[]);
  app.close();
  console.log('  ✓ P1: staff cu explicație, U19 cu toast, agenda cu dată, simulare cu mesaj la decizie, birou stabil, Joacă Live 3D în 3D');
 }finally{app&&app.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
