// Parcours d'une personne : un petit film dessiné sur une carte, dans sa fiche.
// Les étapes viennent du champ `parcours` de personnes.json, le fond de carte de lieux.json (`monde`).
import { $, D, ETIQUETTES, esc, fichierJson, source } from './commun.js';
import { borne, calme } from './gestes.js';

const RAPPROCHE = 9; // largeur de carte, en degrés, quand on s'arrête à une étape
const DOUTE = { hypothese: 'à confirmer', deduction: 'déduction' };
const projette = ([lat, lon]) => [lon, (-Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI];
const annee = (e) => (e.date.startsWith('vers') ? 'vers ' : '') + e.an;
const doux = (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2);

export const section = () => `<div class="parcours"><h3>Son parcours</h3>
<div class="film"><canvas role="img" aria-label="Carte du parcours"></canvas><b class="an" hidden></b><button class="jouer btn">Lancer le film</button></div>
<div class="etapes" role="group" aria-label="Étapes"></div>
<div class="legende" aria-live="polite"></div>
<p class="gris">Trait plein : étape prouvée. Pointillés : relevé en ligne, déduction, témoignage familial, ou étape à confirmer. Le trait relie les lieux, il ne montre pas la route suivie.</p></div>`;

export function monterParcours(el, k) {
  const etapes = D.personnes[k].parcours.map((e) => ({
    ...e,
    xy: e.lieu && projette(e.gps || D.lieux.communes[e.lieu].gps),
    sur: !e.niveau && ['acte', 'document'].includes(D.sources[e.source]?.type),
  }));
  // une étape sans lieu connu ne déplace personne
  etapes.forEach((e, i) => (e.ou = e.xy || etapes[i - 1].ou));
  const toile = $('canvas', el);
  const c = toile.getContext('2d');
  const bouton = $('.jouer', el);
  const an = $('.an', el);
  const legende = $('.legende', el);
  const boutons = $('.etapes', el);
  boutons.innerHTML = etapes
    .map((e, i) => `<button class="${e.sur ? '' : 'doute'}" data-etape="${i}" aria-label="${esc([e.date, e.lieu].filter(Boolean).join(', '))}"></button>`)
    .join('');

  let W = 0;
  let H = 0;
  let terre;
  let teintes = {};
  let vue; // { x, y, k } : centre et pixels par degré
  let i = -1; // étape atteinte ; -1 : tout le parcours
  let u = 1; // avancée du trajet vers l'étape i
  let marche = false;
  let image = 0;

  const cadre = (points, marge) => {
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const [a, b, d, e] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const k = Math.min(W / RAPPROCHE, (W - 2 * marge) / (b - a || 1e-9), (H - 2 * marge) / (e - d || 1e-9));
    return { x: (a + b) / 2, y: (d + e) / 2, k };
  };
  // point du trajet j à l'avancée t : un arc, toujours du même côté du sens de marche
  const controle = (j) => {
    const [a, b] = [etapes[j - 1].ou, etapes[j].ou];
    return [(a[0] + b[0]) / 2 + (b[1] - a[1]) * 0.18, (a[1] + b[1]) / 2 - (b[0] - a[0]) * 0.18];
  };
  const arc = (j, t) => {
    const [a, m, b] = [etapes[j - 1].ou, controle(j), etapes[j].ou];
    return [0, 1].map((n) => (1 - t) ** 2 * a[n] + 2 * t * (1 - t) * m[n] + t * t * b[n]);
  };
  const bouge = (j) => j > 0 && Math.hypot(etapes[j].ou[0] - etapes[j - 1].ou[0], etapes[j].ou[1] - etapes[j - 1].ou[1]) > 0.01;

  function camera() {
    if (i < 0) return cadre(etapes.map((e) => e.ou), 46);
    if (u == 1 || !bouge(i)) return cadre([etapes[i].ou], 0);
    // en route, la vue recule assez pour montrer le départ et l'arrivée, et suit le voyageur
    const loin = cadre([etapes[i - 1].ou, etapes[i].ou], 60);
    const pres = W / RAPPROCHE;
    const [x, y] = arc(i, u);
    const r = doux(borne(Math.min(u, 1 - u) / 0.3, 0, 1));
    const k = pres * (loin.k / pres) ** r;
    // l'écart au centre se compte à l'échelle de la vue éloignée : le voyageur ne sort jamais de l'image
    const e = (r * loin.k) / k;
    return { x: x + (loin.x - x) * e, y: y + (loin.y - y) * e, k };
  }

  function dessine() {
    if (!W || !terre) return;
    vue = camera();
    const p = devicePixelRatio || 1;
    const ecran = ([x, y]) => [W / 2 + (x - vue.x) * vue.k, H / 2 + (y - vue.y) * vue.k];
    c.setTransform(p, 0, 0, p, 0, 0);
    c.fillStyle = teintes.mer;
    c.fillRect(0, 0, W, H);
    const z = vue.k / terre.echelle;
    c.setTransform(p * z, 0, 0, p * z, p * (W / 2 - vue.x * vue.k), p * (H / 2 - vue.y * vue.k));
    c.fillStyle = teintes.terre;
    c.fill(terre.trace);
    c.strokeStyle = teintes.ligne;
    c.lineWidth = 1 / z;
    c.stroke(terre.trace);
    c.setTransform(p, 0, 0, p, 0, 0);

    // trajets déjà faits
    const fin = i < 0 ? etapes.length - 1 : i;
    c.lineCap = 'round';
    c.strokeStyle = teintes.trait;
    for (let j = 1; j <= fin; j++) {
      if (!bouge(j)) continue;
      const t = j == i ? u : 1;
      c.lineWidth = j == i ? 3 : 2;
      c.globalAlpha = j == i || i < 0 ? 1 : 0.4;
      c.setLineDash(etapes[j].sur ? [] : [2, 7]);
      c.beginPath();
      for (let n = 0; n <= 40; n++) c.lineTo(...ecran(arc(j, (t * n) / 40)));
      c.stroke();
    }
    c.setLineDash([]);
    c.globalAlpha = 1;

    // lieux déjà atteints : le nom de l'étape en cours passe avant les autres
    const vus = new Map();
    for (let j = 0; j <= fin; j++) {
      if (!etapes[j].lieu || (j == i && u < 1)) continue;
      const v = vus.get(etapes[j].lieu);
      vus.set(etapes[j].lieu, { xy: etapes[j].ou, sur: etapes[j].sur || v?.sur });
    }
    const poses = [];
    const points = [...vus].map(([nom, l]) => [nom, ...ecran(l.xy)]);
    c.font = '600 14px Figtree, sans-serif';
    c.textAlign = 'center';
    c.lineJoin = 'round';
    for (const [nom, l] of [...vus].sort((a, b) => (b[0] == etapes[i]?.lieu) - (a[0] == etapes[i]?.lieu))) {
      const [x, y] = ecran(l.xy);
      c.beginPath();
      c.arc(x, y, 5, 0, 7);
      c.fillStyle = l.sur ? teintes.trait : teintes.terre;
      c.strokeStyle = l.sur ? teintes.terre : teintes.trait;
      c.lineWidth = 2;
      c.fill();
      c.stroke();
      const w = c.measureText(nom).width / 2 + 4;
      const X = borne(x, w + 4, W - w - 4);
      const bas = [y + 22, y - 12].find(
        (h) =>
          !poses.some((o) => Math.abs(o.X - X) < o.w + w && Math.abs(o.h - h) < 17) &&
          !points.some(([n, a, b]) => n != nom && Math.abs(a - X) < w + 5 && b > h - 18 && b < h + 9),
      );
      if (!bas || x < 0 || x > W || y < 0 || y > H) continue;
      poses.push({ X, w, h: bas });
      c.lineWidth = 4;
      c.strokeStyle = teintes.terre;
      c.strokeText(nom, X, bas);
      c.fillStyle = teintes.encre;
      c.fillText(nom, X, bas);
    }
    if (i > 0 && u < 1 && bouge(i)) {
      const [x, y] = ecran(arc(i, u));
      c.beginPath();
      c.arc(x, y, 7, 0, 7);
      c.fillStyle = teintes.encre;
      c.strokeStyle = teintes.terre;
      c.lineWidth = 3;
      c.fill();
      c.stroke();
    }
  }

  // l'année défile pendant le trajet, sauf quand la date n'est pas connue
  function compteur() {
    an.hidden = i < 0;
    if (i < 0) return;
    const [a, b] = [etapes[i - 1]?.an, etapes[i].an];
    an.textContent = !b ? 'Date inconnue' : u < 1 && a ? Math.round(a + (b - a) * u) : annee(etapes[i]);
  }
  function raconte() {
    [...boutons.children].forEach((b, j) => {
      b.classList.toggle('fait', i < 0 || j <= i);
      b.toggleAttribute('aria-current', j == i);
    });
    if (i < 0) {
      const datees = etapes.filter((e) => e.an);
      legende.innerHTML = `<p>${etapes.length} étapes, ${annee(datees[0])} – ${annee(datees.at(-1))}. Lancez le film, ou touchez un trait pour aller à une étape.</p>`;
      return;
    }
    const e = etapes[i];
    const preuve = DOUTE[e.niveau] || ETIQUETTES[D.sources[e.source].type];
    legende.innerHTML = `<p><b>${esc(e.lieu || 'Lieu inconnu')}</b>, ${esc(e.date)} · <span class="${e.sur ? 'gris' : 'doute'}">${preuve}</span></p><p>${esc(e.texte)}</p><details><summary>Source</summary>${source(e.source)}</details>`;
  }

  function arrete() {
    marche = false;
    cancelAnimationFrame(image);
    bouton.textContent = i < 0 || (i == etapes.length - 1 && u == 1) ? (i < 0 ? 'Lancer le film' : 'Revoir') : 'Reprendre';
    bouton.classList.remove('discret');
  }
  const trajet = (j) => (bouge(j) ? 1400 + 260 * Math.sqrt(Math.hypot(etapes[j].ou[0] - etapes[j - 1].ou[0], etapes[j].ou[1] - etapes[j - 1].ou[1])) : 0);
  const pause = (j) => 1300 + 30 * etapes[j].texte.length;

  let ecoule = 0; // temps passé dans l'étape i, trajet compris
  let avant = 0;
  function pas(t) {
    if (!marche) return;
    if (!el.isConnected || !el.closest('dialog').open) return arrete();
    ecoule += Math.min(50, t - avant);
    avant = t;
    const duree = calme() ? 0 : trajet(i);
    if (ecoule >= duree + pause(i)) {
      if (i == etapes.length - 1) return arrete();
      i++;
      ecoule = 0;
      raconte();
    }
    const d = calme() ? 0 : trajet(i);
    const nouveau = d ? doux(borne(ecoule / d, 0, 1)) : 1;
    // à l'arrêt, rien à redessiner
    if (nouveau != 1 || u != 1 || !ecoule) {
      u = nouveau;
      dessine();
      compteur();
    }
    image = requestAnimationFrame(pas);
  }
  function joue() {
    if (i < 0 || (i == etapes.length - 1 && u == 1)) {
      i = 0;
      u = 1;
      ecoule = 0;
      raconte();
      dessine();
      compteur();
    }
    marche = true;
    bouton.textContent = 'Pause';
    bouton.classList.add('discret');
    avant = performance.now();
    image = requestAnimationFrame(pas);
  }
  const bascule = () => terre && (marche ? arrete() : joue());
  bouton.onclick = bascule;
  toile.onclick = bascule;
  boutons.onclick = (e) => {
    if (!e.target.dataset.etape || !terre) return;
    i = +e.target.dataset.etape;
    u = 1;
    ecoule = trajet(i);
    arrete();
    raconte();
    dessine();
    compteur();
  };

  function mesure() {
    if (!el.isConnected || !toile.clientWidth) return;
    W = toile.clientWidth;
    H = toile.clientHeight;
    const p = devicePixelRatio || 1;
    toile.width = W * p;
    toile.height = H * p;
    // les couleurs du site, dans le thème en cours
    const teinte = (v) => {
      toile.style.color = v;
      return getComputedStyle(toile).color;
    };
    teintes = { mer: teinte('var(--mer)'), terre: teinte('var(--card)'), ligne: teinte('var(--line)'), trait: teinte('var(--H)'), encre: teinte('var(--ink)') };
    dessine();
  }
  new ResizeObserver(mesure).observe(toile);
  raconte();
  fichierJson(D.lieux.monde).then(
    (m) => {
      terre = { echelle: m.echelle, trace: new Path2D(m.terre) };
      mesure();
    },
    () => (legende.textContent = 'La carte n’a pas pu se charger. Vérifiez la connexion, puis rouvrez la fiche.'),
  );
}
