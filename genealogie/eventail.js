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
  const point = (r, a) => `${(CX - r * Math.cos(a)).toFixed(1)} ${(CY - r * Math.sin(a)).toFixed(1)}`;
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
    const taille = largeur < 44 ? 7 : 10;
    const lignes = p.court.split('|').map((t, i) => {
      const serre = t.length * 0.57 * taille > largeur - 3 ? ` textLength="${(largeur - 5).toFixed(0)}" lengthAdjust="spacingAndGlyphs"` : '';
      return `<tspan x="0" y="${i ? taille * 1.05 : -taille * 0.1}"${serre}>${esc(t)}</tspan>`;
    });
    svg += `<path class="${p.niveau}" d="${d}" fill="${couleur(k)}" data-k="${k}" tabindex="0" role="button" aria-label="${esc(p.nom)}"/>
<text class="nm${taille < 10 ? ' sm' : ''}" data-w="${largeur.toFixed(1)}" style="font-size:${taille}px" transform="translate(${point((r + q) / 2, m)}) rotate(${((m * 180) / Math.PI - 90).toFixed(1)})">${lignes.join('')}</text>`;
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

  pleinEcran(fan, T);
}

// Plein écran : une copie du dessin, recadrée par son viewBox, donc toujours nette
function pleinEcran(fan, T) {
  const dialogue = $('#plein');
  const scene = $('#scene');
  const [vx, vy, vw, vh] = fan.getAttribute('viewBox').split(' ').map(Number);
  let f;
  let q = { k: 1, x: 0, y: 0 }; // zoom et point au centre de l'écran
  let W = 1;
  let H = 1;
  let arret = () => {};
  const tout = () => ({ k: Math.min(W / vw, H / vh), x: vx + vw / 2, y: vy + vh / 2 });
  const zoomPermis = (k) => borne(k, tout().k * 0.4, Math.max(6, tout().k * 4));
  const entier = () => Math.abs(q.k / tout().k - 1) < 0.001 && Math.hypot(q.x - tout().x, q.y - tout().y) < 1;

  function dessine() {
    q = { k: zoomPermis(q.k), x: borne(q.x, vx, vx + vw), y: borne(q.y, vy, vy + vh) };
    f.setAttribute('viewBox', [q.x - W / q.k / 2, q.y - H / q.k / 2, W / q.k, H / q.k].map((n) => n.toFixed(2)).join(' '));
    $('#p-moins').disabled = q.k <= tout().k * 0.401;
    $('#p-tout').disabled = entier();
    f.querySelectorAll('.nm').forEach((t) => t.classList.toggle('cache', parseFloat(t.style.fontSize) * q.k < 3.2));
  }
  function va(but) {
    arret();
    const a = { ...q };
    arret = anime(420, (u) => {
      q = { k: a.k * (but.k / a.k) ** u, x: a.x + (but.x - a.x) * u, y: a.y + (but.y - a.y) * u };
      dessine();
    });
  }
  function zoome(z, x, y) {
    const k = zoomPermis(q.k * z);
    q = { k, x: q.x + (x - W / 2) * (1 / q.k - 1 / k), y: q.y + (y - H / 2) * (1 / q.k - 1 / k) };
    dessine();
  }
  // chaque nom prend la plus grande taille qui tient dans sa case, dans un sens ou dans l'autre
  function ajusteNoms() {
    f.querySelectorAll('.nm').forEach((t) => {
      t.classList.remove('cache');
      const lignes = [...t.children];
      lignes.forEach((l) => {
        l.removeAttribute('textLength');
        l.removeAttribute('lengthAdjust');
      });
      t.style.fontSize = '10px';
      const long = Math.max(...lignes.map((l) => l.getComputedTextLength()));
      const w = +t.dataset.w;
      const travers = Math.min(10, (10 * (w - 7)) / long);
      const rayon = Math.min(10, (10 * (T - 6)) / long, (w - 5) / 2.3);
      if (rayon > travers * 1.15 && !t.dataset.r) {
        t.dataset.r = 1;
        t.setAttribute('transform', t.getAttribute('transform').replace(/rotate\((.*)\)/, (_, a) => `rotate(${a > 0 ? a - 90 : +a + 90})`));
      }
      const z = Math.max(travers, rayon);
      t.style.fontSize = z.toFixed(2) + 'px';
      lignes.forEach((l, i) => l.setAttribute('y', (i ? z * 1.05 : lignes.length > 1 ? -z * 0.1 : z * 0.35).toFixed(2)));
    });
  }
  function mesure() {
    const garde = !entier();
    W = scene.clientWidth || 1;
    H = scene.clientHeight || 1;
    if (!garde) q = tout();
    dessine();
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
      scene.append(f);
      new ResizeObserver(() => dialogue.open && mesure()).observe(scene);
    }
    dialogue.showModal();
    W = scene.clientWidth;
    H = scene.clientHeight;
    q = tout();
    if (premier) {
      ajusteNoms();
      document.fonts.ready.then(() => {
        ajusteNoms();
        dessine();
      });
    }
    dessine();
    // sur un petit écran, on s'approche tout de suite du centre
    if (q.k < 0.95) setTimeout(() => dialogue.open && va({ k: Math.min(1.7, H / vh), x: CX, y: vy + vh / 2 }), 500);
  };
}
export const eventail = {};
