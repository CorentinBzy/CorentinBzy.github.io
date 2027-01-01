// Les données et leurs règles, sans rien d'affiché. Partagé entre le site (app.js) et outil.mjs.

// Une ligne : { id, champs…, maj: { champ: date du dernier changement } }
export const CHAMPS = ['type', 'nom', 'montant', 'jour', 'tous', 'mois', 'pause', 'note', 'logo', 'fin', 'supprime'];
export const RYTHMES = { 1: 'Tous les mois', 2: 'Tous les 2 mois', 3: 'Tous les 3 mois', 6: 'Tous les 6 mois', 12: 'Tous les ans' };
const TOURS = 600000;

// Écrit des valeurs dans une ligne en datant seulement ce qui change
export function modifier(ligne, valeurs, quand = Date.now()) {
  ligne.maj ??= {};
  for (const c of CHAMPS) {
    if (!(c in valeurs) || (valeurs[c] ?? null) === (ligne[c] ?? null)) continue;
    ligne[c] = valeurs[c] ?? null;
    ligne.maj[c] = quand;
  }
  return ligne;
}

// Réunit deux listes : pour chaque champ, le changement le plus récent gagne
export function fusionner(a, b) {
  const lignes = new Map(a.map((l) => [l.id, structuredClone(l)]));
  for (const l of b) {
    const ici = lignes.get(l.id);
    if (!ici) {
      lignes.set(l.id, structuredClone(l));
      continue;
    }
    for (const c of CHAMPS) {
      if ((l.maj?.[c] ?? 0) <= (ici.maj?.[c] ?? 0)) continue;
      ici[c] = l[c];
      ici.maj[c] = l.maj[c];
    }
  }
  return [...lignes.values()];
}

// Renvoie ce qui ne va pas dans une liste venue d'un fichier, ou '' si elle est bonne
export function defaut(lignes) {
  if (!Array.isArray(lignes)) return 'ce n’est pas une liste';
  const vus = new Set();
  const entier = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
  for (const l of lignes) {
    if (!l || typeof l.id != 'string' || !l.id || vus.has(l.id)) return 'identifiant absent ou en double';
    vus.add(l.id);
    const qui = `« ${l.nom} » : `;
    if (typeof l.nom != 'string' || !l.nom.trim()) return 'nom absent';
    if (!['abonnement', 'fixe', 'budget'].includes(l.type)) return qui + 'type inconnu';
    if (l.montant != null && !(Number.isFinite(l.montant) && l.montant > 0)) return qui + 'montant incorrect';
    if (l.jour != null && !entier(l.jour, 1, 31)) return qui + 'jour incorrect';
    if (!RYTHMES[l.tous]) return qui + 'rythme inconnu';
    if (l.mois != null && !entier(l.mois, 1, 12)) return qui + 'mois incorrect';
    if (l.logo != null && !/^data:image\/(svg\+xml|png|webp|jpeg);base64,/.test(l.logo)) return qui + 'logo incorrect';
    if (l.fin != null && !/^\d{4}-\d\d-\d\d$/.test(l.fin)) return qui + 'date incorrecte';
    if (l.note != null && typeof l.note != 'string') return qui + 'note incorrecte';
  }
  return '';
}

export const manque = (l) =>
  [l.montant == null && 'le montant', l.jour == null && 'le jour', l.tous > 1 && l.mois == null && 'le mois'].filter(Boolean);
export const parMois = (l) => (l.montant ?? 0) / l.tous;

// Prélèvements d'un mois (0 à 11), par jour : le 31 tombe le dernier jour des mois plus courts
export function prelevements(lignes, an, mois) {
  const dernier = new Date(an, mois + 1, 0).getDate();
  return lignes
    .filter((l) => !l.pause && !manque(l).length && (l.tous == 1 || (mois + 1 - l.mois + 12) % l.tous == 0))
    .map((l) => ({ ligne: l, jour: Math.min(l.jour, dernier) }))
    .sort((a, b) => a.jour - b.jour || b.ligne.montant - a.ligne.montant);
}

// Rappel pour l'agenda (fichier .ics), sonnerie à 9 h, trois jours avant ou dès que possible
export function rappel(l, date, aujourdhui) {
  const jour = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('');
  const texte = (t) => t.replace(/[\\;,]/g, '\\$&').replace(/\s+/g, ' ');
  const reste = Math.round((date - aujourdhui) / 864e5);
  const avance = reste > 3 ? 3 : reste > 1 ? 1 : 0;
  const titre = texte(l.fin ? `${l.nom} : garder ou résilier ?` : `${l.nom} : prélèvement`);
  const jours = l.jour > 28 ? `;BYMONTHDAY=${[28, 29, 30, 31].filter((j) => j <= l.jour)};BYSETPOS=-1` : '';
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mes applis//Depenses//FR', 'BEGIN:VEVENT',
    `UID:${l.id}-${l.fin ? 'fin' : 'echeance'}@depenses`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;VALUE=DATE:${jour(date)}`,
    `SUMMARY:${titre}`,
    ...(l.fin ? [] : [`RRULE:FREQ=MONTHLY;INTERVAL=${l.tous}${jours}`]),
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${titre}`,
    `TRIGGER:${avance ? `-P${avance - 1}DT15H` : 'PT9H'}`,
    'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', '',
  ].join('\r\n');
}

// Chiffrement : 16 octets de sel, 12 de vecteur, puis les données
const cle = async (code, salt) => {
  const propre = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(propre), 'PBKDF2', false, ['deriveKey']);
  const regle = { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: TOURS };
  return crypto.subtle.deriveKey(regle, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
};
export async function dechiffrer(paquet, code) {
  const k = await cle(code, paquet.slice(0, 16));
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: paquet.slice(16, 28) }, k, paquet.slice(28));
  return JSON.parse(new TextDecoder().decode(clair).trimEnd());
}
export async function chiffrer(lignes, code) {
  const sel = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  // complété par des espaces, pour que la taille du fichier ne dise rien du contenu
  const clair = new TextEncoder().encode(JSON.stringify(lignes));
  const plein = new Uint8Array(Math.ceil((clair.length + 1) / 4096) * 4096).fill(32);
  plein.set(clair);
  const secret = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cle(code, sel), plein);
  return new Uint8Array([...sel, ...iv, ...new Uint8Array(secret)]);
}
