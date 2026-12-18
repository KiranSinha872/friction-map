import { validateReport } from './public/engine.js';
import { assets } from './assets.js';

const maximumRequest = 96000;
const retentionSeconds = 7 * 24 * 60 * 60;
const idPattern = /^[a-f0-9]{32}$/;
const security = {
  'x-content-type-options':'nosniff',
  'referrer-policy':'no-referrer',
  'x-robots-tag':'noindex',
  'content-security-policy':"default-src 'self'; script-src 'self' https://cdn.jsdelivr.net 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self' https:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"
};

function json(payload, status = 200) {
  return Response.json(payload,{status,headers:{...security,'cache-control':'no-store'}});
}

async function boundedJSON(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let size = 0;
  let data = '';
  try {
    for (;;) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maximumRequest) {
        await reader.cancel();
        return null;
      }
      data += decoder.decode(value,{stream:true});
    }
    return JSON.parse(data + decoder.decode());
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

async function api(request, env, url) {
  if (url.pathname === '/api/reports' && request.method === 'POST') {
    if (request.headers.get('origin') !== url.origin ||
        !/^application\/json(?:;|$)/i.test(request.headers.get('content-type') ?? '')) {
      return json({error:'Submit a report from the workspace.'},403);
    }
    const report = validateReport(await boundedJSON(request));
    if (!report) return json({error:'Enter a valid report with up to 60 notes.'},400);
    const id = crypto.randomUUID().replaceAll('-','');
    await env.DB.prepare('INSERT INTO reports (id,payload) VALUES (?,?)').bind(id,JSON.stringify(report)).run();
    await env.DB.prepare('DELETE FROM reports WHERE id IN (SELECT id FROM reports WHERE created_at <= unixepoch() - ? ORDER BY created_at LIMIT 4)').bind(retentionSeconds).run().catch(() => {});
    return json({id},201);
  }
  const id = url.pathname.split('/').at(-1);
  if (request.method === 'GET' && url.pathname === '/api/reports/'+id && idPattern.test(id)) {
    const row = await env.DB.prepare('SELECT payload FROM reports WHERE id = ? AND created_at > unixepoch() - ?').bind(id,retentionSeconds).first();
    if (row) return json(JSON.parse(row.payload));
    return json({error:'This report has expired or the link is invalid.'},404);
  }
  return json({error:'Endpoint unavailable.'},404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(request,env,url); }
      catch { return json({error:'Report storage is temporarily unavailable.'},503); }
    }
    const asset = Object.hasOwn(assets,url.pathname) ? assets[url.pathname] : null;
    if (!asset || !['GET','HEAD'].includes(request.method)) return new Response('Not found',{status:404});
    const [type,body] = asset;
    return new Response(request.method === 'HEAD' ? null : body,{headers:{
      ...security,'content-type':type,'cache-control':'public, max-age=300'
    }});
  }
};
