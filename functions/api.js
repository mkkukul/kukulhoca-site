export async function onRequestPost({ request, env }) {
  const origin = request.headers.get('Origin') || '';
  if (origin && origin !== 'https://kukulhoca.com' && origin !== 'https://www.kukulhoca.com') {
    return new Response(JSON.stringify({ err: 'Yetkisiz kaynak.' }), {
      status: 403,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
  if (!env || !env.APPS_SCRIPT_URL) {
    return new Response(JSON.stringify({ err: 'Sunucu yapılandırması eksik.' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
  const body = await request.text();
  if (body.length > 7500000) {
    return new Response(JSON.stringify({ err: 'İstek çok büyük.' }), {
      status: 413,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    });
  }
  const resp = await fetch(env.APPS_SCRIPT_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body
  });
  return new Response(await resp.text(), {
    status: resp.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}
