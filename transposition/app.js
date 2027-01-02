import { transposer, decalage, armureDe, lireTonalite, nomTonalite, nomArmure } from './musique.js?v=myed5rvi';
import { mettreEnPage, enPdf } from './rendu.js?v=myed5rvi';
import * as depot from './depot.js?v=myed5rvi';
import * as corriger from './corriger.js?v=myed5rvi';
import { dechiffrer } from './coffre.js?v=myed5rvi';

const $ = (s) => document.querySelector(s);
const el = (nom, texte, props = {}, suite) => { const e = Object.assign(document.createElement(nom), { textContent: texte ?? '' }, props); if (suite) e.append(suite); return e; };
const memoire = {
  lit(k, d) { try { return JSON.parse(localStorage.getItem('partitions.' + k)) ?? d; } catch { return d; } },
  ecrit(k, v) { try { localStorage.setItem('partitions.' + k, JSON.stringify(v)); } catch {} },
};

let biblio = [], courante = null, c = 0;
let tri = memoire.lit('tri', 'compositeur');
const favoris = new Set(memoire.lit('favoris', []));
const tons = memoire.lit('tons', {});       // dernière tonalité choisie, par partition

const alerte = (t) => { $('#alerte').textContent = t || ''; $('#alerte').hidden = !t; };
const TITRES = { depot: 'Je dépose ma partition', complet: 'Je dépose ma partition', reglage: 'Régler le dépôt', correction: 'Corriger une erreur' };
const montrer = (vue) => {
  $('#patience').hidden = true;
  for (const v of ['entree', 'bibliotheque', 'partition', 'depot', 'merci', 'complet', 'reglage', 'correction']) $('#' + v).hidden = v !== vue;
  $('#retour').hidden = !['partition', 'depot', 'complet', 'reglage', 'correction'].includes(vue);
  $('#retour').textContent = vue === 'correction' ? '← La partition' : '← Mes partitions';
  $('#lien').hidden = vue !== 'bibliotheque';
  $('#titre').textContent = TITRES[vue] || 'Mes partitions';
  $('#titre').hidden = vue === 'partition';              // le titre du morceau est avec son compositeur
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
  $('#tri').value = tri;
  listerAttente();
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
$('#tri').onchange = (e) => { tri = e.target.value; memoire.ecrit('tri', tri); lister(); };

// Deux onglets : les partitions prêtes, et celles déposées qui attendent d'être recopiées
let vue = 'pretes', deposees = null;           // null : pas de clé de dépôt ou pas de réponse, donc pas d'onglets
function listerAttente() {
  if (!deposees) vue = 'pretes';
  const enAttente = vue === 'attente', mots = simple($('#recherche').value).split(' ').filter(Boolean);
  $('#vues').hidden = !deposees;
  document.querySelectorAll('#vues button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.vue === vue);
  });
  $('#liste').hidden = $('#tri').hidden = enAttente;
  $('#deposees').hidden = !enAttente;
  const vues = (deposees || []).filter((x) => mots.every((m) => simple(x.titre).includes(m)));
  $('#deposees').replaceChildren(...vues.map((x) => { const li = el('li'); li.append(el('b', x.titre), el('span', `déposée le ${new Date(x.date + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}`)); return li; }));
  if (!vues.length) $('#deposees').append(el('li', mots.length ? 'Aucune partition trouvée. Essayez avec un seul mot.' : "Rien en attente : toutes les partitions sont prêtes.", { className: 'vide' }));
}
$('#vues').onclick = (e) => { const b = e.target.closest('button'); if (b) { vue = b.dataset.vue; lister(); } };

// --- Une partition ---

// Le moteur de gravure est lourd : il se charge après la liste, pour qu'elle s'affiche vite même avec peu de réseau
let moteur = null;
const graveur = () => moteur ||= new Promise((ok, non) => {
  const s = el('script', '', { src: 'lib/abcjs.js', onload: ok });
  s.onerror = () => { moteur = null; s.remove(); non(new Error('moteur de gravure')); };
  document.head.append(s);
});

function ouvrir(p) {
  dire(''); actif = null;
  courante = p; c = tons[p.id] || 0;
  alerte('');
  montrer('partition');
  choisir(false);
  if (!window.ABCJS) {
    $('#p-titre').textContent = p.titre; $('#origine').textContent = p.compositeur;
    $('#partition').classList.add('prepare'); doutes = []; fermerDoute();
    graveur().then(() => { if (courante === p && !$('#partition').hidden) ouvrir(p); }).catch((e) => {
      console.error(e);
      if (courante !== p || $('#partition').hidden) return;
      history.back(); setTimeout(() => alerte("La partition n'a pas pu s'ouvrir. Vérifiez la connexion, puis touchez-la encore."), 300);
    });
    return scrollTo(0, 0);
  }
  $('#partition').classList.remove('prepare');
  afficher();
  scrollTo(0, 0);
  if (jeton) corriger.charger(jeton, p).then((nouveau) => { if (nouveau && courante === p && !$('#partition').hidden) afficher(); }).catch((e) => console.error(e));
}

// Le haut de la page d'abord, puis la musique, plus longue à dessiner
function afficher() { entete(); graver(); }

function entete() {
  const p = courante, un = p.pages[0], q = armureDe(un.abc), ton = lireTonalite(un.tonalite, un.abc);
  const armure = (n) => ` (${nomArmure(n)})`;
  // rien ici ne change de hauteur avec la tonalité : les boutons restent sous le doigt
  $('#p-titre').textContent = p.titre;
  $('#origine').replaceChildren(el('b', p.compositeur), el('br'), 'Original en ', el('b', nomTonalite(ton, q, 0)), armure(q));
  document.querySelectorAll('#tons button').forEach((b) => {
    const pas = +b.dataset.pas;
    if (pas) b.disabled = Math.abs(c + pas) > 12; else b.setAttribute('aria-pressed', !c);
  });
  const groupe = (nom, cs) => { const g = el('optgroup', '', { label: nom }); g.append(...cs.map((x) => el('option', x % 12 ? nomTonalite(ton, q, x) + armure(decalage(q, x).quintes) : 'une octave entière', { value: x, selected: x === c }))); return g; };
  const suite = [...Array(12).keys()].map((x) => x + 1);
  $('#choix').replaceChildren(el('option', `${nomTonalite(ton, q, 0)} (original)`, { value: 0, selected: !c }), groupe('Plus grave', suite.map((x) => -x)), groupe('Plus aigu', suite));
  // écart avec l'original, « +1,5 ton » ; rien dans le ton original, où c'est « Ton original » qui est allumé
  $('#compteur').textContent = c ? `${c > 0 ? '+' : '−'}${String(Math.abs(c) / 2).replace('.', ',')} ton${Math.abs(c) > 3 ? 's' : ''}` : '';
  const aime = favoris.has(p.id);
  $('#favori').setAttribute('aria-pressed', aime);

  $('#corriger').hidden = !jeton;
}

let attend = 0;                                       // musique à redessiner
function graver() {
  clearTimeout(attend); attend = 0;
  $('#feuilles').classList.remove('change');
  const p = courante, un = p.pages[0], q = armureDe(un.abc), ton = lireTonalite(un.tonalite, un.abc);
  doutes = [];
  // Écrit en petit en haut de chaque feuille transposée, donc aussi à l'impression et dans le PDF
  const original = nomTonalite(ton, q, 0);
  const mention = !c ? '' : c % 12 ? `Transposée en ${nomTonalite(ton, q, c)} (original en ${original})` : `En ${original}, une octave plus ${c > 0 ? 'haut' : 'bas'}`;
  $('#feuilles').replaceChildren(...p.pages.flatMap((x, i) => {
    const { abc, justes } = corriger.pageCorrigee(p, i), vus = x.doutes.filter((z) => !justes.includes(z.mesure));
    const { feuilles, fausses } = mettreEnPage(transposer(abc, c), vus.map((z) => z.mesure), justes, mention);
    const tous = [...vus, ...fausses.filter((m) => !vus.some((z) => z.mesure === m)).map((m) => ({ mesure: m, texte: 'le compte des temps ne tombe pas juste' }))];
    doutes.push(...tous.sort((a, b) => a.mesure - b.mesure).map((z) => ({ ...z, page: i })));
    return feuilles.map((f) => { const w = el('div', '', { className: 'feuille' }); w.append(f); w.dataset.page = i; return w; });
  }));
  $('#doutes').replaceChildren(...doutes.map((z) => {
    const li = el('li'), aller = el('button', '', { className: 'aller' });
    aller.append(el('b', nomMesure(z)), el('span', z.texte));
    aller.onclick = () => montrerDoute(z);
    li.append(aller);
    if (jeton) li.append(boutonsDoute(z));
    return li;
  }));
  $('#verifier').hidden = !doutes.length;
  $('#partition').classList.toggle('sans-doute', !doutes.length);
  const encore = doutes.find((z) => memeMesure(z, actif));
  if (encore) montrerDoute(encore, false); else fermerDoute();
}

// --- Corriger : toucher une mesure sur la partition, ou passer par la liste des doutes ---

let doutes = [], actif = null;
const memeMesure = (a, b) => !!a && !!b && a.page === b.page && a.mesure === b.mesure;
const nomMesure = (z) => (courante.pages.length > 1 ? `Page ${z.page + 1}, mesure ` : 'Mesure ') + z.mesure;

function boutonsDoute(z) {
  const d = el('div', '', { className: 'gestes' }), ok = el('button', "C'est juste"), voir = el('button', 'Corriger');
  ok.onclick = async () => {
    ok.disabled = true; ok.textContent = 'Envoi…';
    try {
      await corriger.confirmer(jeton, courante, z.page, z.mesure);
      const k = doutes.findIndex((x) => memeMesure(x, z)), suivant = memeMesure(actif, z) && (doutes[k + 1] || doutes[k - 1]);
      actif = null; afficher();
      if (suivant) montrerDoute(doutes.find((x) => memeMesure(x, suivant)));
      dire(doutes.length ? 'Merci !' : 'Merci ! Tout est vérifié.');
    } catch (x) { console.error(x); dire(x.message); ok.disabled = false; ok.textContent = "C'est juste"; }
  };
  voir.onclick = () => ouvrirMesure(z.page, z.mesure);
  d.append(ok, voir);
  return d;
}

// Montre un passage douteux : cadre sur la partition, ligne active dans la colonne (ordinateur) ou panneau en bas (téléphone)
function montrerDoute(z, defiler = true) {
  actif = z;
  document.querySelectorAll('.cadre').forEach((x) => x.remove());
  let cible = null;
  for (const f of document.querySelectorAll(`.feuille[data-page="${z.page}"]`)) {
    const notes = [...f.querySelectorAll(`.abcjs-note.abcjs-mm${z.mesure - 1}, .abcjs-rest.abcjs-mm${z.mesure - 1}`)].map((n) => n.getBoundingClientRect()).filter((b) => b.width);
    if (!notes.length) continue;
    const t = f.getBoundingClientRect(), x = (v) => `${v / t.width * 100}%`, y = (v) => `${v / t.height * 100}%`, m = t.width * 0.008;
    const g = Math.min(...notes.map((b) => b.left)) - m, h = Math.min(...notes.map((b) => b.top)) - m;
    cible = el('div', '', { className: 'cadre' });
    Object.assign(cible.style, { left: x(g - t.left), top: y(h - t.top), width: x(Math.max(...notes.map((b) => b.right)) + m - g), height: y(Math.max(...notes.map((b) => b.bottom)) + m - h) });
    f.append(cible);
  }
  const k = doutes.indexOf(z), fermer = el('button', '×', { className: 'fermer', ariaLabel: 'Fermer' }), tete = el('div', '', { className: 'tete' });
  document.querySelectorAll('#doutes li').forEach((li, i) => li.classList.toggle('actif', i === k));
  fermer.onclick = fermerDoute;
  tete.append(el('b', nomMesure(z)), fermer);
  $('#panneau').replaceChildren(tete, el('p', z.texte[0].toUpperCase() + z.texte.slice(1)));
  const gestes = jeton ? boutonsDoute(z) : el('div', '', { className: 'gestes' });
  if (doutes.length > 1) { const s = el('button', `Suivant (${k + 1} sur ${doutes.length})`); s.onclick = () => montrerDoute(doutes[(k + 1) % doutes.length]); gestes.append(s); }
  $('#panneau').append(gestes);
  $('#panneau').hidden = false; $('#pastille').hidden = true;
  if (!defiler) return;
  const doux = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
  cible?.scrollIntoView({ block: 'center', behavior: doux });
}
function fermerDoute() {
  actif = null;
  document.querySelectorAll('.cadre').forEach((x) => x.remove());
  document.querySelectorAll('#doutes .actif').forEach((x) => x.classList.remove('actif'));
  $('#panneau').hidden = true;
  $('#pastille').hidden = !doutes.length || $('#partition').classList.contains('choisir');
  $('#pastille').textContent = `${doutes.length} à vérifier`;
}
// La pastille mène au premier passage qui n'est pas encore passé à l'écran
$('#pastille').onclick = () => {
  const bas = [...document.querySelectorAll('.feuille')].find((f) => f.getBoundingClientRect().bottom > innerHeight / 3);
  montrerDoute(doutes.find((z) => z.page >= +(bas?.dataset.page ?? 0)) || doutes[0]);
};

function choisir(oui) {
  $('#partition').classList.toggle('choisir', oui);
  $('#choisir-mesure').hidden = !oui;
  fermerDoute();
  if (oui) $('#feuilles').scrollIntoView();
}
let hauteur = 0;            // où reprendre la lecture après une correction
function ouvrirMesure(i, n) {
  hauteur = scrollY;
  choisir(false);
  history.pushState({ vue: 'correction' }, '');
  alerte(''); montrer('correction'); scrollTo(0, 0);
  corriger.ouvrirMesure(jeton, courante, i, n, c, { alerte: (t) => { alerte(t); if (t) $('#alerte').scrollIntoView({ block: 'center' }); }, fini: (merci) => { aDire = merci; history.back(); } });
}
let aDire = '';
let minuteur;
function dire(t) { $('#bravo').textContent = t; $('#bravo').hidden = !t; clearTimeout(minuteur); if (t) minuteur = setTimeout(() => dire(''), 6000); }
$('#corriger').onclick = () => choisir(true);
$('#choisir-mesure button').onclick = () => choisir(false);
$('#feuilles').onclick = (e) => {
  const page = e.target.closest('.feuille');
  if (!page) return;
  const choix = $('#partition').classList.contains('choisir');
  let mieux = null, d = Infinity;
  for (const n of page.querySelectorAll(choix ? '.abcjs-note, .abcjs-rest' : '.doute')) {
    const r = n.getBoundingClientRect(), z = Math.hypot((r.left + r.right) / 2 - e.clientX, ((r.top + r.bottom) / 2 - e.clientY) / 2);
    if (z < d) { d = z; mieux = n; }
  }
  const m = mieux?.getAttribute('class').match(/abcjs-mm(\d+)/);
  if (m && choix) ouvrirMesure(+page.dataset.page, +m[1] + 1);
  const z = m && !choix && d < 40 && doutes.find((x) => memeMesure(x, { page: +page.dataset.page, mesure: +m[1] + 1 }));
  if (z) montrerDoute(z, false);
};

const changer = (n) => { c = n; tons[courante.id] = c; memoire.ecrit('tons', tons); entete();
  // plusieurs clics de suite : la musique n'est redessinée qu'une fois, après le dernier
  clearTimeout(attend); attend = setTimeout(graver, 250); $('#feuilles').classList.add('change');
};
// imprimer, enregistrer ou corriger juste après un clic : la musique doit être à jour
$('#partition').addEventListener('click', (e) => { if (attend && !e.target.closest('#tonalite')) graver(); }, true);
addEventListener('beforeprint', () => { if (attend) graver(); });
$('#tons').onclick = (e) => { const b = e.target.closest('button'); if (b) changer(+b.dataset.pas && c + +b.dataset.pas); };   // les clics s'ajoutent
$('#choix').onchange = (e) => changer(+e.target.value);
$('#favori').onclick = () => { const { id } = courante; favoris.has(id) ? favoris.delete(id) : favoris.add(id); memoire.ecrit('favoris', [...favoris]); afficher(); };
$('#imprimer').onclick = () => print();

$('#pdf').onclick = async () => {
  const b = $('#pdf'), mot = b.querySelector('span');
  b.disabled = true; mot.textContent = 'Attendez…';
  alerte('');
  try {
    const pdf = await enPdf([...document.querySelectorAll('.feuille > svg')]);
    const nom = `${courante.titre} - ${$('#choix').selectedOptions[0].textContent.replace(/ \(.*/, '')}.pdf`.replace(/[\\/:*?"<>|]/g, ' ');
    const f = new File([pdf], nom, { type: 'application/pdf' });
    if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] });
    else { const a = el('a', '', { href: URL.createObjectURL(pdf), download: nom }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  } catch (x) {
    if (x.name === 'NotAllowedError') alerte('Le PDF est prêt. Touchez encore « PDF ».');
    else if (x.name !== 'AbortError') { console.error(x); alerte("Le PDF n'a pas pu être enregistré. Réessayez."); }
  }
  b.disabled = false; mot.textContent = 'PDF';
};

// --- Déposer une partition ---

let jeton = null, pages = [], faites = new Set(), dossier = null, envoi = false;

async function attente() {
  $('#deposer').hidden = !jeton;
  $('#reglages').hidden = !memoire.lit('menu') || !!jeton;
  if (!jeton) { deposees = null; return listerAttente(); }
  try {
    const d = await depot.enAttente(jeton);
    deposees = d; listerAttente();
  } catch (e) {
    console.error(e);
    if (e.raison === 'jeton') $('#reglages').hidden = !memoire.lit('menu');   // clé refusée : le réglage revient
  }
}

const neuf = () => { faites = new Set(); dossier = null; };
function montrerPages() {
  $('#pages').querySelectorAll('img').forEach((i) => URL.revokeObjectURL(i.src));
  $('#pages').replaceChildren(...pages.map((p, i) => {
    const li = el('li', `Page ${i + 1}`), outils = el('div');
    const action = (texte, faire) => { const b = el('button', texte, { type: 'button', disabled: envoi }); b.onclick = async () => { b.disabled = true; await faire(); neuf(); montrerPages(); }; outils.append(b); };
    li.append(p.ext === 'pdf' ? el('p', p.nom) : el('img', '', { src: URL.createObjectURL(p.blob), alt: '' }), outils);
    if (p.ext !== 'pdf') action('Tourner', async () => { pages[i] = await depot.preparer(p.blob, 90); });
    action('Enlever', () => { pages.splice(i, 1); });
    if (i) action('Mettre avant', () => { pages.splice(i - 1, 0, pages.splice(i, 1)[0]); });
    return li;
  }));
  $('#choisir').textContent = pages.length ? 'Ajouter des photos' : 'Choisir les photos';
  $('#choisir').classList.toggle('clair', !!pages.length);
  $('#envoi').hidden = !pages.length;
}
function montrerComplet({ message, telephone }) {
  $('#complet-message').textContent = message;
  $('#appeler').hidden = !telephone;
  if (telephone) { $('#appeler').href = 'tel:' + telephone.replace(/[^+\d]/g, ''); $('#appeler').textContent = 'Appeler Corentin'; }
  montrer('complet'); scrollTo(0, 0);
}
$('#deposer').onclick = async () => {
  history.pushState({ vue: 'depot' }, ''); alerte(''); montrer('depot'); montrerPages(); scrollTo(0, 0);
  const plein = await depot.complet(jeton).catch((e) => console.error(e));     // sans réponse : revérifié à l'envoi
  if (plein && !$('#depot').hidden && !envoi) montrerComplet(plein);
};
$('#fichiers').onchange = async (e) => {
  const choisis = [...e.target.files];
  e.target.value = '';
  alerte('');
  for (const f of choisis) {
    $('#choisir').textContent = 'Ouverture…';
    try { pages.push(await depot.preparer(f)); neuf(); } catch (x) { console.error(x); alerte(x.message); }
    montrerPages();
  }
};
$('#envoi').onsubmit = async (e) => {
  e.preventDefault();
  if (envoi) return;
  const b = $('#envoyer'), titre = $('#d-titre').value.trim();
  envoi = true; b.disabled = true; $('#fichiers').disabled = true;
  alerte('');
  montrerPages();
  try {
    const plein = !faites.size && await depot.complet(jeton);       // un envoi commencé peut toujours finir
    if (plein) montrerComplet(plein);
    else {
      dossier ||= depot.nouveauDossier(titre);
      await depot.envoyer(jeton, dossier, { titre, compositeur: $('#d-compositeur').value.trim(), depose: new Date().toISOString() }, pages, faites, (i) => { b.textContent = `Envoi de la page ${i + 1} sur ${pages.length}…`; });
      pages = []; neuf(); e.target.reset();
      montrer('merci');
      scrollTo(0, 0);
    }
  } catch (x) { console.error(x); alerte(x.message); $('#alerte').scrollIntoView({ block: 'center' }); }
  envoi = false; b.disabled = false; $('#fichiers').disabled = false; b.textContent = 'Envoyer';
  montrerPages();
};
$('#fini').onclick = () => { deposees ||= []; vue = 'attente'; $('#recherche').value = ''; history.back(); };

// Réglage, réservé à qui ouvre l'appli depuis le menu
// Un lien partagé collé en entier (…#CODE~JETON), ou seulement le code, ou seulement le jeton
function clesDe(texte) {
  const t = texte.trim(), jeton = t.match(/github_pat_\w+/)?.[0] || '';
  let suite = t.includes('#') ? t.slice(t.indexOf('#') + 1) : t;
  try { suite = decodeURIComponent(suite); } catch {}
  return { jeton, code: suite.startsWith('github_pat_') ? '' : suite.split('~')[0].trim() };
}
const adresse = () => location.origin + location.pathname + '#' + memoire.lit('code') + (jeton ? '~' + jeton : '');
$('#regler').onclick = () => { history.pushState({ vue: 'reglage' }, ''); alerte(''); montrer('reglage'); };
$('#reglage').onsubmit = async (e) => {
  e.preventDefault();
  const b = e.target.querySelector('button'), t = clesDe($('#jeton').value).jeton;
  b.disabled = true; b.textContent = 'Vérification…'; alerte('');
  try {
    if (!/^github_pat_\w+$/.test(t)) throw new Error('Ce lien ne contient pas la clé du dépôt. Copiez-le avec la flèche de partage, sur un appareil où « Je dépose ma partition » est visible.');
    await depot.essayer(t);
    jeton = t; memoire.ecrit('jeton', t); $('#jeton').value = '';
    history.back();
  } catch (x) { console.error(x); alerte(x.raison === 'jeton' ? "GitHub refuse cette clé. Recopiez le lien, ou vérifiez que le jeton donne accès au dépôt partitions-a-lire, avec « Contents : Read and write »." : x.message); }
  b.disabled = false; b.textContent = 'Vérifier';
};
$('#lien').onclick = async () => {
  const b = $('#lien');
  b.classList.remove('presse'); void b.offsetWidth; b.classList.add('presse');   // petite pression, rejouée à chaque appui
  const url = adresse();
  if (navigator.share && matchMedia('(pointer:coarse)').matches) return navigator.share({ title: 'Mes partitions', url }).catch(() => {});
  try { await navigator.clipboard.writeText(url); b.classList.add('copie'); clearTimeout(b.fin); b.fin = setTimeout(() => b.classList.remove('copie'), 1400); } catch { prompt('Lien à partager', url); }
};

$('#retour').onclick = () => { if ($('#correction').hidden || !corriger.enCours() || confirm('Quitter sans enregistrer la correction ?')) history.back(); };
addEventListener('popstate', (e) => {
  if (!memoire.lit('code')) return;
  const p = biblio.find((x) => x.id === e.state?.id);
  if (p && p === courante && !$('#correction').hidden) {            // retour de correction : rester au même endroit
    montrer('partition'); alerte(''); afficher(); dire(aDire); aDire = '';
    return scrollTo(0, hauteur);
  }
  if (p) return ouvrir(p);
  alerte('');
  if (e.state?.vue && (e.state.vue !== 'correction' || courante)) return montrer(e.state.vue);
  history.replaceState(null, '', adresse());
  montrer('bibliotheque'); lister(); attente();
});

// --- Entrée : le code vient du lien, sinon de la dernière visite, sinon on le demande ---

try { const v = new URL(document.referrer); if (v.origin === location.origin && v.pathname === '/') memoire.ecrit('menu', 1); } catch {}
$('#maison').hidden = !memoire.lit('menu');

async function entrer(code) {
  try {
    const r = await fetch('partitions.bin', { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    const paquet = new Uint8Array(await r.arrayBuffer()), garde = memoire.lit('code');
    biblio = await dechiffrer(paquet, code).catch((e) => {
      if (code !== duLien || !garde || garde === code) throw e;
      return dechiffrer(paquet, code = garde);   // ancien lien ou ancienne icône, mais nouveau code déjà saisi sur l'appareil
    });
  } catch (e) {
    montrer('entree');
    if (e.name === 'OperationError') return alerte("Ce code n'est pas le bon. Le code a peut-être changé : recopiez le nouveau.");
    console.error(e);
    return alerte('Les partitions ne se chargent pas. Vérifiez la connexion, puis rechargez la page.');
  }
  memoire.ecrit('code', code);
  alerte('');
  history.replaceState(null, '', adresse());   // le code reste dans l'adresse : favori et écran d'accueil marchent
  montrer('bibliotheque');
  lister();
  attente();
  graveur().catch((e) => console.error(e));
}
$('#entree').onsubmit = (e) => {
  e.preventDefault();
  const cles = clesDe($('#code').value);
  if (cles.jeton) { jeton = cles.jeton; memoire.ecrit('jeton', jeton); }
  entrer(cles.code);
};
const [duLien, cle] = decodeURIComponent(location.hash.slice(1)).split('~');     // #CODE ou #CODE~JETON
if (cle) memoire.ecrit('jeton', cle);
jeton = cle || memoire.lit('jeton');
const code = duLien || memoire.lit('code');
if (code) entrer(code); else montrer('entree');
