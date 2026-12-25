// Classements de la famille : les métiers et les prénoms, ouverts depuis les deux boutons à côté de l'arbre.
// Le classement des métiers et l'ordre des personnes viennent de metiers.json ; les prénoms se lisent dans les fiches.
import { $, D, PREUVES, ancetres, coteDe, esc, femmes, ligne, nbPersonnes, trie } from './commun.js';

const pourcent = (n, total) => `${Math.round((100 * n) / total)} %`;
const barre = (n, max) => `<i class="barre-m"><i style="width:${(100 * n) / max}%"></i></i>`;
const parTaille = (a, b) => b.cles.length - a.cles.length || a.nom.localeCompare(b.nom, 'fr');

// Une ligne par groupe ({ nom, cles }) ; elle s'ouvre sur les personnes
const lignes = (groupes, total, personne) =>
  groupes
    .map(
      ({ nom, cles }) => `<details class="metier" name="metier"><summary><b>${esc(nom)}</b><small>${nbPersonnes(cles.length)}</small><strong>${pourcent(cles.length, total)}</strong>${barre(cles.length, groupes[0].cles.length)}</summary>
${cles.map((k) => personne(k)).join('')}</details>`,
    )
    .join('');

const groupesMetiers = (garde) =>
  D.metiers.types
    .map((t) => ({ nom: t.nom, cles: t.personnes.filter(garde) }))
    .filter((t) => t.cles.length)
    .sort(parTaille);

function metiers(garde) {
  const groupes = groupesMetiers(garde);
  const total = groupes.reduce((n, g) => n + g.cles.length, 0);
  const inconnus = Object.keys(D.personnes).filter((k) => garde(k) && !D.personnes[k].metier).length;
  const personne = (k) => {
    const p = D.personnes[k];
    const doute = ['releve', 'hypothese'].includes(p.niveau) && PREUVES[p.niveau].toLowerCase();
    return ligne(k, [p.metier, !ancetres.has(k) && 'hors lignée directe', doute].filter(Boolean).join(' · '));
  };
  return `<p class="gris">Sur les ${nbPersonnes(total)} dont le métier est connu. Pour ${inconnus} autres, il n’est pas trouvé. Touchez un métier pour voir les noms.</p>
${lignes(groupes, total, personne)}
<p class="gris">Quelqu’un qui a changé de métier compte une seule fois, pour le premier. Dans chaque liste, l’ordre va du plus au moins prestigieux : c’est une appréciation, pas un fait. Pourcentages arrondis.</p>`;
}

// Premier prénom d'une fiche. Les actes n'ont pas de trait d'union : un prénom de `prenomsComposes`
// (reglages.json) forme un prénom composé avec celui qui le suit.
export function premierPrenom({ nom, court }) {
  const [prenom, famille] = court.split('|');
  const avant = nom.split(',')[0];
  const fin = famille ? avant.lastIndexOf(' ' + famille) : -1;
  const [un, deux] = (famille ? (fin < 0 ? avant : avant.slice(0, fin)) : prenom).split(' ');
  return deux && D.reglages.prenomsComposes.includes(un) ? `${un}-${deux}` : un;
}

function parPrenom(garde) {
  const cles = trie(Object.keys(D.personnes).filter(garde));
  const groupes = {};
  for (const k of cles) {
    const n = premierPrenom(D.personnes[k]);
    (groupes[n] ??= { nom: n, cles: [] }).cles.push(k);
  }
  const tous = Object.values(groupes).sort(parTaille);
  const uniques = tous.filter((g) => g.cles.length == 1);
  return `<p class="gris">Sur les ${nbPersonnes(cles.length)} qui ont une fiche. Seul le premier prénom compte. Touchez un prénom pour voir qui l’a porté.</p>
${lignes(tous.filter((g) => g.cles.length > 1), cles.length, (k) => ligne(k))}
<details class="metier" name="metier"><summary><b>Portés une seule fois</b><small>${uniques.length} prénoms</small></summary>
<p>${uniques.map((g) => `<button class="lien" data-k="${g.cles[0]}">${esc(g.nom)}</button>`).join(', ')}</p></details>
<p class="gris">${D.reglages.prenomsComposes.map((n) => `« ${esc(n)} »`).join(' ou ')} suivi d’un autre prénom compte comme un prénom composé : les actes n’écrivent pas le trait d’union. Les frères et sœurs sans fiche ne sont pas comptés. Pourcentages arrondis.</p>`;
}

export function monterClassements() {
  const d = $('#classement');
  const pere = coteDe(D.personnes[D.reglages.racine].pere);
  const cotes = {
    nom: 'Côté de la famille',
    choix: [
      ['Tout l’arbre', () => true],
      ['Paternel', (k) => coteDe(k) == pere],
      ['Maternel', (k) => coteDe(k) && coteDe(k) != pere],
    ],
  };
  const sexes = {
    nom: 'Hommes ou femmes',
    choix: [
      ['Tous', () => true],
      ['Masculins', (k) => !femmes.has(k)],
      ['Féminins', (k) => femmes.has(k)],
    ],
  };

  // chaque groupe de filtres a un choix actif ; ils se combinent
  const ouvrir = (titre, contenu, filtres) => {
    const actifs = filtres.map(() => 0);
    $('.in', d).innerHTML = `<h2 id="classement-titre">${titre}</h2>
<div id="filtres">${filtres
      .map(
        ({ nom, choix }, i) =>
          `<div class="seg" role="group" aria-label="${nom}">${choix.map(([c], j) => `<button data-filtre="${i} ${j}">${c}</button>`).join('')}</div>`,
      )
      .join('')}</div><div id="classement-liste"></div>`;
    const montrer = () => {
      for (const b of d.querySelectorAll('[data-filtre]')) {
        const [i, j] = b.dataset.filtre.split(' ');
        b.setAttribute('aria-pressed', actifs[i] == j);
      }
      $('#classement-liste').innerHTML = contenu((k) => filtres.every(({ choix }, i) => choix[actifs[i]][1](k)));
    };
    $('#filtres').onclick = (e) => {
      if (!e.target.dataset.filtre) return;
      const [i, j] = e.target.dataset.filtre.split(' ');
      actifs[i] = j;
      montrer();
    };
    montrer();
    d.showModal();
    d.scrollTop = 0;
  };

  const groupes = groupesMetiers(() => true);
  const total = groupes.reduce((n, g) => n + g.cles.length, 0);
  $('#metiers-ouvrir').innerHTML = `<b>Métiers</b><span aria-hidden="true">${groupes
    .slice(0, 4)
    .map(({ nom, cles }) => `<span><small>${esc(nom)}</small><small>${pourcent(cles.length, total)}</small>${barre(cles.length, groupes[0].cles.length)}</span>`)
    .join('')}</span>`;
  $('#metiers-ouvrir').onclick = () => ouvrir('Les métiers de la famille', metiers, [cotes]);
  $('#prenoms-ouvrir').onclick = () => ouvrir('Les prénoms de la famille', parPrenom, [cotes, sexes]);

  $('#classement-fermer').onclick = () => d.close();
  // ouvrir une ligne referme l'autre : garder à l'écran celle qu'on vient de toucher
  const suivre = (e) => {
    if (e.target.open) $('summary', e.target).scrollIntoView({ block: 'nearest' });
  };
  d.addEventListener('toggle', suivre, true);
  d.onclick = (e) => {
    if (e.target == d) d.close();
  };
}
