const assert=require('node:assert/strict'),fs=require('node:fs');
const html=fs.readFileSync('public/index.html','utf8');
// Extrage _smVNChoiceInsight (previzualizarea) și Rx (rezolvarea alegerii) din bundle.
const insightStart=html.indexOf('function _smVNChoiceInsight('),insightEnd=html.indexOf('function nh(',insightStart);
assert(insightStart>=0&&insightEnd>insightStart);
const rxStart=html.indexOf('function Rx(a,e){'),rxEnd=html.indexOf('const mo=[',rxStart);
assert(rxStart>=0&&rxEnd>rxStart);
const {insight,resolve}=new Function(html.slice(rxStart,rxEnd)+';'+html.slice(insightStart,insightEnd)+';return {insight:_smVNChoiceInsight,resolve:Rx}')();
// Etichetele românești pe care previzualizarea trebuie să le folosească.
const effectLabels={boardConf:'Conducere',lockerCohesion:'Vestiar',fanSupport:'Suporteri',stress:'Stres',energy:'Energie',reputation:'Reputație',charisma:'Carismă',tactical:'Tactică',tacticalBoost:'Tactică',personalCash:'Cont personal',clubBudget:'Buget club',budget:'Buget club',squadMorale:'Moral lot',squadFitness:'Condiție lot',matchBonus:'Meciul următor',u21Morale:'Moral U21'};
const mutLabels={moraleDelta:'Moral',ovrDelta:'OVR',ovrPermanentDelta:'OVR permanent',shoDelta:'Finalizare',pasDelta:'Pase',driDelta:'Dribling',defDelta:'Apărare',pacDelta:'Viteză',phyDelta:'Fizic',fitnessDelta:'Condiție',aggressionDelta:'Agresivitate',energyDelta:'Energie',injureWeeks:'Accidentare',suspendMatches:'Suspendare',moveToBench:'Pe bancă',restThisMatch:'Odihnă în meci',makePenaltyTaker:'Executant penalty'};
// 1. Cazul din raportul de playtest: lauda portarului arată un efect, dar rezultatul adaugă altele.
const gkChoice={label:'Laudă-l public pe portar',pressStance:'protect_squad',effects:{lockerCohesion:4},outcomes:[
 {weight:70,statBias:'charisma',tone:'positive',title:'REFLEXE DE ZID',text:'Portarul intră în meci cu siguranță maximă!',effects:{squadMorale:4,matchBonus:.9},playerMutation:{moraleDelta:14,ovrDelta:4},playerNote:'+4 OVR Portar'},
 {weight:30,statBias:'risk',tone:'mixed',title:'ATACANȚII ADVERȘI ÎL PROVOACĂ',text:'Declarația i-a ambiționat și pe trăgătorii adverși.',effects:{matchBonus:.4},playerMutation:{moraleDelta:5,ovrDelta:1}}]};
const gk=insight(gkChoice,'Târnovanu');
assert(gk&&gk.random===true);
assert(gk.base.some(t=>/Vestiar \+4/.test(t)),'efectul de bază lipsește din previzualizare');
assert(gk.possible.some(t=>/Meciul următor \+0\.4…\+0\.9/.test(t)),'intervalul bonusului de meci lipsește din previzualizare');
assert(gk.possible.some(t=>/Moral lot \+4/.test(t)),'efectul de moral al deznodământului lipsește din previzualizare');
assert(gk.possible.some(t=>/Târnovanu: OVR \+1…\+4/.test(t)),'intervalul OVR al jucătorului lipsește din previzualizare');
assert(gk.possible.some(t=>/Târnovanu: Moral \+5…\+14/.test(t)),'intervalul de moral al jucătorului lipsește din previzualizare');
// Fiecare deznodământ posibil, rezolvat pe rând, trebuie să aibă toate efectele în previzualizare.
const career={manager:{charisma:55,tactical:60},lockerCohesion:65},realRandom=Math.random;
try{
 for(let step=0;step<200;step++){Math.random=()=>step/200;const out=resolve(gkChoice,career);
  const preview=[...gk.base,...gk.possible].join(' • ');
  for(const key of Object.keys(out.mergedEffects))assert(preview.includes(effectLabels[key]),`efectul aplicat ${key} lipsește din previzualizare`);
  if(out.playerMutation)for(const key of Object.keys(out.playerMutation))if(key!=='note')assert(preview.includes(mutLabels[key]),`mutația aplicată ${key} lipsește din previzualizare`);}
}finally{Math.random=realRandom}
// 2. Opțiune deterministă, fără deznodăminte: previzualizarea arată efectele și nu pretinde aleatoriu.
const det=insight({label:'Discurs rece',effects:{boardConf:3,fanSupport:-2}});
assert(det&&det.random===false&&det.possible.length===0);
assert.deepEqual(det.base,['Conducere +3','Suporteri -2']);
assert.equal(insight({label:'Fără efecte'}),null);
assert.equal(insight(null),null);
// 3. Toate subiectele reale de conferință din joc: niciun efect aplicat nu lipsește din previzualizare.
const moStart=html.indexOf('const mo=[');assert(moStart>=0);
let i=moStart+'const mo='.length,depth=0,str=null,esc=false;
for(;i<html.length;i++){const c=html[i];if(str){if(esc)esc=false;else if(c==='\\')esc=true;else if(c===str)str=null;continue}if(c==="'"||c==='"'||c==='`'){str=c;continue}if(c==='['||c==='{')depth++;else if(c===']'||c==='}'){depth--;if(depth===0){i++;break}}}
const topics=new Function(html.slice(moStart,i)+';return mo')();
assert(topics.length>0);
let options=0,outcomes=0;
for(const topic of topics)for(const option of topic.options||[]){options++;
 const info=insight(option,'Jucător Test');
 assert(info,`${topic.id}: opțiunea fără previzualizare`);
 const preview=[...info.base,...(info.possible||[])].join(' • ');
 assert.equal(info.random,Array.isArray(option.outcomes)&&option.outcomes.length>0);
 for(const outcome of option.outcomes||[]){outcomes++;
  for(const key of Object.keys(outcome.effects||{})){assert(effectLabels[key],`${topic.id}: efect fără etichetă în previzualizare: ${key}`);assert(preview.includes(effectLabels[key]),`${topic.id}: efectul ${key} lipsește din previzualizare`)}
  for(const key of Object.keys(outcome.playerMutation||{})){assert(mutLabels[key],`${topic.id}: mutație fără etichetă în previzualizare: ${key}`);assert(preview.includes(mutLabels[key]),`${topic.id}: mutația ${key} lipsește din previzualizare`)}}
 if(option.playerMutation)for(const key of Object.keys(option.playerMutation)){assert(mutLabels[key],`${topic.id}: mutație de opțiune fără etichetă: ${key}`);if((option.outcomes||[]).some(o=>!o.playerMutation))assert(preview.includes(mutLabels[key]),`${topic.id}: mutația de opțiune ${key} lipsește din previzualizare`)}
 // Rezolvarea reală (cu aleatoriu scanat) nu poate produce un efect absent din previzualizare.
 const seen=new Set();
 try{for(let step=0;step<200;step++){Math.random=()=>step/200;const out=resolve(option,career);if(seen.has(out.outcomeTitle))continue;seen.add(out.outcomeTitle);
  for(const key of Object.keys(out.mergedEffects))assert(preview.includes(effectLabels[key]),`${topic.id}: efectul rezolvat ${key} lipsește din previzualizare`);
  if(out.playerMutation)for(const key of Object.keys(out.playerMutation))if(key!=='note')assert(preview.includes(mutLabels[key]),`${topic.id}: mutația rezolvată ${key} lipsește din previzualizare`);}}finally{Math.random=realRandom}
 assert.equal(seen.size,(option.outcomes||[]).length,`${topic.id}: nu toate deznodămintele sunt accesibile`);}
console.log(`  ✓ previzualizarea conferinței listează toate efectele posibile (${topics.length} subiecte, ${options} opțiuni, ${outcomes} deznodăminte)`);
