// Rezolvă o decizie deja generată, când testul urmărește alte mecanici.
const assert=require('node:assert/strict');
module.exports=async function resolveStory(app){
 const key='sm2627_career_slot_1',state=JSON.parse(app.window.localStorage.getItem(key)||'null');if(!state?.pendingStoryEvent)return;
 for(let i=0;i<30&&!app.document.querySelector('[data-sm-vn-choices]');i++){const next=[...app.document.querySelectorAll('button')].find(b=>/Afișează tot|Continuă dialogul/.test(b.textContent));if(next)next.click();await app.sleep(80)}
 const choice=[...app.document.querySelectorAll('[data-sm-vn-choice]')].find(b=>!b.disabled);assert(choice,'decizie contextuală disponibilă');choice.click();await app.sleep(150);assert(app.click(/Înregistrează Consecințele/));await app.sleep(250);
};
