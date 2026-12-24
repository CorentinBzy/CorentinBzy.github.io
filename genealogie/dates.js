// Onglet Dates : la chronologie se remplit toute seule à partir des fiches et des couples.
import { $, D, ETIQUETTES, annee, esc, evenements, nomCourt } from './commun.js';

const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' ');
const GENRES = { naissance: 'Naissances', mariage: 'Mariages', deces: 'Décès', fait: 'Parcours' };
const SIECLES = { 17: 'XVIIe', 18: 'XVIIIe', 19: 'XIXe', 20: 'XXe', 21: 'XXIe' };

const de = (nom) => (/^[AEIOUÉÈ]/.test(nom) ? 'd’' : 'de ') + nom;
const phrase = (e) => {
  const noms = e.qui.map(nomCourt);
  if (e.genre == 'naissance') return `Naissance ${de(noms[0])}`;
  if (e.genre == 'deces') return `Mort ${de(noms[0])}`;
  if (e.genre == 'mariage') return `Mariage ${de(noms[0])}${noms[1] ? ' et ' + de(noms[1]) : ''}`;
  return e.texte;
};
const ordre = (e) => {
  const m = MOIS.findIndex((x) => e.date.includes(x));
  return +annee(e.date) * 10000 + (m + 1) * 100 + +(e.date.match(/^\d{1,2}(?=er|\s)/)?.[0] || 0);
};

export function monterDates() {
  // « avant 1909 » et « après 1896 » bornent une vie, ce ne sont pas des dates
  const liste = evenements()
    .filter((e) => annee(e.date) && !/^(avant|après)/.test(e.date))
    .sort((a, b) => ordre(a) - ordre(b));
  const siecles = Object.groupBy(liste, (e) => Math.ceil(annee(e.date) / 100));
  const rang = (e) => {
    const precise = e.date == annee(e.date) ? '' : e.date;
    const lieu = e.lieu && [e.lieu, e.note].filter(Boolean).join(', ');
    const acte = D.actes.some((a) => a.source == e.source);
    const preuve = e.preuve && (acte ? `<button class="lien" data-acte="${e.source}">acte lu</button>` : ETIQUETTES[e.preuve]);
    return `<div class="ev" data-genre="${e.genre}"><b>${annee(e.date)}</b><div><button data-k="${e.qui[0]}">${esc(phrase(e))}</button>
<small>${[precise && esc(precise), lieu && esc(lieu), preuve].filter(Boolean).join(' · ')}</small></div></div>`;
  };
  $('#dates').innerHTML = `<h2>De ${annee(liste[0].date)} à aujourd’hui</h2>
<div class="seg" role="group" aria-label="Filtrer les dates"><button data-genre="" aria-pressed="true">Tout</button>${Object.entries(GENRES)
    .map(([g, t]) => `<button data-genre="${g}" aria-pressed="false">${t}</button>`)
    .join('')}</div>
${Object.entries(siecles)
  .map(([s, l]) => `<div class="siecle"><h3>${SIECLES[s] || s + 'e'} siècle</h3>${l.map(rang).join('')}</div>`)
  .join('')}`;
  $('#dates .seg').onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    for (const x of e.currentTarget.children) x.setAttribute('aria-pressed', x == b);
    document.querySelectorAll('#dates .ev').forEach((l) => (l.hidden = b.dataset.genre && l.dataset.genre != b.dataset.genre));
    document.querySelectorAll('#dates .siecle').forEach((s) => (s.hidden = !s.querySelector('.ev:not([hidden])')));
  };
}
