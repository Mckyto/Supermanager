// v10.55.309 — ID-uri de jucător unice după reîncărcare.
// Contorul Vc (Wf) pornește de la 1001 la fiecare încărcare de pagină; jucătorii generați
// la rollover-ul de sezon (_smVeteranFreeAgents) trebuie să primească ID-uri care nu există deja în salvare.
// Test pe codul real extras din public/index.html (vm), cu o salvare reală ca intrare.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'), 'utf8');

// Extrage o funcție de nivel superior după nume (potrivire de acolade, parametrii sunt între „(” și „){”).
function fnSrc(name) {
  const i = html.indexOf('function ' + name + '(');
  assert(i >= 0, `lipsește ${name} în bundle`);
  let depth = 0;
  for (let j = html.indexOf('){', i) + 1; j < html.length; j += 1) {
    if (html[j] === '{') depth += 1;
    else if (html[j] === '}') { depth -= 1; if (depth === 0) return html.slice(i, j + 1); }
  }
  throw new Error(`nu găsesc sfârșitul lui ${name}`);
}

// O „sesiune” = contextul paginii după o încărcare (contorul pornește din nou).
const session = () => {
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext('let Vc=1e3;' + fnSrc('Wf') + ';' + fnSrc('_smSyncPlayerIdCounter'), ctx);
  return ctx;
};
const create = (ctx, name) => vm.runInContext(`Wf({name:${JSON.stringify(name)},number:9,pos:"CM",role:"CM",age:25,ovr:70,clubId:"x"})`, ctx);
const sync = (ctx, data) => vm.runInContext('_smSyncPlayerIdCounter(data)', Object.assign(ctx, { data }));

// 1) Sesiunea inițială: 539 de jucători (ca datasetul), toți în salvare
const s1 = session();
const saved = Array.from({ length: 539 }, (_, k) => create(s1, 'Jucător ' + k));
assert.equal(saved[538].id, 'p_1539');

// 2) Reîncărcare: context nou, salvarea e încărcată, apoi se generează un jucător nou
const s2 = session();
sync(s2, { clubs: [{ players: saved }], marketPool: [] });
const fresh = create(s2, 'Veteran nou');
const existing = new Set(saved.map((p) => p.id));
assert(!existing.has(fresh.id), `ID duplicat după reîncărcare: ${fresh.id}`);
assert.equal(fresh.id, 'p_1540', 'noul ID trebuie să continue după cel mai mare ID existent');

// 3) Fără sincronizare (comportamentul vechi) ID-ul ar fi p_1001 — demonstrat, nu doar presupus
const s3 = session();
assert.equal(create(s3, 'Fără sincronizare').id, 'p_1001', 'reproducerea bug-ului: fără sync, contorul repornește');

// 4) Salvare reală (v10.55.308): ID-urile existente nu se schimbă, noul ID e peste maximul din salvare
const save = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'slot1-308.json'), 'utf8'));
const career = save.career || save;
const s4 = session();
const before = [];
(function walk(o) {
  if (o && typeof o === 'object') {
    if (typeof o.id === 'string' && /^p_\d+$/.test(o.id)) before.push(o.id);
    for (const v of Object.values(o)) walk(v);
  }
})(career);
const maxExisting = Math.max(...before.map((id) => Number(id.slice(2))));
sync(s4, career);
const next = create(s4, 'Veteran după salvare real');
assert(!before.includes(next.id), `ID duplicat în salvarea reală: ${next.id}`);
assert.equal(Number(next.id.slice(2)), maxExisting + 1, 'noul ID = maxim + 1');

console.log(`player-id-test: ok (${before.length} ID-uri în salvarea reală, maxim p_${maxExisting}, nou ${next.id})`);
