const resolveSupercup=require('./resolve-supercup-fixture');
/** Test UI în deplasare, cu Radio Live și situații limită pe tabla de pauză. */
const assert = require('node:assert/strict');
const { launch } = require('./dom-harness');
const KEY = 'sm2627_career_slot_1';
(async () => {
  let app = await launch();
  try {
    assert(app.click(/Semnează Contractul/));await resolveSupercup(app);
    assert(await app.waitFor(/Intră în Meci/, 10000));
    await app.sleep(800);
    const career=JSON.parse(app.window.localStorage.getItem(KEY));
    const fixture=career.calendar.find(r=>r.roundNumber===career.currentRound).fixtures.find(f=>f.homeId===career.userClubId||f.awayId===career.userClubId);
    if(fixture.homeId===career.userClubId) [fixture.homeId,fixture.awayId]=[fixture.awayId,fixture.homeId];
    app.close(); app=await launch({seed:{[KEY]:JSON.stringify(career)}});
    assert(await app.waitFor(/Intră în Meci/,10000));
    assert(app.click(/Intră în Meci/));
    assert(await app.waitFor(/Adrenalină pe Gazon|LIVE/,10000));
    const engine=app.window.__smEngine; assert.equal(engine.userSide,'away');
    assert(app.click(/Radio Live/));
    const team=engine.awayPlayers;
    const red=team.find(p=>p.pos!=='GK'); red.redCard=true;
    engine.subsUsed.away=engine.maxSubs;
    engine.minute=45.5; engine.addedTimeFirst=0; engine.phase='LIVE';
    assert(await app.waitFor(/Vestiar la Pauză/,10000));
    const board=app.document.querySelector('[data-sm-halftime-board]'); assert(board);
    assert.equal(app.document.querySelector('[data-sm-radio]')!==null,true);
    const talk=board.querySelector('[data-sm-half-talk]');assert(talk);const base=engine._getTeamBonus('away');
    const recommended=talk.textContent.includes('Recomandare: încurajare')?'Încurajează echipa':'Cere concentrare';
    [...talk.querySelectorAll('button')].find(b=>b.textContent===recommended).click();await app.sleep(100);
    assert.equal(engine.halfTalk.side,'away');assert.equal(engine.halfTalk.bonus,.2);assert.equal(engine._getTeamBonus('away'),base);assert.equal(engine.giveHalfTalk('away','focus'),null);assert(!talk.querySelector('button'));

    const lb=team.find(p=>p.slotRole==='LB'),rb=team.find(p=>p.slotRole==='RB');
    assert(lb&&rb);
    const get=p=>board.querySelector(`[data-sm-halftime-player="${p.id}"]`);
    assert(parseFloat(get(lb).style.left)<50 && parseFloat(get(rb).style.left)>50,'flancurile în deplasare');
    assert(get(red).disabled,'eliminatul nu poate fi selectat');
    const valid=team.find(p=>!p.redCard&&p.pos!=='GK'); get(valid).click(); await app.sleep(100);
    assert(board.querySelector('[data-sm-half-analysis]').textContent.includes('xG'));
    assert(board.querySelector('[data-sm-instructions]'));
    assert(app.click(/Urcă în atac/)); await app.sleep(100);
    assert.equal(valid.matchInstruction,'attack');
    assert.equal(engine.setIndividualInstruction('away',red.id,'press'),false);
    assert.equal(engine.setIndividualInstruction('away',valid.id,'invalid'),false);
    assert(app.click(/Apasă adversarul/)); await app.sleep(100);
    assert.equal(valid.matchInstruction,'press');
    assert([...board.querySelectorAll('[data-sm-halftime-bench]')].every(b=>b.disabled),'nu poate depăși limita de schimbări');
    const out=team.find(p=>p!==valid&&!p.redCard&&p.pos!=='GK'&&!p.isU21);
    const reserve=engine.awayBench.find(p=>p.pos!=='GK'); assert(out&&reserve);
    out.injuredInMatch=true; reserve.pos=out.slotRole; reserve.injuredWeeks=0; reserve.suspendedMatches=0;
    engine.subsUsed.away=engine.maxSubs-1;
    assert(app.click(/Apasă adversarul/)); await app.sleep(100);
    const advice=board.querySelector('[data-sm-sub-advice]'); assert(advice&&advice.textContent.includes(out.name));
    assert(team.includes(out),'recomandarea nu face schimbarea automat');
    // Recomandarea afișată rămâne fixată până la aplicare: dacă alt jucător devine mai riscant
    // între afișare și clic, se aplică exact perechea văzută, nu una recalculată.
    const other=team.find(p=>p!==out&&p!==reserve&&!p.redCard&&p.pos!=='GK'&&!p.isU21);
    assert(other,'există un al treilea jucător apt');
    out.injuredInMatch=false; out.stamina=90; other.injuredInMatch=true;
    assert(app.click(/Urcă în atac/)); await app.sleep(120);
    const frozenBox=board.querySelector('[data-sm-sub-advice]');
    assert(frozenBox&&frozenBox.textContent.includes(out.name),'recomandarea rămâne cea afișată: '+(frozenBox?frozenBox.textContent:'lipsă'));
    assert(!frozenBox.textContent.includes(other.name),'nu se înlocuiește cu alt jucător');
    frozenBox.querySelector('button').click(); await app.sleep(100);
    assert(!team.includes(out)&&team.some(p=>p.id===reserve.id),'perechea exactă afișată: iese '+out.name+', intră '+reserve.name);
    assert(team.includes(other),'celălalt jucător rămâne pe teren');
    get(valid).click(); await app.sleep(100);
    assert(app.click(/Apasă adversarul/)); await app.sleep(100);
    assert.equal(valid.matchInstruction,'press','instrucțiunea revine la starea inițială a testului');
    assert.equal(engine.subsUsed.away,engine.maxSubs);
    assert(app.click(/Începe Repriza a Doua/)); await app.sleep(300);
    assert.equal(engine.half,2); assert.equal(valid.matchInstruction,'press'); assert(!app.document.querySelector('[data-sm-halftime-board]'));
    assert(Math.abs(engine._getTeamBonus('away')-(base+.2))<1e-8);engine.minute=55;assert(Math.abs(engine._getTeamBonus('away')-base)<1e-8);
    assert.deepEqual(app.errors,[]);
    console.log('  ✓ pauză în deplasare: Radio, flancuri, eliminare, limita schimbărilor și repriza a doua');
  } finally { app.close(); }
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
