const assert=require('node:assert/strict'),fs=require('node:fs'),{launch}=require('./dom-harness');
const html=fs.readFileSync('public/index.html','utf8');
const from=html.indexOf('function _smWeeklyCohesionPenalty('),to=html.indexOf('function _smTravelBook(',from);
assert(from>=0&&to>from,'funcția de penalizare există');
const penalty=new Function(html.slice(from,to)+';return _smWeeklyCohesionPenalty')();
// Sănătos: fără penalizare
assert.equal(penalty(90,20),0,'energie și stres bune nu ating vestiarul');
assert.equal(penalty(60,59),0,'sub praguri nu se aplică nimic');
// Un singur prag atins
assert.equal(penalty(24,20),1,'oboseala singură costă un punct');
assert.equal(penalty(90,60),1,'stresul singur costă un punct');
// Ambele praguri, plafon 2
assert.equal(penalty(10,90),2,'oboseala plus stresul costă două puncte, plafonat');
assert.equal(penalty(undefined,undefined),0,'datele lipsă nu produc penalizări');
// Legătura e chiar aplicată la trecerea etapei, nu doar definită
assert.ok(html.includes('lockerCohesion:ke(H.lockerCohesion-_smWeeklyCohesionPenalty('),'penalizarea se scade din coeziune la avansarea etapei');
assert.ok(html.includes('_smWeeklyCohesionPenalty(ke(H.manager.energy-11+tr.energyRegen,10,100),ke(H.manager.stress+ll-tr.stressRelief,0,100))'),'penalizarea folosește energia și stresul de după etapă');
// Cardul de pe dashboard explică exact legătura care există acum
(async()=>{const app=await launch();try{
 const resolveSupercup=require('./resolve-supercup-fixture');
 assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(900);
 const doc=app.document;
 const card=doc.querySelector('[data-sm-week-chain]');assert(card,'cardul lanțului e pe dashboard');
 const rows=[...card.querySelectorAll('.sm-week-chain-row')].map(row=>(row.textContent||'').replace(/\s+/g,' ').trim());
 const row=rows.find(text=>/Stres/.test(text));assert(row,'există rândul despre stres');
 assert.match(row,/vestiarul \d+\/100/,'rândul arată coeziunea vestiarului');
 assert.match(row,/mușcă din coeziunea vestiarului|sub control/,'rândul explică legătura cu vestiarul');
 assert.deepEqual(app.errors,[]);
 console.log('  ✓ legătura oboseală+stres → coeziunea vestiarului e definită, aplicată la etapă și explicată în card');
}finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
