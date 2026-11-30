import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

class Element{
 constructor(){this.children=[];this.value='';this.disabled=false;this.textContent='';}
 replaceChildren(){this.children=[];}
 append(child){this.children.push(child);}
}
const employees=[
 {id:'a',name:'Альфа',city:'ОП 1'},
 {id:'b',name:'Бета',city:'ОП 2'},
 {id:'c',name:'Гамма',city:'ОП 3'}
];
async function setup(){
 const elements={},handlers={},calls=[];
 let accept=true,fail=false;
 const context=vm.createContext({
  state:{year:2026},hero:html=>{for(const [,id] of html.matchAll(/id="([^"]+)"/g))elements[id]=new Element();},
  document:{getElementById:id=>elements[id],createElement:()=>new Element()},
  act:fn=>fn,bind:(id,fn)=>handlers[id]=fn,confirm:()=>accept,
  api:async(path,payload)=>{calls.push({path,payload:JSON.parse(JSON.stringify(payload))});if(path==='search')return {employees};if(fail)throw Error('Ошибка сервера');return {ok:true};},
  refresh:async()=>calls.push({path:'refresh'})
 });
 vm.runInContext(await readFile('static/vote-ui.js','utf8'),context);
 vm.runInContext('renderVoteForm()',context);
 return {elements,handlers,calls,context,setAccept:v=>accept=v,setFail:v=>fail=v};
}
async function search(env,slot,text='а'){
 env.elements['candidate-'+slot].value=text;
 await env.elements['candidate-'+slot].oninput();
}
function select(env,slot,name){
 const button=env.elements['suggestions-'+slot].children.find(b=>b.textContent.startsWith(name+' · '));
 assert.ok(button,'Candidate must be available: '+name);button.onclick();
}
test('three fields exclude choices made in any other field and release edited choices',async()=>{
 const env=await setup();
 assert.ok(env.elements.vote.disabled);
 await search(env,0);await search(env,1);await search(env,2);
 select(env,0,'Альфа');
 for(const slot of [1,2])assert.ok(!env.elements['suggestions-'+slot].children.some(b=>b.textContent.startsWith('Альфа · ')));
 select(env,1,'Бета');
 assert.ok(!env.elements['suggestions-2'].children.some(b=>b.textContent.startsWith('Бета · ')));
 select(env,2,'Гамма');
 assert.equal(env.elements.voteProgress.textContent,'Выбрано: 3 из 3');
 assert.equal(env.elements.vote.disabled,false);
 await search(env,0,'новый поиск');
 assert.ok(env.elements.vote.disabled);
 await search(env,1);
 assert.ok(env.elements['suggestions-1'].children.some(b=>b.textContent.startsWith('Альфа · ')));
 assert.ok(!env.elements['suggestions-1'].children.some(b=>b.textContent.startsWith('Гамма · ')));
});
test('all choices submit together once, cancellation and errors preserve the form',async()=>{
 const env=await setup();
 for(const [i,name] of ['Альфа','Бета','Гамма'].entries()){await search(env,i);select(env,i,name);}
 env.setAccept(false);await env.handlers.vote();
 assert.equal(env.calls.filter(c=>c.path==='vote').length,0);
 env.setAccept(true);env.setFail(true);
 await assert.rejects(env.handlers.vote(),/Ошибка сервера/);
 assert.equal(env.elements.vote.disabled,false);
 assert.ok([0,1,2].every(i=>!env.elements['candidate-'+i].disabled));
 env.setFail(false);await env.handlers.vote();await env.handlers.vote();
 const votes=env.calls.filter(c=>c.path==='vote');
 assert.equal(votes.length,2); // failed request plus one successful request
 assert.deepEqual(votes[1].payload,{candidates:['a','b','c']});
 assert.equal(env.calls.at(-1).path,'refresh');
 assert.ok(env.elements.vote.disabled);
});
test('outdated search responses cannot replace newer results',async()=>{
 const env=await setup(),pending=[];
 env.context.api=()=>new Promise(resolve=>pending.push(resolve));
 const input=env.elements['candidate-0'];input.value='old';const old=input.oninput();
 input.value='new';const newer=input.oninput();
 pending[1]({employees:[employees[1]]});await newer;
 pending[0]({employees:[employees[0]]});await old;
 assert.equal(env.elements['suggestions-0'].children.length,1);
 assert.ok(env.elements['suggestions-0'].children[0].textContent.startsWith('Бета · '));
});
