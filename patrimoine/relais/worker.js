// Relais Patrimoine — Cloudflare Worker (gratuit)
// Il garde la clé Enable Banking secrète et fait le lien entre l'appli et l'API bancaire.
// Ce fichier ne contient AUCUN secret : ils sont rangés dans les réglages du Worker.
//
// Secrets à créer dans Cloudflare (Settings > Variables and Secrets) :
//   EB_APP_ID       identifiant de l'application Enable Banking
//   EB_PRIVATE_KEY  contenu complet du fichier .pem téléchargé chez Enable Banking
//   APP_TOKEN       un mot de passe long inventé, à recopier dans l'appli
// Stockage KV à relier sous le nom : KV

const API = 'https://api.enablebanking.com';
const ORIGIN = 'https://corentinbzy.github.io';
const ROUTES = [
  /^GET \/aspsps$/,
  /^POST \/auth$/,
  /^GET \/sessions\/[\w-]+$/,
  /^DELETE \/sessions\/[\w-]+$/,
  /^GET \/accounts\/[\w-]+\/(balances|details)$/,
];

let keyPromise;
const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const enc = (o) => b64url(new TextEncoder().encode(JSON.stringify(o)));

async function jwt(env) {
  if (!keyPromise) {
    const body = env.EB_PRIVATE_KEY.replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
    const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
    keyPromise = crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
    keyPromise.catch(() => (keyPromise = null));
  }
  const key = await keyPromise;
  const now = Math.floor(Date.now() / 1000);
  const data = enc({ typ: 'JWT', alg: 'RS256', kid: env.EB_APP_ID.trim() }) + '.' +
    enc({ iss: 'enablebanking.com', aud: 'api.enablebanking.com', iat: now, exp: now + 3600 });
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data));
  return data + '.' + b64url(sig);
}

const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-App-Token',
  'Access-Control-Max-Age': '86400',
};
const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', ...cors } });

function page(title, text, ok) {
  const c = ok ? '#2fc27a' : '#f06464';
  return new Response(`<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><body style="margin:0;min-height:100vh;display:grid;place-content:center;gap:12px;text-align:center;padding:24px;background:#0d0e11;color:#f3f3f5;font:17px system-ui,sans-serif">
<div style="font-size:56px;color:${c}">${ok ? '✓' : '!'}</div><b style="font-size:22px">${title}</b><span style="color:#9a9ca6">${text}</span>
<a href="${ORIGIN}/patrimoine/" style="margin-top:12px;color:#fff;background:#12a37f;padding:14px 22px;border-radius:30px;text-decoration:none;font-weight:700">Ouvrir Patrimoine</a></body></html>`,
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

async function eb(env, method, path, body) {
  const r = await fetch(API + path, {
    method,
    headers: { Authorization: 'Bearer ' + (await jwt(env)), 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  return new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json', ...cors } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });

    try {
      // Retour de la banque après autorisation : on crée la session et on la garde 15 min
      if (url.pathname === '/callback') {
        const state = url.searchParams.get('state') || '';
        const code = url.searchParams.get('code');
        if (!code || !/^[\w-]{16,}$/.test(state)) {
          return page('Connexion annulée', 'La banque n’a pas donné son accord. Tu peux réessayer depuis l’appli.', false);
        }
        const r = await eb(env, 'POST', '/sessions', { code });
        const data = await r.text();
        await env.KV.put('r:' + state, JSON.stringify({ status: r.status, data }), { expirationTtl: 900 });
        return r.ok
          ? page('Banque connectée', 'Retourne dans l’appli Patrimoine : tes comptes vont apparaître.', true)
          : page('Connexion impossible', 'La banque a refusé la connexion. Réessaie depuis l’appli.', false);
      }

      // Tout le reste demande le jeton de l'appli
      if (!env.APP_TOKEN || req.headers.get('X-App-Token') !== env.APP_TOKEN) return json({ error: 'jeton' }, 401);

      if (url.pathname === '/ping') return json({ ok: true, jwt: !!(await jwt(env)) });

      if (url.pathname === '/result') {
        const state = url.searchParams.get('state') || '';
        const v = await env.KV.get('r:' + state);
        if (!v) return json({ pending: true }, 404);
        await env.KV.delete('r:' + state);
        const { status, data } = JSON.parse(v);
        return new Response(data, { status, headers: { 'Content-Type': 'application/json', ...cors } });
      }

      const sig = req.method + ' ' + url.pathname;
      if (!ROUTES.some((re) => re.test(sig))) return json({ error: 'route' }, 404);
      let body;
      if (req.method === 'POST') {
        body = await req.json();
        if (url.pathname === '/auth') body.redirect_url = url.origin + '/callback';
      }
      return await eb(env, req.method, url.pathname + url.search, body);
    } catch (e) {
      return json({ error: String(e && e.message || e) }, 500);
    }
  },
};
