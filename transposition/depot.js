// « Je dépose ma partition » : les photos vont dans un dépôt GitHub privé, que Claude lit ensuite.
// Le jeton ne donne accès qu'à ce dépôt. Il voyage dans le lien partagé (après le code), jamais dans ce dépôt public.
const API = 'https://api.github.com/repos/CorentinBzy/partitions-a-lire/contents/';
const COTE = 3200;      // plus grand côté d'une photo envoyée

const erreur = (message, raison) => Object.assign(new Error(message), { raison });

async function appel(jeton, chemin, options = {}) {
  let r;
  try {
    r = await fetch(API + chemin.split('/').map(encodeURIComponent).join('/'), {
      cache: 'no-store', ...options,
      headers: { Authorization: 'Bearer ' + jeton, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    });
  } catch { throw erreur("L'envoi a été coupé. Vérifiez la connexion, puis touchez encore « Envoyer ».", 'reseau'); }
  if (r.status === 404 && !options.method) return [];        // rien en attente, ou dépôt encore vide
  if ([401, 403, 404].includes(r.status)) throw erreur("Le dépôt de partitions ne marche plus. Prévenez la personne qui vous a donné le lien.", 'jeton');
  if (r.status === 422 && options.method === 'PUT') return {};   // déjà arrivé lors d'un envoi coupé
  if (!r.ok) throw erreur("L'envoi n'a pas marché. Réessayez dans quelques minutes.", 'panne');
  return r.json();
}

const enBase64 = (blob) => new Promise((ok, non) => {
  const f = new FileReader();
  f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1));
  f.onerror = () => non(erreur('Ce fichier ne peut pas être ouvert.'));
  f.readAsDataURL(blob);
});

async function ecrire(jeton, chemin, blob) {
  const content = await enBase64(blob);
  return appel(jeton, chemin, { method: 'PUT', body: JSON.stringify({ message: 'Partition déposée', content }) });
}

// Une photo choisie → JPEG redressé, de taille raisonnable. Un PDF reste tel quel.
export async function preparer(fichier, rotation = 0) {
  if (fichier.type === 'application/pdf' || /\.pdf$/i.test(fichier.name || '')) {
    if (fichier.size > 20e6) throw erreur(`« ${fichier.name} » est trop lourd.`);
    return { blob: fichier, ext: 'pdf', nom: fichier.name };
  }
  const img = new Image(), url = URL.createObjectURL(fichier);
  img.src = url;
  try { await img.decode(); } catch { URL.revokeObjectURL(url); throw erreur(`« ${fichier.name || 'Cette photo'} » ne peut pas être ouvert. Essayez une photo ou un PDF.`); }
  const l = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, COTE / Math.max(l, h));
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = Math.round((rotation ? h : l) * k); c.height = Math.round((rotation ? l : h) * k);
  x.translate(c.width / 2, c.height / 2); x.rotate(rotation * Math.PI / 180);
  x.drawImage(img, -l * k / 2, -h * k / 2, l * k, h * k);
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
  c.width = 0; URL.revokeObjectURL(url);
  return { blob, ext: 'jpg' };
}

const propre = (t) => t.replace(/[\\/:*?"<>|#%\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

// Nom du dossier de dépôt : « 2027-01-01 221530 Titre »
export function nouveauDossier(titre) {
  const d = new Date(), n = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())} ${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())} ${propre(titre) || 'Sans titre'}`;
}

// `faites` : pages déjà arrivées, pour reprendre un envoi coupé sans tout renvoyer.
// fiche.json part en dernier : un dossier sans fiche est un envoi inachevé.
export async function envoyer(jeton, dossier, fiche, pages, faites, avance) {
  for (const [i, p] of pages.entries()) {
    avance(i);
    if (faites.has(p)) continue;
    await ecrire(jeton, `a-lire/${dossier}/page-${String(i + 1).padStart(2, '0')}.${p.ext}`, p.blob);
    faites.add(p);
  }
  await ecrire(jeton, `a-lire/${dossier}/fiche.json`, new Blob([JSON.stringify({ ...fiche, pages: pages.length }, null, 2)]));
}

export async function enAttente(jeton) {
  const d = await appel(jeton, 'a-lire');
  return d.filter((x) => x.type === 'dir').map((x) => ({ date: x.name.slice(0, 10), titre: x.name.slice(18) })).reverse();
}

// Limite par jour, tous utilisateurs confondus : compte les dossiers du jour, lus ou non.
// Nombre, message et téléphone sont dans `reglages.json` du dépôt privé (rien de personnel ici, qui est public).
// Rend null s'il reste de la place, sinon les réglages à afficher.
export async function complet(jeton) {
  const [attente, lues, r] = await Promise.all(['a-lire', 'lues', 'reglages.json'].map((x) => appel(jeton, x)));
  const reglages = { parJour: 20, message: 'Les partitions du jour ont déjà été déposées. Revenez demain !' };
  try { if (r.content) Object.assign(reglages, JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(r.content.replace(/\s/g, '')), (x) => x.charCodeAt(0))))); } catch (e) { console.error(e); }
  const jour = nouveauDossier('').slice(0, 10);
  return [...attente, ...lues].filter((x) => x.type === 'dir' && x.name.startsWith(jour)).length < reglages.parJour ? null : reglages;
}

// Réglage : vérifie que le jeton peut vraiment écrire, puis efface l'essai
export async function essayer(jeton) {
  const chemin = `essai-${Date.now()}.txt`;
  const r = await ecrire(jeton, chemin, new Blob(['essai']));
  await appel(jeton, chemin, { method: 'DELETE', body: JSON.stringify({ message: 'Essai terminé', sha: r.content.sha }) });
}
