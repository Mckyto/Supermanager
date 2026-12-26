const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('public/index.html','utf8');
const extract=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i);assert(i>=0&&j>i,`extract ${a}`);return html.slice(i,j)};

// ── 15) calendar: alternanțăacasă/deplasare pentru user (lh cu userId) ──
{
  const lh=new Function(extract('function lh(a,e="RO",userId=null){','function Ov(')+';return lh')();
  const clubs=Array.from({length:16},(_,i)=>({id:'c'+i}));
  const cal=lh(clubs,'RO','c5');
  assert.equal(cal.length,30,'tur+retur');
  for(const r of cal){assert.equal(r.fixtures.length,8,`etapa ${r.roundNumber}`);const seen=new Set();
    for(const f of r.fixtures){assert(!seen.has(f.homeId)&&!seen.has(f.awayId),`dublura etapa ${r.roundNumber}`);seen.add(f.homeId);seen.add(f.awayId)}}
  const venues=cal.slice(0,15).map(r=>{const f=r.fixtures.find(x=>x.homeId==='c5'||x.awayId==='c5');
    assert(f,`fara meci user etapa ${r.roundNumber}`);return f.homeId==='c5'?'H':'A'});
  for(let i=1;i<venues.length;i++)assert.notEqual(venues[i],venues[i-1],`alternanta rupta etapa ${i+1}: ${venues.join('')}`);
  assert.equal(venues[0],'H','userul e gazdă în etapa 1 (fixat primul)');
  for(let i=0;i<15;i++){const t=cal[i].fixtures.find(f=>f.homeId==='c5'||f.awayId==='c5');
    const rt=cal[i+15].fixtures.find(f=>f.homeId==='c5'||f.awayId==='c5');
    assert.notEqual(t.homeId==='c5',rt.homeId==='c5','returul inversează')}
  // fără userId → nu crăpa și produce calendar valid (comportament vechi pt U21)
  const cal2=lh(clubs,'RO');assert.equal(cal2.length,30);
}

// ── 9) impuls tactic: plafoane pe sursă + total cu randament în scădere ──
{
  const calc=new Function('_smBoosts',extract('function _smManagerBonusCalc(','function _smDecisivePrepBonus(')+';return _smManagerBonusCalc')(()=>({capped:{matchBonus:0}}));
  const maxed={manager:{tactical:100,stress:10,nextMatchBonus:99},lockerCohesion:100,fanSupport:100,boardConfidence:100,
    winStreak:10,staffLevels:{assistant:9},tactics:{intelLeak:1,italianTactics:1,mentalFortress:1},
    trainingRegime:'tactical_prep',matchStake:'double_bonus'};
  const b=calc(maxed,{homeId:'x',awayId:'y'},'x');
  for(const p of b.parts)assert(Math.abs(p.value)<=p.cap+1e-9,`sursa „${p.label}" = ${p.value} peste cap ${p.cap}`);
  assert(b.total<=8+1e-9,`total ${b.total} peste plafon 8`);
  assert(b.total<11,`total ${b.total} — impulsul vechi (+11.15/+11.53) trebuie redus`);
  assert(Math.abs(b.total-b.raw)<1e-9||b.raw>6,'sub6 total=raw');
  if(b.raw>6)assert(b.total<b.raw,'randament în scădere peste 6');
  const norm=calc({manager:{tactical:58},lockerCohesion:60,fanSupport:60,boardConfidence:60},{homeId:'a',awayId:'b'},'a');
  assert(Math.abs(norm.total)<0.6,`total de bază ${norm.total} nu trebuie modificat`);
  const away=calc({manager:{tactical:70},lockerCohesion:70,fanSupport:90,boardConfidence:70},{homeId:'opp',awayId:'me'},'me');
  const home=calc({manager:{tactical:70},lockerCohesion:70,fanSupport:90,boardConfidence:70},{homeId:'me',awayId:'opp'},'me');
  assert(home.total>away.total,'acasa primește bonus de suporteri mai mare');
}

// ── 11) oferte de job: mari doar după rezultate demonstrate ──
{
  const pv=new Function('Xo','Yo',extract('function pv(a,e,t){','const Bf=[{id:"tirol_austria"')+';return pv')(
    [{id:'psg',name:'Paris Saint-Germain',reputation:95,budget:15e7,league:'EU',colors:['#fff']}],
    [{id:'fcsb',name:'FCSB',reputation:72,budget:9e6,league:'RO',colors:['#fff']}]);
  const user={id:'user',reputation:70};
  const mk=(over)=>({manager:{reputation:70},winStreak:0,trophyCabinet:[],careerStats:{matches:0},currentRound:1,
    clubs:[{id:'psg',name:'PSG',reputation:95,budget:15e7,league:'EU',colors:[]},{id:'fcsb',name:'FCSB',reputation:72,budget:9e6,league:'RO',colors:[]}],...over});
  assert.equal(pv(mk({}),user,2).length,0,'oferte înainte de orice meci — interzis');
  let offers=pv(mk({careerStats:{matches:5}}),user,2);
  assert(offers.length>0,'RO după câteva meciuri trebuie permis');
  assert(offers.every(o=>o.leagueCode==='RO'),`club mare oferit la5 meciuri: ${JSON.stringify(offers.map(o=>o.clubName))}`);
  offers=pv(mk({careerStats:{matches:10}}),user,2);
  assert(offers.some(o=>o.leagueCode==='EU'),'EU trebuie permis după ≥8 meciuri');
  offers=pv(mk({careerStats:{matches:3},trophyCabinet:[{season:'x'}]}),user,2);
  assert(offers.some(o=>o.leagueCode==='EU'),'trofeu deblochează ofertele mari');
}

// ── 14) statistici plauzibile pe90' (pase + xG coerent cu scorul) ──
{
  const cal=new Function(extract('function _smCalibrateMatchStats(','function _smQuickMatch(')+';return _smCalibrateMatchStats')();
  // v10.55.305: pasele se estimează din timpul de posesie (nu dintr-un prag fix); 90' ≈ 2100 tick-uri
  const out=cal({homePossTicks:2100,awayPossTicks:1900,homePasses:7,homePassesCompleted:5,awayPasses:21,awayPassesCompleted:14,
    homeShots:2,awayShots:1,homeXG:.21,awayXG:.05},{home:2,away:0});
  assert(out.homePasses>=230&&out.homePasses<=700,`pase home ${out.homePasses} în afara plauzibilului`);
  assert(out.awayPasses>=230&&out.awayPasses<=700,`pase away ${out.awayPasses}`);
  assert(out.homePassesCompleted<=out.homePasses,'completed>attempts');
  assert(out.awayPassesCompleted<=out.awayPasses);
  assert(out.homePassesCompleted>5,'pase completate crescute proporțional');
  assert(out.homeXG>=1.1,`xG ${out.homeXG} sub minimul pentru2 goluri`);
  assert(out.homeXG<=2*0.42+0.31,`xG ${out.homeXG} peste plauzibil la2 suturi`);
  assert(out.awayXG<=0.76,`xG away ${out.awayXG}`);
  // posesie echilibrată
  const bal=cal({homePossTicks:250,awayPossTicks:250,homePasses:10,homePassesCompleted:8,awayPasses:12,awayPassesCompleted:9,homeShots:0,awayShots:0,homeXG:0,awayXG:0},{home:0,away:0});
  assert(Math.abs(bal.homePasses-bal.awayPasses)<=12,'pase dezechilibrate la50% posesie');
}

// ── 12) free agent de top: salariu mai mare + reputație minimă ──
{
  const terms=new Function('TA','vu',extract('function _smSigningTerms(player,club){','function U1({player:a={}')+';return _smSigningTerms')(
    (p)=>p.freeAgent===true,(v,lo,hi)=>Math.max(lo,Math.min(hi,v)));
  const club={players:Array.from({length:11},(_,i)=>({ovr:70}))};
  const elite=terms({ovr:79,wage:60000,freeAgent:true},club);
  const mid=terms({ovr:65,wage:30000,freeAgent:true},club);
  const normal=terms({ovr:79,wage:60000,freeAgent:false},club);
  assert.equal(elite.requireReputation,62,'free agent OVR79 cere reputație62');
  assert.equal(mid.requireReputation,0);
  assert.equal(normal.requireReputation,0,'sub free agent nu cere reputație');
  assert(elite.factor>normal.factor,`factor elite ${elite.factor} > normal ${normal.factor}`);
  assert(elite.bonus>normal.bonus,'primă de instalare mai mare la elite');
}

// ── contracte-sursă pentru firele legate de UI/stare ──
{
  const must=[
    ['function lh(a,e="RO",userId=null){','lh primește userId'],
    ['weeklyActivityLog:{round:k.currentRound,ids:[...new Set([..._prevIds,w.id])]}','înregistrare activitate'],
    ['a mai fost făcută în etapa curentă — o dată pe săptămână','gardă o dată/săptămână'],
    ['Făcut în etapa asta','badge UI agendă'],
    ['Math.min(4,(k.manager.nextMatchBonus||0)+(w.nextMatchBonus||0))','plafon bonus Agendă'],
    ['rn=ke(rn+(65-rn)*.06,0,100)','regresie metrici spre bază'],
    ['PRIMUL 11 AJUSTAT automat înainte de etapa','anunț lineup la avans etapă'],
    ['Primul 11 ajustat automat:','anunț lineup la intrarea în meci'],
    ['data-sm-manager-bonus','defalcation bonus în UI'],
    ['(plafon 8; peste 6: randament în scădere)','text plafon în UI'],
    ['stats:_smHighWater(this,_smCalibrateMatchStats(this.stats,this.score))','calibrare în getSnapshot'],
    ['Math.pow(Math.max(1,c-52),3.55)*230','formulă valori recalibrată'],
    ['(oe.reputation||75)<=(Z.reputation||74)+6','oferte inițiale doar în bandă'],
    ['ms<3','pv: porți pe meciuri jucate'],
    ['ms>=8||l>=1||s>=4','pv: EU doar după rezultate'],
    ['me=N.leagueCode==="RO"?5e4:15e4','pârghie plafonată'],
    ['boardConfidence:ke(N.boardConfidence-6,0,100),clubs:N.clubs.map','cost pârghie la patron'],
    ['requireReputation:free&&ovr>=75?62:0','termeni elite în returning'],
  ];
  for(const [s,label] of must)assert(html.includes(s),`lipsește: ${label} (${s.slice(0,50)})`);
  // Ka: pârghie nu mai dă650k
  const ka=html.slice(html.indexOf('Ka=w=>{'),html.indexOf(',vn=w=>{'));
  assert(!ka.includes('65e4'),'pârghie mai are650k');
  assert(ka.includes('15e4'),'pârghie are plafon150k');
}

// ── 8) runtime: a doua folosire a aceleiași activități în aceeași etapă e blocată ──
(async()=>{
 const {launch}=require('./dom-harness');
 let app=await launch();
 try{
  assert(app.click(/Semnează Contractul/));
  await app.sleep(500);
  assert(app.click(/Viață/),'tab Viață');
  await app.sleep(300);
  assert(app.click(/Agendă Personală/),'tab Agendă');
  await app.sleep(300);
  const KEY='sm2627_career_slot_1';
  const before=JSON.parse(app.window.localStorage.getItem(KEY));
  const round=before.currentRound;
  const cards=[...app.document.querySelectorAll('button')].filter(b=>b.textContent.includes('Joacă Scena VN'));
  assert(cards.length>=1,'carduri activitate prezente');
  const first=cards[0];
  assert.equal(first.disabled,false,'primul buton activ');
  const energyBefore=before.manager.energy;
  first.click();await app.sleep(600);
  const mid=JSON.parse(app.window.localStorage.getItem(KEY));
  assert.deepEqual(mid.weeklyActivityLog,{round,ids:[mid.weeklyActivityLog.ids[0]]},'înregistrare etapă+id');
  assert(mid.weeklyActivityLog.ids.length===1);
  assert.notEqual(mid.manager.energy,energyBefore,'activitatea a aplicat efectul o dată');
  // reîncarcă lista (stare proaspătă) și reverifică: buton blocat + badge
  app.close();app=await launch({seed:{[KEY]:JSON.stringify(mid)}});
  await app.sleep(500);
  assert(app.click(/Viață/));await app.sleep(300);
  assert(app.click(/Agendă Personală/));await app.sleep(300);
  const badge=app.document.body.textContent.includes('Făcut în etapa asta');
  assert(badge,'badge „Făcut în etapa asta" după reîncărcare');
  const again=[...app.document.querySelectorAll('button')].filter(b=>b.textContent.includes('Joacă Scena VN'));
  assert.equal(again[0].disabled,true,'butonul activității făcute e blocat');
  again[0].click();await app.sleep(400);
  const after=JSON.parse(app.window.localStorage.getItem(KEY));
  assert.equal(after.weeklyActivityLog.ids.length,1,'a doua apărare nu se adaugă');
  assert.equal(after.manager.energy,mid.manager.energy,'al doilea click nu a mai consumat energie');
  console.log('  ✓ agenda: o dată pe săptămână — efect o dată, badge și blocare la reîncărcare');
 }finally{app.close()}
})().catch(e=>{console.error(e);process.exit(1)});

console.log('✓ P2: calendar alternat, bonus tactical plafonat+defalat, metrici cu regresie, oferte după rezultate, valori recalibrate, statistici plauzibile, agenda o dată/săptămână, free agent elite cu reputație');
