// Onglet Arbre, forme « Arbre » : la personne de départ en bas, une génération par étage.
// Les places se calculent seules à partir des fiches. Unités : 100 = un voisin ; le dessin est en pixels,
// donc les noms gardent leur taille. Un nom s'affiche dès qu'il a la place, puis ses dates.
// Autour de la personne de départ : ses frères et sœurs, leur conjoint et leurs enfants, à distance fixe en pixels.
import { $, D, ancetres, couleur, esc, femmes, generation, nomCourt, vie } from './commun.js';
import { anime, borne, gestes } from './gestes.js';
import { eventail } from './eventail.js';
import { ouvrirFiche } from './fiche.js';

// g = 0 : les proches dessinés autour de la personne de départ
const rayon = (g) => (g == 1 ? 8 : g < 4 ? 6 : 5);
const interligne = (g) => [16, 18, 17, 16][g] || 15;
const PAS = 74; // entre deux frères et sœurs
const COUPLE = 72; // entre deux conjoints
const ENFANT = 74; // des parents à leur enfant
const FRATRIE = 28; // des frères et sœurs au trait qui les relie
const HAUT = 105; // place du cartouche quand une lignée est montrée

// Pose : chaque branche garde son contour, les deux parents se rapprochent sans se chevaucher
function pose(k, g, enfant, noeuds) {
  const P = D.personnes;
  const n = { k, g, enfant, x: 0, gauche: [0], droite: [0] };
  noeuds.push(n);
  if (!k || (!P[k].pere && !P[k].mere)) return n;
  const a = pose(P[k].pere, g + 1, n, noeuds);
  const b = pose(P[k].mere, g + 1, n, noeuds);
  let ecart = 0;
  for (let i = 0; i < Math.min(a.droite.length, b.gauche.length); i++) ecart = Math.max(ecart, a.droite[i] - b.gauche[i] + 100);
  a.dx = -ecart / 2;
  b.dx = ecart / 2;
  for (const [cote, choix] of [['gauche', Math.min], ['droite', Math.max]])
    for (let i = 0; i < Math.max(a[cote].length, b[cote].length); i++)
      n[cote][i + 1] = choix(...[a, b].filter((m) => i < m[cote].length).map((m) => m[cote][i] + m.dx));
  n.parents = [a, b];
  return n;
}

// Les proches de la personne de départ, rangés par naissance de part et d'autre : { k, dx, dy, lien, avec }
// `lien` ramène vers la personne de départ, `avec` est l'autre parent
function proches(racine) {
  const fratrie = D.couples.find((c) => c.enfants.includes(racine))?.enfants.filter((k) => D.personnes[k]) || [racine];
  const ici = fratrie.indexOf(racine);
  const liste = [];
  for (const [sens, cote] of [[-1, fratrie.slice(0, ici).reverse()], [1, fratrie.slice(ici + 1)]]) {
    let x = 0;
    for (const k of cote) {
      const n = { k, dx: (x += sens * PAS), dy: 0, frere: true };
      liste.push(n);
      for (const c of D.couples.filter((c) => c.pere == k || c.mere == k)) {
        const autre = c.pere == k ? c.mere : c.pere;
        const avec = autre && { k: autre, dx: (x += sens * COUPLE), dy: 0, lien: n, conjoint: true };
        if (avec) liste.push(avec);
        const enfants = c.enfants.filter((e) => D.personnes[e]);
        const milieu = avec ? (n.dx + avec.dx) / 2 : n.dx;
        enfants.forEach((e, i) => liste.push({ k: e, dx: milieu + (i - (enfants.length - 1) / 2) * PAS, dy: ENFANT, lien: n, avec }));
      }
    }
  }
  return liste;
}

// « arrière-grand-mère »… au-delà, le nombre de générations est plus clair
function parente(k) {
  const g = generation[k];
  const f = femmes.has(k);
  const depart = nomCourt(D.reglages.racine).split(' ')[0];
  if (g == 1) return 'point de départ de l’arbre';
  if (g > 5) return `ancêtre, ${g - 1} générations au-dessus de ${depart}`;
  return 'arrière-'.repeat(Math.max(0, g - 3)) + (g > 2 ? (f ? 'grand-mère' : 'grand-père') : f ? 'mère' : 'père') + ` de ${depart}`;
}
function lienProche(n) {
  const f = femmes.has(n.k);
  if (n.frere) return `${f ? 'sœur' : 'frère'} de ${nomCourt(D.reglages.racine).split(' ')[0]}`;
  const de = nomCourt(n.lien.k).split(' ')[0];
  return (n.conjoint ? (f ? 'épouse' : 'époux') : f ? 'fille' : 'fils') + ` de ${de}`;
}
// Pour quelqu'un qui n'est pas dessiné : l'ancêtre direct le plus proche
function plusProche(k) {
  const vus = [k];
  for (const x of vus) {
    if (ancetres.has(x)) return x;
    for (const c of D.couples) {
      const gens = [...c.enfants.filter((e) => D.personnes[e]), c.pere, c.mere].filter(Boolean);
      if (gens.includes(x)) vus.push(...gens.filter((y) => !vus.includes(y)));
    }
  }
}

export function monterArbre() {
  const P = D.personnes;
  const { racine } = D.reglages;
  const zone = $('#arbre-zone');
  const svg = $('svg', zone);
  const max = Math.max(...[...ancetres].map((k) => generation[k]));
  const N = [];
  const base = pose(racine, 1, null, N);
  (function place(n, x) {
    n.x = x;
    n.parents?.forEach((p) => place(p, x + p.dx));
  })(base, 0);
  N.sort((a, b) => a.g - b.g || a.x - b.x);
  // juste après la personne de départ : leurs noms passent avant ceux des étages plus hauts
  const autour = proches(racine).map((n) => ({ ...n, g: 1, x: 0 }));
  autour.forEach((n) => {
    n.lien = n.lien ? autour.find((a) => a.k == n.lien.k) : base;
    n.avec &&= autour.find((a) => a.k == n.avec.k);
  });
  N.splice(1, 0, ...autour);
  for (const n of N) n.r = n.lien ? 0 : n.g; // taille du point et du nom
  const BAS = 60 + Math.max(0, ...autour.map((n) => n.dy)); // marge sous la personne de départ
  const tronc = autour.some((n) => n.frere) ? FRATRIE : 0;
  const x0 = Math.min(...base.gauche);
  const x1 = Math.max(...base.droite);

  const teinte = (k) => (k == racine || autour.some((n) => n.k == k && !n.conjoint) ? 'var(--act)' : `color-mix(in oklab,${couleur(k)} 78%,var(--ink))`);
  const dessinDe = (n, i) => {
    if (!n.k) return '<g class="inconnu"><circle r="4"/></g>';
    const { r: g, k } = n;
    const p = P[k];
    const lignes = p.court.split('|');
    const y = (j) => rayon(g) + 14 + j * interligne(g);
    return `<g class="${p.niveau} g${g}" data-n="${i}" style="--c:${teinte(k)}" tabindex="0" role="button" aria-label="${esc([p.nom, vie(k)].filter(Boolean).join(', '))}"><circle r="${rayon(g)}"/>${lignes.map((t, j) => `<text class="no" y="${y(j)}">${esc(t)}</text>`).join('')}<text class="da" y="${y(lignes.length)}">${esc(vie(k))}</text></g>`;
  };
  // un trait par parent, un par proche, et le tronc commun de la fratrie
  const traits = N.filter((n) => n.enfant || n.lien || (n == base && tronc));
  svg.innerHTML =
    traits.map((n) => `<path class="${n.k ? '' : 'inconnu'}" style="--c:${n.k ? teinte(n.k) : 'var(--line)'}"/>`).join('') + N.map(dessinDe).join('');
  const chemins = svg.querySelectorAll('path');
  const groupes = svg.querySelectorAll('g');
  traits.forEach((n, i) => (n.trait = chemins[i]));
  N.forEach((n, i) => (n.el = groupes[i]));
  const connus = N.filter((n) => n.k);

  // hauteur des étages : les premiers sont plus espacés ; en zoomant, elle grandit moins vite que la largeur
  const etage = [0, 0];
  for (let g = 2; g <= max; g++) etage[g] = etage[g - 1] - (g < 5 ? 1.8 - (g - 2) * 0.2 : 1);
  let W = 0;
  let H = 0;
  let q = { k: 1, x: 0, y: 0 };
  let tout = { k: 1 };
  let haut = 40;
  let expo = 0.5;
  let repos;
  let kNoms = 0; // zoom pour lequel les noms ont été choisis
  let cibles = []; // personne montrée par « Afficher dans l'arbre » (deux places si deux branches y mènent)
  let arret = () => {};
  const hauteur = (k) => haut * (k / tout.k) ** expo;
  const entier = () => Math.abs(q.k / tout.k - 1) < 0.002 && Math.abs(q.x - tout.x) * q.k < 2 && Math.abs(q.y - tout.y) * hauteur(q.k) < 2;
  const zoomPermis = (k) => borne(k, tout.k * 0.7, Math.max(1.5, tout.k * 3));

  function mesureNoms() {
    for (const n of connus) {
      const large = (s) => Math.max(0, ...[...n.el.querySelectorAll(s)].map((t) => t.getComputedTextLength()));
      n.w = large('.no');
      n.wd = large('.da');
      n.h = rayon(n.r) + 4 + P[n.k].court.split('|').length * interligne(n.r);
    }
    kNoms = 0;
  }
  // choisit les noms, puis les dates, qui ont la place : les générations proches d'abord
  function choisitNoms() {
    const s = hauteur(q.k);
    const poses = [];
    const enX = (n) => n.x * q.k + (n.dx && n.lien ? n.dx : 0);
    const enY = (n) => etage[n.g] * s + (n.dy || 0);
    const points = N.map((n) => [enX(n), enY(n), rayon(n.r) + 1]);
    const touche = (b, moi) =>
      poses.some((o) => o.n != moi && b[0] < o.b[2] && b[2] > o.b[0] && b[1] < o.b[3] && b[3] > o.b[1]) ||
      points.some((d, i) => N[i] != moi && (N[i].dans || !moi.dans) && b[0] < d[0] + d[2] && b[2] > d[0] - d[2] && b[1] < d[1] + d[2] && b[3] > d[1] - d[2]);
    const boite = (n, w, h) => {
      const [x, y] = [enX(n), enY(n)];
      return [x - w / 2 - 4, y + rayon(n.r), x + w / 2 + 4, y + h + 3];
    };
    const libre = (n, h) => (n.enfant ? (etage[n.enfant.g] - etage[n.g]) * s - h - rayon(n.enfant.g) - (n.enfant == base ? tronc : 0) : Infinity);
    // la lignée montrée passe avant tout le monde
    const rang = (n) => (cibles.includes(n) ? 0 : n.dans ? 1 : 2);
    const ordre = cibles.length ? [...connus].sort((a, b) => rang(a) - rang(b)) : connus;
    for (const n of ordre) {
      const b = boite(n, n.w, n.h);
      n.visible = !touche(b, n) && libre(n, n.h) > 5;
      if (n.visible) poses.push((n.pose = { n, b }));
    }
    for (const n of ordre) {
      let dates = false;
      if (n.visible && n.wd) {
        const b = boite(n, Math.max(n.w, n.wd), n.h + 16);
        dates = !touche(b, n) && libre(n, n.h + 16) > 9;
        if (dates) n.pose.b = b;
      }
      n.bas = n.visible ? n.h + (dates ? 16 : 0) + 4 : rayon(n.r);
      n.el.classList.toggle('nom', n.visible);
      n.el.classList.toggle('dates', dates);
    }
  }
  function traitProche(n) {
    if (n.conjoint) return `M${n.lien.X} ${n.lien.Y}H${n.X}`;
    // d'où part l'enfant : le milieu du couple, ou le tronc commun de la fratrie
    const [X, Y] = n == base || n.frere ? [base.X, base.Y - rayon(1) - tronc] : [n.avec ? (n.lien.X + n.avec.X) / 2 : n.lien.X, n.lien.Y];
    const y = n.Y - rayon(n.r);
    const m = n == base || n.frere ? (Y + y) / 2 : y - 12;
    return `M${X} ${Y}V${m}H${n.X}V${y}`;
  }
  function dessine() {
    if (!W) return;
    q = { k: zoomPermis(q.k), x: borne(q.x, x0, x1), y: borne(q.y, etage[max], 1) };
    const s = hauteur(q.k);
    // choisir les noms coûte cher : pendant un zoom, seulement par paliers, puis une fois arrêté
    clearTimeout(repos);
    if (q.k < kNoms * 0.92 || q.k > kNoms * 1.25) {
      kNoms = q.k;
      choisitNoms();
    } else if (q.k != kNoms)
      repos = setTimeout(() => {
        kNoms = 0;
        dessine();
      }, 120);
    for (const n of N) {
      n.X = W / 2 + (n.x - q.x) * q.k + (n.lien ? n.dx : 0);
      n.Y = H / 2 + (etage[n.g] - q.y) * s + (n.dy || 0);
      n.el.setAttribute('transform', `translate(${n.X.toFixed(1)} ${n.Y.toFixed(1)})`);
      if (n.dans) {
        const aGauche = n.X > W - 170;
        const t = $('.cote', n.el);
        t.setAttribute('x', aGauche ? -12 : 12);
        t.style.textAnchor = aGauche ? 'end' : 'start';
      }
      if (n.trait && !n.enfant) n.trait.setAttribute('d', traitProche(n));
      if (!n.enfant) continue;
      const a = n.enfant.Y - rayon(n.enfant.g) - (n.enfant == base ? tronc : 0);
      const b = Math.min(a, n.Y + (n.bas || 4));
      const [X, x, y] = [n.enfant.X, n.X, (a + b) / 2].map((v) => v.toFixed(1));
      n.trait.setAttribute('d', `M${X} ${a.toFixed(1)}C${X} ${y} ${x} ${y} ${x} ${b.toFixed(1)}`);
    }
    $('#a-tout').disabled = entier();
    $('#a-moins').disabled = q.k <= tout.k * 0.701;
    if (zone.parentNode.id == 'plein-arbre') {
      $('#p-tout').disabled = $('#a-tout').disabled;
      $('#p-moins').disabled = $('#a-moins').disabled;
    }
  }
  function va(but) {
    arret();
    const a = { ...q };
    const k1 = zoomPermis(but.k);
    arret = anime(420, (u) => {
      const k = a.k * (k1 / a.k) ** u;
      const f = (h) => (Math.abs(k1 / a.k - 1) < 0.01 ? u : (1 / h(a.k) - 1 / h(k)) / (1 / h(a.k) - 1 / h(k1)));
      q = u == 1 ? { ...but, k: k1 } : { k, x: a.x + (but.x - a.x) * f((v) => v), y: a.y + (but.y - a.y) * f(hauteur) };
      dessine();
    });
  }
  const vise = (z, x, y) => {
    const k = zoomPermis(q.k * z);
    return { k, x: q.x + (x - W / 2) * (1 / q.k - 1 / k), y: q.y + (y - H / 2) * (1 / hauteur(q.k) - 1 / hauteur(k)) };
  };
  function mesure() {
    if (!zone.clientWidth || !zone.clientHeight) return;
    const garde = W && !entier();
    arret();
    W = zone.clientWidth;
    H = zone.clientHeight;
    // sur un écran étroit, l'arbre se resserre à droite pour laisser entrer le proche le plus à gauche
    let marge = 20;
    let k;
    let x;
    do {
      k = Math.min(0.9, (W - 20 - marge) / (x1 - x0));
      x = (x0 + x1) / 2 - (marge - 20) / 2 / k;
      marge += 2;
    } while (coupe({ k, x }) > 0 && marge < W / 4);
    haut = borne((H - BAS - (cibles.length ? HAUT : 20)) / -etage[max], 18, 110);
    expo = borne(Math.log(125 / haut) / Math.log(1.1 / k), 0.2, 1);
    tout = { k, x, y: -(H / 2 - BAS) / haut };
    if (cibles.length) q = cadreLignee();
    else if (!garde) q = { ...tout };
    kNoms = 0;
    dessine();
  }
  new ResizeObserver(() => (zone.clientWidth != W || zone.clientHeight != H) && mesure()).observe(zone);

  // pixels qui manquent à gauche pour voir en entier le proche le plus à gauche
  const coupe = (vue) => 36 - Math.min(0, ...autour.map((n) => n.dx)) - (W / 2 + (base.x - vue.x) * vue.k);
  // le plus grand zoom qui garde toute la lignée à l'écran, sous le cartouche
  function cadreLignee() {
    const l = N.filter((n) => n.dans);
    const xs = l.map((n) => n.x);
    const [a, b] = [Math.min(...xs), Math.max(...xs)];
    const sommet = Math.min(...l.map((n) => etage[n.g]));
    const [gauche, droite] = [60, 105]; // à droite, les boutons de zoom
    let k = zoomPermis(Infinity);
    while (k > tout.k && ((b - a) * k > W - gauche - droite || -sommet * hauteur(k) > H - HAUT - BAS)) k /= 1.03;
    k = Math.max(k, tout.k);
    const vue = { k, x: (a + b) / 2 + (droite - gauche) / 2 / k, y: -(H / 2 - BAS) / hauteur(k) };
    if (cibles[0].lien) vue.x -= Math.max(0, coupe(vue)) / k;
    return vue;
  }
  function montre(k) {
    const autre = k && autour.find((n) => n.k == k);
    const place = autre ? k : k && plusProche(k);
    cibles = N.filter((n) => n.k && n.k == place);
    N.forEach((n) => (n.dans = false));
    for (let n of cibles) for (; n; n = n.enfant || n.lien) n.dans = true;
    for (const n of N) {
      n.el.classList.toggle('dans', n.dans);
      n.el.classList.toggle('cible', cibles.includes(n));
      n.trait?.classList.toggle('dans', n.dans);
      // nom sur une ligne, à côté du point, pour ceux qui n'ont pas la place dessous
      $('.cote', n.el)?.remove();
      if (n.dans) n.el.insertAdjacentHTML('beforeend', `<text class="cote" y="4">${esc(nomCourt(n.k))}</text>`);
    }
    svg.classList.toggle('lignee', !!cibles.length);
    kNoms = 0;
    const cartouche = $('#lignee');
    cartouche.hidden = !cibles.length;
    if (!cibles.length) return dessine();
    const detail = autre ? lienProche(autre) : place == k ? parente(k) : `pas un ancêtre direct ; au plus près dans l’arbre : ${nomCourt(place)}`;
    cartouche.innerHTML = `<div><b>${esc(nomCourt(k))}</b><small>${esc(detail)}</small></div><button aria-label="Ne plus montrer cette lignée">×</button>`;
    const avant = q;
    mesure();
    const but = q;
    q = avant;
    va(but);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-montrer]');
    if (!b) return;
    const enGrand = zone.parentNode.id == 'plein-arbre' && $('#plein').open;
    for (const d of document.querySelectorAll('dialog[open]')) if (d.id != 'plein' || !enGrand) d.close();
    if (!enGrand) {
      $('[aria-controls=arbre]').click();
      choisit('arb'); // sans changer la forme préférée, gardée sur l'appareil
      zone.scrollIntoView({ block: 'start' });
    }
    montre(b.dataset.montrer);
  });
  $('#lignee').onclick = (e) => {
    if (!e.target.closest('button')) return;
    montre(null);
    mesure();
    va(tout);
  };

  gestes(zone, {
    ignorer: '.zz,.cartouche',
    debut: () => arret(),
    glisser: (dx, dy) => {
      q.x -= dx / q.k;
      q.y -= dy / hauteur(q.k);
      dessine();
    },
    zoomer: (...a) => {
      q = vise(...a);
      dessine();
    },
    // si le geste finit dans le vide, on revient à la personne la plus proche
    fin: () => {
      const loin = (n) => Math.max(0, 20 - n.X, n.X - W + 20) + Math.max(0, 20 - n.Y, n.Y - H + 40);
      const proche = connus.reduce((a, b) => (loin(b) < loin(a) ? b : a));
      if (loin(proche)) va({ k: q.k, x: proche.x, y: etage[proche.g] });
    },
  });
  // un toucher ouvre la personne la plus proche, même si son point est petit
  zone.addEventListener('click', (e) => {
    if (e.target.closest('.zz,.cartouche')) return;
    const r = zone.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    const distance = (n) =>
      Math.hypot(Math.max(0, Math.abs(x - n.X) - (n.visible ? n.w / 2 : 0)), y < n.Y ? n.Y - y : Math.max(0, y - n.Y - (n.visible ? n.bas : 0)));
    const proche = connus.reduce((a, b) => (distance(b) < distance(a) ? b : a));
    if (distance(proche) < 26) ouvrirFiche(proche.k);
  });
  zone.addEventListener('keydown', (e) => {
    const n = N[e.target.dataset.n];
    if (!n || (e.key != 'Enter' && e.key != ' ')) return;
    e.preventDefault();
    ouvrirFiche(n.k);
  });
  zone.addEventListener('focusin', (e) => {
    const n = N[e.target.dataset.n];
    if (n && e.target.matches(':focus-visible')) va({ k: Math.max(q.k, 1), x: n.x, y: etage[n.g] });
  });

  // les boutons zooment vers la personne de départ tant qu'elle est à l'écran, sinon vers le centre
  const arbre = {
    zoom: (z) => {
      const c = N[0];
      const dedans = c.X > 0 && c.X < W && c.Y > 0 && c.Y < H;
      va(vise(z, dedans ? c.X : W / 2, dedans ? c.Y : H / 2));
    },
    tout: () => va(tout),
    plein: () => {
      $('#scene').hidden = true;
      $('#plein-arbre').hidden = false;
      $('#plein-arbre').append(zone);
      $('#plein').showModal();
      mesure();
    },
  };
  $('#a-plus').onclick = () => arbre.zoom(1.7);
  $('#a-moins').onclick = () => arbre.zoom(1 / 1.7);
  $('#a-tout').onclick = arbre.tout;
  $('#plein').addEventListener('close', () => {
    if (zone.parentNode.id != 'plein-arbre') return;
    $('#eventail').before(zone);
    $('#scene').hidden = false;
    $('#plein-arbre').hidden = true;
    mesure();
  });

  // choix de la forme, gardé sur l'appareil ; les boutons du plein écran suivent la forme choisie
  let actif = eventail;
  function choisit(vue) {
    const estArbre = vue == 'arb';
    actif = estArbre ? arbre : eventail;
    document.querySelectorAll('[data-vue]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.vue == vue));
    document.querySelectorAll('[data-pour]').forEach((e) => (e.hidden = e.dataset.pour != vue));
    zone.hidden = !estArbre;
    $('#eventail').toggleAttribute('hidden', estArbre);
    if (!estArbre) return;
    mesureNoms();
    mesure();
  }
  $('#formes').onclick = (e) => {
    const vue = e.target.dataset.vue;
    if (!vue) return;
    choisit(vue);
    try {
      localStorage.setItem('genea-vue', vue);
    } catch {}
  };
  $('#agrandir').onclick = () => actif.plein();
  $('#p-plus').onclick = () => actif.zoom(1.7);
  $('#p-moins').onclick = () => actif.zoom(1 / 1.7);
  $('#p-tout').onclick = () => actif.tout();
  $('#p-fermer').onclick = () => $('#plein').close();
  let vue;
  try {
    vue = localStorage.getItem('genea-vue');
  } catch {}
  choisit(vue == 'arb' ? 'arb' : 'fan');
  document.fonts.ready.then(() => {
    if (actif != arbre) return;
    mesureNoms();
    dessine();
  });
}
