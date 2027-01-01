// L'affichage. Les règles de calcul, de fusion et de chiffrement sont dans donnees.js.
import { RYTHMES, dechiffrer, defaut, fusionner, manque, modifier, parMois, prelevements } from './donnees.js';
import { logo } from './logos.js';

const $ = (s) => document.querySelector(s);
const TYPES = {
  abonnement: { titre: 'Abonnements', un: 'un abonnement' },
  fixe: { titre: 'Frais fixes', un: 'un frais fixe' },
};
const IDEES = ['Loyer', 'Électricité', 'Chauffage', 'Eau', 'Internet', 'Téléphone', 'Assurance', 'Transport'];
const MOIS = [...Array(12)].map((_, m) => new Date(2027, m, 1).toLocaleDateString('fr-FR', { month: 'long' }));

const euros = (v) => v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const somme = (liste) => liste.reduce((t, p) => t + p.ligne.montant, 0);
// h('p', { class: 'x' }, 'texte', enfant…) : le texte n'est jamais interprété comme du HTML
function h(nom, attributs, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(attributs ?? {})) {
    if (k.startsWith('on')) e[k] = v;
    else if (v === true) e.setAttribute(k, '');
    else if (v != null && v !== false) e.setAttribute(k, v);
  }
  e.append(...enfants.filter((x) => x != null && x !== false));
  return e;
}
function picto(trace) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(s.namespaceURI, 'path');
  p.setAttribute('d', trace);
  s.append(p);
  return s;
}
function avis(texte) {
  $('#avis').textContent = texte;
  $('#avis').classList.add('vu');
  clearTimeout(avis.fin);
  avis.fin = setTimeout(() => $('#avis').classList.remove('vu'), 2600);
}

// ---------- Données de l'appareil ----------
const lire = (n) => {
  try {
    return localStorage.getItem('depenses.' + n);
  } catch {
    return null;
  }
};
const ecrire = (n, v) => {
  try {
    localStorage.setItem('depenses.' + n, v);
    return true;
  } catch {
    return false;
  }
};
let toutes = [];
const actives = () => toutes.filter((l) => !l.supprime);
function garder() {
  if (!ecrire('lignes', JSON.stringify(toutes))) avis('Impossible d’enregistrer sur cet appareil');
  afficher();
}

// Récupère les données publiées et y ajoute les changements faits ici
async function synchroniser(code) {
  const reponse = await fetch('donnees.bin', { cache: 'no-cache' });
  if (!reponse.ok) throw new Error('donnees.bin : ' + reponse.status);
  const publiees = await dechiffrer(new Uint8Array(await reponse.arrayBuffer()), code);
  const avant = JSON.stringify(toutes);
  toutes = fusionner(toutes, publiees);
  if (JSON.stringify(toutes) != avant) garder();
}

// ---------- Affichage ----------
let debut; // aujourd'hui
let an, mois, choisi; // mois affiché, jour touché
function aMaintenant() {
  const d = new Date();
  debut = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  [an, mois, choisi] = [d.getFullYear(), d.getMonth(), null];
}
const decalage = () => (an - debut.getFullYear()) * 12 + mois - debut.getMonth();

function quand(l) {
  if (l.pause) return l.note || 'En pause';
  if (manque(l).length) return 'Il manque ' + manque(l).join(' et ');
  const jour = l.jour == 1 ? '1er' : l.jour;
  const rythme = l.tous == 1 ? `Le ${jour} du mois` : `Le ${jour}, ${RYTHMES[l.tous].toLowerCase()}`;
  return l.note ? `${rythme} · ${l.note}` : rythme;
}
// Logo de la dépense : le sien, sinon celui reconnu d'après son nom, sinon son initiale
function pastille(l) {
  const e = h('i', { class: l.type, 'aria-hidden': 'true' });
  const connu = !l.logo && logo(l.nom);
  if (l.logo) e.append(h('img', { src: l.logo, alt: '' }));
  else if (connu) {
    const dessin = picto('');
    dessin.setAttribute('viewBox', connu.cadre);
    dessin.innerHTML = connu.dessin; // vient de logos.js, jamais d'une saisie
    if (connu.fond) {
      e.classList.add('marque');
      e.style.background = connu.fond;
      e.style.color = connu.couleur;
    }
    e.append(dessin);
  } else e.textContent = [...l.nom][0].toUpperCase();
  return e;
}
const rangee = (l, detail = quand(l)) =>
  h('button', { class: 'ligne' + (l.pause ? ' pause' : ''), onclick: () => ouvrirFiche(l) },
    pastille(l),
    h('div', null, h('b', null, l.nom), detail && h('span', null, detail)),
    h('em', null, l.montant == null ? '–' : euros(l.montant), l.tous > 1 && l.montant != null && h('span', null, `${euros(parMois(l))} / mois`)),
  );
const grosTotal = (v) => h('p', { class: 'somme' }, euros(v), h('small', null, 'par mois'));
const totalDe = (type) => actives().filter((l) => l.type == type && !l.pause).reduce((t, l) => t + parMois(l), 0);

function afficher() {
  afficherTotal();
  afficherMois();
  afficherJour();
  afficherSuite();
  afficherAVerifier();
  afficherListe('abonnement');
  afficherListe('fixe');
}

function afficherTotal() {
  const a = totalDe('abonnement');
  const f = totalDe('fixe');
  const barre = h('div', { class: 'barre', 'aria-hidden': 'true' });
  for (const [v, c] of [[a, ''], [f, 'fixe']]) {
    if (!v) continue;
    const part = h('i', { class: c });
    part.style.flexGrow = v;
    barre.append(part);
  }
  $('#total').replaceChildren(
    grosTotal(a + f),
    barre,
    h('div', { class: 'parts' },
      h('span', null, h('i', { class: 'pt' }), 'Abonnements ', h('b', null, euros(a))),
      h('span', null, h('i', { class: 'pt fixe' }), 'Frais fixes ', h('b', null, euros(f)))),
  );
}

function afficherMois() {
  const liste = prelevements(actives(), an, mois);
  const aller = (pas) => () => {
    const d = new Date(an, mois + pas, 1);
    [an, mois, choisi] = [d.getFullYear(), d.getMonth(), null];
    afficherMois();
    afficherJour();
  };
  const grille = h('div', { class: 'grille' }, ...'LMMJVSD'.split('').map((j) => h('span', { 'aria-hidden': 'true' }, j)));
  const nb = new Date(an, mois + 1, 0).getDate();
  for (let j = 1; j <= nb; j++) {
    const date = new Date(an, mois, j);
    const ici = liste.filter((p) => p.jour == j);
    const a = (t) => ici.some((p) => p.ligne.type == t);
    const classes = ['case', a('abonnement') && 'abo', a('fixe') && 'fixe', date < debut && 'passe', +date == +debut && 'auj'];
    const total = somme(ici);
    const c = h('button', {
      class: classes.filter(Boolean).join(' '),
      'aria-pressed': String(choisi == j),
      'aria-label': `${j} ${MOIS[mois]}${ici.length ? ', ' + euros(total) : ''}`,
      onclick: () => {
        choisi = choisi == j ? null : j;
        afficherMois();
        afficherJour();
        if (choisi) $('#jour').scrollIntoView({ block: 'nearest' });
      },
    }, String(j), ici.length > 0 && h('small', null, total < 100 ? total.toFixed(2).replace('.', ',') : Math.round(total) + ' €'));
    if (j == 1) c.style.gridColumnStart = ((date.getDay() + 6) % 7) + 1;
    grille.append(c);
  }
  $('#mois').replaceChildren(
    h('div', { class: 'titre-mois' },
      h('h2', null, `${MOIS[mois]} ${an}`),
      h('span', null, euros(somme(liste))),
      h('button', { class: 'rond', 'aria-label': 'Mois précédent', disabled: decalage() <= 0, onclick: aller(-1) }, picto('M15 5l-7 7 7 7')),
      h('button', { class: 'rond', 'aria-label': 'Mois suivant', disabled: decalage() >= 24, onclick: aller(1) }, picto('M9 5l7 7-7 7'))),
    grille,
  );
}

function afficherJour() {
  $('#jour').hidden = !choisi;
  if (!choisi) return;
  const ici = prelevements(actives(), an, mois).filter((p) => p.jour == choisi);
  const jour = choisi;
  const titre = new Date(an, mois, jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#jour').replaceChildren(
    h('div', { class: 'bloc' },
      h('h2', null, titre[0].toUpperCase() + titre.slice(1)),
      ...(ici.length ? ici.map((p) => rangee(p.ligne)) : [h('p', { class: 'gris' }, 'Aucun prélèvement ce jour-là.')]),
      !ici.length && h('div', { class: 'puces' }, h('button', { onclick: () => ouvrirFiche(null, { jour }) }, 'Ajouter une dépense'))),
  );
}

function afficherSuite() {
  const jours = [];
  for (let m = 0; m < 13 && jours.length < 4; m++) {
    const d = new Date(debut.getFullYear(), debut.getMonth() + m, 1);
    for (const p of prelevements(actives(), d.getFullYear(), d.getMonth())) {
      const date = new Date(d.getFullYear(), d.getMonth(), p.jour);
      if (date < debut) continue;
      if (+jours.at(-1)?.date != +date) jours.push({ date, liste: [] });
      jours.at(-1).liste.push(p);
    }
  }
  const dans = (date) => {
    const n = Math.round((date - debut) / 864e5);
    return n == 0 ? 'Aujourd’hui' : n == 1 ? 'Demain' : `Dans ${n} jours`;
  };
  $('#suite').replaceChildren(
    h('div', { class: 'bloc' },
      h('h2', null, 'Prochains prélèvements'),
      ...(jours.length ? [] : [h('p', { class: 'gris' }, 'Rien de prévu pour l’instant.')]),
      ...jours.slice(0, 4).flatMap(({ date, liste }) => [
        h('div', { class: 'date' },
          h('span', null, `${dans(date)}, le ${date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`),
          liste.length > 1 && h('span', null, euros(somme(liste)))),
        h('div', null, ...liste.map((p) => rangee(p.ligne, null))),
      ])),
  );
}

function afficherAVerifier() {
  const liste = actives().filter((l) => !l.pause && manque(l).length);
  $('#verifier').replaceChildren(
    h('div', { class: 'bloc' },
      h('h2', null, 'À vérifier'),
      ...(liste.length ? liste.map((l) => rangee(l)) : [h('p', { class: 'ok' }, picto('M5 12.5l4.5 4.5L19 7.5'), 'Tout est renseigné')])),
  );
}

function afficherListe(type) {
  const liste = actives().filter((l) => l.type == type).sort((a, b) => (a.jour ?? 99) - (b.jour ?? 99) || (b.montant ?? 0) - (a.montant ?? 0));
  const enCours = liste.filter((l) => !l.pause);
  const enPause = liste.filter((l) => l.pause);
  const idees = type == 'fixe' ? IDEES.filter((n) => !liste.some((l) => l.nom.toLowerCase().startsWith(n.toLowerCase()))) : [];
  const { titre, un } = TYPES[type];
  $('#' + type).replaceChildren(
    h('p', { class: 'gris' }, titre),
    grosTotal(totalDe(type)),
    enCours.length ? h('div', { class: 'bloc' }, ...enCours.map((l) => rangee(l))) : '',
    enPause.length ? h('div', { class: 'bloc' }, h('h2', null, 'En pause'), ...enPause.map((l) => rangee(l))) : '',
    idees.length ? h('div', { class: 'bloc' }, h('h2', null, 'Ajouter'),
      h('div', { class: 'puces' }, ...idees.map((nom) => h('button', { onclick: () => ouvrirFiche(null, { type, nom }) }, nom)),
        h('button', { onclick: () => ouvrirFiche(null, { type }) }, 'Autre')))
      : h('div', { class: 'bloc puces' }, h('button', { onclick: () => ouvrirFiche(null, { type }) }, `Ajouter ${un}`)),
  );
}

let vue = 'calendrier';
$('nav').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  vue = b.dataset.vue;
  for (const x of document.querySelectorAll('nav button')) {
    if (x == b) x.setAttribute('aria-current', 'page');
    else x.removeAttribute('aria-current');
    $('#' + x.dataset.vue).hidden = x != b;
  }
  scrollTo(0, 0);
};

// ---------- Fiche d'une dépense ----------
let enFiche, type, sur;
for (const [v, t] of Object.entries(RYTHMES)) $('#f-tous').append(new Option(t, v));
$('#f-mois').append(new Option('Choisir…', ''), ...MOIS.map((m, i) => new Option(m, i + 1)));
const choisirType = (t) => {
  type = t;
  for (const b of document.querySelectorAll('[data-type]')) b.setAttribute('aria-pressed', String(b.dataset.type == t));
  $('#f-aide').hidden = t != 'fixe';
};
$('.seg').onclick = (e) => e.target.dataset.type && choisirType(e.target.dataset.type);
const rythmeChange = () => ($('#f-mois-bloc').hidden = $('#f-tous').value == 1);
$('#f-tous').onchange = rythmeChange;

function ouvrirFiche(ligne, debutFiche = {}) {
  enFiche = ligne;
  sur = false;
  const l = ligne ?? { type: 'abonnement', nom: '', tous: 1, ...debutFiche };
  choisirType(l.type);
  $('#fiche-titre').textContent = ligne ? 'Modifier' : 'Nouvelle dépense';
  $('#f-nom').value = l.nom;
  $('#f-montant').value = l.montant == null ? '' : l.montant.toFixed(2).replace('.', ',');
  $('#f-jour').value = l.jour ?? '';
  $('#f-tous').value = l.tous;
  $('#f-mois').value = l.mois ?? '';
  $('#f-note').value = l.note ?? '';
  $('#f-erreur').textContent = '';
  $('#f-actions').hidden = !ligne;
  $('#f-pause').textContent = l.pause ? 'Réactiver' : 'Mettre en pause';
  $('#f-supprimer').textContent = 'Supprimer';
  rythmeChange();
  $('#fiche').showModal();
  if (!ligne) $(l.nom ? '#f-montant' : '#f-nom').focus();
}

// Lit la fiche ; renvoie null et l'explique si une valeur est impossible. Un champ vide est permis : il ira dans « À vérifier ».
function saisie() {
  const refus = (champ, texte) => {
    $('#f-erreur').textContent = texte;
    $(champ).focus();
    return null;
  };
  const nom = $('#f-nom').value.trim();
  const brut = $('#f-montant').value.replace(/[\s€]/g, '').replace(',', '.');
  const jour = $('#f-jour').value.trim();
  const tous = +$('#f-tous').value;
  if (!nom) return refus('#f-nom', 'Donne un nom à cette dépense.');
  if (brut && !(/^\d*\.?\d*$/.test(brut) && +brut >= 0.01)) return refus('#f-montant', 'Le montant doit être un nombre, par exemple 12,50.');
  if (jour && !(/^\d+$/.test(jour) && +jour >= 1 && +jour <= 31)) return refus('#f-jour', 'Le jour doit être entre 1 et 31.');
  return {
    type,
    nom,
    montant: brut ? Math.round(+brut * 100) / 100 : null,
    jour: jour ? +jour : null,
    tous,
    mois: tous > 1 && $('#f-mois').value ? +$('#f-mois').value : null,
    note: $('#f-note').value.trim() || null,
  };
}
function enregistrer(plus, texte) {
  const valeurs = saisie();
  if (!valeurs) return;
  // la synchronisation a pu remplacer la ligne pendant que la fiche était ouverte
  let ligne = enFiche && toutes.find((l) => l.id == enFiche.id);
  if (!ligne) toutes.push((ligne = { id: crypto.randomUUID() }));
  modifier(ligne, { ...valeurs, ...plus });
  $('#fiche').close();
  garder();
  avis(!ligne.pause && manque(ligne).length ? 'Enregistré, à compléter plus tard' : texte);
}
$('#fiche form').onsubmit = (e) => {
  e.preventDefault();
  enregistrer({}, 'Enregistré');
};
$('#f-pause').onclick = () => enregistrer({ pause: !enFiche.pause }, enFiche.pause ? 'Réactivé' : 'Mis en pause');
$('#f-supprimer').onclick = (e) => {
  if (!sur) {
    sur = true;
    e.currentTarget.textContent = 'Confirmer';
    return;
  }
  modifier(toutes.find((l) => l.id == enFiche.id), { supprime: true });
  $('#fiche').close();
  garder();
  avis('Supprimé');
};
$('#ajouter').onclick = () => ouvrirFiche(null, { type: vue == 'fixe' ? 'fixe' : 'abonnement' });

// ---------- Réglages ----------
$('#reglages').onclick = () => $('#menu').showModal();
for (const d of document.querySelectorAll('dialog')) {
  // toucher à côté de la fenêtre la ferme aussi
  d.onclick = (e) => {
    const r = d.getBoundingClientRect();
    const dehors = e.target == d && (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right);
    if (dehors || e.target.closest('[data-fermer]')) d.close();
  };
}
$('#exporter').onclick = async () => {
  const fichier = new File([JSON.stringify(toutes, null, 1)], 'depenses.json', { type: 'application/json' });
  if (navigator.canShare?.({ files: [fichier] }) && matchMedia('(pointer:coarse)').matches) {
    await navigator.share({ files: [fichier] }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(fichier);
  h('a', { href: url, download: fichier.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
$('#importer').onclick = () => $('#fichier').click();
$('#fichier').onchange = async (e) => {
  const [f] = e.target.files;
  e.target.value = '';
  if (!f) return;
  try {
    const lignes = JSON.parse(await f.text());
    if (defaut(lignes)) throw 0;
    toutes = fusionner(toutes, lignes);
    $('#menu').close();
    garder();
    avis('Sauvegarde ajoutée');
  } catch {
    $('#menu').close();
    avis('Ce fichier n’est pas une sauvegarde de Dépenses');
  }
};
$('#effacer').onclick = () => {
  if (!confirm('Effacer les dépenses et le code de cet appareil ?')) return;
  for (const n of ['lignes', 'code']) localStorage.removeItem('depenses.' + n);
  location.reload();
};

// ---------- Ouverture ----------
function montrer() {
  $('#entree').hidden = true;
  $('#appli').hidden = false;
  aMaintenant();
  afficher();
}
async function entrer(code) {
  $('#message').textContent = 'Ouverture…';
  try {
    await synchroniser(code);
    ecrire('code', code);
    montrer();
  } catch (e) {
    $('#entree').hidden = false;
    $('#message').textContent = e.name == 'OperationError' ? 'Ce code ne correspond pas.' : 'Impossible de charger. Vérifie la connexion.';
  }
}
$('#entree').onsubmit = (e) => {
  e.preventDefault();
  entrer($('#code').value);
};

const duLien = location.hash.slice(1);
if (duLien) history.replaceState(null, '', location.pathname);
try {
  toutes = JSON.parse(lire('lignes')) ?? [];
} catch {}
aMaintenant();
const connu = lire('code');
if (connu) {
  montrer();
  synchroniser(connu).catch(() => {}); // hors connexion : l'appli marche avec ce qu'elle a déjà
} else if (duLien) entrer(duLien);
else $('#entree').hidden = false;

// Au retour dans l'appli : la date a pu changer, et des données être publiées
document.addEventListener('visibilitychange', () => {
  const code = lire('code');
  if (document.hidden || !code) return;
  if (new Date().toDateString() != debut.toDateString()) {
    aMaintenant();
    afficher();
  }
  synchroniser(code).catch(() => {});
});
