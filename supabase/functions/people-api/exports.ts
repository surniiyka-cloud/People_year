import ExcelJS from 'npm:exceljs@4.4.0';
import { zipSync } from 'npm:fflate@0.8.2';

type ExportResult = { rows: unknown[][]; header: unknown[]; sheet?: string };
const base64 = (bytes: Uint8Array) => {
 let value='';
 for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(value);
};
const safeCell = (value: unknown) => typeof value==='string'&&/^[=+\-@]/.test(value)?"'"+value:value;
async function workbook(result: ExportResult, rows: unknown[][]){
 const wb=new ExcelJS.Workbook(),sheet=wb.addWorksheet(result.sheet||'Отчёт');
 sheet.addRow(result.header.map(safeCell));
 for(const row of rows)sheet.addRow(row.map(safeCell));
 sheet.columns.forEach((col,i)=>col.width=i===0?42:32);
 return new Uint8Array(await wb.xlsx.writeBuffer());
}
function departmentName(value: string){
 return value.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').trim().replace(/[. ]+$/g,'').slice(0,100).replace(/[. ]+$/g,'')||'Без подразделения';
}
export async function exportFiles(result: ExportResult, splitByDepartment: boolean, year: number){
 // Keep the existing XLSX field available to browser tabs opened before this update.
 const output: {file:string;archive?:string;archive_name?:string;department_count?:number}={file:base64(await workbook(result,result.rows))};
 if(!splitByDepartment||!result.rows.length)return output;
 const groups=new Map<string,unknown[][]>();
 for(const row of result.rows){
  const department=String(row[1]??'');
  if(!groups.has(department))groups.set(department,[]);
  groups.get(department)!.push(row);
 }
 const files: Record<string,Uint8Array>={},usedNames=new Set<string>();
 for(const [department,rows] of [...groups].sort(([a],[b])=>a.localeCompare(b,'ru'))){
  const stem='Коды-'+year+'-'+departmentName(department);
  let name=stem+'.xlsx',suffix=2;
  while(usedNames.has(name.toLowerCase()))name=stem+' ('+(suffix++)+').xlsx';
  usedNames.add(name.toLowerCase());
  files[name]=await workbook(result,rows);
 }
 output.archive=base64(zipSync(files,{level:0}));
 output.archive_name='codes-'+year+'-by-department.zip';
 output.department_count=groups.size;
 return output;
}
