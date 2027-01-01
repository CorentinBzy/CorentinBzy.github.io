// Chiffrement de la bibliothèque, partagé avec outil.mjs : sel (16) + iv (12) + AES-GCM, clé tirée du code.
async function cle(code, sel) {
  const propre = code.toLowerCase().replace(/[^a-z0-9]/g, '');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(propre), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function dechiffrer(paquet, code) {
  const k = await cle(code, paquet.slice(0, 16));
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: paquet.slice(16, 28) }, k, paquet.slice(28))));
}
export async function chiffrer(donnees, code) {
  const sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cle(code, sel), new TextEncoder().encode(JSON.stringify(donnees)));
  return new Uint8Array([...sel, ...iv, ...new Uint8Array(secret)]);
}
