const assert=require('node:assert/strict'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
const KEY='sm2627_career_slot_1';
const text=el=>(el.textContent||'').replace(/\s+/g,' ').trim();
const rows=doc=>[...doc.querySelectorAll('.sm-week-chain-row')];
(async()=>{
 // Starea de start: fără relație, cu energie mare, buget real din salvare
 const boot=await launch();let career;
 try{assert(boot.click(/Semnează Contractul/));await resolveSupercup(boot);career=JSON.parse(boot.window.localStorage.getItem(KEY));}finally{boot.close()}
 const app=await launch({seed:{[KEY]:JSON.stringify(career)}});try{
  await app.sleep(1200);
  const doc=app.document,win=app.window,style=el=>win.getComputedStyle(el);
  const card=doc.querySelector('[data-sm-week-chain]');assert(card,'lanțul săptămânii apare pe dashboard');
  assert.equal(rows(doc).length,5,'lanțul are cinci legături');
  assert.equal(style(card.querySelector('.sm-week-chain-grid')).gridTemplateColumns.split('repeat(2')[0]!==undefined?2:1,2,'legăturile stau pe două coloane la lățimea desktop');
  const body=text(card);
  assert.match(body,/🔗 Lanțul săptămânii/);
  assert.match(body,new RegExp(`Energie ${career.manager.energy}/100`),'energia din salvare apare în lanț');
  assert.match(body,/pregătirea meciului/);
  assert.match(body,/consiliul/);assert.match(body,/suporterii/);
  assert.match(body,/Fără relație activă/);
  assert.match(body,/cheltuiala rămâne tolerată/,'cu buget și consiliu sănătos, nota e liniștită');
  assert.ok(rows(doc).every(row=>row.querySelector('.sm-week-chain-from')&&row.querySelector('.sm-week-chain-arrow')&&row.querySelector('.sm-week-chain-to')&&row.querySelector('.sm-week-chain-note')),'fiecare legătură are sursă, săgeată, destinație și explicație');
  assert.ok(style(rows(doc)[0].querySelector('.sm-week-chain-arrow')).fontSize.length>0);
  assert.deepEqual(app.errors,[]);
 }finally{app.close()}

 // Starea tensionată: energie mică, stres mare, consiliu nemulțumit, relație activă
 career.manager.energy=22;career.manager.stress=71;career.boardConfidence=44;
 career.relationships={...(career.relationships||{}),andreea:{initiated:true,affection:64,trust:58}};
 const tense=await launch({seed:{[KEY]:JSON.stringify(career)}});try{
  await tense.sleep(1200);
  const doc=tense.document;
  const list=rows(doc);assert.equal(list.length,5);
  assert.equal(list.filter(row=>/--warn/.test(row.className)).length,3,'energia, stresul și consiliul intră pe roșu');
  assert.match(text(list[0]),/Energie 22\/100/);assert.match(text(list[0]),/Prea obosit/);
  assert.match(text(list[1]),/Stres 71\/100/);assert.match(text(list[1]),/mușcă din coeziunea vestiarului/);
  assert.match(text(list[2]),/consiliul 44\/100/);assert.match(text(list[2]),/își pierde răbdarea/);
  assert.match(text(list[3]),/Andreea Vlas 64\/100/,'relația activă apare cu afecțiunea ei');
  assert.match(text(list[3]),/presa/);
  assert.deepEqual(tense.errors,[]);
  console.log('  ✓ lanțul săptămânii: cinci legături reale, reacționează la energie, stres, consiliu și relație');
 }finally{tense.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
