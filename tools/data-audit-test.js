// v10.55.309 — audit permanent al datelor de jucători/cluburi (read-only).
// Verifică: ID-uri duplicate, referințe orfane, câmpuri lipsă, valori imposibile,
// coerența U21/naționalitate și ID-urile de club existente (neschimbate).
// Nu modifică datele. Rulează cu `npm test`.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

function readArray(start) {
  let depth = 0;
  for (let i = start; i < html.length; i += 1) {
    if (html[i] === '[') depth += 1;
    else if (html[i] === ']') {
      depth -= 1;
      if (depth === 0) return eval(`(${html.slice(start, i + 1)})`); // eslint-disable-line no-eval
    }
  }
  throw new Error('Array neînchis');
}
function arrayAfter(marker) {
  const at = html.indexOf(marker);
  if (at < 0) throw new Error(`Nu găsesc markerul: ${marker}`);
  return readArray(html.indexOf('[', at));
}
function arrayEnclosing(marker) {
  const at = html.indexOf(marker);
  if (at < 0) throw new Error(`Nu găsesc markerul: ${marker}`);
  let depth = 0;
  for (let i = at; i >= 0; i -= 1) {
    if (html[i] === ']') depth += 1;
    else if (html[i] === '[') {
      if (depth === 0) return readArray(i);
      depth -= 1;
    }
  }
  throw new Error('Array părinte negăsit');
}

const ro = arrayAfter('const L2=[{id:"fcsb"');
const eu = arrayEnclosing('{id:"realmadrid",name:"Real Madrid"');
const clubs = [...ro, ...eu];
const squads = clubs.flatMap((c) => (c.players || []).map((p) => ({ ...p, _club: c.shortName })));
const dup = (list) => list.filter((x, i) => list.indexOf(x) !== i);

// ── Cifre de referință (audit din 2027-01-02, v10.55.308) ──
assert.equal(ro.length, 16, 'cluburi SuperLiga');
assert.equal(eu.length, 8, 'cluburi europene');
assert.equal(squads.length, 539, 'număr total de jucători');

// ID-uri de club: neschimbate (o renumerotare ar rupe salvările existente)
const CLUB_IDS = ['fcsb', 'craiova', 'dinamo', 'rapid', 'cfr', 'ucluj', 'farul', 'petrolul', 'sepsi', 'uta', 'corvinul', 'otelul', 'botosani', 'arges', 'voluntari', 'csikszereda', 'realmadrid', 'barcelona', 'mancity', 'arsenal', 'liverpool', 'inter', 'psg', 'bayern'];
assert.deepEqual(clubs.map((c) => c.id), CLUB_IDS, 'ID-urile de club s-au schimbat');

// Duplicate
assert.deepEqual(dup(clubs.map((c) => c.id)), [], 'ID-uri de club duplicate');
assert.deepEqual(dup(clubs.map((c) => c.shortName)), [], 'shortName duplicat');
assert.deepEqual(dup(squads.map((p) => p.name.trim().toLowerCase())), [], 'nume de jucător duplicat');
for (const c of clubs) assert.deepEqual(dup((c.players || []).map((p) => p.number)), [], `numere duble în ${c.shortName}`);

// Referințe orfane
assert.deepEqual(clubs.filter((c) => !(c.players || []).length).map((c) => c.shortName), [], 'cluburi fără lot');
assert.deepEqual(clubs.filter((c) => !c.coach || !String(c.coach).trim()).map((c) => c.shortName), [], 'cluburi fără antrenor');
assert.deepEqual(clubs.filter((c) => !['RO', 'EU'].includes(c.league)).map((c) => c.shortName), [], 'club fără competiție');

// Câmpuri lipsă și valori imposibile
const REQUIRED = ['name', 'number', 'pos', 'age', 'nat', 'ovr', 'pot'];
assert.deepEqual(squads.filter((p) => REQUIRED.some((k) => p[k] === undefined || p[k] === null || p[k] === '')).map((p) => p.name), [], 'câmpuri lipsă');
const POS = new Set(['GK', 'CB', 'LB', 'RB', 'DM', 'CM', 'AM', 'LW', 'RW', 'FW', 'DF', 'MF', 'ST']);
assert.deepEqual(squads.filter((p) => !POS.has(p.pos)).map((p) => `${p.name}:${p.pos}`), [], 'poziții invalide');
assert.deepEqual(squads.filter((p) => !(p.ovr >= 30 && p.ovr <= 99)).map((p) => p.name), [], 'OVR impossibil');
assert.deepEqual(squads.filter((p) => !(p.pot >= p.ovr && p.pot <= 99)).map((p) => p.name), [], 'potențial sub OVR sau impossibil');
assert.deepEqual(squads.filter((p) => !(p.age >= 16 && p.age <= 42)).map((p) => `${p.name}:${p.age}`), [], 'vârstă impossibilă');
assert.deepEqual(squads.filter((p) => !(p.number >= 1 && p.number <= 99)).map((p) => p.name), [], 'număr de tricou impossibil');
assert.deepEqual(squads.filter((p) => (p.pos === 'GK') !== (p.role === 'GK')).map((p) => p.name), [], 'GK: poziție și rol incoerente');

// Naționalitate și U21 (fără dată de naștere în dataset: coerența se verifică pe vârstă și țară)
assert.deepEqual(squads.filter((p) => !/^[A-Z]{3}$/.test(p.nat)).map((p) => p.name), [], 'cod de naționalitate invalid');
assert.deepEqual(squads.filter((p) => p.u21 && p.age > 21).map((p) => `${p.name}:${p.age}`), [], 'U21 peste 21 de ani');
assert.deepEqual(squads.filter((p) => p.u21 && p.nat !== 'ROU').map((p) => `${p.name}:${p.nat}`), [], 'U21 fără naționalitate română');
assert.deepEqual(squads.filter((p) => !p.u21 && p.nat === 'ROU' && p.age <= 21).map((p) => p.name), [], 'jucător român ≤21 ani fără flag U21');

console.log('data-audit-test: ok (24 cluburi, 539 jucători, 0 duplicate, 0 orfane, 0 valori impossibile)');
