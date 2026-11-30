import assert from 'node:assert/strict';
import ExcelJS from 'npm:exceljs@4.4.0';
import { unzipSync } from 'npm:fflate@0.8.2';
import { exportFiles } from '../supabase/functions/people-api/exports.ts';
const decode=(text:string)=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function read(bytes:Uint8Array){
 const wb=new ExcelJS.Workbook();await wb.xlsx.load(new Uint8Array(bytes).buffer);
 return wb.worksheets[0];
}
const header=['Сотрудник','Подразделение','Код'];
Deno.test('all departments: ZIP contains separate XLSX files with each row exactly once',async()=>{
 const rows=[
  ['Анна','Москва','2345'],['Борис','Москва','A2B3'],
  ['Вера','Казань','K7M4'],['Глеб','','9XYZ']
 ];
 const result=await exportFiles({header,rows,sheet:'Коды'},true,2026);
 assert.equal(result.department_count,3);assert.equal(result.archive_name,'codes-2026-by-department.zip');
 const files=unzipSync(decode(result.archive!)),seen:unknown[][]=[];
 assert.equal(Object.keys(files).length,3);
 for(const [filename,bytes] of Object.entries(files)){
  assert.ok(filename.endsWith('.xlsx'));assert.ok(!/[\\/]/.test(filename));
  const sheet=await read(bytes);
  assert.deepEqual(sheet.getRow(1).values,[, ...header]);
  const departments=new Set();
  for(let i=2;i<=sheet.rowCount;i++){
   const row=[sheet.getCell(i,1).value,sheet.getCell(i,2).value??'',sheet.getCell(i,3).value];
   departments.add(row[1]);seen.push(row);assert.equal(typeof row[2],'string');
  }
  assert.equal(departments.size,1,'Workbook must not mix departments');
 }
 assert.deepEqual(seen.sort(),rows.toSorted());
 assert.ok(Object.keys(files).some(name=>name.includes('Без подразделения')));
 assert.equal((await read(decode(result.file))).rowCount,5,'Legacy XLSX field must remain compatible');
});
Deno.test('filenames remain distinct and safe after replacing reserved characters',async()=>{
 const cities=['ОП/Север','ОП\\Север','ОП:Север','ОП?Север','ОП|Север','Без подразделения','','ОП СЕВЕР','оп север'];
 const rows=cities.map((city,i)=>['QA '+i,city,'K7M4']);
 const result=await exportFiles({header,rows},true,2026),files=unzipSync(decode(result.archive!)),names=Object.keys(files);
 assert.equal(names.length,cities.length);assert.equal(new Set(names.map(n=>n.toLowerCase())).size,cities.length);
 assert.ok(names.every(name=>!/[<>:"/\\|?*\u0000-\u001f]/.test(name)));
 for(const bytes of Object.values(files))assert.equal((await read(bytes)).rowCount,2);
});
Deno.test('selected department keeps one XLSX and neutralizes formula prefixes',async()=>{
 const result=await exportFiles({header,rows:[['=1+1','Отдел','2345'],['@name','Отдел','A2B3']]},false,2026);
 assert.equal(result.archive,undefined);
 const sheet=await read(decode(result.file));
 assert.equal(sheet.getCell('A2').value,"'=1+1");assert.equal(sheet.getCell('A3').value,"'@name");
 assert.equal(sheet.getCell('C2').value,'2345');
});
Deno.test('empty code batch does not produce a ZIP',async()=>{
 const result=await exportFiles({header,rows:[]},true,2026);
 assert.equal(result.archive,undefined);assert.equal((await read(decode(result.file))).rowCount,1);
});
