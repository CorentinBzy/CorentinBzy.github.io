// Fiche d'une personne : s'ouvre en touchant n'importe quel élément qui porte data-k.
import { $, D, ETIQUETTES, PREUVES, esc, femmes, image, ligne, source } from './commun.js';
import { monterParcours, section } from './parcours.js';

const gris = (s) => `<p class="gris">${s}</p>`;
const enfant = (k) => (D.personnes[k] ? ligne(k) : `<div class="p"><i></i><span>${esc(k)}</span></div>`);

function moment(e) {
  const quand = [e.date, e.lieu].filter(Boolean).join(', ') + (e.note ? ` (${e.note})` : '');
  if (!e.source && !e.niveau) return esc(quand);
  const preuve = ETIQUETTES[e.source ? D.sources[e.source].type : e.niveau];
  const acte = D.actes.some((a) => a.source == e.source);
  return `${esc(quand)} · ${acte ? `<button class="lien" data-acte="${e.source}">${preuve}</button>` : `<span class="gris">${preuve}</span>`}`;
}

function union(k, c) {
  const e = femmes.has(k) ? 'e' : '';
  const conjoint = c.pere == k ? c.mere : c.pere;
  const n = c.enfants.length;
  const titre = n > 1 ? `${conjoint ? 'Leurs' : 'Ses'} enfants (${n}${c.complet ? '' : ' connus'})` : conjoint ? 'Leur enfant' : 'Son enfant';
  return `<h3>Marié${e} à</h3>${
    conjoint
      ? ligne(conjoint) + `<p class="gris">${c.mariage ? 'Mariage : ' + moment(c.mariage) : 'Date du mariage à trouver'}</p>`
      : gris(e ? 'Mari encore inconnu' : 'Épouse encore inconnue')
  }
${n ? `<h3>${titre}</h3>` : ''}${c.enfants.map(enfant).join('')}${n == 1 && !c.complet ? gris('Seul enfant connu à ce stade.') : ''}`;
}

export function ouvrirFiche(k) {
  const p = D.personnes[k];
  const e = femmes.has(k) ? 'e' : '';
  const lignes = [
    ['Né' + e, p.naissance && moment(p.naissance)],
    ['Mort' + e, p.deces && moment(p.deces)],
    ['Métier', p.metier && esc(p.metier)],
  ].filter((l) => l[1]);
  const parents = [p.pere, p.mere].filter(Boolean);
  const fratrie = D.couples.find((c) => c.enfants.includes(k));
  const freres = fratrie?.enfants.filter((x) => x != k) || [];
  $('#fiche .in').innerHTML = `<h2 id="fiche-nom">${esc(p.nom)}</h2><div class="st ${p.niveau}">${PREUVES[p.niveau]}</div>
${p.photo ? `<img class="ph" alt="Photo de ${esc(p.nom)}">` : ''}
${lignes.length ? `<dl>${lignes.map(([t, v]) => `<dt>${t}</dt><dd>${v}</dd>`).join('')}</dl>` : ''}
<button class="btn" data-montrer="${k}">Afficher dans l’arbre</button>
${p.parcours ? section() : ''}
${D.couples
  .filter((c) => c.pere == k || c.mere == k)
  .map((c) => union(k, c))
  .join('')}
<h3>Ses parents</h3>${parents.map((x) => ligne(x)).join('') || gris('Encore inconnus')}${parents.length == 1 ? gris('Autre parent encore inconnu') : ''}
${freres.length ? `<h3>Ses frères et sœurs${fratrie.complet ? '' : ' connus'}</h3>${freres.map(enfant).join('')}` : ''}
${p.histoire ? `<h3>Histoire</h3><p>${esc(p.histoire)}</p>` : ''}
<h3>Sources</h3><ul>${p.sources.map((s) => `<li>${source(s)}</li>`).join('')}</ul>`;
  if (p.photo) image(p.photo).then((i) => ($('#fiche .ph').src = i.url), console.error);
  const d = $('#fiche');
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  if (p.parcours) monterParcours($('.parcours', d), k);
}

export function monterFiche() {
  const d = $('#fiche');
  document.addEventListener('click', (e) => {
    const cible = e.target.closest('[data-k]');
    if (cible) ouvrirFiche(cible.dataset.k);
    else if (e.target == d) d.close();
    else if (e.target.matches('.ph')) e.target.classList.toggle('gr');
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key == 'Enter' || e.key == ' ') && e.target.matches('path[data-k]')) {
      e.preventDefault();
      ouvrirFiche(e.target.dataset.k);
    }
  });
  $('#fiche-fermer').onclick = () => d.close();
}
