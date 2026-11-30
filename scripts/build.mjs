import {mkdir,copyFile,rm,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/admin',{recursive:true});
for(const f of ['index.html','app.js','season-ui.js','vote-ui.js','style.css','favicon.svg'])await copyFile('static/'+f,'dist/'+f);
await writeFile('dist/.nojekyll','');
let html=await readFile('static/index.html','utf8');
for(const asset of ['app.js','season-ui.js','vote-ui.js','style.css']){
 const version=createHash('sha256').update(await readFile('static/'+asset)).digest('hex').slice(0,12);
 html=html.replaceAll('"'+asset+'"','"'+asset+'?v='+version+'"');
}
await writeFile('dist/index.html',html);
await writeFile('dist/admin/index.html',html.replace('<head>','<head><base href="../">'));
console.log('Built GitHub Pages static assets; no database or server files included.');
