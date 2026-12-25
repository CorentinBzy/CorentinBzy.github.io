// Onglet Arbre, forme « Éventail » : dessin fixe dans la page, zoomable en plein écran.
import { $, D, ancetres, coteDe, couleur, esc, famille, generation, ligne, nuance, trie } from './commun.js';
import { anime, borne, gestes } from './gestes.js';

const COEUR = 58; // rayon de la case du bas
const CX = 500;
const CY = 498;

export function monterEventail() {
  const P = D.personnes;
  const { racine, cotes, couleurs } = D.reglages;
  const max = Math.max(...[...ancetres].map((k) => generation[k]));
  const T = (496 - COEUR) / (max - 1); // épaisseur d'une génération
  const fan = $('#eventail');

  // chaque case prend une part d'angle qui dépend du nombre d'ancêtres connus au-dessus d'elle
  const milieu = (g) => COEUR + T * (g - 1.5);
  const part = (k, g) => {
    if (!k) return 0.55 / milieu(g);
    const { pere, mere } = P[k];
    return pere || mere ? part(pere, g + 1) + part(mere, g + 1) : 1 / milieu(g);
  };
  const point = (r, a) => `${(CX - r * Math.cos(a)).toFixed(2)} ${(CY - r * Math.sin(a)).toFixed(2)}`;
  let svg = '';
  function parents(k, g, a, b) {
    const { pere, mere } = P[k];
    if (!pere && !mere) return;
    const u = part(pere, g + 1);
    const c = a + ((b - a) * u) / (u + part(mere, g + 1));
    caseDe(pere, g + 1, a, c);
    caseDe(mere, g + 1, c, b);
  }
  function caseDe(k, g, a, b) {
    const r = COEUR + T * (g - 2);
    const q = r + T;
    const d = `M${point(r, a)}A${r} ${r} 0 0 1 ${point(r, b)}L${point(q, b)}A${q} ${q} 0 0 0 ${point(q, a)}Z`;
    if (!k) {
      svg += `<path class="vide-case" d="${d}"/>`;
      return;
    }
    const p = P[k];
    const m = (a + b) / 2;
    const largeur = ((b - a) * (r + q)) / 2;
    svg += `<path class="${p.niveau}" d="${d}" fill="${couleur(k)}" data-k="${k}" tabindex="0" role="button" aria-label="${esc(p.nom)}"/>
<text class="nm" data-w="${largeur.toFixed(2)}" data-p="${point((r + q) / 2, m)}" data-a="${((m * 180) / Math.PI - 90).toFixed(1)}">${p.court
      .split('|')
      .map((t) => `<tspan x="0">${esc(t)}</tspan>`)
      .join('')}</text>`;
    parents(k, g, a, b);
  }
  parents(racine, 1, 0, Math.PI);
  const c = COEUR - 2;
  svg += `<path d="M${point(c, 0)}A${c} ${c} 0 0 1 ${point(c, Math.PI)}Z" fill="var(--act)" data-k="${racine}" tabindex="0" role="button" aria-label="${esc(P[racine].nom)}"/>
<text class="me" x="500" y="482">${esc(P[racine].court.split('|')[0])}</text>`;
  fan.innerHTML = svg;
  const boite = fan.getBBox();
  fan.setAttribute('viewBox', `${boite.x - 6} ${boite.y - 6} ${boite.width + 12} ${504 - boite.y}`);

  // légende : les noms portés par plusieurs ancêtres
  const cles = [...ancetres];
  $('#legende').innerHTML = Object.entries(cotes)
    .map(([id, { nom, couleur: ton }]) => {
      const noms = [...new Set([...Object.keys(couleurs), ...cles.map(famille)])].filter(
        (n) => cles.filter((k) => coteDe(k) == id && famille(k) == n).length > 1,
      );
      return `<div style="--s:var(--${id})"><b>${esc(nom)}, ${esc(ton)}</b><p>${noms.map((n) => `<span><i style="background:${nuance(n, id)}"></i>${esc(n)}</span>`).join('')}</p></div>`;
    })
    .join('');

  // liste sous le dessin : les ancêtres, et les proches des deux dernières générations
  const etages = Object.groupBy(trie(Object.keys(P).filter((k) => ancetres.has(k) || generation[k] <= 1)), (k) => generation[k]);
  $('#generations').innerHTML = Object.keys(etages)
    .sort((a, b) => a - b)
    .map((g) => `<div class="g"><b>${g}</b><div>${etages[g].map((k) => ligne(k)).join('')}</div></div>`)
    .join('');

  // la page : les noms suivent la largeur du dessin
  let noms;
  const affiche = () => {
    montreNoms(noms, fan.clientWidth / fan.viewBox.baseVal.width);
    // si une branche passe sous la carte des métiers, le dessin descend d'autant
    fan.style.marginTop = '';
    const carte = $('#reperes').getBoundingClientRect();
    const hauts = [...fan.querySelectorAll('path')].map((c) => c.getBoundingClientRect()).filter((c) => c.right > carte.left - 8);
    fan.style.marginTop = Math.max(0, carte.bottom + 8 - Math.min(...hauts.map((c) => c.top))) + 'px';
  };
  const range = () => {
    noms = ajusteNoms(fan, T);
    affiche();
  };
  range();
  document.fonts.ready.then(range);
  new ResizeObserver(affiche).observe(fan);

  pleinEcran(fan, T);
}

// Chaque nom prend la plus grande taille qui tient dans sa case, en travers ou dans le sens du rayon.
// Rend la liste des noms, du plus grand au plus petit.
const MARGE = 1.6; // en plein écran, l'image dessinée dépasse l'écran d'autant (même valeur dans style.css)
const LISIBLE = 7; // en pixels à l'écran : plus petit, un nom reste caché jusqu'à ce qu'on zoome
const mesure = document.createElement('canvas').getContext('2d');
function ajusteNoms(svg, T) {
  mesure.font = '600 10px Figtree, sans-serif';
  return [...svg.querySelectorAll('.nm')]
    .map((t) => {
      const lignes = [...t.children];
      const long = Math.max(...lignes.map((l) => mesure.measureText(l.textContent).width)) / 10;
      const w = +t.dataset.w * 0.88;
      const h = T * 0.88;
      const haut = lignes.length > 1 ? 2.15 : 1.1;
      const travers = Math.min(10, w / long, h / haut);
      const rayon = Math.min(10, h / long, w / haut);
      const a = +t.dataset.a;
      const angle = rayon > travers * 1.15 ? (a > 0 ? a - 90 : a + 90) : a;
      const taille = Math.max(travers, rayon);
      t.setAttribute('transform', `translate(${t.dataset.p}) rotate(${angle})`);
      t.style.fontSize = taille.toFixed(2) + 'px';
      lignes.forEach((l, i) => l.setAttribute('y', (taille * (lignes.length < 2 ? 0.35 : i ? 0.9 : -0.15)).toFixed(2)));
      return { t, taille };
    })
    .sort((a, b) => b.taille - a.taille);
}
const montreNoms = (noms, k) => noms.forEach((n) => {
  const vu = n.taille * k >= LISIBLE;
  if (vu != n.vu) n.t.classList.toggle('vu', (n.vu = vu));
});

// Plein écran : une copie du dessin, recadrée par son viewBox, donc toujours nette
function pleinEcran(fan, T) {
  const dialogue = $('#plein');
  const scene = $('#scene');
  const [vx, vy, vw, vh] = fan.getAttribute('viewBox').split(' ').map(Number);
  let f;
  let noms = [];
  let q = { k: 1, x: 0, y: 0 }; // zoom et point au centre de l'écran
  let net = { k: 1e-9, x: 0, y: 0 }; // vue du dernier dessin net
  let repos;
  let W = 1;
  let H = 1;
  let arret = () => {};
  const tout = () => ({ k: Math.min(W / vw, H / vh), x: vx + vw / 2, y: vy + vh / 2 });
  const zoomPermis = (k) => borne(k, tout().k * 0.4, Math.max(6, tout().k * 4, 11 / noms.at(-1).taille));
  const entier = () => Math.abs(q.k / tout().k - 1) < 0.001 && Math.hypot(q.x - tout().x, q.y - tout().y) < 1;

  function dessine() {
    q = { k: zoomPermis(q.k), x: borne(q.x, vx, vx + vw), y: borne(q.y, vy, vy + vh) };
    // pendant le geste, l'image déjà dessinée glisse et grandit ; le dessin net suit dès qu'on s'arrête, ou si elle ne suffit plus
    clearTimeout(repos);
    const z = q.k / net.k;
    if (z > 2.5 || !couvre()) redessine();
    else {
      f.style.transform = `translate(${(net.x - q.x) * q.k}px, ${(net.y - q.y) * q.k}px) scale(${z})`;
      repos = setTimeout(redessine, 140);
    }
    $('#p-moins').disabled = q.k <= tout().k * 0.401;
    $('#p-tout').disabled = entier();
  }
  function redessine() {
    clearTimeout(repos);
    net = { ...q };
    const l = (W * MARGE) / q.k;
    const h = (H * MARGE) / q.k;
    f.setAttribute('viewBox', [q.x - l / 2, q.y - h / 2, l, h].map((n) => n.toFixed(2)).join(' '));
    f.style.transform = '';
    montreNoms(noms, q.k);
  }
  // la partie du dessin visible à l'écran est-elle dans l'image déjà dessinée ?
  function couvre() {
    const dans = (c, taille, debut, long) => {
      const vu = taille / q.k / 2;
      const fait = (taille * MARGE) / net.k / 2;
      return Math.max(q[c] - vu, debut) >= net[c] - fait - 0.01 && Math.min(q[c] + vu, debut + long) <= net[c] + fait + 0.01;
    };
    return dans('x', W, vx, vw) && dans('y', H, vy, vh);
  }
  function va(but) {
    arret();
    const a = { ...q };
    arret = anime(420, (u) => {
      q = { k: a.k * (but.k / a.k) ** u, x: a.x + (but.x - a.x) * u, y: a.y + (but.y - a.y) * u };
      dessine();
      if (u == 1) redessine();
    });
  }
  function zoome(z, x, y) {
    const k = zoomPermis(q.k * z);
    q = { k, x: q.x + (x - W / 2) * (1 / q.k - 1 / k), y: q.y + (y - H / 2) * (1 / q.k - 1 / k) };
    dessine();
  }
  function recadre() {
    const garde = !entier();
    W = scene.clientWidth || 1;
    H = scene.clientHeight || 1;
    if (!garde) q = tout();
    dessine();
    redessine();
  }

  gestes(scene, {
    debut: () => arret(),
    glisser: (dx, dy) => {
      q.x -= dx / q.k;
      q.y -= dy / q.k;
      dessine();
    },
    zoomer: zoome,
  });
  scene.addEventListener('focusin', (e) => {
    if (!e.target.matches('path:focus-visible')) return;
    const b = e.target.getBBox();
    va({ k: Math.max(q.k, 1), x: b.x + b.width / 2, y: b.y + b.height / 2 });
  });
  dialogue.addEventListener('close', () => arret());

  eventail.zoom = (z) => va({ ...q, k: zoomPermis(q.k * z) });
  eventail.tout = () => va(tout());
  eventail.plein = () => {
    const premier = !f;
    if (premier) {
      f = fan.cloneNode(true);
      f.removeAttribute('id');
      f.removeAttribute('style');
      scene.append(f);
      new ResizeObserver(() => dialogue.open && recadre()).observe(scene);
    }
    noms = ajusteNoms(f, T);
    dialogue.showModal();
    W = scene.clientWidth;
    H = scene.clientHeight;
    q = tout();
    dessine();
    redessine();
    // sur un petit écran, on s'approche tout de suite du centre
    if (q.k < 0.95) setTimeout(() => dialogue.open && va({ k: Math.min(1.7, H / vh), x: CX, y: vy + vh / 2 }), 500);
  };
}
export const eventail = {};
