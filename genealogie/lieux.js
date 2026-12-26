// Onglet Lieux : la carte et la liste se remplissent toutes seules à partir des événements.
// Pour un lieu nouveau, ajouter une ligne dans lieux.json : sa région et ses coordonnées GPS.
import { $, D, annee, commune, coteDe, esc, evenements, femmes, fichierJson, ligne, nbPersonnes, ancetres } from './commun.js';
import { anime, borne, gestes } from './gestes.js';
import { projette } from './projection.js';

const PRES = 2.6; // zoom à partir duquel les régions se divisent en communes
const FIN = 4.5; // zoom à partir duquel toutes les limites de communes se voient, une fois la carte arrêtée
const TAILLE = 4; // croissance des bulles de communes

// « né en 1839, marié en 1873 »
function raison(e, k) {
  if (e.genre == 'fait') return e.texte;
  const mot = { naissance: 'né', mariage: 'marié', deces: 'mort' }[e.genre] + (femmes.has(k) ? 'e' : '');
  const an = annee(e.date);
  const doute = D.personnes[k].niveau == 'hypothese' ? 'à confirmer' : '';
  return [`${mot} ${an ? (/^vers/.test(e.date) ? 'vers ' : 'en ') + an : 'ici'}`, e.note, doute].filter(Boolean).join(', ');
}

export function monterLieux() {
  const { regions: R, communes: C, vues, abrege, carte, fonds } = D.lieux;
  const court = (n) => n.replace(abrege, '');

  // lieux : [{ nom, region, xy, gens: Map(personne → [raisons]) }]
  const parNom = {};
  for (const e of evenements()) {
    if (!e.lieu) continue;
    const nom = commune(e.lieu);
    const l = (parNom[nom] ??= { nom, region: C[nom].region, xy: projette(C[nom].gps), gens: new Map() });
    for (const k of e.qui) l.gens.set(k, [...(l.gens.get(k) || []), raison(e, k)]);
  }
  const lieux = Object.values(parNom);
  const gens = (liste) => new Set(liste.flatMap((l) => [...l.gens.keys()]));
  const nb = (liste) => gens(liste).size;
  const de = (r) => lieux.filter((l) => l.region == r);
  const regions = Object.keys(R)
    .filter((r) => de(r).length)
    .sort((a, b) => nb(de(b)) - nb(de(a)));
  const situes = gens(lieux);
  const sansLieu = [...ancetres].filter((k) => !situes.has(k)).length;

  // teintes : part des deux côtés de la famille, et intensité selon le nombre de personnes
  const partB = (liste) => {
    const c = [...gens(liste)].map(coteDe);
    const b = c.filter((x) => x == 'B').length;
    return b / (b + c.filter((x) => x == 'H').length || 1);
  };
  const teinte = (liste) => (partB(liste) >= 0.5 ? 'B' : 'H');
  const fond = (liste) => {
    const b = partB(liste);
    return b == 1 ? 'var(--Bd)' : b == 0 ? 'var(--Hd)' : `conic-gradient(var(--Bd) ${b * 360}deg,var(--Hd) 0)`;
  };
  const intensite = (n, max) => (0.18 + 0.77 * Math.sqrt(n / max)).toFixed(2);
  const maxR = Math.max(...regions.map((r) => nb(de(r))));
  const maxC = Math.max(...lieux.map((l) => l.gens.size));
  const style = (liste, max) => `--s:var(--${teinte(liste)});--a:${intensite(nb(liste), max)}`;

  const { cotes } = D.reglages;
  $('#lieux').innerHTML = `<h2>D’où vient la famille</h2>
<p>Chaque bulle donne le nombre de personnes de l’arbre liées à l’endroit. ${Object.values(cotes)
    .map((c) => `${esc(c.nom)} ${esc(c.couleur)}`)
    .join(', ')}. Plus la couleur est intense, plus elles sont nombreuses.</p>
<div class="mb">${vues.map((v, i) => `<button class="btn" data-vue-carte="${i}">${esc(v.nom)}</button>`).join('')}</div>
<div id="carte" role="group" aria-label="Carte zoomable"><svg aria-hidden="true"><g></g></svg><div id="bulles"></div><button class="cartouche" id="cartouche" hidden></button>
<div class="zz"><button data-z="1.8" aria-label="Zoomer">+</button><button data-z=".5556" aria-label="Dézoomer">−</button></div></div>
<div id="lieu" aria-live="polite"></div>
<p class="gris">Une même personne peut compter dans plusieurs lieux, par exemple si elle est née dans l’un et s’est mariée dans l’autre. ${sansLieu} ancêtres n’ont pas encore de lieu connu. Contours : données ouvertes IGN, INSEE et Natural Earth.</p>`;

  const zone = $('#carte');
  const plan = $('g', zone);
  const larg = () => zone.clientWidth;
  const haut = () => zone.clientHeight;
  const [ATL, FRANCE] = vues.map((v) => v.cadre); // vue la plus large, puis vue de départ
  const cadreK = (b) => Math.min(larg() / (b[2] - b[0]), haut() / (b[3] - b[1]));
  let v = { x: (FRANCE[0] + FRANCE[2]) / 2, y: (FRANCE[1] + FRANCE[3]) / 2, k: 0 };
  let villes = {};
  let choix = '';
  let arret = () => {};
  let attente = 0;
  let repos;

  // choix : une région, une commune, ou plusieurs communes séparées par « | »
  const lieuxDe = (id) => (!id ? [] : R[id] ? de(id) : id.split('|').map((n) => parNom[n]));
  const titre = (id) => R[id]?.nom || (lieuxDe(id).length == 1 ? id : `${lieuxDe(id).length} communes`);

  const diametre = (n, f) => 23 + f * Math.sqrt(n);
  function bulles() {
    const ecran = (p) => [(p[0] - v.x) * v.k + larg() / 2, (p[1] - v.y) * v.k + haut() / 2];
    const large = v.k < 0.25;
    if (large) {
      const loin = regions.filter((r) => R[r].lointain);
      const autres = regions.filter((r) => !R[r].lointain).flatMap(de);
      return [{ p: ecran([492, 475]), l: autres, id: '', nom: 'Europe' }, ...loin.map((r) => ({ p: ecran(projette(R[r].gps)), l: de(r), id: r, nom: R[r].nom }))];
    }
    if (v.k < PRES) return regions.map((r) => ({ p: ecran(projette(R[r].gps)), l: de(r), id: r, nom: R[r].nom }));
    // de près, chaque commune a sa bulle ; seules celles qui se chevauchent se regroupent, le temps de zoomer
    const rayon = (l) => diametre(nb(l), TAILLE) / 2;
    const groupes = [];
    for (const l of lieux) {
      let g = { p: ecran(l.xy), l: [l] };
      for (let i = 0; i < groupes.length; i++) {
        const o = groupes[i];
        if (o.l[0].region != l.region || Math.hypot(o.p[0] - g.p[0], o.p[1] - g.p[1]) >= (rayon(o.l) + rayon(g.l)) * 0.85) continue;
        const [n, m] = [o.l.length, g.l.length];
        g = { p: [0, 1].map((z) => (o.p[z] * n + g.p[z] * m) / (n + m)), l: [...o.l, ...g.l] };
        groupes.splice(i, 1);
        i = -1;
      }
      groupes.push(g);
    }
    return groupes.map((g) => {
      const id = g.l.map((l) => l.nom).join('|');
      return { ...g, id, nom: titre(id) };
    });
  }
  function dessine() {
    attente = 0;
    if (!larg()) return;
    const min = cadreK(ATL);
    v.k = borne(v.k || cadreK(FRANCE), min, 60);
    if (v.k <= min * 1.01) [v.x, v.y] = [(ATL[0] + ATL[2]) / 2, (ATL[1] + ATL[3]) / 2];
    v.x = borne(v.x, ATL[0], ATL[2]);
    v.y = borne(v.y, ATL[1], ATL[3]);
    plan.setAttribute('transform', `translate(${larg() / 2 - v.x * v.k} ${haut() / 2 - v.y * v.k}) scale(${v.k})`);
    const pres = v.k >= PRES;
    const large = v.k < 0.25;
    zone.classList.toggle('pres', pres);
    // les limites de communes coûtent cher à redessiner : cachées tant que la carte bouge
    zone.classList.add('bouge');
    clearTimeout(repos);
    repos = setTimeout(() => zone.classList.remove('bouge'), 150);
    zone.classList.toggle('fin', v.k >= FIN);
    if (pres) montreFonds();
    const poses = [];
    const f = pres ? TAILLE : v.k < 0.7 ? 1.4 : 3.4;
    const items = bulles().sort((a, b) => nb(b.l) - nb(a.l));
    items.forEach((i) => (i.r = diametre(nb(i.l), f) / 2));
    for (const i of items) {
      const s = court(i.nom).length * 3.9 + 3;
      const y = i.p[1] + i.r + 10;
      // un nom ne passe ni sur un autre nom, ni sous une autre bulle
      i.nomme =
        (v.k > 1 || large) &&
        !poses.some((o) => Math.abs(o[0] - i.p[0]) < o[2] + s && Math.abs(o[1] - y) < 19) &&
        !items.some((o) => o != i && Math.abs(o.p[0] - i.p[0]) < o.r + s && Math.abs(o.p[1] - y) < o.r + 6);
      if (i.nomme) poses.push([i.p[0], y, s]);
    }
    // villes repères : de loin (3), à l'échelle du pays (0), de la région (1), du canton (2)
    const montree = { 0: v.k < 5 && !large, 1: v.k > 1.6 && v.k < 22, 2: v.k > 7, 3: large };
    const style = (x, y) => `left:${((x - v.x) * v.k + larg() / 2).toFixed(1)}px;top:${((y - v.y) * v.k + haut() / 2).toFixed(1)}px`;
    $('#bulles').innerHTML =
      Object.entries(villes)
        .filter(([, c]) => montree[c[2]])
        .map(([n, c]) => `<span class="ct" style="${style(c[0], c[1])}">${n}</span>`)
        .join('') +
      items
        .filter((i) => i.p[0] > -60 && i.p[0] < larg() + 60 && i.p[1] > -60 && i.p[1] < haut() + 60)
        .map((i) => {
          const n = nb(i.l);
          const d = (i.r * 2).toFixed(0);
          return `<button class="bu${choix && choix == i.id ? ' s' : ''}" data-lieu="${esc(i.id)}" aria-label="${esc(i.nom)}, ${nbPersonnes(n)}" style="left:${i.p[0].toFixed(1)}px;top:${i.p[1].toFixed(1)}px"><b style="width:${d}px;height:${d}px;background:${fond(i.l)}">${n}</b>${i.nomme ? `<span>${esc(court(i.nom))}</span>` : ''}</button>`;
        })
        .join('');
  }
  // contours des communes : un fichier par département, chargé quand il arrive à l'écran, masqué quand il en sort
  function montreFonds() {
    const calque = $('#communes');
    if (!calque) return;
    const [l, h] = [larg() / 2 / v.k, haut() / 2 / v.k];
    for (const f of Object.values(fonds)) {
      const [a, b, c, d] = f.cadre;
      const vu = a < v.x + l && c > v.x - l && b < v.y + h && d > v.y - h;
      if (f.g) f.g.style.display = vu ? '' : 'none';
      if (!vu || f.g) continue;
      const g = (f.g = document.createElementNS('http://www.w3.org/2000/svg', 'g'));
      calque.append(g);
      fichierJson(f.fichier).then(
        (x) => {
          g.innerHTML =
            `<path class="bg" d="${x.traits}"/><path class="bord" d="${x.bord}"/>` +
            lieux
              .filter((l) => x.communes[l.nom])
              .map((l) => `<path class="on" data-lieu="${esc(l.nom)}" style="${style([l], maxC)}" d="${x.communes[l.nom]}"/>`)
              .join('');
        },
        () => {
          g.remove();
          f.g = null;
        },
      );
    }
  }
  const demande = () => (attente ||= requestAnimationFrame(dessine));
  function va(x, y, k) {
    arret();
    const s = { ...v };
    arret = anime(450, (u) => {
      const kk = s.k * (k / s.k) ** u;
      const t = Math.abs(k - s.k) < 1e-6 ? u : (1 / s.k - 1 / kk) / (1 / s.k - 1 / k);
      v = { x: s.x + (x - s.x) * t, y: s.y + (y - s.y) * t, k: kk };
      dessine();
    });
  }
  const vise = (f, x, y) => {
    const k = borne(v.k * f, cadreK(ATL), 60);
    return { k, x: v.x + (x - larg() / 2) * (1 / v.k - 1 / k), y: v.y + (y - haut() / 2) * (1 / v.k - 1 / k) };
  };

  // sous la carte : la liste des lieux, ou les personnes du lieu choisi
  function detail() {
    const l = lieuxDe(choix);
    $('#cartouche').hidden = !l.length;
    if (!l.length) {
      $('#lieu').innerHTML =
        '<h3>Les lieux</h3>' +
        regions
          .map(
            (r) =>
              `<button class="lr" data-lieu="${r}"><b>${esc(R[r].nom)}</b><span>${nbPersonnes(nb(de(r)))}</span></button>` +
              de(r)
                .sort((a, b) => b.gens.size - a.gens.size)
                .map((x) => `<button class="lr in2" data-lieu="${esc(x.nom)}"><span>${esc(x.nom)}</span><span>${x.gens.size}</span></button>`)
                .join(''),
          )
          .join('');
      return;
    }
    const t = `${esc(titre(choix))} : ${nbPersonnes(nb(l))}`;
    $('#cartouche').innerHTML = `<b>${t}</b><span>Voir les noms</span>`;
    $('#lieu').innerHTML = `<h3>${t}</h3>${l
      .map((x) => (l.length > 1 ? `<h4>${esc(x.nom)}</h4>` : '') + [...x.gens].map(([k, r]) => ligne(k, r.join(', '))).join(''))
      .join('')}<button class="btn" data-lieu="">Voir tous les lieux</button>`;
  }
  function choisit(id) {
    choix = id;
    detail();
    const l = lieuxDe(id);
    if (!l.length) return demande();
    if (l.length == 1) return va(...l[0].xy, R[l[0].region].lointain ? 0.2 : Math.max(v.k, 16));
    const xs = l.map((x) => x.xy[0]);
    const ys = l.map((x) => x.xy[1]);
    const [a, b, c, d] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    va((a + b) / 2, (c + d) / 2, Math.max(6, Math.min((larg() - 110) / (b - a), (haut() - 120) / (d - c + 0.1))));
  }
  $('#lieux').addEventListener('click', (e) => {
    const b = e.target.closest('button,[data-lieu]');
    if (!b) return;
    if (b.id == 'cartouche') $('#lieu').scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if ('lieu' in b.dataset) choisit(b.dataset.lieu);
    else if (b.dataset.z) {
      const n = vise(+b.dataset.z, larg() / 2, haut() / 2);
      va(n.x, n.y, n.k);
    } else if (b.dataset.vueCarte) {
      const c = vues[b.dataset.vueCarte].cadre;
      va((c[0] + c[2]) / 2, (c[1] + c[3]) / 2, cadreK(c));
    }
  });
  gestes(zone, {
    ignorer: '.zz,#cartouche',
    debut: () => arret(),
    glisser: (dx, dy) => {
      v.x -= dx / v.k;
      v.y -= dy / v.k;
      demande();
    },
    zoomer: (...a) => {
      v = vise(...a);
      demande();
    },
  });

  // le fond de carte ne se charge qu'à la première ouverture de l'onglet
  let charge = false;
  new ResizeObserver(async () => {
    if (!larg()) return;
    dessine();
    if (charge) return;
    charge = true;
    const f = await fichierJson(carte).catch(() => null);
    if (!f) {
      charge = false;
      return;
    }
    villes = f.villes;
    const regionDe = Object.fromEntries(regions.flatMap((r) => (R[r].departements || []).map((d) => [d, r])));
    plan.innerHTML = `<path class="ps mo" d="${f.monde}"/><path class="ps" d="${f.pays}"/>
<g id="departements">${Object.entries(f.departements)
      .map(([d, trace]) => {
        const r = regionDe[d];
        return `<path d="${trace}"${fonds[d] ? ' data-fin' : ''}${r ? ` data-lieu="${r}" class="on" style="${style(de(r), maxR)}"` : ''}/>`;
      })
      .join('')}</g>
<g id="communes" transform="scale(.01)"></g>`;
    dessine();
  }).observe(zone);
  detail();
}
