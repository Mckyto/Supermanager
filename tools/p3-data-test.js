#!/usr/bin/env node
/**
 * P3 — testul de reparații data/UI din v10.55.297 (buguri testare v10.55.295).
 *
 * Partea runtime: lansează jocul, semnează contractul și scanează salvarea
 * rezultată — un jucător are UN singur record (loturi + piață + U21), fără
 * naționalități „EUR", cu U21 fără duplicate de nume.
 *
 * Partea sursă: verifică fix-urile de la punctele 17–22 din raport (Mercato,
 * audio, suprapuneri, bilete, calendar, mobil).
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { launch } = require('./dom-harness');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');
const KEY = 'sm2627_career_slot_1';
const src = (name, needle) => assert.ok(html.includes(needle), `${name}: lipsă ${JSON.stringify(needle.slice(0, 80))}`);

(async () => {
  // ---------- runtime: o carieră nouă, scanată direct din salvare ----------
  const app = await launch();
  assert.ok(app.click(/Semnează Contractul/), 'butonul de start lipsește');
  await app.sleep(600);
  const raw = app.window.localStorage.getItem(KEY);
  assert.ok(raw, 'nu s-a creat salvarea de carieră');
  const career = JSON.parse(raw);

  const all = [];
  for (const club of career.clubs || []) {
    for (const p of club.players || []) all.push({ name: p.name, where: club.name, kind: 'club', nat: p.nat, age: p.age });
  }
  for (const p of career.marketPool || []) all.push({ name: p.name, where: 'marketPool', kind: 'market', nat: p.nat, age: p.age });
  for (const p of career.u21Squad || []) all.push({ name: p.name, where: 'u21Squad', kind: 'u21', nat: p.nat, age: p.age });

  const names = all.map((x) => x.name);
  const dups = [...new Set(names.filter((n, i) => names.indexOf(n) !== i))];
  assert.deepEqual(dups, [], `duplicate în salvare: ${dups.join(', ')}`);

  const eur = all.filter((x) => x.nat === 'EUR');
  assert.deepEqual(eur.map((x) => x.name), [], 'naționalitate EUR în salvare');

  const u21Names = (career.u21Squad || []).map((p) => p.name);
  const u21Dups = [...new Set(u21Names.filter((n, i) => u21Names.indexOf(n) !== i))];
  assert.deepEqual(u21Dups, [], `nume duplicate în U21: ${u21Dups.join(', ')}`);

  assert.deepEqual(app.errors, [], `erori JS la pornire: ${app.errors.slice(0, 3).join(' | ')}`);
  app.close();
  console.log(`  ✓ runtime: ${all.length} jucători, 0 duplicate, 0 EUR, U21 curat`);

  // ---------- sursă: 16. date + verificare la build ----------
  src('16', 'function _smDedupeByName(list)');
  src('16', 'while((_seen.has(_k())||_forbid&&_forbid.has(_k()))&&_tries++<40)');
  src('16', 'if(k&&(_clubNames.has(k)||_seen.has(k)))return;');
  src('16', '"Ángel Di María":38');
  src('16', 'const _SM_HR_NATS={paok:"GRE"');
  src('16', 'originClubId:currentClub.id');

  // ---------- 17. Mercato: slider, bonus, clauză, sumă păstrată ----------
  src('17', 'onInput:ye=>He(Number(ye.target.value))');
  src('17', 'onInput:ye=>Se(Number(ye.target.value))');
  assert.equal(html.split('style:{touchAction:"pan-y"}').length - 1, 2, '17: touch-action la ambele slider-e');
  src('17', 'gt(Math.max(ye.originType==="free"?45e3:2e4,_smSigningTerms(ye,a).bonus))');
  src('17', '_base=Number.isSafeInteger(_smAskUser)?_smAskUser:_smBaseOffer');
  src('17', 'Pt(v),_smSetAskUser(v)');
  src('17', '_hit.length===1&&(id=_hit[0].id)');

  // ---------- 18. muzică și sunet complet separate ----------
  src('18', 'toggleMusic(){return this._ensureCtx(!1),this.music.toggleEnabled()}');
  src('18', 'isMusicEnabled(){return this.music.isEnabled()}');
  src('18', '_ensureCtx(skipMuted=!0){if(skipMuted&&this.muted');
  src('18', '_ensureStudioBus(){if(!this.enabled)return null;');
  src('18', '_syncPlaybackState(){if(!this.enabled){this._stopScheduler();return}');
  src('18', 'playing:!!(this._timer&&this.enabled)');
  assert.ok(!html.includes('playing:!!(this._timer&&this.enabled&&!this._isMasterMuted())'), '18: snapshot-ul muzicii depinde încă de master mute');

  // ---------- 19. suprapuneri: telefon, banner, minut unic ----------
  src('19', 'className:"fixed inset-0 z-40 bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"');
  src('19', 'absolute top-14 left-1/2 -translate-x-1/2 w-[92%] max-w-xl');
  src('19', 'text-center break-words",children:se.banner');
  src('19', "în minutul ${Math.floor(this.minute)}'");
  src('19', 'min:se.minute??ee?.min??0');
  assert.ok(!html.includes("în minutul ${S}'"), '19: subtitlul golului folosește încă minutul evenimentului');

  // ---------- 20. bilete: (N FORMULE) dinamic + cost înainte de confirmare ----------
  src('20', 'Sistem de Joc Live (${Object.keys(Qi).length} Formule)');
  src('20', 'Cost: ${lt(_smTixCost(a))} · ${ce.desc}');
  assert.ok(!html.includes('Sistem de Joc Live (7 Formule)'), '20: numărul de formule e încă fixat la 7');

  // ---------- 21. mesajele urmăresc următorul meci real ----------
  assert.equal(html.split('_smPendingCalendarMatch(d),_fx').length - 1, 2, '21: press + poveste folosesc meciul real');
  src('21', '_smCalFx2=_smPendingCalendarMatch(d),_fx2');

  // ---------- 22. mobil ~500px ----------
  src('22', 'padding-bottom:5.5rem');
  src('22', 'transform:scale(.78);transform-origin:bottom left');
  src('22', '.sm-main-stage table{min-width:560px}');
  src('22', '-webkit-overflow-scrolling:touch');

  console.log('p3-data-test: toate verificările P3 au trecut');
})().catch((err) => {
  console.error('p3-data-test EȘUAT:', err.message);
  process.exit(1);
});
