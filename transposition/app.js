import { transposer, decalage, armureDe, lireTonalite, nomTonalite, nomArmure } from './musique.js?v=mydk1evr';
import { mettreEnPage, enPdf } from './rendu.js?v=mydk1evr';
import { dechiffrer } from './coffre.js?v=mydk1evr';

const $ = (s) => document.querySelector(s);
const el = (nom, texte, props = {}) => Object.assign(document.createElement(nom), { textContent: texte ?? '' }, props);
const memoire = {
  lit(k, d) { try { return JSON.parse(localStorage.getItem('partitions.' + k)) ?? d; } catch { return d; } },
  ecrit(k, v) { try { localStorage.setItem('partitions.' + k, JSON.stringify(v)); } catch {} },
};

let biblio = [], courante = null, c = 0;
let tri = memoire.lit('tri', 'compositeur');
const favoris = new Set(memoire.lit('favoris', []));
const tons = memoire.lit('tons', {});       // dernière tonalité choisie, par partition

const alerte = (t) => { $('#alerte').textContent = t || ''; $('#alerte').hidden = !t; };
const montrer = (vue) => {
  for (const v of ['entree', 'bibliotheque', 'partition']) $('#' + v).hidden = v !== vue;
  $('#retour').hidden = vue !== 'partition';
  $('#titre').textContent = vue === 'partition' ? courante.titre : 'Mes partitions';
};

// --- Bibliothèque ---

const simple = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const ordre = (a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base', numeric: true });

function ligne(p, avecCompositeur) {
  const b = el('button'), t = lireTonalite(p.pages[0].tonalite, p.pages[0].abc);
  const infos = [avecCompositeur && p.compositeur, nomTonalite(t, 0, 0), p.note].filter(Boolean).join(', ');
  b.append(el('b', p.titre), el('span', infos));
  b.onclick = () => { history.pushState({ id: p.id }, ''); ouvrir(p); };
  return b;
}

function lister() {
  document.querySelectorAll('#tri button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.tri === tri));
  const mots = simple($('#recherche').value).split(' ').filter(Boolean);
  const vues = biblio.filter((p) => { const t = simple(`${p.titre} ${p.compositeur}`); return mots.every((m) => t.includes(m)); });
  const groupes = [];
  const aimees = vues.filter((p) => favoris.has(p.id)).sort((a, b) => ordre(a.titre, b.titre));
  if (aimees.length) groupes.push(['Mes préférées', aimees, true]);
  if (tri === 'compositeur') {
    const par = Map.groupBy ? Map.groupBy(vues, (p) => p.compositeur) : vues.reduce((m, p) => m.set(p.compositeur, [...(m.get(p.compositeur) || []), p]), new Map());
    for (const nom of [...par.keys()].sort(ordre)) groupes.push([nom, par.get(nom).sort((a, b) => ordre(a.titre, b.titre)), false]);
  } else if (vues.length) {
    groupes.push([aimees.length ? 'Toutes' : '', [...vues].sort(tri === 'titre' ? (a, b) => ordre(a.titre, b.titre) : (a, b) => b.ajout.localeCompare(a.ajout) || ordre(a.titre, b.titre)), true]);
  }
  $('#liste').replaceChildren(...groupes.map(([nom, ps, avec]) => {
    const s = el('section');
    if (nom) s.append(el('h2', nom));
    s.append(...ps.map((p) => ligne(p, avec)));
    return s;
  }));
  if (!vues.length) $('#liste').append(el('p', mots.length ? 'Aucune partition trouvée. Essayez avec un seul mot.' : 'Aucune partition pour le moment.'));
}
$('#recherche').oninput = lister;
$('#tri').onclick = (e) => { const b = e.target.closest('button'); if (b) { tri = b.dataset.tri; memoire.ecrit('tri', tri); lister(); } };

// --- Une partition ---

function ouvrir(p) {
  courante = p; c = tons[p.id] || 0;
  alerte('');
  montrer('partition');
  afficher();
  scrollTo(0, 0);
}

function afficher() {
  const p = courante, un = p.pages[0], q = armureDe(un.abc), ton = lireTonalite(un.tonalite, un.abc);
  const armure = (n) => ` (${nomArmure(n)})`;
  $('#origine').replaceChildren(p.compositeur, el('br'), 'Original en ', el('b', nomTonalite(ton, q, 0)), armure(q) + (c ? ', maintenant en ' : ''), ...(c ? [el('b', nomTonalite(ton, q, c)), armure(decalage(q, c).quintes)] : []));
  document.querySelectorAll('#tons button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.c === c));
  const groupe = (nom, cs) => { const g = el('optgroup', '', { label: nom }); g.append(...cs.map((x) => el('option', x % 12 ? nomTonalite(ton, q, x) : 'une octave entière', { value: x, selected: x === c }))); return g; };
  const suite = [...Array(12).keys()].map((x) => x + 1);
  $('#choix').replaceChildren(el('option', `${nomTonalite(ton, q, 0)} (original)`, { value: 0, selected: !c }), groupe('Plus grave', suite.map((x) => -x)), groupe('Plus aigu', suite));
  const aime = favoris.has(p.id);
  $('#favori').textContent = aime ? '★ Dans mes préférées' : '☆ Ajouter à mes préférées';
  $('#favori').setAttribute('aria-pressed', aime);

  const doutes = [];
  $('#feuilles').replaceChildren(...p.pages.flatMap((x, i) => {
    const { feuilles, fausses } = mettreEnPage(transposer(x.abc, c), x.doutes.map((z) => z.mesure));
    const tous = [...x.doutes, ...fausses.filter((m) => !x.doutes.some((z) => z.mesure === m)).map((m) => ({ mesure: m, texte: 'le compte des temps ne tombe pas juste' }))];
    tous.sort((a, b) => a.mesure - b.mesure).forEach((z) => doutes.push(el('li', `${p.pages.length > 1 ? `Page ${i + 1}, mesure` : 'Mesure'} ${z.mesure} : ${z.texte}`)));
    return feuilles.map((f) => { const w = el('div', '', { className: 'feuille' }); w.append(f); return w; });
  }));
  if (doutes.length) doutes.push(el('li', 'Ces mesures sont en orange à l\'écran, mais en noir sur le papier.', { className: 'note' }));
  $('#doutes').replaceChildren(...doutes);
}

const changer = (n) => { c = n; tons[courante.id] = c; memoire.ecrit('tons', tons); afficher(); };
$('#tons').onclick = (e) => { const b = e.target.closest('button'); if (b) changer(+b.dataset.c); };
$('#choix').onchange = (e) => changer(+e.target.value);
$('#favori').onclick = () => { const { id } = courante; favoris.has(id) ? favoris.delete(id) : favoris.add(id); memoire.ecrit('favoris', [...favoris]); afficher(); };
$('#imprimer').onclick = () => print();

$('#pdf').onclick = async ({ target: b }) => {
  const texte = b.textContent;
  b.disabled = true; b.textContent = 'Préparation…';
  alerte('');
  try {
    const pdf = await enPdf([...document.querySelectorAll('.feuille > svg')]);
    const nom = `${courante.titre} - ${$('#choix').selectedOptions[0].textContent.replace(' (original)', '')}.pdf`.replace(/[\\/:*?"<>|]/g, ' ');
    const f = new File([pdf], nom, { type: 'application/pdf' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else { const a = el('a', '', { href: URL.createObjectURL(pdf), download: nom }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  } catch (x) {
    if (x.name === 'NotAllowedError') alerte('Le PDF est prêt. Touchez encore « Enregistrer le PDF ».');
    else if (x.name !== 'AbortError') { console.error(x); alerte("Le PDF n'a pas pu être enregistré. Réessayez."); }
  }
  b.disabled = false; b.textContent = texte;
};

$('#retour').onclick = () => history.back();
addEventListener('popstate', (e) => {
  const p = biblio.find((x) => x.id === e.state?.id);
  if (p) ouvrir(p); else if (biblio.length) { montrer('bibliotheque'); lister(); }
});

// --- Entrée : le code vient du lien, sinon de la dernière visite, sinon on le demande ---

try { const v = new URL(document.referrer); if (v.origin === location.origin && v.pathname === '/') memoire.ecrit('menu', 1); } catch {}
$('#maison').hidden = !memoire.lit('menu');

async function entrer(code) {
  try {
    const r = await fetch('partitions.bin', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    biblio = await dechiffrer(new Uint8Array(await r.arrayBuffer()), code);
  } catch (e) {
    montrer('entree');
    if (e.name === 'OperationError') return alerte("Ce code n'est pas le bon. Rouvrez le lien qu'on vous a envoyé, ou recopiez le code.");
    console.error(e);
    return alerte('Les partitions ne se chargent pas. Vérifiez la connexion, puis rechargez la page.');
  }
  memoire.ecrit('code', code);
  alerte('');
  history.replaceState(null, '', location.pathname + '#' + code);   // le code reste dans l'adresse : favori et écran d'accueil marchent
  montrer('bibliotheque');
  lister();
}
$('#entree').onsubmit = (e) => { e.preventDefault(); entrer($('#code').value.trim()); };
const code = decodeURIComponent(location.hash.slice(1)) || memoire.lit('code');
if (code) entrer(code); else montrer('entree');
