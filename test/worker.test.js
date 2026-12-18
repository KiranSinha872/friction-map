import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { sample, rank, keywordLabels, embeddingLabels } from '../public/engine.js';

test('semantic labels use vector similarity and flag close scores', () => {
  const notes = sample.slice(0,2);
  const prototypes = [[1,0],[0,1],[-1,0],[0,-1],[-.7,-.7]];
  assert.deepEqual(embeddingLabels(notes,[...prototypes,[.99,.05],[.7,.7]]),{
    [notes[0].id]:'handoffs',[notes[1].id]:'other'
  });
  assert.deepEqual(rank(sample,keywordLabels(sample))[0],{
    theme:'manual',score:6,ids:['demo-4','demo-5','demo-6']
  });
});

test('snapshots persist, expire and reject malformed or cross-site input', async () => {
  execFileSync(process.execPath,['build.mjs']);
  const { default:worker } = await import('../dist/server/index.js');
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync('drizzle/0000_reports.sql','utf8'));
  sql.exec(readFileSync('drizzle/0001_reports_age.sql','utf8'));
  const DB = {prepare(query) {
    const statement = sql.prepare(query);
    return {bind:(...params) => ({
      first:async () => statement.get(...params),
      run:async () => statement.run(...params)
    })};
  }};
  const base = 'https://friction.test';
  const report = {title:'Example',notes:sample,mode:'keyword',labels:keywordLabels(sample)};
  const post = (payload, origin = base) => worker.fetch(new Request(base+'/api/reports',{
    method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(payload)
  }),{DB});
  assert.equal((await post(report,'https://another.test')).status,403);
  assert.equal((await post({...report,notes:[]})).status,400);
  const created = await post(report);
  assert.equal(created.status,201);
  const {id} = await created.json();
  const get = () => worker.fetch(new Request(base+'/api/reports/'+id),{DB});
  assert.deepEqual(await (await get()).json(),report);
  sql.exec('UPDATE reports SET created_at=0');
  assert.equal((await get()).status,404);
});
