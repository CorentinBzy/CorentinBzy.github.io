// Ouvre, vérifie et referme les données chiffrées de la généalogie. Aucun paquet à installer.
//
//   CODE=… node outil.mjs ouvrir   DOSSIER            écrit les données en clair dans DOSSIER (hors du dépôt)
//          node outil.mjs verifier DOSSIER            contrôle les liens, les sources, les lieux et le récit
//   CODE=… node outil.mjs fermer   DOSSIER            vérifie, puis rechiffre dans donnees.bin
//          node outil.mjs ajouter  DOSSIER image.webp chiffre une image (ou un .json) dans fichiers/ et affiche son nom
//          node outil.mjs extraire DOSSIER nom.bin sortie
//
// Le code de la famille se lit dans la variable CODE. Ne jamais l'écrire dans le dépôt.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createHash } from 'node:crypto';

const { subtle } = crypto;
const TOURS = 3000000; // même valeur dans app.js
const ICI = import.meta.dirname;
const DONNEES = path.join(ICI, 'donnees.bin');
const FICHIERS = path.join(ICI, 'fichiers');
const [, , mode, dossier, ...reste] = process.argv;
const alea = (n) => crypto.getRandomValues(new Uint8Array(n));
const stop = (message) => {
  console.error(message);
  process.exit(1);
};
const empreinte = () => createHash('sha256').update(fs.readFileSync(DONNEES)).digest('hex');
const lire = (nom) => fs.readFileSync(path.join(dossier, nom), 'utf8');
const json = (nom) => {
  try {
    return JSON.parse(lire(nom));
  } catch (e) {
    stop(`${nom} : ${e.message}`);
  }
};

// Clé tirée du code famille : ouvre donnees.bin
async function cleDuCode(sel) {
  const code = (process.env.CODE || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!code) stop('Il manque le code de la famille : CODE=… node outil.mjs …');
  const base = await subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  const regle = { name: 'PBKDF2', hash: 'SHA-256', salt: sel, iterations: TOURS };
  return subtle.deriveKey(regle, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
// Clé rangée dans reglages.json : ouvre les images et la carte
const cleDesFichiers = () =>
  subtle.importKey('raw', Buffer.from(json('reglages.json').cle, 'base64'), 'AES-GCM', false, ['encrypt', 'decrypt']);

async function ouvrir() {
  const paquet = fs.readFileSync(DONNEES);
  const cle = await cleDuCode(paquet.subarray(0, 16));
  const clair = await subtle
    .decrypt({ name: 'AES-GCM', iv: paquet.subarray(16, 28) }, cle, paquet.subarray(28))
    .catch(() => stop('Ce code n’ouvre pas les données.'));
  fs.mkdirSync(dossier, { recursive: true });
  const contenu = JSON.parse(zlib.gunzipSync(Buffer.from(clair)));
  for (const nom in contenu) fs.writeFileSync(path.join(dossier, nom), contenu[nom]);
  fs.writeFileSync(path.join(dossier, '.version'), empreinte());
  console.log(`Ouvert dans ${dossier} : ${Object.keys(contenu).join(', ')}`);
}

async function fermer() {
  verifier();
  const version = path.join(dossier, '.version');
  // un autre fil a publié entre-temps : refermer effacerait son travail
  if (fs.existsSync(DONNEES) && (!fs.existsSync(version) || fs.readFileSync(version, 'utf8') != empreinte()))
    stop('donnees.bin a changé depuis l’ouverture : rouvrir dans un autre dossier et y reporter les modifications.');
  const contenu = {};
  for (const nom of fs.readdirSync(dossier).sort()) if (/^[^.].*\.(json|md)$/.test(nom)) contenu[nom] = lire(nom);
  const sel = alea(16);
  const iv = alea(12);
  const chiffre = await subtle.encrypt({ name: 'AES-GCM', iv }, await cleDuCode(sel), zlib.gzipSync(JSON.stringify(contenu)));
  fs.writeFileSync(DONNEES, Buffer.concat([sel, iv, Buffer.from(chiffre)]));
  fs.writeFileSync(version, empreinte());
  console.log('donnees.bin est à jour.');
}

async function ajouter() {
  const source = fs.readFileSync(reste[0]);
  const iv = alea(12);
  const nom = Buffer.from(alea(6)).toString('hex') + '.bin';
  const clair = reste[0].endsWith('.json') ? zlib.gzipSync(source, { level: 9 }) : source;
  const chiffre = await subtle.encrypt({ name: 'AES-GCM', iv }, await cleDesFichiers(), clair);
  fs.mkdirSync(FICHIERS, { recursive: true });
  fs.writeFileSync(path.join(FICHIERS, nom), Buffer.concat([iv, Buffer.from(chiffre)]));
  console.log(nom);
}

async function extraire() {
  const [nom, sortie] = reste;
  const paquet = fs.readFileSync(path.join(FICHIERS, nom));
  const iv = paquet.subarray(0, 12);
  const clair = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv }, await cleDesFichiers(), paquet.subarray(12)));
  fs.writeFileSync(sortie, clair[0] == 0x1f && clair[1] == 0x8b ? zlib.gunzipSync(clair) : clair);
}

// Contrôles : une erreur empêche de refermer
function verifier() {
  const personnes = json('personnes.json');
  const couples = json('couples.json');
  const sources = json('sources.json');
  const actes = json('actes.json');
  const lieux = json('lieux.json');
  const metiers = json('metiers.json');
  const reglages = json('reglages.json');
  const erreurs = [];
  const niveaux = ['acte', 'releve', 'famille', 'hypothese'];
  const commune = (lieu) => lieu.replace(/ \(.*\)$/, '').replace(/ \d+e$/, '');
  const existe = (ou, k) => k && !personnes[k] && erreurs.push(`${ou} : personne inconnue « ${k} »`);
  const source = (ou, s) => s && !sources[s] && erreurs.push(`${ou} : source inconnue « ${s} »`);
  const fichier = (ou, f) => f && !fs.existsSync(path.join(FICHIERS, f)) && erreurs.push(`${ou} : fichier absent « ${f} »`);
  let sansSource = 0;
  const evenement = (ou, e) => {
    if (!e) return;
    source(ou, e.source);
    if (e.niveau && !niveaux.includes(e.niveau)) erreurs.push(`${ou} : niveau inconnu « ${e.niveau} »`);
    if (e.lieu && !lieux.communes[commune(e.lieu)]) erreurs.push(`${ou} : « ${commune(e.lieu)} » manque dans lieux.json`);
    if (!e.source) sansSource++;
  };

  for (const [k, p] of Object.entries(personnes)) {
    existe(k, p.pere);
    existe(k, p.mere);
    if (!niveaux.includes(p.niveau)) erreurs.push(`${k} : niveau inconnu « ${p.niveau} »`);
    if (!p.sources?.length) erreurs.push(`${k} : aucune source`);
    p.sources?.forEach((s) => source(k, s));
    fichier(k, p.photo);
    for (const e of [p.naissance, p.deces, ...(p.faits || [])]) evenement(k, e);
    if ((p.pere || p.mere) && !couples.some((c) => c.pere == p.pere && c.mere == p.mere && c.enfants.includes(k)))
      erreurs.push(`${k} : ses parents n’ont pas de ligne dans couples.json, ou elle ne le cite pas`);
  }
  for (const c of couples) {
    const ou = `couple ${c.pere || '?'} + ${c.mere || '?'}`;
    existe(ou, c.pere);
    existe(ou, c.mere);
    evenement(ou, c.mariage);
    for (const k of c.enfants)
      if (personnes[k] && (personnes[k].pere != c.pere || personnes[k].mere != c.mere)) erreurs.push(`${ou} : ${k} a d’autres parents`);
  }
  for (const a of actes) {
    source('actes', a.source);
    if (actes.find((b) => b.source == a.source) != a) erreurs.push(`${a.titre} : la source « ${a.source} » sert déjà à un autre acte`);
    fichier(a.titre, a.image);
  }
  fichier('carte', lieux.carte);
  for (const [n, c] of Object.entries(lieux.communes)) if (!lieux.regions[c.region]) erreurs.push(`${n} : région inconnue « ${c.region} »`);
  existe('reglages', reglages.racine);

  // Parcours : un lieu situé, une source, et une année qui se trouve dans la fiche ou dans cette source
  for (const [k, p] of Object.entries(personnes))
    p.parcours?.forEach((e, i) => {
      const ou = `parcours de ${k}, étape ${i + 1}`;
      if (!sources[e.source]) erreurs.push(`${ou} : source absente ou inconnue`);
      if (!e.texte || !e.date) erreurs.push(`${ou} : il manque le texte ou la date`);
      if (e.lieu ? !e.gps && !lieux.communes[e.lieu] : !i) erreurs.push(`${ou} : lieu absent, ou à situer (gps, ou une ligne dans lieux.json)`);
      if (e.niveau && ![...niveaux, 'deduction'].includes(e.niveau)) erreurs.push(`${ou} : niveau inconnu « ${e.niveau} »`);
      const preuves = JSON.stringify([{ ...p, parcours: 0 }, sources[e.source], actes.filter((a) => a.source == e.source)]);
      if (e.an && !preuves.includes(e.an)) erreurs.push(`${ou} : l’année ${e.an} n’est ni dans la fiche ni dans la source`);
    });
  fichier('monde', lieux.monde);

  // Métiers : chaque personne qui a un métier est classée une fois, et une seule
  const classes = [...metiers.types.flatMap((t) => t.personnes), ...metiers.horsCompte];
  classes.forEach((k) => existe('metiers', k));
  for (const [k, p] of Object.entries(personnes)) {
    const n = classes.filter((c) => c == k).length;
    if (n != (p.metier ? 1 : 0)) erreurs.push(`metiers.json : ${k} (${p.metier || 'sans métier'}) y figure ${n} fois au lieu de ${p.metier ? 1 : 0}`);
  }

  // Récit : chaque passage cite ses sources, et ses années viennent des fiches ou des sources citées
  for (const bloc of lire('recit.md').split(/\n\s*\n/)) {
    if (!bloc.trim() || bloc.startsWith('## ')) continue;
    const lignes = bloc.trim().split('\n');
    const texte = lignes.filter((l) => !l.startsWith('> ')).join(' ');
    const debut = `récit « ${texte.slice(0, 40)}… »`;
    const cites = lignes.filter((l) => l.startsWith('> ') && !l.startsWith('> déduction')).flatMap((l) => l.slice(2).split(/,\s*/));
    if (!cites.length) erreurs.push(`${debut} : aucune source`);
    cites.forEach((s) => source(debut, s));
    const gens = [...bloc.matchAll(/\]\((\w+)\)/g)].map((m) => m[1]);
    gens.forEach((k) => existe(debut, k));
    const preuves = JSON.stringify([
      gens.map((k) => personnes[k]),
      couples.filter((c) => gens.includes(c.pere) || gens.includes(c.mere)),
      cites.map((s) => sources[s]),
      actes.filter((a) => cites.includes(a.source)),
    ]);
    for (const [an] of bloc.matchAll(/\b1\d{3}\b|\b20\d\d\b/g))
      if (!preuves.includes(an)) erreurs.push(`${debut} : l’année ${an} n’est ni dans les fiches citées ni dans les sources`);
  }

  // Le dépôt est public : aucun nom de l'arbre dans le code
  const noms = new Set(Object.values(personnes).map((p) => p.court.split('|')[1]).filter(Boolean));
  for (const f of fs.readdirSync(ICI).filter((f) => /\.(js|mjs|css|html)$/.test(f))) {
    const code = fs.readFileSync(path.join(ICI, f), 'utf8');
    for (const n of noms) if (new RegExp(`(?<!\\p{L})${n}(?!\\p{L})`, 'u').test(code)) erreurs.push(`${f} contient le nom « ${n} »`);
  }

  if (erreurs.length) stop(`${erreurs.length} erreur(s) :\n- ${erreurs.join('\n- ')}`);
  console.log(`Vérifié : ${Object.keys(personnes).length} personnes, ${actes.length} actes, rien d’incohérent.`);
  console.log(`${sansSource} dates ou lieux n’ont pas encore leur propre source (seulement celles de la fiche).`);
}

const modes = { ouvrir, fermer, verifier, ajouter, extraire };
if (!modes[mode] || !dossier || (mode == 'ajouter' && !reste[0]) || (mode == 'extraire' && !reste[1]))
  stop(fs.readFileSync(import.meta.filename, 'utf8').split('\n').slice(0, 9).join('\n'));
await modes[mode]();
