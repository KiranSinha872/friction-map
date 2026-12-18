const backend = 'https://friction-map-kiran.aether-7415.chatgpt.site';

export default async function handler(request,response) {
  response.setHeader('Cache-Control','no-store');
  const id = request.query.id;
  const isWrite = request.method === 'POST' && id === undefined;
  const isRead = request.method === 'GET' && typeof id === 'string' && /^[a-f0-9]{32}$/.test(id);
  if (!isWrite && !isRead) return response.status(404).json({error:'Endpoint unavailable.'});

  const headers = {};
  let body;
  if (isWrite) {
    if (request.headers.origin !== 'https://'+request.headers.host ||
        !/^application\/json(?:;|$)/i.test(request.headers['content-type'] ?? '')) {
      return response.status(403).json({error:'Submit a report from the workspace.'});
    }
    body = JSON.stringify(request.body ?? null);
    if (Buffer.byteLength(body) > 96000) return response.status(400).json({error:'Report is too large.'});
    headers.origin = backend;
    headers['content-type'] = 'application/json';
  }

  try {
    const endpoint = backend+'/api/reports'+(isRead ? '/'+id : '');
    const result = await fetch(endpoint,{method:request.method,headers,body,signal:AbortSignal.timeout(8000)});
    const payload = await result.json();
    return response.status(result.status).json(payload);
  } catch {
    return response.status(503).json({error:'Report storage is temporarily unavailable.'});
  }
}
