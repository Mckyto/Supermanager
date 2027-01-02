// v10.55.307 — bugurile 6 (START MECI Înapoi/Escape), 3 (căutare Mercato fără diacritice),
// 7 (suprapuneri HUD/panou Grafică 3D) și 5 (statistici: Doar campionat, portar nu e golgheter).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { launch } = require('./dom-harness');
const resolveSupercup = require('./resolve-supercup-fixture');

const html = fs.readFileSync('public/index.html', 'utf8');
const SLOT1 = 'sm2627_career_slot_1';
const ACTIVE = 'sm_active_career_slot';

// ── 1) Contracte sursă ──
for (const frag of [
  'data-sm-prematch-back',                                   // buton Înapoi în modalul START MECI
  '_smPreVis=!!(_smPreOn&&se&&se.phase===\"KICKOFF\"',       // Escape legat doar de modalul pre-start
  'position:\"fixed\",right:16,bottom:96,zIndex:40',         // HUD-ul jucătorului mutat din colțul Grafică 3D
  'Doar campionat — cupele și Supercupa nu intră în clasament', // etichetă pe clasamentul golgheterilor
  'Niciun gol încă',
  'Niciun pasator încă',
]) assert(html.includes(frag), 'lipsește contractul: ' + frag);
// Escape global care ar închide meciul pornit: nu trebuie să existe în shell-ul meciului
// (comportamentul Escape după START e verificat în DOM, mai jos)

// ── 2) Căutare Mercato: fold-ul real din bundle (vm) ──
const foldSrc = html.slice(html.indexOf('function _smFoldSearch('), html.indexOf('function LA({userClub:a,'));
assert(foldSrc.includes('function _smFoldSearch('), 'lipsește _smFoldSearch');
const ctx = {};
vm.createContext(ctx);
vm.runInContext(foldSrc + '\n;this.fold=_smFoldSearch;', ctx);
const fold = ctx.fold;
const eq = (a, b) => assert.equal(fold(a), fold(b), `${a} ≠ ${b}: ${fold(a)} vs ${fold(b)}`);
eq('Sutalo', 'Šutalo'); eq('Sutalo', 'sutalo'); eq('ŠUTALO', 'sutalo');
eq('Ştefan', 'Stefan'); eq('Ștefan', 'Stefan'); eq('Țarcă', 'Tarca');
for (const [src, plain] of [['ă', 'a'], ['â', 'a'], ['î', 'i'], ['ș', 's'], ['ț', 't'], ['š', 's'], ['ć', 'c'], ['č', 'c'], ['ž', 'z'], ['đ', 'd'], ['ü', 'u'], ['ö', 'o'], ['é', 'e']]) {
  eq(src, plain);
  eq('X' + src.toUpperCase() + 'Y', 'x' + plain + 'y');
}
// mapările separate: ı ø ł (fără descompunere Unicode)
eq('ı', 'i'); eq('ø', 'o'); eq('ł', 'l'); eq('Łukasz', 'lukasz'); eq('Østby', 'ostby');
// I turcesc: Aktürkoğlu, cu I/İ și ğ
eq('Aktürkoğlu', 'AKTÜRKOĞLU'); eq('Aktürkoğlu', 'Aktürkoglu'); eq('Aktürkoğlu', 'aktiurkoglu'.replace('iu', 'u'));
assert.equal(fold('Aktürkoğlu'), 'akturkoglu');
assert.equal(fold('İbrahim'), 'ibrahim');
assert.equal(fold('ISTANBUL'), 'istanbul');
assert.equal(fold(null), '');
// nu modificăm datele: funcția nu mută numele, doar returnează o cheie de comparație
assert.equal(fold('Šutalo').includes('Š'), false);

// ── 3) Statistici: portarul nu e golgheter, iar lista nu inventează nume ──
assert(html.includes('filter(w=>(w.goals||0)>0).sort((w,k)=>((k.goals||0)-(w.goals||0))'), 'golgheterul trebuie ales doar dintre cei cu goluri');
assert(html.includes('filter(w=>(w.assists||0)>0).sort((w,k)=>((k.assists||0)-(w.assists||0))'), 'pasatorul trebuie ales doar dintre cei cu pase');

// ── 4) Comportament în DOM ──
const strip = (raw) => JSON.stringify(JSON.parse(raw), (k, v) => (k === '_savedAt' || k === '_autosaveTimestamp' ? undefined : v));
const hasPre = (app) => !!app.document.querySelector('[data-sm-prematch-start]');
const hasBack = (app) => !!app.document.querySelector('[data-sm-prematch-back]');
const hasHud = (app) => !!app.document.querySelector('[data-sm-player-hud]');
const pressEsc = (app) => app.window.document.dispatchEvent(new app.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

async function withSave(fn) {
  const fixtureApp = await launch();
  let raw;
  try {
    assert(fixtureApp.click(/Semnează Contractul/));
    await resolveSupercup(fixtureApp);
    await fixtureApp.waitFor(/Intră în Meci/, 10000);
    await fixtureApp.sleep(800);
    raw = fixtureApp.window.localStorage.getItem(SLOT1);
  } finally { await fixtureApp.close(); }
  const app = await launch({ seed: { [SLOT1]: raw, [ACTIVE]: '1' }, autoPreMatch: false });
  try {
    await app.sleep(800);
    await fn(app);
    assert.deepEqual(app.errors, [], 'erori în consolă: ' + app.errors.join(' | ').slice(0, 300));
  } finally { await app.close(); }
}

(async () => {
  // 6a: Înapoi și Escape înainte de START: revenire, fără pornire, salvare neschimbată
  await withSave(async (app) => {
    const before = strip(app.window.localStorage.getItem(SLOT1));
    assert(app.click(/Intră în Meci/)); assert(await app.waitFor(/START MECI/, 8000), 'lipsește START MECI');
    assert(hasPre(app) && hasBack(app), 'modalul START trebuie să aibă Înapoi');
    assert(app.click(/^← Înapoi$/)); await app.sleep(300);
    assert(!hasPre(app) && !hasHud(app), 'Înapoi nu trebuie să pornească meciul');
    assert.equal(strip(app.window.localStorage.getItem(SLOT1)), before, 'Înapoi nu modifică salvarea');

    assert(app.click(/Intră în Meci/)); assert(await app.waitFor(/START MECI/, 8000));
    // listenerul Escape se montează în useEffect, după pictare: așteptăm până e gata înainte de tastă
    for (let i = 0; i < 40 && !hasBack(app); i++) await app.sleep(50);
    await app.sleep(200);
    pressEsc(app); await app.sleep(300);
    assert(!hasPre(app) && !hasHud(app), 'Escape înainte de START nu pornește meciul');
    assert.equal(strip(app.window.localStorage.getItem(SLOT1)), before, 'Escape nu modifică salvarea');
  });

  // 6b: după START, Escape nu închide meciul pornit
  await withSave(async (app) => {
    assert(app.click(/Intră în Meci/)); assert(await app.waitFor(/START MECI/, 8000));
    assert(app.click(/START MECI/)); await app.sleep(500);
    assert(!hasPre(app) && hasHud(app), 'meciul trebuie să fi pornit');
    pressEsc(app); await app.sleep(400);
    assert(hasHud(app), 'Escape nu trebuie să închidă meciul pornit');
  });

  // 3: Mercato — Sutalo/Šutalo dau același rezultat în lista reală
  await withSave(async (app) => {
    assert(app.click(/Mercato & Scouting/)); await app.sleep(600);
    const input = () => app.document.querySelector('input[aria-label="Caută jucător sau club"]');
    const listText = () => app.document.body.textContent.replace(/\s+/g, ' ');
    const setQuery = async (q) => {
      const el = input(); assert(el, 'lipsește câmpul de căutare Mercato');
      const setter = Object.getOwnPropertyDescriptor(app.window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, q); el.dispatchEvent(new app.window.Event('input', { bubbles: true }));
      await app.sleep(300);
      return listText();
    };
    const base = listText();
    const none = await setQuery('zzzqq');
    assert.notEqual(none, base, 'căutarea trebuie să filtreze lista');
    const a = await setQuery('Sutalo');
    const b = await setQuery('Šutalo');
    const c = await setQuery('sutalo');
    assert.equal(a, b, 'Sutalo și Šutalo trebuie să dea exact aceeași listă');
    assert.equal(b, c, 'Šutalo și sutalo trebuie să dea exact aceeași listă');
    await setQuery('');
  });

  console.log('ui-fixes-test: ok');
})().catch((err) => { console.error(err); process.exit(1); }).then(() => process.exit(0));
