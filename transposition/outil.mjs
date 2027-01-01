// Avant de publier une modification de index.html, style.css ou d'un .js :
//   node transposition/outil.mjs version              change le numéro de version partout
// Modifier la bibliothèque (voir LIRE.md) :
//   CODE=… node transposition/outil.mjs ouvrir /tmp/p   écrit les partitions en clair, HORS du dépôt
//   CODE=… node transposition/outil.mjs fermer /tmp/p   vérifie et rechiffre partitions.bin
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { chiffrer, dechiffrer } from './coffre.js';
import { mesuresFausses, transposer } from './musique.js';

const stop = (m) => (console.error(m), process.exit(1));
const [action, dossier] = process.argv.slice(2);
if (action === 'version') {
  const v = Date.now().toString(36);
  for (const nom of ['index.html', 'app.js', 'rendu.js']) {
    const f = new URL(nom, import.meta.url);
    writeFileSync(f, readFileSync(f, 'utf8').replace(/\?v=\w+/g, `?v=${v}`));
  }
  console.log('Version', v);
  process.exit();
}
const bin = new URL('partitions.bin', import.meta.url), code = process.env.CODE;
if (!code || !dossier || !['ouvrir', 'fermer'].includes(action)) stop('CODE=… node transposition/outil.mjs ouvrir|fermer /tmp/p');
if (!relative(new URL('..', import.meta.url).pathname, resolve(dossier)).startsWith('..')) stop('Les partitions en clair doivent rester hors du dépôt.');

const avant = existsSync(bin) ? await dechiffrer(new Uint8Array(readFileSync(bin)), code).catch(() => stop('Code incorrect.')) : [];
if (action === 'ouvrir') {
  mkdirSync(dossier, { recursive: true });
  if (readdirSync(dossier).length) stop('Choisir un dossier vide.');
  for (const { id, ...p } of avant) {
    p.pages.forEach((x, i) => writeFileSync(join(dossier, `${id}-${i + 1}.abc`), x.abc + '\n'));
    writeFileSync(join(dossier, `${id}.json`), JSON.stringify({ ...p, pages: p.pages.map(({ abc, ...x }) => x) }, null, 2));
  }
  console.log(avant.length, 'partitions dans', dossier);
} else {
  const ABCJS = createRequire(import.meta.url)('./lib/abcjs.js');
  const tout = readdirSync(dossier).filter((f) => f.endsWith('.json')).map((f) => {
    const id = f.slice(0, -5), p = JSON.parse(readFileSync(join(dossier, f), 'utf8'));
    if (!p.titre || !p.compositeur || !/^\d{4}-\d\d-\d\d$/.test(p.ajout) || !p.pages?.length) stop(`${f} : il manque titre, compositeur, ajout ou pages.`);
    return { id, ...p, pages: p.pages.map((x, i) => {
      const nom = `${id}-${i + 1}.abc`, abc = readFileSync(join(dossier, nom), 'utf8').trim();
      const [tune] = ABCJS.parseOnly(abc);
      if (!/^[A-G][#b]? (minor|major)$/.test(x.tonalite)) stop(`${nom} : tonalite attendue, par exemple « F minor ».`);
      if (tune.warnings) console.log(nom, ': à corriger :', tune.warnings.slice(0, 5).join(' / ').replace(/<[^>]+>/g, ''));
      const fausses = mesuresFausses(tune);
      if (fausses.length) console.log(nom, ': compte des temps faux, mesures', fausses.join(', '));
      for (let c = -12; c <= 12; c++) if (/undefined|NaN/.test(transposer(abc, c))) stop(`${nom} : transposition impossible (${c}).`);
      return { tonalite: x.tonalite, doutes: x.doutes || [], abc };
    }) };
  });
  const perdues = avant.filter((a) => !tout.some((p) => p.id === a.id));
  if (perdues.length && !process.argv.includes('--supprimer')) stop('Disparues du dossier : ' + perdues.map((p) => p.id).join(', ') + '. Ajouter --supprimer si c\'est voulu.');
  writeFileSync(bin, await chiffrer(tout, code));
  console.log('partitions.bin à jour :', tout.length, 'partitions');
}
