const assert=require('node:assert/strict'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
const KEY='sm2627_career_slot_1';
const text=el=>(el.textContent||'').replace(/\s+/g,' ').trim();
const trackCount=v=>{const m=/repeat\((\d+)/.exec(v);return m?Number(m[1]):v.split(/\s+/).filter(Boolean).length;};
const openDating=async app=>{await app.openSection(/Viață/);await app.sleep(900);app.click(/Relații & Întâlniri/);await app.sleep(900);};
(async()=>{
 const first=await launch();try{
  assert(first.click(/Semnează Contractul/));await resolveSupercup(first);await openDating(first);
  const doc=first.document,win=first.window,style=el=>win.getComputedStyle(el),orderOf=el=>Number(style(el).order);
  const list=doc.querySelector('.sm-dating-list'),detail=doc.querySelector('.sm-dating-detail');assert(list&&detail,'ecranul de relații are listă și panou de detaliu');
  const cards=[...doc.querySelectorAll('.sm-dating-card')];assert.equal(cards.length,9,'rămân cele nouă profiluri');
  assert.equal(trackCount(style(list).gridTemplateColumns),2,`lista folosește două coloane la lățimea desktop`);
  assert.ok(cards.every(card=>card.querySelector('img')),'fiecare card păstrează fotografia');
  assert.equal(style(cards[0].querySelector('img')).height,'144px','fotografiile au aceeași înălțime');
  assert.equal(cards.filter(c=>c.getAttribute('aria-pressed')==='true').length,1,'un singur profil e selectat');
  assert.match(style(cards[0]).boxShadow,/rgba?\(/,'profilul selectat e evidențiat');
  assert.equal(style(cards[0].querySelector('.truncate')).whiteSpace,'normal','funcția partenerii se poate scrie pe două rânduri');

  // Fără relație: profil → acțiune → jurnal → reguli
  const blocks=cls=>[...detail.querySelectorAll(':scope > '+cls)];
  const profile=doc.querySelector('.sm-dating-profile'),cta=doc.querySelector('.sm-dating-cta'),journal=doc.querySelector('.sm-dating-journal'),rules=doc.querySelector('.sm-dating-rules');
  assert(profile&&cta&&journal&&rules,'blocurile panoului au clase stabile');
  assert.equal(style(detail).display,'flex','panoul de detaliu e o coloană flex');
  assert.equal(orderOf(profile),1,'profilul partenerii stă primul');
  assert.equal(orderOf(cta),2,'acțiunea de întâlnire urmează imediat');
  assert.ok(orderOf(cta)<orderOf(journal)&&orderOf(journal)<orderOf(rules),'jurnalul și regulile calendarului coboară după acțiune');
  assert.equal(style(cta).borderTopWidth,'0px','acțiunea nu mai are linia de despărțire de la coadă');
  assert.match(text(profile),/Andreea Vlas/);assert.match(text(cta),/Prima Întâlnire/);
  const rulesParagraph=rules.querySelector('p');assert(rulesParagraph);assert.equal(style(rulesParagraph).fontSize,'11px','regulile calendarului sunt text secundar');
  assert.equal(blocks('.sm-dating-quiet').length,0,'fără relație nu apare momentul împreună');
  const benefits=doc.querySelector('[data-sm-dating-benefits]');assert(benefits,'beneficiile relației stau într-un singur bloc');
  assert.match(text(benefits),/Beneficii ale relației/);assert.match(text(benefits),/Scut Mediatic/);assert.match(text(benefits),/CERE 55/);
  assert.ok(!/Avantaj Parteneriat/.test(text(profile)),'avantajul nu se mai repetă în profil');
  assert.equal(text(detail).split('Scut Mediatic').length-1,1,'avantajul apare o singură dată');
  assert.deepEqual(first.errors,[]);
 }finally{first.close()}

 // Cu relație activă: profil → statut → întâlnire → cadouri → istoric → moment → reguli
 const boot=await launch();let career;
 try{assert(boot.click(/Semnează Contractul/));await resolveSupercup(boot);career=JSON.parse(boot.window.localStorage.getItem(KEY));}finally{boot.close()}
 career.relationships={...(career.relationships||{}),andreea:{initiated:true,committed:true,affection:62,trust:58,startedRound:1,lastDateRound:0,relationshipJournal:[{round:3,kind:'gift',text:'I-am dăruit un parfum.'}]}};
 const app=await launch({seed:{[KEY]:JSON.stringify(career)}});try{
  await app.sleep(900);await openDating(app);
  const doc=app.document,win=app.window,style=el=>win.getComputedStyle(el),orderOf=el=>Number(style(el).order);
  const detail=doc.querySelector('.sm-dating-detail');
  const profile=doc.querySelector('.sm-dating-profile'),perk=doc.querySelector('[data-sm-dating-benefits]'),locations=doc.querySelector('.sm-dating-locations'),gifts=doc.querySelector('.sm-dating-gifts'),journal=doc.querySelector('.sm-dating-journal'),quiet=doc.querySelector('.sm-dating-quiet'),rules=doc.querySelector('.sm-dating-rules');
  assert(profile&&perk&&locations&&gifts&&journal&&quiet&&rules,'relația activă afișează toate blocurile');
  assert.equal(doc.querySelector('.sm-dating-cta'),null,'după inițiere nu mai apare prima întâlnire');
  assert.deepEqual([orderOf(profile),orderOf(perk),orderOf(locations),orderOf(gifts),orderOf(journal),orderOf(quiet),orderOf(rules)],[1,2,3,4,5,6,7],'ordinea blocurilor urmează fluxul relației');
  assert.match(text(perk),/Parteneră Oficială/);assert.match(text(locations),/Alege Locația Întâlnirii/);
  assert.equal(perk.children.length,3,'blocul de beneficii are titlu și două rânduri');
  assert.match(text(perk),/DESTIN ÎMPLINIT/);assert.match(text(perk),/ACTIV ✅/,'scutul mediatic e marcat activ când cerințele sunt îndeplinite');
  assert.equal(text(detail).split('Scut Mediatic').length-1,1,'scutul mediatic nu se mai dublează');
  assert.equal(text(detail).split('Parteneră Oficială').length-1,1,'statutul de parteneră apare o singură dată');
  assert.equal(trackCount(style(gifts.children[1]).gridTemplateColumns),2,'cadourile stau pe două coloane, lizibile');
  const selected=[...doc.querySelectorAll('.sm-dating-card')].find(c=>c.getAttribute('aria-pressed')==='true');
  assert.match(text(selected),/62/, 'cardul selectat arată afecțiunea curentă');
  assert.deepEqual(app.errors,[]);console.log('  ✓ relații: două coloane lizibile, iar cu relație activă fluxul profil → statut → întâlnire → cadouri → istoric → reguli');
 }finally{app.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
