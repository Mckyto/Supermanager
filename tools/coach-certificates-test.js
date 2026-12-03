const resolveSupercup=require('./resolve-supercup-fixture');
const assert=require('node:assert/strict'),fs=require('node:fs'),{launch}=require('./dom-harness');
const html=fs.readFileSync('public/index.html','utf8'),start=html.indexOf('const _SM_COACH_CERTIFICATES='),end=html.indexOf('function _SmCoachCertificates(',start);assert(start>=0&&end>start);
const api=new Function(html.slice(start,end)+';return {state:_smCoachCertificateState,claim:_smClaimCoachCertificate}')();
const career={season:'2026/2027',currentRound:20,careerStats:{matches:30,w:12}},snapshot=JSON.stringify(career);assert.equal(api.claim(career,'elite'),career);assert.equal(api.claim(career,'fake'),career);
let result=api.claim(career,'foundation');assert.equal(JSON.stringify(career),snapshot);assert.equal(result.coachCertificates[0].matches,30);assert.equal(result.coachCertificates[0].wins,12);assert.equal(api.claim(result,'foundation'),result);result=api.claim(result,'advanced');result=api.claim(result,'elite');assert.equal(result.coachCertificates.length,3);assert.equal(api.state({...result,careerStats:{matches:0,w:0}}).filter(x=>x.earned).length,3);
const low={careerStats:{matches:4,w:8}};assert.equal(api.state(low)[0].currentWins,4);assert.equal(api.claim(low,'foundation'),low);assert.equal(api.state({})[0].currentMatches,0);assert.equal(api.claim({careerStats:{matches:'30',w:'30'}},'foundation').coachCertificates,undefined);
console.log('  ✓ certificările cer praguri reale, în ordine, și rămân după resetul sezonului');
const KEY='sm2627_career_slot_1',read=app=>JSON.parse(app.window.localStorage.getItem(KEY)||'null');
// Interfața pentru această funcție a fost retrasă; compatibilitatea datelor este verificată mai sus și în retired-optional-features-test.js.
