import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
test('turnout cards render current counts and handle unavailable data',async()=>{
 const context=vm.createContext({esc:v=>String(v),year:2026});
 vm.runInContext(await readFile('static/season-ui.js','utf8'),context);
 const html=vm.runInContext('turnoutCards({eligible:168,voted:1,pending:167,turnout:1})',context);
 assert.equal((html.match(/class="turnout-card"/g)||[]).length,4);
 for(const label of ['Допущены','Проголосовали','Ожидаются','Явка','168','167','1%'])assert.ok(html.includes(label));
 assert.ok(vm.runInContext('turnoutCards(null)',context).includes('временно недоступна'));
});
test('season controls distinguish code revocation and full restart',async()=>{
 const context=vm.createContext({year:2026});
 vm.runInContext(await readFile('static/season-ui.js','utf8'),context);
 const html=vm.runInContext('seasonControls()',context);
 assert.ok(html.includes('Обнулить коды'));
 assert.ok(html.includes('Обнулить счётчики'));
 assert.ok(html.includes('Начать сезон заново'));
 assert.ok(html.toLowerCase().includes('резервный снимок'));
});
test('counter reset refreshes the selected season only after the server succeeds',async()=>{
 const source=await readFile('static/season-ui.js','utf8');
 for(const outcome of ['cancel','success','failure']){
  const calls=[],buttons=Object.fromEntries(['resetCounters','restartSeason','revokeSeasonCodes'].map(id=>[id,{disabled:false,isConnected:true}]));
  const handlers={};
  const context=vm.createContext({
   year:2027,bind:(id,fn)=>handlers[id]=fn,
   document:{getElementById:id=>buttons[id]},
   confirm:message=>{assert.ok(message.includes('2027'));assert.ok(message.includes('голоса и коды'));return outcome!=='cancel';},
   api:async(path,payload)=>{
    calls.push(path);
    assert.equal(payload.year,2027);
    assert.equal(payload.confirm,'ПЕРЕЗАПУСК 2027');
    assert.ok(Object.values(buttons).every(b=>b.disabled));
    if(outcome==='failure')throw Error('Server failed');
   },
   refresh:async()=>calls.push('refresh'),
   alert:()=>calls.push('alert')
  });
  vm.runInContext(source,context);vm.runInContext('bindSeasonControls()',context);
  if(outcome==='failure')await assert.rejects(handlers.resetCounters(),/Server failed/);
  else await handlers.resetCounters();
  assert.deepEqual(calls,outcome==='cancel'?[]:outcome==='failure'?['restart-season']:['restart-season','refresh','alert']);
  assert.ok(Object.values(buttons).every(b=>!b.disabled));
  assert.equal(handlers.resetCounters,handlers.restartSeason);
 }
});
