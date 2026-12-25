// Onglet Actes : recherche, vignettes, puis visionneuse (image zoomable et explication).
import { $, D, annee, esc, image, ligne, sansAccent, texte, trie } from './commun.js';
import { anime, borne, calme, gestes } from './gestes.js';

const CADRAGE = [0, 0, 0.6]; // sans « cadrage » : le coin haut gauche, sur 60 % de la largeur
const personnesDe = (id) => trie(Object.keys(D.personnes).filter((k) => D.personnes[k].sources.includes(id)));
const vide = (a) => `<span class="vide"><i>${annee(a.date)}</i>Image à ajouter</span>`;
const ouEtQuand = (a) => esc([a.date, a.lieu].join(', '));

export function monterActes() {
  const actes = D.actes.map((a) => ({ ...a, id: a.source })).sort((a, b) => annee(a.date) - annee(b.date));
  $('#actes').innerHTML = `<div id="chercher"><div><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M16.5 16.5 21 21"/></svg>
<input type="search" enterkeyhint="search" autocomplete="off" spellcheck="false" placeholder="Un nom, un lieu, une année…" aria-label="Chercher un acte">
<button aria-label="Effacer la recherche" hidden>×</button></div></div>
<p id="trouves" class="gris" role="status"></p>
<div id="vignettes">${actes
    .map((a) => `<button class="ac" data-acte="${a.id}"><span class="av">${a.image ? '' : vide(a)}</span><b>${esc(a.titre)}</b><small>${ouEtQuand(a)}</small></button>`)
    .join('')}</div>
<div class="carte-texte">${texte(D.aTrouver)}</div>`;
  const cartes = new Map([...document.querySelectorAll('.ac')].map((c) => [c.dataset.acte, c]));

  // vignettes : l'image de l'acte, rognée ; chargée seulement quand elle arrive à l'écran
  const zoneDe = (a, i) => {
    const [x, y, l, h] = a.cadrage || [CADRAGE[0], CADRAGE[1], i.w * CADRAGE[2], i.w * CADRAGE[2] * 0.75];
    return { x, y, l, h };
  };
  const guette = new IntersectionObserver(
    (vus) => {
      for (const v of vus) {
        if (!v.isIntersecting) continue;
        guette.unobserve(v.target);
        const a = actes.find((x) => x.id == v.target.dataset.acte);
        image(a.image).then(
          (i) => {
            const z = zoneDe(a, i);
            const place = `width:${(i.w / z.l) * 100}%;left:${(-z.x / z.l) * 100}%;top:${(-z.y / z.h) * 100}%`;
            $('.av', v.target).innerHTML = `<img src="${i.url}" alt="" style="${place}">`;
          },
          () => ($('.av', v.target).innerHTML = '<span class="vide">Image non chargée</span>'),
        );
      }
    },
    { rootMargin: '300px' },
  );
  actes.forEach((a) => a.image && guette.observe(cartes.get(a.id)));

  // recherche : tous les mots doivent se trouver dans l'acte, ses personnes, sa date, son lieu ou son explication
  const index = new Map(
    actes.map((a) => [
      a.id,
      sansAccent(
        [a.titre, a.texte, a.date, a.lieu, D.sources[a.id].titre, ...personnesDe(a.id).map((k) => D.personnes[k].nom + ' ' + D.personnes[k].court)].join(' '),
      ),
    ]),
  );
  const champ = $('#chercher input');
  const efface = $('#chercher button');
  let visibles = actes;
  function cherche() {
    const mots = sansAccent(champ.value).split(/\s+/).filter(Boolean);
    visibles = actes.filter((a) => mots.every((m) => index.get(a.id).includes(m)));
    for (const a of actes) cartes.get(a.id).hidden = !visibles.includes(a);
    efface.hidden = !champ.value;
    const n = visibles.length;
    const s = n > 1 ? 's' : '';
    $('#trouves').textContent = !mots.length
      ? `${n} actes lus, du plus ancien au plus récent`
      : n
        ? `${n} acte${s} trouvé${s}`
        : 'Aucun acte trouvé. Essayez un nom de famille, une commune ou une année.';
  }
  champ.oninput = cherche;
  champ.onkeydown = (e) => {
    if (e.key == 'Enter') champ.blur();
  };
  efface.onclick = () => {
    champ.value = '';
    cherche();
    champ.focus();
  };
  cherche();

  // visionneuse
  const vue = $('#visionneuse');
  const cadre = $('#acte-cadre');
  const photo = $('#acte-image');
  let courant;
  let img; // image affichée : { url, w, h }
  let v = { k: 1, x: 0, y: 0 };
  let k0 = 1; // zoom qui montre l'acte entier
  let arret = () => {};
  function place() {
    if (!img) return;
    const [W, H] = [cadre.clientWidth, cadre.clientHeight];
    v.k = borne(v.k, k0, k0 * 8);
    const [w, h] = [img.w * v.k, img.h * v.k];
    v.x = w <= W ? (W - w) / 2 : borne(v.x, W - w, 0);
    v.y = h <= H ? (H - h) / 2 : borne(v.y, H - h, 0);
    photo.style.transform = `translate(${v.x}px,${v.y}px) scale(${v.k})`;
    cadre.classList.toggle('zoome', v.k > k0 * 1.01);
  }
  function entier() {
    if (!img) return;
    k0 = Math.min(cadre.clientWidth / img.w, cadre.clientHeight / img.h);
    v = { k: k0, x: 0, y: 0 };
    place();
  }
  function zoome(z, x, y) {
    const k = borne(v.k * z, k0, k0 * 8);
    v = { k, x: x - ((x - v.x) * k) / v.k, y: y - ((y - v.y) * k) / v.k };
    place();
  }
  async function montre(a) {
    arret();
    courant = a;
    img = null;
    photo.hidden = true;
    const s = D.sources[a.id];
    $('#acte-vide').innerHTML = a.image ? '<span class="vide">Chargement…</span>' : vide(a);
    $('#acte-texte').innerHTML = `<h2 id="acte-titre">${esc(a.titre)}</h2><p class="gris">${ouEtQuand(a)}</p>${a.image ? '<button class="btn" id="acte-telecharge" disabled>Télécharger l’acte</button>' : ''}<p>${esc(a.texte)}</p>
<h3>Dans cet acte</h3>${personnesDe(a.id).map((k) => ligne(k)).join('')}
<h3>Source</h3><p>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.titre)}</a>` : esc(s.titre)}</p>`;
    $('#acte-texte').scrollTop = 0;
    const n = visibles.indexOf(a);
    $('#acte-avant').hidden = n < 1;
    $('#acte-apres').hidden = n < 0 || n > visibles.length - 2;
    if (!a.image) return;
    try {
      const i = await image(a.image);
      if (courant != a) return;
      img = i;
      photo.src = i.url;
      photo.alt = a.titre;
      photo.style.width = i.w + 'px';
      photo.hidden = false;
      $('#acte-vide').innerHTML = '';
      $('#acte-telecharge').disabled = false;
      entier();
      const suivant = visibles[n + 1];
      if (n >= 0 && suivant?.image) image(suivant.image).catch(() => {});
    } catch {
      if (courant == a) $('#acte-vide').innerHTML = '<span class="vide">L’image n’a pas pu se charger. Vérifiez la connexion, puis rouvrez l’acte.</span>';
    }
  }
  // l'image affichée, en JPEG et sous un nom parlant ; sur iPhone et iPad, le menu de partage l'enregistre dans Photos
  async function telecharge() {
    const an = String(annee(courant.date));
    const nom = courant.titre.replace(/[\\/:*?"<>|]/g, ' ') + (courant.titre.includes(an) ? '' : `, ${an}`) + '.jpg';
    const toile = Object.assign(document.createElement('canvas'), { width: img.w, height: img.h });
    toile.getContext('2d').drawImage(photo, 0, 0);
    // toBlob ne répond pas toujours sous Chrome : toDataURL, lui, répond tout de suite
    const jpeg = await (await fetch(toile.toDataURL('image/jpeg', 0.92))).blob();
    const envoi = { files: [new File([jpeg], nom, { type: 'image/jpeg' })] };
    if (/iPhone|iPad|Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && navigator.canShare?.(envoi))
      return navigator.share(envoi).catch(() => {});
    const url = URL.createObjectURL(jpeg);
    Object.assign(document.createElement('a'), { href: url, download: nom }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // l'image part de sa vignette et y retourne
  function trajet(aller) {
    const vignette = $('.av', cartes.get(courant.id));
    const r = vignette.getBoundingClientRect();
    if (!img || calme() || !r.width || r.bottom < 0 || r.top > innerHeight) return Promise.resolve();
    const z = zoneDe(courant, img);
    const k = r.width / z.l;
    const b = cadre.getBoundingClientRect();
    const petit = {
      transform: `translate(${r.left - b.left - z.x * k}px,${r.top - b.top - z.y * k}px) scale(${k})`,
      clipPath: `inset(${z.y}px ${Math.max(0, img.w - z.x - z.l)}px ${Math.max(0, img.h - z.y - z.h)}px ${z.x}px round ${10 / k}px)`,
    };
    const grand = { transform: photo.style.transform, clipPath: 'inset(0 0 0 0 round 0)' };
    vue.classList.add('vol');
    return photo
      .animate(aller ? [petit, grand] : [grand, petit], { duration: aller ? 380 : 300, easing: 'cubic-bezier(.2,.75,.2,1)' })
      .finished.catch(() => {})
      .then(() => vue.classList.remove('vol'));
  }
  async function ouvre(id) {
    const a = actes.find((x) => x.id == id);
    $('#fiche').close();
    if (vue.open) return montre(a);
    vue.showModal();
    document.documentElement.style.overflow = 'hidden';
    await montre(a);
    if (vue.open && courant == a) trajet(true);
  }
  let ferme = false;
  async function quitte() {
    if (ferme) return;
    ferme = true;
    arret();
    vue.classList.add('part');
    await trajet(false);
    vue.classList.remove('part');
    vue.close();
    ferme = false;
  }
  function saute(d) {
    const a = visibles[visibles.indexOf(courant) + d];
    if (!a || ferme) return;
    montre(a);
    cartes.get(a.id).scrollIntoView({ block: 'nearest' });
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acte]');
    if (b) ouvre(b.dataset.acte);
  });
  vue.addEventListener('close', () => {
    document.documentElement.style.overflow = '';
    cartes.get(courant.id).focus({ preventScroll: true });
  });
  vue.addEventListener('cancel', (e) => {
    e.preventDefault();
    quitte();
  });
  vue.addEventListener('click', (e) => e.target == vue && quitte());
  vue.addEventListener('keydown', (e) => {
    if (e.key == 'ArrowLeft') saute(-1);
    if (e.key == 'ArrowRight') saute(1);
  });
  $('#acte-fermer').onclick = quitte;
  $('#acte-texte').onclick = (e) => e.target.id == 'acte-telecharge' && telecharge();
  $('#acte-avant').onclick = () => saute(-1);
  $('#acte-apres').onclick = () => saute(1);
  new ResizeObserver(() => vue.open && !ferme && entier()).observe(cadre);
  gestes(cadre, {
    ignorer: 'button',
    debut: () => arret(),
    glisser: (dx, dy) => {
      v.x += dx;
      v.y += dy;
      place();
    },
    zoomer: zoome,
    // acte entier à l'écran : un glissement de côté passe au voisin
    fin: (dx) => {
      if (v.k <= k0 * 1.01 && Math.abs(dx) > 60) saute(dx < 0 ? 1 : -1);
    },
  });
  // un toucher zoome sur l'endroit touché, un second revient à l'acte entier
  cadre.addEventListener('click', (e) => {
    if (!img || e.target.closest('button')) return;
    const r = cadre.getBoundingClientRect();
    const [x, y] = [e.clientX - r.left, e.clientY - r.top];
    const a = { ...v };
    const but = v.k > k0 * 1.01 ? k0 : k0 * 3;
    arret = anime(260, (u) => {
      const k = a.k * (but / a.k) ** u;
      v = { k, x: x - ((x - a.x) * k) / a.k, y: y - ((y - a.y) * k) / a.k };
      place();
    });
  });
}
