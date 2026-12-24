// Métiers de la famille : la carte discrète à côté de l'arbre, puis le détail type par type.
// Le classement et l'ordre des personnes viennent de metiers.json.
import { $, D, PREUVES, ancetres, esc, ligne, nbPersonnes } from './commun.js';

export function monterMetiers() {
  const types = D.metiers.types.filter((t) => t.personnes.length).sort((a, b) => b.personnes.length - a.personnes.length);
  const total = types.reduce((n, t) => n + t.personnes.length, 0);
  const inconnus = Object.values(D.personnes).filter((p) => !p.metier).length;
  const part = (t) => `${Math.round((100 * t.personnes.length) / total)} %`;
  const barre = (t) => `<i class="barre-m"><i style="width:${(100 * t.personnes.length) / types[0].personnes.length}%"></i></i>`;
  const personne = (k) => {
    const p = D.personnes[k];
    const doute = ['releve', 'hypothese'].includes(p.niveau) && PREUVES[p.niveau].toLowerCase();
    return ligne(k, [p.metier, !ancetres.has(k) && 'hors lignée directe', doute].filter(Boolean).join(' · '));
  };

  $('#metiers-ouvrir').innerHTML = `<b>Métiers</b><span aria-hidden="true">${types
    .slice(0, 4)
    .map((t) => `<span><small>${esc(t.nom)}</small><small>${part(t)}</small>${barre(t)}</span>`)
    .join('')}</span>`;
  $('#metiers .in').innerHTML = `<h2 id="metiers-titre">Les métiers de la famille</h2>
<p class="gris">Sur les ${nbPersonnes(total)} dont le métier est connu. Pour ${inconnus} autres, il n’est pas trouvé. Touchez un métier pour voir les noms.</p>
${types
  .map(
    (t) => `<details class="metier" name="metier"><summary><b>${esc(t.nom)}</b><small>${nbPersonnes(t.personnes.length)}</small><strong>${part(t)}</strong>${barre(t)}</summary>
${t.personnes.map(personne).join('')}</details>`,
  )
  .join('')}
<p class="gris">Quelqu’un qui a changé de métier compte une seule fois, pour le premier. Dans chaque liste, l’ordre va du plus au moins prestigieux : c’est une appréciation, pas un fait. Pourcentages arrondis.</p>`;

  const d = $('#metiers');
  $('#metiers-ouvrir').onclick = () => {
    d.showModal();
    d.scrollTop = 0;
  };
  $('#metiers-fermer').onclick = () => d.close();
  // ouvrir un métier referme l'autre : garder à l'écran celui qu'on vient de toucher
  const suivre = (e) => {
    if (e.target.open) $('summary', e.target).scrollIntoView({ block: 'nearest' });
  };
  d.addEventListener('toggle', suivre, true);
  d.onclick = (e) => {
    if (e.target == d) d.close();
  };
}
