import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile('static/app.js','utf8');
const handler=source.slice(source.indexOf('async function codes('),source.indexOf('async function exportFile('));
test('code downloads choose the department ZIP, single XLSX or legacy XLSX',async()=>{
 for(const scenario of [
  {city:'',archive:true,extension:'zip',mime:'application/zip'},
  {city:'Москва',archive:false,extension:'xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'},
  {city:'',archive:false,extension:'xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}
 ]){
  const calls=[],downloads=[];
  const response={rows:[['QA','Москва','K7M4']],file:btoa('xlsx'),...(scenario.archive?{archive:btoa('zip'),archive_name:'codes-2026-by-department.zip'}:{})};
  const context=vm.createContext({
   data:{status:'draft'},year:2026,city:scenario.city,atob,Uint8Array,
   api:async(path,payload)=>{calls.push({path,payload:JSON.parse(JSON.stringify(payload))});return response;},
   download:(...args)=>downloads.push(args),dashboard:async()=>calls.push({path:'dashboard'})
  });
  vm.runInContext(handler,context);await vm.runInContext("codes('',false)",context);
  assert.deepEqual(calls[0],{path:'codes',payload:{year:2026,city:scenario.city,employee:'',replace:false}});
  assert.ok(downloads[0][0].endsWith('.'+scenario.extension));assert.equal(downloads[0][2],scenario.mime);
  assert.equal(new TextDecoder().decode(downloads[0][1]),scenario.archive?'zip':'xlsx');
  assert.equal(calls[1].path,'dashboard');
 }
});
test('empty code batch is not downloaded',async()=>{
 const context=vm.createContext({data:{status:'draft'},year:2026,city:'',api:async()=>({rows:[]}),download:()=>assert.fail('No file should download')});
 vm.runInContext(handler,context);
 await assert.rejects(vm.runInContext("codes('',false)",context),/Нет сотрудников для выпуска/);
});
