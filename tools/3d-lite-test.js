const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('public/index.html','utf8');
// --- helperii 3D + sim, extrasi din joc (de la _SM_LITE_KEY pana la lA) ---
// Din v10.55.292 nu mai exista buton "3D Lite": setarile Lite sunt baza
// modului 3D unic. Helperii raman (detectie device slab + preferinta veche
// persistata, folosita acum ca "nu urca niciodata la umbre").
const hStart=html.indexOf('const _SM_LITE_KEY='),hEnd=html.indexOf('function lA(',hStart);
assert(hStart>=0&&hEnd>hStart);
const fakeWindow={localStorage:{_v:{},getItem(k){return this._v[k]??null},setItem(k,v){this._v[k]=String(v)}}};
const fakeNav={devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16};
const fakeDoc={createElement(){return{getContext(){return null}}}};
const api=(new Function('window','navigator','document',html.slice(hStart,hEnd)+';return {def:_sm3DLiteDefault,stored:_sm3DLiteStored,on:_sm3DLiteOn,set:_sm3DLiteSet,budget:_smSimBudget,subticks:_smSimSubticks,shadowLive:_smShadowLive,pixel:_sm3DPixelRatio}'))(fakeWindow,fakeNav,fakeDoc);
// --- detectie device slab (baza modului 3D unic) ---
assert.equal(api.def({devicePixelRatio:3,hardwareConcurrency:8,deviceMemory:16},""),true,'DPR mare => baza Lite');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:2,deviceMemory:16},""),true,'putine nuclee => baza Lite');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:2},""),true,'memorie mica => baza Lite');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16},"Intel(R) UHD Graphics 620"),true,'GPU integrat Intel => baza Lite');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16},"Mali-G78"),true,'GPU mobil Mali => baza Lite');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16},"ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device)"),true,'randare software => baza Lite');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16},"Apple M1"),false,'Apple Silicon nu e baza Lite automat');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16},"NVIDIA GeForce RTX 4060"),false,'GPU dedicat nu e baza Lite automat');
assert.equal(api.def({devicePixelRatio:1,hardwareConcurrency:8,deviceMemory:16},""),false,'desktop puternic nu e baza Lite automat');
// --- preferinta veche persistata (migrare): "1" blocheaza urcarea la umbre ---
assert.equal(api.stored(),null);assert.equal(api.on(),false);
api.set(true);assert.equal(api.stored(),true);assert.equal(api.on(),true);
fakeNav.devicePixelRatio=3;assert.equal(api.on(),true,'preferinta veche "1" ramane');
api.set(false);assert.equal(api.stored(),false);assert.equal(api.on(),false,'preferinta veche "0" ramane oprit chiar pe device slab');
fakeNav.devicePixelRatio=1;api.set(true);assert.equal(api.on(),true);
// --- pixelRatio in baza Lite: maxim 1 ---
assert.equal(api.pixel(0,3,true),1);assert.equal(api.pixel(1,2,true),1);assert.equal(api.pixel(2,3,true),.85,'treapta 2 era deja sub 1');
assert.equal(api.pixel(2,3),.85);assert.equal(api.pixel(0,1.5),1.35,'full isi pastreaza valorile');
// --- buget sim + subtick-uri ---
assert.ok(Math.abs(api.budget(.0167,1)-.0167)<1e-9);assert.ok(Math.abs(api.budget(.0167,8)-.1336)<1e-9);
assert.equal(api.budget(.05,8),.4,'8x la 20fps nu mai e plafonat la .128');
assert.equal(api.budget(.05,1),.05);assert.equal(api.budget(1,8),.5,'plafon anti-spirala .5s/cadru');
assert.equal(api.subticks(.4),50);assert.equal(api.subticks(.0167),3);assert.equal(api.subticks(.5),63);assert.equal(api.subticks(0),1);
// --- ritmul ceasului: minute de joc pe secunda reala ---
const rate=(fps,speed)=>fps*api.budget(Math.min(1/fps,.05),speed)*.95;
const near=(a,b,tol)=>Math.abs(a-b)<=tol;
assert.ok(near(rate(60,1),.95,.01),'1x la 60fps: ~95s pentru un meci de 90 min');
assert.ok(near(rate(60,8),7.6,.1),'8x la 60fps: ~12s pentru un meci');
assert.ok(near(rate(20,8),7.6,.1),'8x la 20fps: tot ~7.6 min/s, nu ~2.4 ca inainte');
assert.ok(near(rate(20,1),.95,.01),'1x la 20fps: neschimbat');
assert.ok(near(rate(20,8)/rate(20,1),8,.01),'raportul 8x/1x ramane 8 la 20fps');
assert.ok(near(rate(10,8)/rate(10,1),8,.01),'raportul 8x/1x ramane 8 la 10fps');
// --- umbre: doar in fazele cu miscare ---
for(const p of['LIVE','SET_PIECE','GOAL_CELEBRATION','KICKOFF','OUT_BEAT','VAR_CHECK','PENALTY_SHOOTOUT'])assert.equal(api.shadowLive(p),true,p);
for(const p of['HALFTIME','FULLTIME'])assert.equal(api.shadowLive(p),false,p);
// --- un singur mod 3D: cablare in HTML ---
for(const frag of['sm2627_3d_lite_v1','Q.shadowMap.autoUpdate=!1','mapSize.set(1024,1024)','crowdPlacements:_crowd','x.filter((_,_i)=>_i%2===0)','!_lite&&!_SM_SLOW','_SM_SIM_MAX_PER_FRAME=.5','_smSimBudget(n,t)','Z.fog=new i0("#060f1e",_lite?.005:.0026)','Q.shadowMap.needsUpdate=_smShadowLive(ht.phase)','_lite=_q3d==="low"||_q3d==="medium"','_pref=_sm3DLiteStored()','_allowUp=_pref!==true','_fastT>=5','if(!_up&&_allowUp&&_fastT>=5){_up=true;_smQUp=1,_shWant=true','Z.fog.density=_up?(_nx===0?.0026:_nx===1?.0034:.0042):.005','children:"🎥 3D"','followSide:_},"3d-"+_smQKey)'])assert(html.includes(frag),'lipseste: '+frag);
// --- ce NU mai exista: butonul Lite separat si cablarea lui ---
for(const gone of['🪶 3D Lite','🎥 3D Live','[_smLite,_smSetLite]=Xe.useState(()=>_sm3DLiteOn())','lite:_smLite','"3d-lite"','onLiteAuto','_probeW','_liteProbed','lite:liteProp','_smLite'])assert(!html.includes(gone),'ar fi trebuit sa dispara: '+gone);
assert(!html.includes(',s,.128)'),'plafonul vechi .128 a disparut din motor');
assert(!html.includes('mapSize.set(2048,2048)'),'harta de umbre 2048 a disparut');
assert(html.includes('const[Le,te]=Xe.useState(initialView==="3d"?"3d":"2d")'),'2D ramane vederea implicita; 3D doar cand meciul e cerut explicit (initialView)');
for(const btn of['"📐 2D Tactic"','"🎥 3D"','"📻 Radio Live"'])assert(html.includes(btn),'lipseste butonul de vedere: '+btn);
console.log('  ✓ 3D unic: un singur buton 3D cu setari Lite ca baza, urcare la umbre doar dupa FPS bun sustinut, preferinta veche migrata');
