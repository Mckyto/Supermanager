// Atributele unui jucător nu trebuie să fie identice doar pentru că poziția și OVR-ul coincid.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{launch}=require('./dom-harness'),resolveSupercup=require('./resolve-supercup-fixture');
const html=fs.readFileSync(path.join(__dirname,'../public/index.html'),'utf8');
const start=html.indexOf('function Wf('),end=html.indexOf('const L2=[',start);
assert(start>0&&end>start,'generatorul Wf nu a fost găsit');
const Wf=new Function('let Vc=1e3;'+html.slice(start,end)+';return Wf;')();
const ATTRS=['pac','sho','pas','dri','def','phy'];
const make=(name,pos,ovr)=>Wf({name,number:1,pos,role:pos,age:25,nat:'ROU',ovr,clubId:'test'});
const tuple=p=>ATTRS.map(k=>p[k]).join('|');

// doi jucători diferiți, aceeași poziție și același OVR, trebuie să difere la atribute
const a=make('Andrei Popescu','MF',75),b=make('Mihai Ionescu','MF',75);
assert.equal(a.ovr,75,'OVR-ul rămâne cel cerut');assert.equal(b.ovr,75);
assert.notEqual(tuple(a),tuple(b),'doi mijlocași de 75 OVR nu au aceleași șase atribute');

// variația e mică: fiecare atribut stă în intervalul de joc
for(const p of [a,b]) for(const k of ATTRS) assert(p[k]>=35&&p[k]<=96,`${k}=${p[k]} în intervalul 35..96`);

// pe tot lotul generat: nicio pereche de jucători diferiți cu aceeași poziție și OVR nu are atribute identice
const names=['Andrei Popescu','Mihai Ionescu','Ștefan Târnovanu','Denis Drăguș','Aymen Boutoutaou','David Miculescu','Ronny Labonne','Meriton Korenica','Alexandru Buziuc','Ionuț Nedelcearu','Vlad Chiricheș','Risto Radunović','Cristian Manea','Octavian Popescu','Florin Tănase','Darius Olaru','Bogdan Țucudean','Ianis Stoica','Robert Moldoveanu','Cătălin Itu'];
const positions=['GK','DF','MF','FW'],seen=new Map();
for(const pos of positions)for(const ovr of [58,64,70,75,82])for(const name of names){
  const p=Wf({name,number:1,pos,role:pos,age:26,nat:'ROU',ovr,clubId:'test'});
  const key=`${pos}|${ovr}`,t=tuple(p);
  assert(!seen.has(`${key}|${t}`),`${name} are atributele identice cu ${seen.get(`${key}|${t}`)} la ${key}`);
  seen.set(`${key}|${t}`,name);
}

(async()=>{
  const app=await launch();
  try{
    assert(app.click(/Semnează Contractul/));await resolveSupercup(app);await app.sleep(300);
    const career=JSON.parse(app.window.localStorage.getItem('sm2627_career_slot_1'));
    let checked=0;
    for(const club of career.clubs||[])for(const player of club.players||[]){
      assert(Array.isArray(ATTRS.map(k=>player[k])),'jucătorul are atributele numerice');
      checked+=1;
      for(const k of ATTRS) assert(Number.isFinite(player[k]),`${player.name}: ${k} e numeric`);
    }
    assert(checked>100,`loturile generate au jucători (${checked})`);
    // duplicate reale în datele jocului
    const byPosOvr=new Map();
    for(const club of career.clubs||[])for(const player of club.players||[]){
      const key=`${player.linePos}|${player.ovr}`,t=tuple(player);
      const prev=byPosOvr.get(`${key}|${t}`);
      assert(!prev,`${player.name} (${club.name}) are aceleași atribute ca ${prev} la ${key}`);
      byPosOvr.set(`${key}|${t}`,`${player.name} (${club.name})`);
    }
    assert.deepEqual(app.errors,[]);
    console.log(`  ✓ atributele diferă între jucători cu aceeași poziție și OVR (${checked} jucători verificați)`);
  }finally{app.close()}
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)});
