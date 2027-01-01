// Transposition exacte d'une partition écrite en notation ABC, et contrôle des mesures.
// Aucune IA ici : c'est du calcul.
//
// Principe : on décale les notes d'un même intervalle (d lettres, c demi-tons) et l'armure avec.
// Une note sans altération écrite reste donc sans altération ; seules les altérations écrites sont recalculées.

const LETTRES = 'CDEFGAB';
const DEMI = [0, 2, 4, 5, 7, 9, 11];
const SIGNES = { '-2': '__', '-1': '_', 0: '=', 1: '^', 2: '^^' };
const QUINTES = { F: -1, C: 0, G: 1, D: 2, A: 3, E: 4, B: 5 };
const MODES = { maj: 0, ion: 0, m: -3, min: -3, aeo: -3, dor: -2, phr: -4, lyd: 1, mix: -1, loc: -5 };
const MAJEURS = ['Cb', 'Gb', 'Db', 'Ab', 'Eb', 'Bb', 'F', 'C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#'];
const mod = (a, b) => ((a % b) + b) % b;

// Position d'une note sans altération : lettres et demi-tons depuis do central
const demis = (i) => DEMI[mod(i, 7)] + 12 * Math.floor(i / 7);

// « Cm clef=bass » → { quintes: -3, reste: ' clef=bass' }
export function lireArmure(texte) {
  const t = texte.trim();
  const m = t.match(/^([A-G])([#b]?)\s*(maj|min|m|ion|aeo|dor|phr|lyd|mix|loc)?[a-z]*(?=\s|$|%)/i);
  if (!m || !/[A-G]/.test(m[1])) return { quintes: 0, reste: /^none/i.test(t) ? t.slice(4) : ' ' + t };
  const mode = m[3] === 'M' ? 'maj' : (m[3] || 'maj').toLowerCase();
  const alt = m[2] === '#' ? 7 : m[2] === 'b' ? -7 : 0;
  return { quintes: QUINTES[m[1]] + alt + MODES[mode], reste: t.slice(m[0].length) };
}

// Pour une armure et un décalage en demi-tons : la nouvelle armure la plus simple et le nombre de lettres
export function decalage(quintes, c) {
  const q = mod(quintes + 7 * c, 12);
  // de 5 bémols à 6 dièses ; à égalité (6), garder les bémols si l'original en a
  const n = q > 6 || (q === 6 && quintes < 0) ? q - 12 : q;
  return { quintes: n, d: (7 * c - (n - quintes)) / 12 };
}

export function decalerNote(alter, lettre, octave, d, c) {
  let i = LETTRES.indexOf(lettre.toUpperCase()) + (lettre >= 'a' ? 7 : 0);
  for (const o of octave) i += o === "'" ? 7 : -7;
  let j = i + d;
  let signe = '';
  if (alter) {
    const a = { '^': 1, '_': -1, '=': 0 }[alter[0]] * alter.length;
    let b = demis(i) + a + c - demis(j);
    // triple altération : on passe à la lettre voisine (même son)
    while (b > 2) { j++; b = demis(i) + a + c - demis(j); }
    while (b < -2) { j--; b = demis(i) + a + c - demis(j); }
    signe = SIGNES[b];
  }
  const l = LETTRES[mod(j, 7)], o = Math.floor(j / 7);
  return signe + (o > 0 ? l.toLowerCase() + "'".repeat(o - 1) : l + ','.repeat(-o));
}

// Nom de note (F#, Bb…) décalé du même intervalle
export function decalerNom(nom, d, c) {
  const i = LETTRES.indexOf(nom[0]);
  const a = nom[1] === '#' ? 1 : nom[1] === 'b' ? -1 : 0;
  let j = i + d, b = demis(i) + a + c - demis(j);
  if (b > 1) { j++; b = demis(i) + a + c - demis(j); }
  if (b < -1) { j--; b = demis(i) + a + c - demis(j); }
  return LETTRES[mod(j, 7)] + (b > 0 ? '#' : b < 0 ? 'b' : '');
}

const ACCORD = /^([A-G][#b]?)((?:m|maj|min|dim|aug|sus|add|M|o|ø|\+|-|[#b]?\d|\(|\))*)(\/([A-G][#b]?))?$/;

export function transposer(abc, c) {
  if (!c) return abc;
  const cles = {};           // armure en cours, par voix
  let defaut = null, voix = '';
  const etat = () => cles[voix] || defaut || { d: decalage(0, c).d };
  const armure = (texte) => {
    const a = lireArmure(texte), n = decalage(a.quintes, c);
    if (!defaut) defaut = n; else if (voix) cles[voix] = n; else defaut = n;
    return MAJEURS[n.quintes + 7] + a.reste;
  };
  const nomVoix = (t) => t.trim().split(/\s/)[0];

  const musique = (ligne) => ligne.replace(
    /%.*$|"[^"]*"|![^!\s]*!|\[([A-Za-z]):([^\]]*)\]|(\^\^|\^|__|_|=)?([A-Ga-g])([,']*)/g,
    (tout, champ, valeur, alter, lettre, octave) => {
      if (lettre) return decalerNote(alter, lettre, octave, etat().d, c);
      if (champ === 'K') return `[K:${armure(valeur)}]`;
      if (champ === 'V') { voix = nomVoix(valeur); return tout; }
      const ac = tout[0] === '"' && tout.slice(1, -1).match(ACCORD);
      if (ac) return `"${decalerNom(ac[1], etat().d, c)}${ac[2]}${ac[4] ? '/' + decalerNom(ac[4], etat().d, c) : ''}"`;
      return tout;
    });

  return abc.split('\n').map((ligne) => {
    const f = ligne.match(/^([A-Za-z]):(.*)$/);
    if (ligne.startsWith('%')) return ligne;
    if (!f) return musique(ligne);
    if (f[1] === 'K') return 'K:' + armure(f[2]);
    if (f[1] === 'V') voix = nomVoix(f[2]);
    return ligne;
  }).join('\n');
}

export const armureDe = (abc) => lireArmure((abc.match(/^K:(.*)$/m) || [, 'C'])[1]).quintes;

// --- Noms français ---

const NOMS = { C: 'do', D: 'ré', E: 'mi', F: 'fa', G: 'sol', A: 'la', B: 'si' };
export const nomFrancais = (n) => NOMS[n[0]] + (n[1] === '#' ? ' dièse' : n[1] === 'b' ? ' bémol' : '');

// « F minor » → { tonique: 'F', mode: 'mineur' } ; à défaut, d'après l'armure
export function lireTonalite(texte, abc) {
  const m = (texte || '').match(/([A-G][#b]?)\s*(min|maj)/);
  if (m) return { tonique: m[1], mode: m[2] === 'min' ? 'mineur' : 'majeur' };
  return { tonique: MAJEURS[armureDe(abc) + 7], mode: 'majeur' };
}
export function nomTonalite(ton, quintes, c) {
  const n = c ? decalerNom(ton.tonique, decalage(quintes, c).d, c) : ton.tonique;
  return `${nomFrancais(n)} ${ton.mode}`;
}
export function nomArmure(q) {
  return q ? `${Math.abs(q)} ${q > 0 ? 'dièse' : 'bémol'}${Math.abs(q) > 1 ? 's' : ''}` : 'sans dièse ni bémol';
}

// --- Contrôle : chaque mesure a-t-elle la bonne durée ? ---
// `tune` : résultat de ABCJS. Renvoie les numéros de mesures (depuis 1) dont le compte est faux.

export function mesuresFausses(tune, strict) {
  const f = tune.getMeterFraction();
  const attendu = f && f.den ? f.num / f.den : 0;
  const mesures = [];       // mesures[n] = [durées par voix], en continu sur la page
  let base = 0;
  const reprise = new Set();
  for (const ligne of tune.lines) {
    if (!ligne.staff) continue;
    let max = 0;
    for (const portee of ligne.staff) for (const v of portee.voices) {
      let n = 0, somme = 0, mult = 1, notes = false, visible = false;
      const clore = () => {
        // une mesure sans rien de visible (voix superposée absente) avance sans être comptée
        if (notes) { const m = (mesures[base + n] ||= []); if (visible) m.push(somme); n++; }
        somme = 0; notes = visible = false;
      };
      for (const e of v) {
        if (e.el_type === 'bar') {
          if (/repeat|thin_thick|thick_thin|thin_thin/.test(e.type)) { reprise.add(base + n); reprise.add(base + n + (notes ? 1 : -1)); }
          clore();
        } else if (e.el_type === 'note' && e.duration) {
          if (e.startTriplet) mult = e.tripletMultiplier || 1;
          somme += e.duration * mult; notes = true;
          if (e.rest?.type !== 'invisible') visible = true;
          if (e.endTriplet) mult = 1;
        }
      }
      clore();
      max = Math.max(max, n);
    }
    base += max;
  }
  const faux = [];
  mesures.forEach((d, n) => {
    if (!d.length) return;
    const egal = (a, b) => Math.abs(a - b) < 0.002;
    const accord = d.every((x) => egal(x, d[0]));
    const bord = !strict && (n === 0 || n === mesures.length - 1 || reprise.has(n));
    if (!accord || (attendu && !egal(d[0], attendu) && !bord)) faux.push(n + 1);
  });
  return faux;
}
