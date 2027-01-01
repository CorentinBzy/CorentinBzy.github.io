// Les notes d'une partition ABC, une par une : les repérer, les modifier, appliquer des corrections.
// Partagé avec outil.mjs. Aucune correction ne touche à autre chose qu'au texte d'une note, d'un accord ou d'un silence.
import { decalage, decalerNote, lireArmure } from './musique.js?v=mydm2as6';

const NOTE = "(?:\\^\\^|\\^|__|_|=)?[A-Ga-g][,']{0,4}", DUREE = '\\d{0,2}(?:\\/{1,3}\\d{0,2})?';
const ACCORD = `\\[(?:${NOTE}${DUREE}-?)+\\]`;
const VALIDE = new RegExp(`^(?:${ACCORD}|${NOTE}|[zx])${DUREE}$`);
const LECTURE = new RegExp(`%.*$|"[^"]*"|![^!\\s]*!|\\[([A-Za-z]):([^\\]]*)\\]|(\\{)|(\\})|(\\[?\\|[\\]|:]*|:+\\|?[\\]|:]*)|((?:${ACCORD}|${NOTE}|[zxZ])${DUREE})`, 'g');
const HAUTEUR = /(\^\^|\^|__|_|=)?([A-Ga-g])([,']*)/g;

// Chaque élément : { i, debut, fin, texte, voix, mesure, quintes, petite }. `mesures[voix][n]` : [début, fin, changement d'armure ou de clé en cours].
export function lireNotes(abc) {
  const notes = [], mesures = {}, armures = {}, numero = {}, rappel = {};
  let voix = '', defaut = 0, vu = false, pos = 0, corps = false;
  const nom = (t) => t.trim().split(/\s/)[0];
  for (const ligne of abc.split('\n')) {
    const f = ligne.match(/^([A-Za-z]):(.*)$/);
    if (f?.[1] === 'K') { defaut = lireArmure(f[2]).quintes; vu = corps = true; }
    if (f?.[1] === 'V') voix = nom(f[2]);
    if (corps && !f && !ligne.startsWith('%') && ligne.trim()) {
      let debut = pos, plein = false, petite = false;
      const clore = (fin) => {
        if (plein) { (mesures[voix] ||= [])[numero[voix] = (numero[voix] || 0) + 1] = [debut, fin, rappel[voix] || '']; }
        plein = false; debut = fin;
      };
      for (const m of ligne.matchAll(LECTURE)) {
        const ici = pos + m.index, [tout, champ, valeur, ouvre, ferme, barre, texte] = m;
        if (champ === 'V') voix = nom(valeur);
        else if (champ === 'K') { const q = lireArmure(valeur).quintes; if (voix) armures[voix] = q; else defaut = q; if (!plein) { debut = ici + tout.length; rappel[voix] = tout; } else rappel.suite = [voix, tout]; }
        else if (ouvre) petite = true;
        else if (ferme) petite = false;
        else if (barre) { clore(ici); debut = ici + tout.length; if (rappel.suite) { rappel[rappel.suite[0]] = rappel.suite[1]; delete rappel.suite; } }
        else if (texte) {
          notes.push({ i: notes.length, debut: ici, fin: ici + texte.length, texte, voix, mesure: (numero[voix] || 0) + 1, quintes: armures[voix] ?? defaut, petite });
          if (!petite) plein = true;
        }
      }
      clore(pos + ligne.length);
    }
    pos += ligne.length + 1;
  }
  return { notes, mesures, vu };
}

// Empreinte d'une page : une correction ne vaut que pour le texte sur lequel elle a été faite
export function empreinte(abc) {
  let h = 2166136261;
  for (let i = 0; i < abc.length; i++) h = Math.imul(h ^ abc.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}

// Remplace des éléments ; tout ce qui n'est pas une note bien écrite est ignoré
export function appliquer(abc, changements) {
  let sortie = '', p = 0;
  for (const n of lireNotes(abc).notes) {
    const t = Object.hasOwn(changements || {}, n.i) ? changements[n.i] : null;
    if (typeof t !== 'string' || t.length > 60 || !VALIDE.test(t) || n.texte[0] === 'Z') continue;
    sortie += abc.slice(p, n.debut) + t; p = n.fin;
  }
  return sortie + abc.slice(p);
}

// --- Modifier un élément : `note` vient de lireNotes(original), c est le décalage affiché, k la note visée dans l'accord ---

const finDuree = new RegExp(`${DUREE}$`);
const separer = (texte) => { const d = texte.match(finDuree)[0]; return [d ? texte.slice(0, -d.length) : texte, d]; };
export const hauteurs = (texte) => [...separer(texte)[0].matchAll(HAUTEUR)].map(([, signe = '', lettre, octave]) => ({ signe, lettre, octave }));

function changerHauteur(note, k, c, faire) {
  const d = decalage(note.quintes, c).d;
  let n = -1;
  const [corps, duree] = separer(note.texte);
  return corps.replace(HAUTEUR, (tout, signe, lettre, octave) => {
    if (++n !== k) return tout;
    const vue = decalerNote(signe, lettre, octave, d, c).match(/^([\^_=]*)([A-Ga-g])([,']*)$/);
    const [s, l, o] = faire(vue[1], vue[2], vue[3]);
    return decalerNote(s, l, o, -d, -c);
  }) + duree;
}
export const monter = (note, k, c, pas) => changerHauteur(note, k, c, (s, l, o) => {
  const t = decalerNote('', l, o, pas, 0);
  return [s, t[0], t.slice(1)];
});
export const alterer = (note, k, c, signe) => changerHauteur(note, k, c, (s, l, o) => [signe, l, o]);

export function enlever(note, k) {
  const [corps, duree] = separer(note.texte);
  if (hauteurs(note.texte).length < 2) return 'z' + duree;
  let n = -1;
  return corps.replace(new RegExp(NOTE + DUREE + '-?', 'g'), (t) => (++n === k ? '' : t)) + duree;
}

// Durées, en fraction de ronde
const unite = (abc) => { const m = abc.match(/^L:\s*(\d+)\/(\d+)/m); return m ? m[1] / m[2] : 1 / 8; };
export function duree(note, abc) {
  const m = separer(note.texte)[1].match(/^(\d*)(\/*)(\d*)$/);
  return unite(abc) * (+m[1] || 1) / (m[2] ? (+m[3] || 2 ** m[2].length) : 1);
}
export function changerDuree(note, abc, valeur) {
  let n = valeur / unite(abc), d = 1;
  while (n % 1) { n *= 2; d *= 2; }
  return separer(note.texte)[0] + (n > 1 ? n : '') + (d > 1 ? (n === 1 && d === 2 ? '/' : '/' + d) : '');
}

// « A>B » → « A3/2B/2 », pour que chaque note porte sa propre durée
export function sansRythmePointe(abc) {
  const e = new RegExp(`((?:${ACCORD}|${NOTE}|[zx])${DUREE})(>{1,2}|<{1,2})((?:${ACCORD}|${NOTE}|[zx])${DUREE})`, 'g');
  return abc.split('\n').map((l) => (/^([A-Za-z]:|%)/.test(l) ? l : l.split(/("[^"]*")/).map((x) => (x[0] === '"' ? x : x.replace(e, (_, a, s, b) => {
    const petit = 1 / 2 ** s.length, grand = 2 - petit, [x1, x2] = s[0] === '>' ? [grand, petit] : [petit, grand];
    const fois = (t, k) => changerDuree({ texte: t }, 'L:1/1', duree({ texte: t }, 'L:1/1') * k);
    return fois(a, x1) + fois(b, x2);
  }))).join(''))).join('\n');
}

// Une seule mesure, toutes voix, prête à graver. `suite[j]` : numéro, dans la page, du j-ième élément affiché.
export function extraire(abc, n) {
  const { notes, mesures } = lireNotes(abc);
  const lignes = abc.split('\n'), k = lignes.findIndex((l) => l.startsWith('K:'));
  const tete = lignes.slice(0, k + 1).filter((l) => !/^[TCQwW]:/.test(l));
  for (const l of lignes.slice(k + 1)) { if (!/^(V:.*clef|%%)/.test(l)) break; tete.push(l); }
  const suite = [];
  for (const [voix, m] of Object.entries(mesures)) {
    if (!m[n]) continue;
    const [debut, fin, rappel] = m[n];
    if (voix) tete.push('V:' + voix);
    tete.push(rappel + abc.slice(debut, fin).trim() + ' |');
    suite.push(...notes.filter((x) => x.debut >= debut && x.debut < fin).map((x) => x.i));
  }
  return { abc: tete.join('\n'), suite };
}
export const nombreDeMesures = (abc) => Math.max(...Object.values(lireNotes(abc).mesures).map((m) => m.length - 1));
