/**
 * Test de echivalență (Valul 4 — performanță măsurată).
 *
 * Optimizările din Valul 4 trebuie să nu schimbe ieșirile. Testul compară funcțiile
 * din index.html (noi) cu copiile vechi din tools/fixtures/perf-legacy-v310.js, pe
 * intrări aleatorii cu sămânță fixă (deterministe):
 *   1. _smAssignPositions — atribuirea pozițiilor (matrice de scor precalculată);
 *   2. _smScoutSort — sortarea Mercato (scor o dată per jucător, collatoare reutilizate);
 *   3. _smFoldSearch — normalizarea căutării (memoizată) + contracte ale cache-ului.
 *
 * Testul este de echivalență, nu de regresie de bug: trebuie să treacă pe codul vechi
 * și pe cel nou. Pentru codul vechi: PERF_HTML=<cale către index.html v310> node tools/perf-equivalence-test.js
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const HTML = process.env.PERF_HTML || path.join(__dirname, '..', 'public', 'index.html');
const html = fs.readFileSync(HTML, 'utf8');
const legacySrc = fs.readFileSync(path.join(__dirname, 'fixtures', 'perf-legacy-v310.js'), 'utf8');

// Extrage o funcție cu numele dat din HTML (acoladă echilibrată, ținând cont de șiruri).
function extractFn(src, name) {
  const i = src.indexOf('function ' + name + '(');
  if (i < 0) throw new Error('funcție lipsă în HTML: ' + name);
  let k = src.indexOf('{', i), depth = 0, instr = null;
  for (; k < src.length; k++) {
    const c = src[k];
    if (instr) { if (c === '\\') { k++; continue; } if (c === instr) instr = null; continue; }
    if (c === '"' || c === "'" || c === '`') instr = c;
    else if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(i, k + 1); }
  }
  throw new Error('acolade neînchise: ' + name);
}
function extractConst(src, re) {
  const m = src.match(re);
  if (!m) throw new Error('constantă lipsă în HTML: ' + re);
  return m[0];
}

// Dependențe nemodificate (pure) — luate din HTML în ambele contexte.
const DEPS = ['_smPositionRole', '_smSecondaryPositions', '_smPositionFit', '_smPositionScore', '_smReferenceBonus', 'Fn',
  '_smScoutHash', '_smScoutEstimate', '_smScoutValueEstimate'];
const depSrc = DEPS.map((n) => extractFn(html, n)).join('\n') + '\n' +
  extractConst(html, /const _SM_FCSB_XI_2026=\[[^\]]*\];/) + '\n' +
  extractConst(html, /const _SM_KNOWN_POSITIONS=\{[^\n]*?\};/) + '\n';

// Variantă „nouă” = funcțiile din HTML-ul țintă (pe codul vechi, PERF_HTML=v310, sunt cele vechi).
const optConst = (re) => { const m = html.match(re); return m ? m[0] : ''; };
const optFn = (name) => (html.includes('function ' + name + '(') ? extractFn(html, name) : '');
function ctxNew() {
  const ctx = vm.createContext({ console });
  vm.runInContext(depSrc, ctx);
  vm.runInContext([extractFn(html, '_smAssignPositions'), optFn('_smFoldSearchRaw'),
    optConst(/const _smFoldCache=new Map\(\);/), extractFn(html, '_smFoldSearch'),
    optConst(/const _smScoutCollRo=[^;]*;/), extractFn(html, '_smScoutSort')].join('\n'), ctx);
  return ctx;
}
function ctxOld() {
  const ctx = vm.createContext({ console });
  vm.runInContext(depSrc, ctx);
  vm.runInContext(legacySrc, ctx);
  return ctx;
}

// PRNG determinist (mulberry32)
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const ROLES = ['GK', 'CB', 'RB', 'LB', 'RWB', 'LWB', 'DM', 'CDM', 'CM', 'CAM', 'AM', 'RM', 'LM', 'RW', 'LW', 'ST', 'CF'];
const FCSB_NAMES = ['Ștefan Târnovanu', 'Ronny Labonne', 'Joyskim Dawa', 'André Duarte', 'Luca Stancu', 'Karlo Muhar', 'Risto Radunović', 'Aymen Boutoutaou', 'David Miculescu', 'Meriton Korenica', 'Denis Drăguș'];
const NAME_POOL = ['Ștefan Ionescu', 'Ştefan Ionescu', 'ionescu', 'Ionescu', 'Ñandú Pérez', 'Zoë Ærø', 'Öztürk', 'Ødegaard', 'Łukasz', 'Đorđe', 'Ärzte', 'ß Müller', 'İsmail', 'ıskender', 'Ana-Maria Ștefănescu', 'Ana Maria', 'Țigan', 'Țigan', 'Ariel Ortega'];

function makePlayers(r, count, withFcsbNames) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const p = {
      id: r() < 0.08 ? undefined : (r() < 0.5 ? `p${Math.floor(r() * 40)}` : Math.floor(r() * 50)),
      name: withFcsbNames && r() < 0.5 ? FCSB_NAMES[Math.floor(r() * FCSB_NAMES.length)] : NAME_POOL[Math.floor(r() * NAME_POOL.length)],
      pos: ROLES[Math.floor(r() * ROLES.length)],
      ovr: Math.floor(r() * 50) + 40,
      age: Math.floor(r() * 25) + 16,
      value: r() < 0.1 ? 0 : (r() < 0.05 ? -5 : Math.floor(r() * 30) * 100000),
      originType: r() < 0.25 ? 'free' : 'market',
      injuredWeeks: r() < 0.1 ? 2 : 0,
      suspendedMatches: 0,
    };
    if (r() < 0.8) p.fitness = Math.floor(r() * 50) + 50;
    if (r() < 0.8) p.morale = Math.floor(r() * 60) + 40;
    if (r() < 0.5) p.secondaryPositions = [ROLES[Math.floor(r() * ROLES.length)]];
    out.push(p);
  }
  return out;
}

// --- 1) _smAssignPositions: aceleași atribuiri pe 2000 de cazuri -------------
{
  const A = ctxOld(), B = ctxNew();
  const r = rng(20260102);
  for (let c = 0; c < 2000; c++) {
    const nSlots = r() < 0.9 ? 11 : 1 + Math.floor(r() * 11);
    const slots = Array.from({ length: nSlots }, () => ({ role: ROLES[Math.floor(r() * ROLES.length)] }));
    const players = makePlayers(r, Math.floor(r() * 30), r() < 0.5);
    const clubId = r() < 0.5 ? 'fcsb' : 'other';
    const formation = r() < 0.7 ? '4-2-3-1' : '4-4-2';
    const requiredId = players.length && r() < 0.2 ? players[0].id : null;
    const args = [players, slots, requiredId, clubId, formation];
    const want = vm.runInContext('(a,b,c,d,e)=>_smAssignPositions(a,b,c,d,e)', A)(...args);
    const got = vm.runInContext('(a,b,c,d,e)=>_smAssignPositions(a,b,c,d,e)', B)(...args);
    const norm = (res) => JSON.stringify(res.map((p) => (p ? { id: p.id, name: p.name } : null)));
    assert.equal(norm(got), norm(want), `atribuire diferită în cazul ${c}`);
  }
}

// --- 2) _smScoutSort: aceeași ordine (inclusiv legături) pe 1500 de cazuri ----
{
  const A = ctxOld(), B = ctxNew();
  const r = rng(77);
  const keys = ['age', 'value', 'ovr', 'nume-invalid'];
  for (let c = 0; c < 1500; c++) {
    const n = c < 20 ? c % 3 : Math.floor(r() * 60);
    const players = makePlayers(r, n, false).map((p, idx) => ({ ...p, _idx: idx }));
    const salt = Math.floor(r() * 1000);
    const known = (p) => ((p && p._idx) + salt) % 3 !== 0; // aceeași funcție în ambele variante
    const key = keys[Math.floor(r() * keys.length)];
    const dir = r() < 0.5 ? 'asc' : 'desc';
    const season = r() < 0.5 ? '2026/2027' : '';
    const level = 1 + Math.floor(r() * 3);
    const before = JSON.stringify(players);
    const f = (ctx) => vm.runInContext('(ps,k,d,kn,s,l)=>_smScoutSort(ps,k,d,kn,s,l)', ctx);
    // serializare: array-urile din vm au alt realm (prototip diferit), deci nu comparăm direct
    const want = JSON.stringify(f(A)(players, key, dir, known, season, level).map((p) => p._idx));
    const got = JSON.stringify(f(B)(players, key, dir, known, season, level).map((p) => p._idx));
    assert.equal(got, want, `ordine diferită în cazul ${c} (${key}/${dir}, n=${n})`);
    assert.equal(JSON.stringify(players), before, 'sortarea nu trebuie să modifice lista de intrare');
  }
}

// --- 3) _smFoldSearch: aceleași șiruri normalizate + contracte ale cache-ului --
{
  const A = ctxOld(), B = ctxNew();
  const r = rng(4242);
  const chars = 'aAbBșȘțȚăĂâÂîÎşŞţŢßıİøØłŁđĐðÐæÆœŒþÞöÖüÜéÉ ñÑ-\u0301\u0308zZ';
  const fold = (ctx) => vm.runInContext('(v)=>_smFoldSearch(v)', ctx);
  const foldA = fold(A), foldB = fold(B);
  const inputs = [null, undefined, 0, 12, '', ' ', 'Ștefan'];
  for (let c = 0; c < 3000; c++) {
    const len = Math.floor(r() * 12);
    let s = '';
    for (let k = 0; k < len; k++) s += chars[Math.floor(r() * chars.length)];
    inputs.push(s);
  }
  for (const v of inputs) {
    assert.equal(foldB(v), foldA(v), `normalizare diferită pentru ${JSON.stringify(v)}`);
  }
  // contract cache: a doua apelare cu aceeași intrare dă același rezultat
  for (const v of inputs.slice(0, 200)) assert.equal(foldB(v), foldB(v));
  // contract cache: dimensiune mărginită (≤ 4000 intrări); există doar în varianta nouă
  if (vm.runInContext("typeof _smFoldCache !== 'undefined'", B)) {
    for (let k = 0; k < 5000; k++) foldB('cheie-' + k);
    const size = vm.runInContext('_smFoldCache.size', B);
    assert.ok(size <= 4000, 'cache-ul de normalizare trebuie să rămână mărginit, are ' + size);
  }
}

console.log('perf-equivalence-test: ok (' + (HTML.includes('fixtures') ? 'fixture' : path.relative(process.cwd(), HTML)) + ')');
