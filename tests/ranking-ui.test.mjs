import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile('static/season-ui.js','utf8');
test('organizer sees current candidate totals and an export button before closing',()=>{
 const context=vm.createContext({year:2027,data:{status:'open',ranking:[{name:'Лидер',city:'Киров',votes:4},{name:'Второй',city:'Москва',votes:2}]},esc:v=>String(v)});
 vm.runInContext(source,context);
 const html=vm.runInContext('rankingSection()',context);
 for(const text of ['Текущий рейтинг','Сезон 2027','Всего голосов: 6','Голосов: 4','Голосов: 2','Скачать рейтинг','30 секунд'])assert.ok(html.includes(text));
 context.data={status:'closed',ranking:[]};
 const empty=vm.runInContext('rankingSection()',context);
 assert.ok(empty.includes('Итоговый рейтинг'));assert.ok(empty.includes('пока нет голосов'));assert.ok(empty.includes('Всего голосов: 0'));
});
test('a delayed dashboard response cannot replace a different year or a logged-out screen',async()=>{
 const app=await readFile('static/app.js','utf8');
 const dashboard=app.slice(app.indexOf('async function dashboard()'),app.indexOf('function renderSection()'));
 for(const change of ['year','logout']){
  let finish;const old={marker:'old'};
  const context=vm.createContext({year:2026,state:{role:'admin'},data:old,api:()=>new Promise(resolve=>finish=resolve),document:{querySelector:()=>assert.fail('Stale response must not render')}});
  vm.runInContext(dashboard,context);const pending=vm.runInContext('dashboard()',context);
  if(change==='year')context.year=2027;else context.state={role:null};
  finish({ranking:[]});await pending;assert.equal(context.data,old);
 }
});
