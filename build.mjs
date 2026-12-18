import { mkdir, readFile, writeFile, copyFile, cp } from 'node:fs/promises';

const assets = {};
for (const [route,file,type] of [
  ['/','index.html','text/html'],['/portfolio','portfolio.html','text/html'],
  ['/style.css','style.css','text/css'],['/app.js','app.js','text/javascript'],
  ['/engine.js','engine.js','text/javascript'],['/model.js','model.js','text/javascript']
]) assets[route] = [type+'; charset=utf-8',await readFile('public/'+file,'utf8')];

await mkdir('dist/server',{recursive:true});
await mkdir('dist/.openai',{recursive:true});
const worker = (await readFile('worker.js','utf8'))
  .replace("import { validateReport } from './public/engine.js';",'')
  .replace("import { assets } from './assets.js';",() => 'const assets = '+JSON.stringify(assets)+';');
const engine = (await readFile('public/engine.js','utf8')).replace(/^export /gm,'');
await writeFile('dist/server/index.js',engine+'\n'+worker);
await copyFile('.openai/hosting.json','dist/.openai/hosting.json');
await cp('drizzle','dist/drizzle',{recursive:true});
