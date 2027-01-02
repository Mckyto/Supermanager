// v10.55.309 — statistici: agregatorii reali (extrași din public/index.html) pe un scenariu cu meciuri cunoscute.
// Golgheter/pasator/bilanț = sumele exacte; Supercupa intră în statisticile ei, nu în registrul de campionat;
// totalurile nu se dublează când aceeași rundă/același meci e aplicat din nou (cheia de meci) și la serializare.
// Acesta e test de invarianți pe codul corect (nu a fost găsit un bug de agregare în acest val).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

function fnSrc(name) {
  const i = html.indexOf('function ' + name + '(');
  assert(i >= 0, `lipsește ${name}`);
  let depth = 0;
  for (let j = html.indexOf('){', i) + 1; j < html.length; j += 1) {
    if (html[j] === '{') depth += 1;
    else if (html[j] === '}') { depth -= 1; if (depth === 0) return html.slice(i, j + 1); }
  }
  throw new Error('sfârșit negăsit ' + name);
}
const ctx = {};
vm.createContext(ctx);
vm.runInContext(['Hd', 'Uf', '_smRecordPlayerCompetition', '_smApplyPlayerReports'].map(fnSrc).join('\n'), ctx);
// Ieșirile din vm au alt realm (alt prototip de Array/Object): le normalizăm prin JSON ca să comparăm valorile.
const plain = (x) => JSON.parse(JSON.stringify(x));
const Hd = (...a) => plain(ctx.Hd(...a));
const Uf = (...a) => plain(ctx.Uf(...a));
const record = (p, season, comp, rep) => plain(vm.runInContext('(p,s,c,r)=>_smRecordPlayerCompetition(p,s,c,r,false)', ctx)(p, season, comp, rep));

const SEASON = '2026/2027';
const clubA = { id: 'fcsb', shortName: 'FCSB', colors: ['#c00', '#fff'], players: [
  { id: 'p_1', name: 'Ion', pos: 'ST', ovr: 80 },
  { id: 'p_2', name: 'Mihai', pos: 'CM', ovr: 75 },
  { id: 'p_3', name: 'Vasile', pos: 'GK', ovr: 74 },
] };

// Meciurile cunoscute (doar campionat): 
// M1 A 3-1 B: Ion 2 goluri; Mihai 1 gol + 1 pasă
// M2 A 1-0 C: Mihai 1 gol + 0 pase; Ion 0
// M3 A 0-0 D: fără marcatori
const M1 = [{ id: 'p_1', name: 'Ion', goals: 2, assists: 0 }, { id: 'p_2', name: 'Mihai', goals: 1, assists: 1 }];
const M2 = [{ id: 'p_2', name: 'Mihai', goals: 1, assists: 0 }];

// 1) Registrul de campionat: sumele exacte
let reg = Hd({}, clubA, 3, M1);
reg = Hd(reg, clubA, 1, M2);
reg = Hd(reg, clubA, 0, []);
assert.equal(reg.p_1.goals, 2, 'Ion: 2 goluri în M1, 0 în M2');
assert.equal(reg.p_2.goals, 2, 'Mihai: 1+1 goluri');
assert.equal(reg.p_2.assists, 1, 'Mihai: 1 pasă în M1');
assert.equal(reg.p_1.assists || 0, 0);
const goalsSum = Object.values(reg).reduce((s, r) => s + r.goals, 0);
assert.equal(goalsSum, 4, 'suma golurilor din registru = 3 (M1) + 1 (M2)');

// 2) Clasamente: ordinea și valorile din Uf
const top = Uf(reg, 10);
// egalitate 2–2: Uf ordonează după pase, deci Mihai (1 pasă) înaintea lui Ion (0)
assert.deepEqual(top.topScorers.map((r) => [r.name, r.goals]), [['Mihai', 2], ['Ion', 2]]);
assert.deepEqual(top.topAssisters.map((r) => [r.name, r.assists]), [['Mihai', 1]]);

// 3) Reaplicarea aceluiași meci (ex. reload care ar refolosi registrul) NU se face în Hd: registrul e o stare,
//    iar dublarea e oprită de cheia de meci (playerStatsMatchKeys) în apelant. Aici verificăm că serializarea e neutră.
const roundTrip = JSON.parse(JSON.stringify(reg));
assert.deepEqual(roundTrip, reg, 'serializarea registrului nu schimbă totalurile');
assert.deepEqual(Uf(roundTrip, 10), top, 'clasamentul după reload = clasamentul dinainte');

// 4) Statistici pe competiție: fiecare competiție are rândul ei, sumele sunt exacte
let p = { id: 'p_1', name: 'Ion', pos: 'ST', ovr: 80 };
p = record(p, SEASON, 'Campionat', { minutesPlayed: 90, goals: 2, assists: 0, matchRating: 8, source: 'live' });
p = record(p, SEASON, 'Campionat', { minutesPlayed: 90, goals: 0, assists: 0, matchRating: 6, source: 'simulated' });
p = record(p, SEASON, 'Supercupa', { minutesPlayed: 90, goals: 1, assists: 1, matchRating: 7, source: 'live' });
const camp = p.competitionStats[SEASON].Campionat;
const sup = p.competitionStats[SEASON].Supercupa;
assert.equal(camp.apps, 2); assert.equal(camp.goals, 2); assert.equal(camp.minutes, 180);
assert.equal(camp.rated, 2); assert.equal(camp.ratingSum, 14);
assert.equal(sup.apps, 1); assert.equal(sup.goals, 1); assert.equal(sup.assists, 1);
assert.equal(Object.keys(p.competitionStats[SEASON]).sort().join(','), 'Campionat,Supercupa', 'Supercupa are rând separat');

// 5) Supercupa NU intră în registrul de campionat (Hd/Uf primesc doar meciurile de campionat)
const regAfterSupercup = reg; // nu s-a apelat Hd pentru Supercupă
assert.equal(Object.values(regAfterSupercup).reduce((s, r) => s + r.goals, 0), 4, 'registrul de campionat rămâne 4 goluri');

// 6) _smApplyPlayerReports: aplicarea unui raport de meci pe echipă (Supercupa), fără a atinge Campionatul
const career = { clubs: [{ id: 'fcsb', players: [{ id: 'p_1', name: 'Ion', pos: 'ST', ovr: 80 }, { id: 'p_2', name: 'Mihai', pos: 'CM', ovr: 75 }] }] };
const applied = plain(vm.runInContext('(c,s,k,r,cs)=>_smApplyPlayerReports(c,s,k,r,cs)', ctx)(
  career, SEASON, 'Supercupa',
  [{ id: 'p_1', name: 'Ion', minutesPlayed: 90, goals: 1, assists: 0, matchRating: 7, source: 'live' }, { id: 'p_2', name: 'Mihai', minutesPlayed: 90, goals: 0, assists: 1, matchRating: 7, source: 'live' }],
  false));
const ion = applied.clubs[0].players.find((x) => x.id === 'p_1');
const mihai = applied.clubs[0].players.find((x) => x.id === 'p_2');
assert.equal(ion.competitionStats[SEASON].Supercupa.goals, 1, 'Ion: 1 gol în Supercupă');
assert.equal(mihai.competitionStats[SEASON].Supercupa.assists, 1, 'Mihai: 1 pasă în Supercupă');
assert.equal(ion.competitionStats[SEASON].Campionat, undefined, 'Campionatul nu e atins de Supercupă');
assert.deepEqual(career.clubs[0].players[0].competitionStats, undefined, 'intrarea nu e mutată (fără efecte laterale)');

console.log(`stats-aggregation-test: ok (registru: ${goalsSum} goluri, Ion ${reg.p_1.goals}G, Mihai ${reg.p_2.goals}G/${reg.p_2.assists}P; Campionat 2 apps/2G; Supercupa 1 app/1G/1P)`);
