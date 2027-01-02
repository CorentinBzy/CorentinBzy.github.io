// Corriger une partition : on touche une mesure, elle s'affiche en grand, on touche une note, on la change.
// Les corrections sont gardées dans le dépôt privé (depot.js), dans la tonalité d'origine : elles valent pour toutes les autres.
import { transposer } from './musique.js?v=myecec8j';
import { alterer, appliquer, changerDuree, duree, empreinte, enlever, extraire, hauteurs, lireNotes, monter, nombreDeMesures } from './notes.js?v=myecec8j';
import { graverMesure } from './rendu.js?v=myecec8j';
import { envoyerSignalement, lireCorrections, modifierCorrections } from './depot.js?v=myecec8j';

const $ = (s) => document.querySelector(s);
const NOMS = { C: 'do', D: 'ré', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' };
const SIGNES = { '^': ' ♯', '^^': ' 𝄪', _: ' ♭', __: ' 𝄫', '=': ' ♮', '': '' };

let connues = {};          // corrections lues, par partition
const pour = (p, i) => { const x = connues[p.id]?.pages?.[i + 1]; return x && x.base === empreinte(p.pages[i].abc) ? x : {}; };

// La page telle qu'elle doit être affichée, et les mesures confirmées
export const pageCorrigee = (p, i) => { const x = pour(p, i); return { abc: appliquer(p.pages[i].abc, x.notes), justes: [...(p.pages[i].justes || []), ...(Array.isArray(x.justes) ? x.justes : [])] }; };
export async function charger(jeton, p) {
  const avant = JSON.stringify(connues[p.id]?.pages);
  connues[p.id] = await lireCorrections(jeton, p.id);
  return JSON.stringify(connues[p.id].pages) !== avant;
}

// Ajoute des changements à ce que d'autres ont pu enregistrer entre-temps ; null = revenir à l'original
async function enregistrer(jeton, p, i, { notes = {}, juste }) {
  const base = empreinte(p.pages[i].abc);
  connues[p.id] = await modifierCorrections(jeton, p.id, (tout) => {
    const pages = tout.pages ||= {};
    const x = pages[i + 1]?.base === base ? pages[i + 1] : (pages[i + 1] = { base, notes: {}, justes: [] });
    for (const [k, v] of Object.entries(notes)) if (v === null) delete x.notes[k]; else x.notes[k] = v;
    if (juste) x.justes = [...new Set([...x.justes, juste])];
  });
}
export const confirmer = (jeton, p, i, mesure) => enregistrer(jeton, p, i, { juste: mesure });

// --- Écran de correction ---

let e = null;              // { jeton, p, i, n, c, essai, passe, choix, note }
const original = () => e.p.pages[e.i].abc;
const actuel = () => appliquer(original(), { ...pour(e.p, e.i).notes, ...e.essai });
const change = () => Object.keys(e.essai).length > 0;
export const enCours = () => !!e && change();

export function ouvrirMesure(jeton, p, i, n, c, { fini, alerte }) {
  e = { jeton, p, i, n, c, essai: {}, passe: [], choix: null, k: 0, fini, alerte };
  $('#message').value = '';
  dessiner();
}

function dessiner() {
  const abc = actuel(), vue = extraire(transposer(abc, e.c), e.n), { notes } = lireNotes(abc);
  $('#mesure-nom').textContent = (e.p.pages.length > 1 ? `Page ${e.i + 1}, mesure ` : 'Mesure ') + e.n;
  $('#mesure-nom').classList.toggle('seule', e.p.pages.length < 2);
  $('#mesure-avant').disabled = e.n < 2; $('#mesure-apres').disabled = e.n >= nombreDeMesures(abc);
  const g = graverMesure(vue.abc, vue.suite);
  $('#loupe').replaceChildren(g.svg);
  const note = e.choix === null ? null : notes[e.choix];
  for (const el of g.tetes.get(e.choix) || []) el.classList.add('choisie');
  $('#loupe').onclick = (ev) => {
    let mieux = null, d = 44;
    for (const [i, els] of g.tetes) for (const el of els) {
      const r = el.getBoundingClientRect();
      const x = Math.max(r.left - ev.clientX, 0, ev.clientX - r.right), y = Math.max(r.top - ev.clientY, 0, ev.clientY - r.bottom), z = Math.hypot(x, y);
      if (z < d) { d = z; mieux = i; }
    }
    if (mieux !== null) { e.choix = mieux; e.k = Math.max(0, hauteurs(notes[mieux].texte).length - 1); dessiner(); }
  };

  $('#outils').hidden = !note;
  $('#aide').textContent = note ? (hauteurs(note.texte).length ? 'La note choisie est en bleu.' : 'Le silence choisi est en bleu.') : 'Touchez la note à corriger.';
  if (note) {
    const vues = hauteurs(lireNotes(transposer(abc, e.c)).notes[e.choix].texte), v = duree(note, abc);
    e.k = Math.min(e.k, Math.max(0, vues.length - 1));
    $('#accord').hidden = vues.length < 2;
    $('#accord div').replaceChildren(...vues.map((h, k) => bouton(NOMS[h.lettre.toUpperCase()] + SIGNES[h.signe], () => { e.k = k; dessiner(); }, k === e.k)).reverse());
    $('#hauteur').hidden = !vues.length;
    document.querySelectorAll('#signes button').forEach((b) => b.setAttribute('aria-pressed', vues[e.k]?.signe === b.dataset.signe));
    const simple = [1, 0.5, 0.25, 0.125, 0.0625, 0.03125].find((x) => x === v || x * 1.5 === v);
    document.querySelectorAll('#durees button[data-duree]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.duree === simple));
    $('#pointee').setAttribute('aria-pressed', !!simple && v === simple * 1.5);
    $('#pointee').disabled = !simple;
  }
  $('#compte').hidden = !change() || g.juste;
  $('#defaire').disabled = !e.passe.length;
  $('#garder').disabled = !change();
  const deja = Object.keys(pour(e.p, e.i).notes || {}).some((k) => vue.suite.includes(+k) && e.essai[k] === undefined);
  $('#origine-mesure').hidden = !deja;
  const x = e.p.pages[e.i].doutes.find((d) => d.mesure === e.n && !pageCorrigee(e.p, e.i).justes.includes(e.n));
  $('#doute-mesure').hidden = !x;
  if (x) $('#doute-mesure p').textContent = 'À vérifier : ' + x.texte;
}

function bouton(texte, faire, actif) {
  const b = Object.assign(document.createElement('button'), { textContent: texte, type: 'button', onclick: faire });
  b.setAttribute('aria-pressed', !!actif);
  return b;
}
function poser(changements) { e.passe.push(e.essai); e.essai = { ...e.essai, ...changements }; dessiner(); }
const modifier = (faire) => { const abc = actuel(), n = lireNotes(abc).notes[e.choix], t = faire(n, abc); if (t !== n.texte) poser({ [e.choix]: t }); };

$('#plus-haut').onclick = () => modifier((n) => monter(n, e.k, e.c, 1));
$('#plus-bas').onclick = () => modifier((n) => monter(n, e.k, e.c, -1));
$('#signes').onclick = ({ target: b }) => { if (b.dataset.signe !== undefined) modifier((n) => alterer(n, e.k, e.c, b.dataset.signe)); };
$('#durees').onclick = ({ target: b }) => {
  if (b.dataset.duree) modifier((n, abc) => changerDuree(n, abc, +b.dataset.duree));
  else if (b.id === 'pointee') modifier((n, abc) => changerDuree(n, abc, duree(n, abc) * (b.getAttribute('aria-pressed') === 'true' ? 2 / 3 : 1.5)));
};
$('#enlever').onclick = () => modifier((n) => enlever(n, e.k));
$('#defaire').onclick = () => { e.essai = e.passe.pop(); dessiner(); };
$('#origine-mesure').onclick = () => {
  const { suite } = extraire(actuel(), e.n), faites = pour(e.p, e.i).notes || {};
  poser(Object.fromEntries(Object.keys(faites).filter((k) => suite.includes(+k)).map((k) => [k, null])));
};
const aller = (pas) => { e.n += pas; e.choix = null; dessiner(); };
$('#mesure-avant').onclick = () => aller(-1);
$('#mesure-apres').onclick = () => aller(1);

async function envoyer(b, faire, merci) {
  const texte = b.textContent, ici = e;
  b.disabled = true; b.textContent = 'Envoi…'; ici.alerte('');
  try { await faire(); ici.essai = {}; ici.fini(merci); } catch (x) { console.error(x); ici.alerte(x.message); b.disabled = false; }
  b.textContent = texte;
}
$('#garder').onclick = ({ target: b }) => {
  // la mesure corrigée n'est plus douteuse
  const juste = !$('#doute-mesure').hidden ? e.n : undefined;
  envoyer(b, () => enregistrer(e.jeton, e.p, e.i, { notes: e.essai, juste }), 'Merci ! La correction est enregistrée, dans toutes les tonalités.');
};
$('#juste').onclick = ({ target: b }) => envoyer(b, () => enregistrer(e.jeton, e.p, e.i, { notes: e.essai, juste: e.n }), 'Merci ! Cette mesure est confirmée.');
$('#signaler').onsubmit = (ev) => {
  ev.preventDefault();
  const texte = $('#message').value.trim();
  if (!texte) return;
  envoyer(ev.target.querySelector('button'), async () => {
    await envoyerSignalement(e.jeton, { partition: e.p.id, page: e.i + 1, mesure: e.n, decalageAffiche: e.c, texte });
    if (change()) await enregistrer(e.jeton, e.p, e.i, { notes: e.essai });
  }, "Merci ! Votre message est envoyé. L'erreur sera regardée dans les prochains jours.");
};
