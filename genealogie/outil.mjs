// Lit ou remplace la page chiffrée contenue dans index.html.
// node outil.mjs ouvrir page.html   |   node outil.mjs fermer page.html
// node outil.mjs image page.html acte.webp : chiffre une image d'acte avec la clé KI de la page, l'écrit dans actes/ et affiche son nom.
// Le code de la famille est lu dans la variable d'environnement CODE. Ne jamais l'écrire dans le dépôt.
import fs from 'node:fs';
const [,, mode, page] = process.argv, code = (process.env.CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, ''), f = new URL('./index.html', import.meta.url);
if (mode == 'image') {
  const ki = fs.readFileSync(page, 'utf8').match(/const KI='([^']+)'/)[1], iv = crypto.getRandomValues(new Uint8Array(12)), nom = Buffer.from(crypto.getRandomValues(new Uint8Array(6))).toString('hex') + '.bin';
  const k = await crypto.subtle.importKey('raw', Buffer.from(ki, 'base64'), 'AES-GCM', false, ['encrypt']), dos = new URL('./actes/', import.meta.url);
  fs.mkdirSync(dos, { recursive: true });
  fs.writeFileSync(new URL(nom, dos), Buffer.concat([iv, Buffer.from(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, fs.readFileSync(process.argv[4])))]));
  console.log(nom); process.exit(0);
}
if (!code || !page || !['ouvrir', 'fermer'].includes(mode)) { console.error('Usage : CODE=… node outil.mjs ouvrir|fermer page.html'); process.exit(1) }
const { subtle } = crypto, html = fs.readFileSync(f, 'utf8'), re = /(<script id="d" type="application\/json">)([^<]*)(<\/script>)/;
const b = s => Buffer.from(s, 'base64'), s = u => Buffer.from(u).toString('base64');
const cle = async (sel, tours) => subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: tours }, await subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
if (mode == 'ouvrir') {
  const D = JSON.parse(html.match(re)[2]);
  fs.writeFileSync(page, Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv: b(D.iv) }, await cle(b(D.sel), D.tours), b(D.data))));
} else {
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), tours = 3000000;
  const data = await subtle.encrypt({ name: 'AES-GCM', iv }, await cle(sel, tours), fs.readFileSync(page));
  fs.writeFileSync(f, html.replace(re, (_, x, y, z) => x + JSON.stringify({ sel: s(sel), iv: s(iv), tours, data: s(data) }) + z));
}
