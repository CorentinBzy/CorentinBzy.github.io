// De la notation ABC aux pages A4 : gravure (ABCJS), mise en page, PDF.
import { mesuresFausses } from './musique.js?v=myec4z0r';
import { lireNotes } from './notes.js?v=myec4z0r';

const A4 = { l: 210, h: 297, marge: 12 };            // mm
const UTILE = (A4.h - 2 * A4.marge) / (A4.l - 2 * A4.marge);
const LARGEURS = [700, 780, 860, 940, 1020, 1100];   // plus large = notes plus petites

function graver(abc, largeur) {
  const zone = document.createElement('div');
  zone.className = 'atelier';
  document.body.append(zone);
  const [tune] = window.ABCJS.renderAbc(zone, abc, {
    staffwidth: largeur, oneSvgPerLine: true, add_classes: true, scale: 1,
    paddingtop: 0, paddingbottom: 0, paddingleft: 0, paddingright: 0,
    format: { titlefont: 'Georgia 22', composerfont: 'Georgia 13 italic', vocalfont: 'Georgia 13', annotationfont: 'Georgia 12 italic', gchordfont: 'Arial 13 bold', stretchlast: 1, measurenb: -1 },
  });
  // la mesure déduite n'est pas imprimée sur l'original : on ne l'affiche pas
  if (/^M:.*sous-entendue/m.test(abc)) zone.querySelectorAll('.abcjs-time-signature').forEach((e) => e.remove());
  const svgs = [...zone.querySelectorAll('svg')].map((s) => {
    const h = parseFloat(s.getAttribute('height')) || s.getBoundingClientRect().height;
    const l = parseFloat(s.getAttribute('width')) || largeur;
    return { s, h, l };
  }).filter((x) => x.h > 1);
  zone.remove();
  return { tune, svgs };
}

// Une seule mesure, en grand, pour la corriger. Renvoie aussi les dessins de chaque note, d'après leur numéro.
export function graverMesure(abc, suite) {
  const zone = document.createElement('div');
  zone.className = 'atelier';
  document.body.append(zone);
  const [tune] = window.ABCJS.renderAbc(zone, abc, {
    staffwidth: 250, add_classes: true, paddingtop: 6, paddingbottom: 6, paddingleft: 4, paddingright: 4,
    format: { vocalfont: 'Georgia 13', annotationfont: 'Georgia 12 italic', gchordfont: 'Arial 13 bold', stretchlast: 1, measurenb: -1 },
  });
  zone.querySelectorAll('.abcjs-time-signature').forEach((e) => e.remove());
  const svg = zone.querySelector('svg'), tetes = new Map();
  const l = parseFloat(svg.getAttribute('width')), h = parseFloat(svg.getAttribute('height'));
  svg.setAttribute('viewBox', `0 0 ${l} ${h}`);
  svg.removeAttribute('width'); svg.removeAttribute('height'); svg.removeAttribute('style');
  const dessins = tune.lines.flatMap((x) => (x.staff || []).flatMap((s) => s.voices.flat())).filter((x) => x.el_type === 'note' && x.abselem);
  lireNotes(abc).notes.forEach((n, j) => {
    const x = !n.petite && dessins.find((d) => d.startChar <= n.debut && n.debut < d.endChar);
    if (x && x.rest?.type !== 'invisible') tetes.set(suite[j], x.abselem.elemset.filter((z) => z?.isConnected));
  });
  zone.remove();
  return { svg, tetes, juste: !mesuresFausses(tune, true).length };
}

// Renvoie { feuilles: [<svg>…] par page A4, fausses: [n° de mesure] }
export function mettreEnPage(abc, doutes = [], justes = [], mention = '') {
  let r, total, larg;
  for (const l of LARGEURS) {
    r = graver(abc, l);
    larg = Math.max(...r.svgs.map((x) => x.l));
    total = r.svgs.reduce((t, x) => t + x.h, 0);
    if (total / larg <= UTILE) break;
  }
  if (!r.svgs.length) throw new Error('Rien à afficher.');
  if (total / larg > UTILE * 1.05) {                  // trop long même en petit : plusieurs feuilles
    r = graver(abc, LARGEURS[1]);
    larg = Math.max(...r.svgs.map((x) => x.l));
  }
  const max = larg * UTILE * 1.05, groupes = [[]];
  let y = 0;
  for (const x of r.svgs) {
    if (y + x.h > max && groupes.at(-1).length) { groupes.push([]); y = 0; }
    groupes.at(-1).push(x); y += x.h;
  }
  const fausses = mesuresFausses(r.tune).filter((n) => !justes.includes(n));
  const aVoir = new Set([...doutes, ...fausses]);
  return { fausses, feuilles: groupes.map((g) => feuille(g, larg, aVoir, mention)) };
}

const NS = 'http://www.w3.org/2000/svg';
function feuille(groupe, larg, aVoir, mention) {
  const k = (A4.l - 2 * A4.marge) / larg;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('xmlns', NS);
  svg.setAttribute('viewBox', `0 0 ${A4.l} ${A4.h}`);
  const total = groupe.reduce((t, x) => t + x.h, 0);
  const libre = (A4.h - 2 * A4.marge) / k - total;
  // on aère entre les systèmes, sans excès
  const ecart = groupe.length > 1 ? Math.max(0, Math.min(libre / (groupe.length - 1), 46)) : 0;
  const ajuste = Math.min(1, (A4.h - 2 * A4.marge) / k / total);
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('transform', `translate(${A4.marge} ${A4.marge}) scale(${k * ajuste})`);
  svg.append(g);
  if (mention) {                                      // dans la marge du haut, sans déplacer la musique
    const t = document.createElementNS(NS, 'text');
    for (const [nom, v] of Object.entries({ x: A4.marge, y: 9.5, 'font-family': 'Georgia, serif', 'font-size': 3.6, 'font-style': 'italic', fill: '#444' })) t.setAttribute(nom, v);
    t.textContent = mention;
    svg.append(t);
  }
  let y = 0;
  for (const { s, h, l } of groupe) {
    s.setAttribute('x', 0); s.setAttribute('y', y);
    s.setAttribute('width', l); s.setAttribute('height', h);
    s.removeAttribute('style'); s.setAttribute('overflow', 'visible');
    for (const n of aVoir) s.querySelectorAll(`.abcjs-note.abcjs-mm${n - 1}, .abcjs-rest.abcjs-mm${n - 1}`).forEach((e) => e.classList.add('doute'));
    g.append(s);
    y += h + ecart;
  }
  return svg;
}

// --- PDF : chaque feuille est dessinée en haute définition ---

async function enJpeg(svg) {
  const s = svg.cloneNode(true);
  const l = 2100, h = Math.round(l * A4.h / A4.l);    // environ 250 points par pouce
  s.setAttribute('width', l); s.setAttribute('height', h);
  s.style.color = '#000';
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(s)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = l; c.height = h;
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, l, h);
    x.drawImage(img, 0, 0, l, h);
    const b = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.9));
    c.width = 0;
    return { l, h, octets: new Uint8Array(await b.arrayBuffer()) };
  } finally { URL.revokeObjectURL(url); }
}

export async function enPdf(svgs) {
  const morceaux = [], reperes = [];
  let pos = 0;
  const ecrire = (x) => { const o = typeof x === 'string' ? new TextEncoder().encode(x) : x; morceaux.push(o); pos += o.length; };
  const objet = (n, tete, corps) => {
    reperes[n] = pos;
    ecrire(`${n} 0 obj\n${tete}\n`);
    if (corps) { ecrire('stream\n'); ecrire(corps); ecrire('\nendstream\n'); }
    ecrire('endobj\n');
  };
  ecrire('%PDF-1.4\n');
  const n = svgs.length;
  objet(1, '<< /Type /Catalog /Pages 2 0 R >>');
  objet(2, `<< /Type /Pages /Count ${n} /Kids [${svgs.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (let i = 0; i < n; i++) {
    const im = await enJpeg(svgs[i]), p = 3 + i * 3;
    const dessin = new TextEncoder().encode('q 595.28 0 0 841.89 0 0 cm /I Do Q');
    objet(p, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /I ${p + 2} 0 R >> >> /Contents ${p + 1} 0 R >>`);
    objet(p + 1, `<< /Length ${dessin.length} >>`, dessin);
    objet(p + 2, `<< /Type /XObject /Subtype /Image /Width ${im.l} /Height ${im.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.octets.length} >>`, im.octets);
  }
  const debut = pos, nb = 3 + n * 3;
  ecrire(`xref\n0 ${nb}\n0000000000 65535 f \n` + reperes.slice(1).map((r) => String(r).padStart(10, '0') + ' 00000 n \n').join(''));
  ecrire(`trailer\n<< /Size ${nb} /Root 1 0 R >>\nstartxref\n${debut}\n%%EOF`);
  return new Blob(morceaux, { type: 'application/pdf' });
}
