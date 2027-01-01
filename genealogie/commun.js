// Ce que tous les onglets partagent : les données, et tout ce qui s'en déduit.
export const $ = (s, dans = document) => dans.querySelector(s);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const sansAccent = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, ' ')
    .toLowerCase();
export const annee = (s = '') => (s.match(/\d{4}/) || [''])[0];
export const commune = (lieu) => lieu.replace(/ \(.*\)$/, '').replace(/ \d+e$/, '');
export const nbPersonnes = (n) => `${n} personne${n > 1 ? 's' : ''}`;

export const PREUVES = {
  acte: 'Prouvé par un acte lu en ligne',
  famille: 'Confirmé par la famille ou des registres publics',
  releve: 'Relevé en ligne, acte non relu',
  hypothese: 'À confirmer',
};
export const ETIQUETTES = {
  acte: 'acte lu',
  document: 'document',
  releve: 'relevé en ligne',
  famille: 'témoignage familial',
  hypothese: 'à confirmer',
};

// Contenu de donnees.bin : personnes, couples, sources, actes, lieux, metiers, reglages, recit, aTrouver
export let D;
export const generation = {}; // 1 pour la personne de départ, 2 pour ses parents…
export const ancetres = new Set();
export const femmes = new Set();
const cote = {};

export function preparer(contenu) {
  D = Object.fromEntries(['personnes', 'couples', 'sources', 'actes', 'lieux', 'metiers', 'reglages'].map((n) => [n, JSON.parse(contenu[n + '.json'])]));
  D.recit = contenu['recit.md'];
  D.aTrouver = contenu['a-trouver.md'];
  const P = D.personnes;
  const { racine, cotes } = D.reglages;
  for (const k in P) {
    if (P[k].mere) femmes.add(P[k].mere);
    if (P[k].sexe == 'F') femmes.add(k);
  }

  // générations : les parents au-dessus, les enfants en dessous, le conjoint au même étage
  (function monte(k, g) {
    if (!k) return;
    generation[k] = g;
    ancetres.add(k);
    monte(P[k].pere, g + 1);
    monte(P[k].mere, g + 1);
  })(racine, 1);
  for (let reste = true; reste; ) {
    reste = false;
    const pose = (k, g) => {
      if (k && P[k] && generation[k] === undefined) {
        generation[k] = g;
        reste = true;
      }
    };
    for (const c of D.couples) {
      const parent = [c.pere, c.mere].find((k) => k in generation);
      const enfant = c.enfants.find((k) => k in generation);
      const g = parent ? generation[parent] : enfant ? generation[enfant] + 1 : undefined;
      if (g === undefined) continue;
      [c.pere, c.mere].forEach((k) => pose(k, g));
      c.enfants.forEach((k) => pose(k, g - 1));
    }
  }

  // côté de la famille : celui des ancêtres de chaque parent ; les autres descendants le suivent, sauf ceux des deux côtés
  for (const c in cotes)
    (function monte(k) {
      if (!k) return;
      cote[k] = c;
      monte(P[k].pere);
      monte(P[k].mere);
    })(cotes[c].depart);
  const herite = (k) => {
    if (!k || cote[k]) return cote[k];
    const c = new Set([herite(P[k].pere), herite(P[k].mere)].filter(Boolean));
    return c.size == 1 ? [...c][0] : undefined;
  };
  for (const k in P) if ((cote[k] = herite(k)) === undefined) delete cote[k];
}

export const coteDe = (k) => cote[k];
export const famille = (k) => D.personnes[k].teinte || D.personnes[k].court.split('|')[1] || D.personnes[k].nom;
export const nomCourt = (k) => D.personnes[k].court.replace('|', ' ');
export const trie = (cles) => cles.sort((a, b) => (generation[a] ?? 99) - (generation[b] ?? 99));

// Une nuance par nom de famille, choisie dans reglages.json ; un nom nouveau en reçoit une du même côté
export function nuance(nom, c) {
  let t = D.reglages.couleurs[nom];
  // deux familles sans lien peuvent porter le même nom : la teinte réglée ne vaut que de son côté (bleus au-delà de 180)
  if (!t || t[2] > 180 != (c == 'B')) {
    const h = [...nom].reduce((s, x) => (s * 31 + x.charCodeAt(0)) % 997, 7);
    t = [0.82, 0.08, c == 'B' ? 190 + (h % 95) : 15 + (h % 85)];
  }
  const [l, s, h] = t;
  return `light-dark(oklch(${l} ${(s * 0.84).toFixed(3)} ${h}),oklch(${(l * 0.62).toFixed(3)} ${(s * 0.85).toFixed(3)} ${h}))`;
}
export const couleur = (k) => {
  if (cote[k]) return nuance(famille(k), cote[k]);
  return D.personnes[k].pere ? 'linear-gradient(var(--B) 50%,var(--H) 50%)' : 'var(--line)';
};

// « 1871 – 1960 », « née vers 1844 »…
export function vie(k) {
  const { naissance = {}, deces = {} } = D.personnes[k];
  const e = femmes.has(k) ? 'e' : '';
  const vague = /^(vers|un) /.test(naissance.date || '');
  const n = annee(naissance.date);
  const m = /^(avant|après)/.test(deces.date || '') ? '' : annee(deces.date);
  if (n && m) return `${vague ? 'v. ' : ''}${n} – ${m}`;
  if (n) return `né${e} ${vague ? 'vers' : 'en'} ${n}`;
  return m ? `mort${e} en ${m}` : '';
}

// Ligne cliquable d'une personne, partout la même
export function ligne(k, detail) {
  const p = D.personnes[k];
  const doute = ['releve', 'hypothese'].includes(p.niveau) ? PREUVES[p.niveau].toLowerCase() : '';
  const texte = detail ?? [vie(k), doute].filter(Boolean).join(', ');
  return `<button class="p" data-k="${k}"><i style="background:${couleur(k)}"></i><span><strong>${esc(p.nom)}</strong><span>${esc(texte)}</span></span></button>`;
}

// Tous les événements, tirés des fiches et des couples : rien n'est recopié ailleurs
export function evenements() {
  const liste = [];
  const pire = (cles) => ['hypothese', 'releve', 'famille'].find((n) => cles.some((k) => D.personnes[k].niveau == n));
  const ajoute = (genre, qui, e) => {
    if (!e) return;
    // sans source propre, on ne dit jamais « acte lu » : seul le doute de la fiche est repris
    const preuve = e.source ? D.sources[e.source].type : e.niveau || pire(qui);
    liste.push({ ...e, genre, qui, preuve });
  };
  for (const [k, p] of Object.entries(D.personnes)) {
    ajoute('naissance', [k], p.naissance);
    ajoute('deces', [k], p.deces);
    p.faits?.forEach((f) => ajoute('fait', [k], f));
  }
  for (const c of D.couples) ajoute('mariage', [c.pere, c.mere].filter(Boolean), c.mariage);
  return liste;
}

// Source : le lien, et l'acte lui-même quand son image ou son texte est dans l'onglet Actes
export function source(id) {
  const s = D.sources[id];
  const titre = s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titre)}</a>` : esc(s.titre);
  return titre + (D.actes.some((a) => a.source == id) ? ` <button class="lien" data-acte="${id}">Voir l’acte</button>` : '');
}

// Format de texte de recit.md et a-trouver.md : ## titre, - liste, **gras**, [nom](personne), > source
export function texte(md) {
  const enLigne = (s) =>
    esc(s)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\[(.+?)\]\((\w+)\)/g, '<button class="lien" data-k="$2">$1</button>');
  return md
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean)
    .map((bloc) => {
      if (bloc.startsWith('## ')) return `<h2>${enLigne(bloc.slice(3))}</h2>`;
      const lignes = bloc.split('\n');
      if (bloc.startsWith('- ')) return `<ul>${lignes.map((l) => `<li>${enLigne(l.slice(2))}</li>`).join('')}</ul>`;
      const notes = lignes.filter((l) => l.startsWith('> ')).map((l) => l.slice(2));
      const corps = `<p>${enLigne(lignes.filter((l) => !l.startsWith('> ')).join(' '))}</p>`;
      if (!notes.length) return corps;
      const deductions = notes.filter((n) => n.startsWith('déduction'));
      const ids = notes.filter((n) => !n.startsWith('déduction')).flatMap((n) => n.split(/,\s*/));
      const types = Object.keys(ETIQUETTES).filter((t) => ids.some((s) => D.sources[s].type == t));
      return `<div class="passage">${corps}${deductions.map((n) => `<p class="deduction"><b>Déduction</b> ${enLigne(n.replace(/^déduction\s*:\s*/, ''))}</p>`).join('')}
<details><summary>D’après : ${types.map((t) => ETIQUETTES[t]).join(', ')}</summary><ul>${ids.map((s) => `<li>${source(s)}</li>`).join('')}</ul></details></div>`;
    })
    .join('');
}

// Fichiers chiffrés (images, carte), gardés en mémoire une fois ouverts
const cache = new Map();
const octets = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function dechiffre(nom) {
  const reponse = await fetch('fichiers/' + nom);
  if (!reponse.ok) throw Error(nom);
  const paquet = new Uint8Array(await reponse.arrayBuffer());
  const cle = await crypto.subtle.importKey('raw', octets(D.reglages.cle), 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: paquet.slice(0, 12) }, cle, paquet.slice(12));
}
const garde = (nom, faire) => {
  if (!cache.has(nom)) {
    const promesse = faire();
    cache.set(nom, promesse);
    promesse.catch(() => cache.delete(nom));
  }
  return cache.get(nom);
};
export const image = (nom) =>
  garde(nom, async () => {
    const img = new Image();
    img.src = URL.createObjectURL(new Blob([await dechiffre(nom)]));
    await img.decode();
    return { url: img.src, w: img.naturalWidth, h: img.naturalHeight };
  });
export const decompresse = async (donnees) =>
  JSON.parse(await new Response(new Blob([donnees]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
export const fichierJson = (nom) => garde(nom, async () => decompresse(await dechiffre(nom)));
