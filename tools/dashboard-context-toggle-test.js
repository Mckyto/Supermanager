const assert=require('node:assert/strict'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
(async()=>{const app=await launch();try{
 assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(900);
 const doc=app.document,win=app.window,style=el=>win.getComputedStyle(el);
 const toggle=doc.getElementById('sm-ctx-toggle'),label=doc.querySelector('.sm-ctx-label'),grid=doc.querySelector('[data-sm-context-grid]');
 assert(toggle&&label&&grid,'comutatorul de detalii premeci există pe dashboard');
 assert.match(label.textContent,/Detalii premeci/);
 assert.equal(style(grid).display,'none','detaliile premeci pornesc strânse, ca dashboard-ul să rămână ecran de joc');
 assert.ok(grid.children.length>=5,`detalii păstrate în pagină (${grid.children.length} carduri)`);
 const cards=grid.children.length;
 toggle.checked=true;await app.sleep(60);
 assert.equal(style(grid).display,'grid','eticheta deschide detaliile');
 assert.notEqual(style(grid).gridTemplateColumns,'none','detaliile se așază pe coloane când sunt deschise');
 assert.equal(grid.children.length,cards,'nu se pierd carduri la deschidere');
 toggle.checked=false;await app.sleep(60);
 assert.equal(style(grid).display,'none','se închid la loc');
 assert.equal(doc.querySelectorAll('details,summary').length,0,'fără acordeoane: comutator, nu <details>');
 assert.deepEqual(app.errors,[]);console.log('  ✓ „Detalii premeci" stă strâns pe dashboard și se deschide la cerere, fără acordeoane');
 }finally{app.close()}})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
