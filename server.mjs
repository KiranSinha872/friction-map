import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';

execFileSync(process.execPath,['build.mjs']);
const { default:worker } = await import('./dist/server/index.js');
mkdirSync('.data',{recursive:true});
const db = new DatabaseSync('.data/friction-map.sqlite');
for (const file of readdirSync('drizzle').sort()) db.exec(readFileSync('drizzle/'+file,'utf8'));
const DB = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {bind:(...params) => ({
      first:async () => statement.get(...params),
      run:async () => statement.run(...params)
    })};
  }
};
const port = Number(process.env.PORT || 4173);
createServer(async (req,res) => {
  try {
    const init = {method:req.method,headers:req.headers};
    if (req.method !== 'GET' && req.method !== 'HEAD') Object.assign(init,{body:Readable.toWeb(req),duplex:'half'});
    const response = await worker.fetch(new Request('http://'+req.headers.host+req.url,init),{DB});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(res);
    else res.end();
  } catch {
    res.writeHead(500).end('Server error');
  }
}).listen(port,'127.0.0.1',() => console.log('http://127.0.0.1:'+port));
