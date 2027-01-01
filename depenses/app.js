// L'affichage. Les règles de calcul, de fusion et de chiffrement sont dans donnees.js.
import { RYTHMES, dechiffrer, defaut, fusionner, manque, modifier, parMois, prelevements, rappel } from './donnees.js?v=mydeyj2d';
import { logo, pageResilier } from './logos.js?v=mydeyj2d';

const VERSION = 'mydeyj2d'; // écrite par « outil.mjs version », comme les ?v=
// Le navigateur garde les fichiers dix minutes : si la page et ce fichier ne sont pas de la même version,
// on redemande la page au site, une seule fois. Les données de l'appareil ne sont pas touchées.
async function verifierVersion() {
  if (document.documentElement.dataset.version == VERSION) return;
  const cle = 'depenses.rechargee';
  if (sessionStorage.getItem(cle) == VERSION) return;
  sessionStorage.setItem(cle, VERSION);
  await fetch(location.pathname, { cache: 'reload' });
  location.reload();
  await new Promise(() => {});
}
await verifierVersion().catch(() => {});

const $ = (s) => document.querySelector(s);
const TYPES = {
  abonnement: { titre: 'Abonnements', un: 'un abonnement' },
  fixe: { titre: 'Frais fixes', un: 'un frais fixe' },
};
const IDEES = ['Loyer', 'Électricité', 'Chauffage', 'Eau', 'Internet', 'Téléphone', 'Assurance', 'Transport'];
const MOIS = [...Array(12)].map((_, m) => new Date(2027, m, 1).toLocaleDateString('fr-FR', { month: 'long' }));

const euros = (v) => v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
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
const actives = () => toutes.filter((l) => !l.supprime && l.type != 'budget');
// le budget est une ligne comme les autres, pour être fusionné et sauvegardé avec elles
const budget = () => toutes.find((l) => l.type == 'budget' && !l.supprime)?.montant;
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
let choisi; // jour touché dans le calendrier
function aMaintenant() {
  const d = new Date();
  debut = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  choisi = null;
}
const duMois = () => prelevements(actives(), debut.getFullYear(), debut.getMonth());

// Prochain prélèvement d'une dépense active et complète
function prochain(l) {
  for (let m = 0; m <= 12; m++) {
    const d = new Date(debut.getFullYear(), debut.getMonth() + m, 1);
    for (const p of prelevements([l], d.getFullYear(), d.getMonth())) {
      d.setDate(p.jour);
      if (d >= debut) return d;
    }
  }
}
const ecart = (date) => Math.round((date - debut) / 864e5);
const leJour = (date) => date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
const finDe = (l) => l.fin && new Date(l.fin + 'T00:00');
// Date à rappeler : la fin d'essai ou d'engagement, sinon la prochaine échéance si elle n'est pas mensuelle
function dateRappel(l) {
  if (l.fin && finDe(l) >= debut) return finDe(l);
  return l.tous > 1 && !manque(l).length ? prochain({ ...l, pause: false }) : undefined;
}
function dans(date) {
  const n = ecart(date);
  const jour = leJour(date);
  return n == 0 ? 'Prélevé aujourd’hui' : n == 1 ? `Prélevé demain, le ${jour}` : n <= 31 ? `Dans ${n} jours, le ${jour}` : `Prochain le ${jour}`;
}

function quand(l) {
  if (l.pause) return l.note || 'En pause';
  if (manque(l).length) return 'Il manque ' + manque(l).join(' et ');
  const jour = l.jour == 1 ? '1er' : l.jour;
  const rythme = l.tous == 1 ? `Le ${jour} du mois` : `Le ${jour}, ${RYTHMES[l.tous].toLowerCase()}`;
  return [rythme, l.fin && `à revoir avant le ${leJour(finDe(l))}`, l.note].filter(Boolean).join(' · ');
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
  afficherActifs();
  afficherMois();
  afficherJour();
  afficherAVerifier();
  afficherListe('abonnement');
  afficherListe('fixe');
}

// Ce qui est actif en ce moment : chaque dépense une seule fois, la prochaine prélevée en premier
function afficherActifs() {
  const groupe = (type) => {
    const liste = actives().filter((l) => l.type == type && !l.pause);
    if (!liste.length && type == 'fixe') return '';
    const dates = new Map(liste.map((l) => [l, prochain(l)]));
    liste.sort((a, b) => (dates.get(a) ?? Infinity) - (dates.get(b) ?? Infinity) || b.montant - a.montant);
    return h('div', { class: 'bloc' },
      h('div', { class: 'titre' }, h('h2', null, type == 'fixe' ? 'Frais fixes' : 'Abonnements actifs'), h('span', null, euros(totalDe(type)))),
      ...(liste.length ? liste.map((l) => rangee(l, dates.get(l) ? dans(dates.get(l)) : quand(l))) : [h('p', { class: 'gris' }, 'Aucun abonnement actif.')]));
  };
  const total = totalDe('abonnement') + totalDe('fixe');
  const reste = budget() - total;
  $('#actifs').replaceChildren(
    grosTotal(total),
    h('p', { class: 'an' }, `soit ${euros(total * 12)} par an`),
    budget()
      ? h('button', { class: 'reste', onclick: ouvrirBudget }, h('span', null, reste < 0 ? 'Il te manque par mois' : 'Il te reste par mois'), h('b', { class: reste < 0 ? 'rouge' : null }, euros(Math.abs(reste))))
      : h('button', { class: 'reste', onclick: ouvrirBudget }, 'Voir ce qu’il me reste par mois', picto('M9 5l7 7-7 7')),
    groupe('abonnement'), groupe('fixe'));
}

function afficherMois() {
  const [an, mois] = [debut.getFullYear(), debut.getMonth()];
  const liste = duMois();
  const grille = h('div', { class: 'grille' }, ...'LMMJVSD'.split('').map((j) => h('span', { 'aria-hidden': 'true' }, j)));
  const nb = new Date(an, mois + 1, 0).getDate();
  for (let j = 1; j <= nb; j++) {
    const ici = liste.filter((p) => p.jour == j).map((p) => p.ligne);
    const montres = ici.length > 2 ? 1 : ici.length;
    const classes = ['case', ici.length && 'pleine', j < debut.getDate() && 'passe', j == debut.getDate() && 'auj'];
    const c = h('button', {
      class: classes.filter(Boolean).join(' '),
      'aria-pressed': String(choisi == j),
      'aria-label': [`${j} ${MOIS[mois]}`, ...ici.map((l) => l.nom)].join(', '),
      onclick: () => {
        choisi = choisi == j ? null : j;
        afficherMois();
        afficherJour();
        if (choisi) $('#jour').scrollIntoView({ block: 'nearest' });
      },
    }, String(j), ici.length > 0 && h('div', null, ...ici.slice(0, montres).map(pastille), ici.length > montres && h('small', null, `+${ici.length - montres}`)));
    if (j == 1) c.style.gridColumnStart = ((new Date(an, mois, 1).getDay() + 6) % 7) + 1;
    grille.append(c);
  }
  $('#mois').replaceChildren(h('h2', null, `${MOIS[mois][0].toUpperCase() + MOIS[mois].slice(1)} ${an}`), grille);
}

function afficherJour() {
  $('#jour').hidden = !choisi;
  if (!choisi) return;
  const ici = duMois().filter((p) => p.jour == choisi);
  const jour = choisi;
  const titre = new Date(debut.getFullYear(), debut.getMonth(), jour).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('#jour').replaceChildren(
    h('div', { class: 'bloc' },
      h('h2', null, titre[0].toUpperCase() + titre.slice(1)),
      ...(ici.length ? ici.map((p) => rangee(p.ligne, null)) : [h('p', { class: 'gris' }, 'Aucun prélèvement ce jour-là.')]),
      !ici.length && h('div', { class: 'puces' }, h('button', { onclick: () => ouvrirFiche(null, { jour }) }, 'Ajouter une dépense'))),
  );
}

function afficherAVerifier() {
  const raison = (l) => {
    if (manque(l).length) return quand(l);
    if (l.fin && ecart(finDe(l)) <= 7) return finDe(l) < debut ? `La date du ${leJour(finDe(l))} est passée : toujours utile ?` : `Garder ou résilier ? À décider avant le ${leJour(finDe(l))}`;
    if (l.tous > 1 && ecart(prochain(l)) <= 7) return `Échéance à venir : ${leJour(prochain(l))}`;
  };
  const liste = actives().filter((l) => !l.pause && raison(l));
  $('#verifier').replaceChildren(
    h('div', { class: 'bloc' },
      h('h2', null, 'À vérifier'),
      ...(liste.length ? liste.map((l) => rangee(l, raison(l))) : [h('p', { class: 'ok' }, picto('M5 12.5l4.5 4.5L19 7.5'), 'Rien à signaler')])),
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
// Ce qui dépend de la saisie en cours : le mois, et le bouton de rappel s'il y a une date à rappeler
function rythmeChange() {
  const tous = +$('#f-tous').value;
  $('#f-mois-bloc').hidden = tous == 1;
  const l = { montant: 1, jour: +$('#f-jour').value || null, tous, mois: +$('#f-mois').value || null, fin: $('#f-fin').value };
  $('#f-rappel').hidden = !dateRappel(l);
}
$('#fiche form').oninput = rythmeChange;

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
  $('#f-fin').value = l.fin ?? '';
  $('#f-resilier').hidden = !ligne || l.type != 'abonnement';
  $('#f-resilier').textContent = `Comment résilier ${l.nom} ↗`;
  $('#f-resilier').href = pageResilier(l.nom);
  $('#f-erreur').textContent = '';
  $('#f-actions').hidden = !ligne;
  $('#f-pause').textContent = l.pause ? 'Réactiver' : 'Mettre en pause';
  $('#f-supprimer').textContent = 'Supprimer';
  rythmeChange();
  $('#fiche').showModal();
  if (!ligne) $(l.nom ? '#f-montant' : '#f-nom').focus();
}

// null si le champ est vide, undefined si ce n'est pas un montant
function lireMontant(texte) {
  const brut = texte.replace(/[\s€]/g, '').replace(',', '.');
  if (!brut) return null;
  return /^\d*\.?\d*$/.test(brut) && +brut >= 0.01 ? Math.round(+brut * 100) / 100 : undefined;
}
// Lit la fiche ; renvoie null et l'explique si une valeur est impossible. Un champ vide est permis : il ira dans « À vérifier ».
function saisie() {
  const refus = (champ, texte) => {
    $('#f-erreur').textContent = texte;
    $(champ).focus();
    return null;
  };
  const nom = $('#f-nom').value.trim();
  const montant = lireMontant($('#f-montant').value);
  const jour = $('#f-jour').value.trim();
  const tous = +$('#f-tous').value;
  if (!nom) return refus('#f-nom', 'Donne un nom à cette dépense.');
  if (montant === undefined) return refus('#f-montant', 'Le montant doit être un nombre, par exemple 12,50.');
  if (jour && !(/^\d+$/.test(jour) && +jour >= 1 && +jour <= 31)) return refus('#f-jour', 'Le jour doit être entre 1 et 31.');
  return {
    type,
    nom,
    montant,
    jour: jour ? +jour : null,
    tous,
    mois: tous > 1 && $('#f-mois').value ? +$('#f-mois').value : null,
    note: $('#f-note').value.trim() || null,
    fin: $('#f-fin').value || null,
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
  return ligne;
}
$('#fiche form').onsubmit = (e) => {
  e.preventDefault();
  enregistrer({}, 'Enregistré');
};
$('#f-rappel').onclick = () => {
  const ligne = enregistrer({}, 'Enregistré');
  if (!ligne) return;
  const source = ligne.fin && finDe(ligne) < debut ? { ...ligne, fin: null } : ligne;
  donner(new File([rappel(source, dateRappel(ligne), debut)], 'rappel.ics', { type: 'text/calendar' }));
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
// Donne un fichier : menu de partage sur téléphone, téléchargement sur ordinateur
async function donner(fichier) {
  if (navigator.canShare?.({ files: [fichier] }) && matchMedia('(pointer:coarse)').matches) {
    await navigator.share({ files: [fichier] }).catch(() => {});
    return;
  }
  const url = URL.createObjectURL(fichier);
  h('a', { href: url, download: fichier.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('#exporter').onclick = () => donner(new File([JSON.stringify(toutes, null, 1)], 'depenses.json', { type: 'application/json' }));
function ouvrirBudget() {
  $('#b-montant').value = budget()?.toFixed(2).replace('.', ',') ?? '';
  $('#b-erreur').textContent = '';
  $('#budget').showModal();
}
$('#budget form').onsubmit = (e) => {
  e.preventDefault();
  const montant = lireMontant($('#b-montant').value);
  if (montant === undefined) return ($('#b-erreur').textContent = 'Le budget doit être un nombre, par exemple 800.');
  let ligne = toutes.find((l) => l.id == 'budget');
  if (!ligne) toutes.push((ligne = { id: 'budget' }));
  modifier(ligne, { type: 'budget', nom: 'Budget', tous: 1, montant });
  $('#budget').close();
  garder();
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
