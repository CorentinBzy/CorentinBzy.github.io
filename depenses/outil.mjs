// Avant de publier une modification de index.html, style.css ou d'un .js :
//   node depenses/outil.mjs version                            change le numéro de version partout
// Modifier les données chiffrées :
//   CODE=… node depenses/outil.mjs ouvrir /tmp/depenses.json   écrit les données en clair, HORS du dépôt
//   CODE=… node depenses/outil.mjs fermer /tmp/depenses.json   vérifie, date ce qui a changé et rechiffre
// Ne pas toucher aux « maj » : fermer s'en occupe. Une ligne retirée du fichier est supprimée partout.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { chiffrer, dechiffrer, defaut, modifier } from './donnees.js';

if (process.argv[2] == 'version') {
  const v = Date.now().toString(36);
  for (const nom of ['index.html', 'app.js']) {
    const f = new URL(nom, import.meta.url);
    writeFileSync(f, readFileSync(f, 'utf8').replace(/(\?v=|data-version="|const VERSION = ')\w+/g, `$1${v}`));
  }
  console.log('Version', v);
  process.exit();
}

const bin = new URL('donnees.bin', import.meta.url);
const depot = new URL('..', import.meta.url).pathname;
const [action, chemin] = process.argv.slice(2);
const code = process.env.CODE;
const stop = (m) => (console.error(m), process.exit(1));
if (!code || !chemin || !['ouvrir', 'fermer'].includes(action)) stop('CODE=… node depenses/outil.mjs ouvrir|fermer /tmp/depenses.json');
if (!relative(depot, resolve(chemin)).startsWith('..')) stop('Le fichier en clair doit rester hors du dépôt.');

const avant = existsSync(bin) ? await dechiffrer(new Uint8Array(readFileSync(bin)), code).catch(() => stop('Code incorrect.')) : [];
if (action == 'ouvrir') {
  writeFileSync(chemin, JSON.stringify(avant.filter((l) => !l.supprime), null, 2));
  console.log('Ouvert dans', chemin);
} else {
  const voulu = JSON.parse(readFileSync(chemin, 'utf8'));
  const erreur = defaut(voulu);
  if (erreur) stop('Refusé : ' + erreur);
  const apres = avant.map((l) => modifier(l, voulu.find((v) => v.id == l.id) ?? { supprime: true }));
  for (const v of voulu) if (!avant.some((l) => l.id == v.id)) apres.push(modifier({ id: v.id }, v));
  writeFileSync(bin, await chiffrer(apres, code));
  console.log('donnees.bin à jour :', voulu.length, 'lignes');
}
