const assert=require('node:assert/strict'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
const KEY='sm2627_career_slot_1';
const clean=el=>(el.textContent||'').replace(/\s+/g,' ').trim();

(async()=>{
  // 1) o simulare reală produce ecoul vizual
  let app=await launch();
  let career;
  try{
    assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(800);
    assert(app.click(/Simulare Rapidă Etapă/));await app.sleep(2600);
    const card=app.document.querySelector('[data-sm-sim-story]');
    assert(card,'după simulare apare „Ecoul etapei"');
    career=JSON.parse(app.window.localStorage.getItem(KEY));
    const story=career.lastMatchContext&&career.lastMatchContext.story;
    assert(story&&Array.isArray(story.goals),'simularea păstrează golurile în salvare');
    assert.equal(card.querySelectorAll('[data-sm-sim-mark]').length,story.goals.length,'fiecare gol are un marcaj pe cronologie');
    assert.match(clean(card.querySelector('[data-sm-sim-score]')),new RegExp(story.homeGoals+'–'+story.awayGoals),'scorul afișat e cel din simulare');
    assert.ok(card.querySelectorAll('.sm-sim-story-tick').length>=3,'cronologia are 0\', 45\' și 90\'');
    assert.match(clean(card),/Consiliu/, 'ecoul arată efectul pe consiliu');
    assert.deepEqual(app.errors,[]);
  }finally{app.close()}

  // 2) un meci cu goluri cunoscute se desenează exact
  const ctx=career.lastMatchContext;
  const mine=String(career.userClubId), opp=String(ctx.oppId);
  ctx.story={homeGoals:2,awayGoals:1,goals:[
    {min:12,teamId:mine,scorer:'Test Acasă',assist:null},
    {min:45,teamId:opp,scorer:'Test Oaspeți',assist:'Pasă Oaspeți'},
    {min:78,teamId:mine,scorer:'Test Târziu',assist:null}
  ]};
  app=await launch({seed:{[KEY]:JSON.stringify(career)}});
  try{
    await app.waitForSelector('[data-sm-sim-story]',8000);
    const card=app.document.querySelector('[data-sm-sim-story]');
    const text=clean(card);
    assert.match(text,/2–1/,'scorul urmează povestea salvată');
    assert.match(text,/Test Acasă/); assert.match(text,/Test Oaspeți/); assert.match(text,/Pasă Oaspeți/);
    const marks=[...card.querySelectorAll('[data-sm-sim-mark]')];
    assert.equal(marks.length,3,'trei marcaje pentru trei goluri');
    assert.deepEqual(marks.map(m=>m.getAttribute('data-sm-sim-mark')),['12','45','78'],'marcajele stau la minutele lor');
    const lefts=marks.map(m=>parseFloat(m.style.left));
    assert.ok(Math.abs(lefts[0]-13.3)<0.6&&Math.abs(lefts[1]-50)<0.6&&Math.abs(lefts[2]-86.7)<0.6,`poziționare proporțională pe 90 de minute (${lefts.join(', ')})`);
    assert.ok(marks.every(m=>/sm-sim-story-mark--(home|away)/.test(m.className)),'marcajele au parte: deasupra pentru gazde, dedesubt pentru oaspeți');
    assert.equal(card.querySelectorAll('.sm-sim-story-goal').length,3,'lista de goluri are trei rânduri');
    assert.equal(app.document.querySelectorAll('details,summary').length,0,'fără acordeoane');
    assert.deepEqual(app.errors,[]);
    console.log('  ✓ „Ecoul etapei": scor, cronologie pe minute, goluri cu pasă și efectele pe club, dintr-o privire');
  }finally{app.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
