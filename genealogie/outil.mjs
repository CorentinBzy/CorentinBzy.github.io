// Ouvre, vérifie et referme les données chiffrées de la généalogie. Aucun paquet à installer.
//
//   CODE=… node outil.mjs ouvrir   DOSSIER            écrit les données en clair dans DOSSIER (hors du dépôt)
//          node outil.mjs verifier DOSSIER            contrôle les liens, les sources, les lieux et le récit
//   CODE=… node outil.mjs fermer   DOSSIER            vérifie, puis rechiffre dans donnees.bin
//          node outil.mjs ajouter  DOSSIER image.webp chiffre une image (ou un .json) dans fichiers/ et affiche son nom
//          node outil.mjs extraire DOSSIER nom.bin sortie
//          node outil.mjs contours DOSSIER            dessine les communes nouvelles de la carte (fermer le fait seul)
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
  await contours().catch((e) => console.log(`Contours des communes nouvelles non dessinés : ${e.message}. Relancer plus tard.`));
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

async function range(clair) {
  const iv = alea(12);
  const nom = Buffer.from(alea(6)).toString('hex') + '.bin';
  const chiffre = await subtle.encrypt({ name: 'AES-GCM', iv }, await cleDesFichiers(), clair);
  fs.mkdirSync(FICHIERS, { recursive: true });
  fs.writeFileSync(path.join(FICHIERS, nom), Buffer.concat([iv, Buffer.from(chiffre)]));
  return nom;
}
const rangeJson = (texte) => range(zlib.gzipSync(texte, { level: 9 }));

async function ajouter() {
  const source = fs.readFileSync(reste[0]);
  console.log(await (reste[0].endsWith('.json') ? rangeJson(source) : range(source)));
}

async function sort(nom) {
  const paquet = fs.readFileSync(path.join(FICHIERS, nom));
  const iv = paquet.subarray(0, 12);
  const clair = Buffer.from(await subtle.decrypt({ name: 'AES-GCM', iv }, await cleDesFichiers(), paquet.subarray(12)));
  return clair[0] == 0x1f && clair[1] == 0x8b ? zlib.gunzipSync(clair) : clair;
}
const extraire = async () => fs.writeFileSync(reste[1], await sort(reste[0]));

// Contours des communes, un fichier par département : { bord, traits, communes: { nom: tracé } }, en centièmes d'unité de la carte.
// La France entière est téléchargée, puis triée ici : aucun lieu de la famille n'est demandé au dehors.
const CONTOURS = 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/communes.geojson'; // IGN et INSEE, 2018
async function contours() {
  const lieux = json('lieux.json');
  const { projette } = await import('./projection.js');
  const fonds = (lieux.fonds ??= {});
  // les communes à dessiner, par région ; sont à refaire les départements sans fichier, et ceux d'une commune sans tracé
  const voulues = Object.entries(lieux.regions)
    .filter(([, r]) => r.departements)
    .map(([id, r]) => ({ departements: r.departements, noms: Object.keys(lieux.communes).filter((n) => lieux.communes[n].region == id && n != r.nom) }))
    .filter((v) => v.noms.length);
  const aRefaire = new Set();
  for (const { departements, noms } of voulues) {
    const connues = new Set();
    for (const d of departements)
      if (fonds[d]) Object.keys(JSON.parse(await sort(fonds[d].fichier)).communes).forEach((n) => connues.add(n));
    if (departements.some((d) => !fonds[d]) || noms.some((n) => !connues.has(n))) departements.forEach((d) => aRefaire.add(d));
  }
  if (!aRefaire.size) return;
  const reponse = await fetch(CONTOURS);
  if (!reponse.ok) throw Error(`téléchargement refusé (${reponse.status})`);
  const france = (await reponse.json()).features.map(({ properties: { code, nom }, geometry: g }) => ({
    dep: code.slice(0, 2),
    nom: simple(nom),
    anneaux: (g.type == 'Polygon' ? [g.coordinates] : g.coordinates).flat().map((a) => a.slice(0, -1).map(([lon, lat]) => projette([lat, lon]).map((v) => Math.round(v * 100)))),
  }));
  // les points où trois communes se touchent ne bougent jamais : les limites se raccordent d'un département à l'autre
  const voisins = voisinage(france.flatMap((c) => c.anneaux));
  const reste = new Set(voulues.filter((v) => v.departements.some((d) => aRefaire.has(d))).flatMap((v) => v.noms));
  for (const d of aRefaire) {
    const formes = france.filter((c) => c.dep == d);
    const communes = {};
    const dedans = ([x, y], anneaux) =>
      anneaux.flatMap((a) => a.map((p, i) => [p, a.at(i - 1)])).filter(([p, q]) => p[1] > y != q[1] > y && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]).length % 2;
    const legeres = formes.map((f) => allege(f.anneaux, voisins));
    for (const nom of reste) {
      const ici = projette(lieux.communes[nom].gps).map((v) => v * 100);
      // la commune de ce nom la plus proche ; à défaut (commune réunie à une autre depuis), celle qui contient le point
      const loin = (f) => Math.hypot(f.anneaux[0][0][0] - ici[0], f.anneaux[0][0][1] - ici[1]);
      const memes = formes.filter((f) => f.nom == simple(nom) && loin(f) < 1500).sort((a, b) => loin(a) - loin(b));
      const choisie = memes[0] || (france.some((f) => f.nom == simple(nom) && loin(f) < 1500) ? null : formes.find((f) => dedans(ici, f.anneaux)));
      if (!choisie) continue;
      if (!dedans(ici, choisie.anneaux)) console.log(`${nom} : ses coordonnées GPS tombent hors de la commune.`);
      if (!memes[0]) console.log(`${nom} : contour de la commune actuelle, ${choisie.nom}.`);
      const i = formes.indexOf(choisie);
      communes[nom] = legeres[i].map((a) => trace(a) + 'z').join('');
      reste.delete(nom);
    }
    const points = legeres.flat(2);
    const [xs, ys] = [0, 1].map((n) => points.map((p) => p[n]));
    const cadre = [Math.min, Math.min, Math.max, Math.max].map((f, n) => (n % 2 ? ys : xs).reduce((a, b) => f(a, b)) / 100);
    if (fonds[d]) fs.rmSync(path.join(FICHIERS, fonds[d].fichier), { force: true });
    fonds[d] = { fichier: await rangeJson(JSON.stringify({ ...limites(legeres), communes })), cadre };
  }
  fs.writeFileSync(path.join(dossier, 'lieux.json'), JSON.stringify(lieux, null, 2) + '\n');
  console.log(`Contours : ${aRefaire.size} département(s) dessiné(s).`);
  if (reste.size) console.log(`Hors de leur région, à cause de leurs coordonnées GPS : ${[...reste].join(', ')}.`);
}
const trace = (a) => `M${a[0]}l${a.slice(1).map((p, i) => [p[0] - a[i][0], p[1] - a[i][1]].join(' ')).join(' ')}`;
// Retire les points qui se voient à peine. La décision ne dépend que du point et de ses deux voisins :
// une limite partagée par deux communes reste donc la même des deux côtés.
const simple = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').toLowerCase().replace(/[^a-z]+/g, ' ').replace(/^(le|la|les|l) /, '');
const cle = (p) => p[0] * 1e6 + p[1];
function voisinage(anneaux) {
  const voisins = new Map();
  for (const a of anneaux)
    a.forEach((p, i) => {
      const v = voisins.get(cle(p)) || voisins.set(cle(p), new Set()).get(cle(p));
      v.add(cle(a.at(i - 1))).add(cle(a[(i + 1) % a.length]));
    });
  return voisins;
}
function allege(anneaux, voisins) {
  return anneaux
    .map((a) => {
      for (;;) {
        const aire = a.map((p, i) => {
          const [q, r] = [a.at(i - 1), a[(i + 1) % a.length]];
          return voisins.get(cle(p)).size > 2 ? Infinity : Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2;
        });
        const avant = (i, j) => aire[i] < aire[j] || (aire[i] == aire[j] && cle(a[i]) <= cle(a[j]));
        const b = a.filter((p, i) => !(aire[i] < FINESSE && avant(i, (i || a.length) - 1) && avant(i, (i + 1) % a.length)));
        if (b.length == a.length || b.length < 4) return a;
        a = b;
      }
    })
    .filter((a) => a.length > 2);
}
const FINESSE = 45; // en dix-millièmes d'unité carrée
// Toutes les limites, chacune une seule fois : `bord` autour du département, `traits` entre ses communes
function limites(formes) {
  const entre = (p, q) => (p[0] < q[0] || (p[0] == q[0] && p[1] < q[1]) ? `${p}/${q}` : `${q}/${p}`);
  const fois = new Map();
  for (const a of formes.flat()) a.forEach((p, i) => fois.set(entre(p, a[(i + 1) % a.length]), (fois.get(entre(p, a[(i + 1) % a.length])) || 0) + 1));
  return { bord: suites(formes, (p, q) => fois.get(entre(p, q)) == 1), traits: suites(formes, (p, q) => fois.get(entre(p, q)) > 1 && fois.set(entre(p, q), 0)) };
}
function suites(formes, garde) {
  let d = '';
  for (const a of formes.flat()) {
    let suite = [];
    const pose = () => {
      if (suite.length > 1) d += trace(suite);
      suite = [];
    };
    for (let i = 0; i < a.length; i++) {
      const [p, q] = [a[i], a[(i + 1) % a.length]];
      if (!garde(p, q)) {
        pose();
        continue;
      }
      if (!suite.length) suite.push(p);
      suite.push(q);
    }
    pose();
  }
  return d;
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
  for (const d in lieux.fonds) fichier(`contours ${d}`, lieux.fonds[d].fichier);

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

const modes = { ouvrir, fermer, verifier, ajouter, extraire, contours };
if (!modes[mode] || !dossier || (mode == 'ajouter' && !reste[0]) || (mode == 'extraire' && !reste[1]))
  stop(fs.readFileSync(import.meta.filename, 'utf8').split('\n').slice(0, 10).join('\n'));
await modes[mode]();
