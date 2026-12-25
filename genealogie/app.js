// Point d'entrée : ouvre les données avec le code de la famille, puis monte les cinq onglets.
import { $, D, ancetres, decompresse, generation, preparer } from './commun.js';
import { monterFiche } from './fiche.js';
import { monterEventail } from './eventail.js';
import { monterArbre } from './arbre.js';
import { monterActes } from './actes.js';
import { monterDates } from './dates.js';
import { monterLieux } from './lieux.js';
import { monterRecit } from './recit.js';
import { monterClassements } from './classements.js';

const TOURS = 3000000; // même valeur dans outil.mjs
const memoire = {
  lit: (n) => {
    try {
      return localStorage.getItem('genealogie.' + n) || '';
    } catch {
      return '';
    }
  },
  ecrit: (n, v) => {
    try {
      localStorage.setItem('genealogie.' + n, v);
    } catch {}
  },
};

let paquet;
async function ouvrir(saisi) {
  const code = saisi.toUpperCase().replace(/[^A-Z0-9]/g, '');
  paquet ??= new Uint8Array(await (await fetch('donnees.bin', { cache: 'no-cache' })).arrayBuffer());
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
  const regle = { name: 'PBKDF2', hash: 'SHA-256', salt: paquet.slice(0, 16), iterations: TOURS };
  const cle = await crypto.subtle.deriveKey(regle, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const clair = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: paquet.slice(16, 28) }, cle, paquet.slice(28));
  preparer(await decompresse(clair));
  memoire.ecrit('code', code);
  $('#entree').hidden = true;
  $('#appli').hidden = false;
  monter(code);
}

function monter(code) {
  const incertains = [...ancetres].filter((k) => D.personnes[k].niveau == 'hypothese').length;
  const total = `${ancetres.size - 1} ancêtres${incertains ? ` (dont ${incertains} à confirmer)` : ''}`;
  document.title = $('#titre').textContent = D.reglages.titre;
  $('#sous-titre').textContent = D.reglages.sousTitre
    .replace('{ancetres}', total)
    .replace('{generations}', Math.max(...[...ancetres].map((k) => generation[k])));
  monterFiche();
  monterEventail();
  monterArbre();
  monterActes();
  monterDates();
  monterLieux();
  monterRecit();
  monterClassements();

  $('nav').onclick = (e) => {
    const onglet = e.target.closest('[role=tab]');
    if (!onglet) return;
    for (const t of document.querySelectorAll('[role=tab]')) {
      t.setAttribute('aria-selected', t == onglet);
      $('#' + t.getAttribute('aria-controls')).hidden = t != onglet;
    }
    const haut = $('header').offsetHeight;
    if (scrollY > haut) scrollTo(0, haut);
  };

  // le bouton maison ne s'affiche que si l'appli a été ouverte depuis le menu
  $('#maison').hidden = !memoire.lit('menu');
  $('#partager').onclick = async (e) => {
    const url = `${location.origin}/genealogie/#${code}`;
    const bouton = e.currentTarget;
    try {
      if (navigator.share) return await navigator.share({ title: 'Notre arbre généalogique', url });
      await navigator.clipboard.writeText(url);
      bouton.textContent = 'Lien copié';
      setTimeout(() => (bouton.textContent = 'Partager à la famille'), 2000);
    } catch (erreur) {
      if (erreur.name != 'AbortError') prompt('Copiez ce lien :', url);
    }
  };
}

// Entrée : le code vient du lien, sinon de la dernière visite, sinon on le demande
try {
  const venu = new URL(document.referrer);
  if (venu.origin == location.origin && venu.pathname == '/') memoire.ecrit('menu', '1');
} catch {}
const demande = (message) => {
  $('#entree').hidden = false;
  $('#message').textContent = message;
};
// un mauvais code échoue au déchiffrement (OperationError) ; tout le reste est une vraie panne
const panne = (e) => {
  if (e.name == 'OperationError') return false;
  console.error(e);
  demande('La page n’a pas pu se charger. Vérifiez la connexion, puis rechargez.');
  return true;
};
$('#entree').onsubmit = async (e) => {
  e.preventDefault();
  $('#message').textContent = 'Ouverture…';
  try {
    await ouvrir($('#code').value);
  } catch (erreur) {
    if (!panne(erreur)) demande('Ce code ne correspond pas. Vérifiez-le et réessayez.');
  }
};
let duLien = '';
try {
  duLien = decodeURIComponent(location.hash.slice(1));
} catch {}
let ouvert = false;
let casse = false;
for (const code of [duLien, memoire.lit('code')]) {
  if (!code || ouvert || casse) continue;
  try {
    await ouvrir(code);
    ouvert = true;
  } catch (erreur) {
    casse = panne(erreur);
  }
}
if (!ouvert && !casse) demande(duLien ? 'Ce lien est incomplet ou n’est plus valable. Demandez-en un nouveau.' : '');
