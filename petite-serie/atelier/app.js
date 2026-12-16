'use strict';
const VUE = document.getElementById('vue'), CLE = 'petite-serie.v1';
const ETAPES = ['Votre atelier', 'La création', 'Les règles', 'Les risques', 'Les documents'];
const LIMITE = 1;
let S = { atelier: {}, dossiers: [], cle: '' }, pro = null, d = null, etape = 0, onglet = 'dossier', memoire = true, confirme = false;

const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lignes = s => h(s).replace(/\n/g, '<br>');
const dateFr = s => s ? new Date(s + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
const jour = x => { const t = x ? new Date(x) : new Date(); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
const el = s => VUE.querySelector(s);
const aRisque = (o, k) => o.risques[k] || (o.risques[k] = { s: '', m: [], n: '' });

try { const b = localStorage.getItem(CLE); if (b) S = { ...S, ...JSON.parse(b) }; } catch { memoire = false; }
function garde() {
  if (d && d.exemple) return;
  if (d) d.maj = new Date().toISOString();
  try { localStorage.setItem(CLE, JSON.stringify(S)); memoire = true; } catch { if (memoire) toast('Enregistrement impossible sur cet appareil. Exportez une sauvegarde.'); memoire = false; }
}
let tt; function toast(t) { const e = document.getElementById('toast'); e.textContent = t; e.classList.add('vu'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('vu'), 3200); }

// Clés d'accès : « données.signature », vérifiées sur l'appareil, sans serveur.
const octets = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function verifie(cle) {
  try {
    const [a, b] = cle.replace(/\s+/g, '').split('.');
    const k = await crypto.subtle.importKey('jwk', CLE_PUBLIQUE, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, octets(b), new TextEncoder().encode(a))) return null;
    return JSON.parse(new TextDecoder().decode(octets(a)));
  } catch { return null; }
}

// Une mesure « Avertissement … » cochée doit se retrouver dans les avertissements remis à l'acheteur.
const cite = t => /^(?:Avertissement|Pièce décorative).*« (.+) »/.exec(t)?.[1];
const promis = o => risquesDe(o).flatMap(k => o.risques[k]?.s !== 'na' ? (o.risques[k]?.m || []).map(i => cite(R[k].m[i])).filter(Boolean) : []);
const absents = o => promis(o).filter(t => !o.avert.some(a => a.includes(t)));
const risquesDe = o => METIERS[o.metier]?.r || [];
const bloque = o => CHAMP.filter(c => c.stop && o.champ[c.id] === 'oui');
const atelierDe = o => o.exemple ? o.atelier : S.atelier;
function manques(o) {
  const a = atelierDe(o), r = [];
  if (!a.nom || !a.adresse || !a.email) r.push(['Coordonnées de l’atelier à compléter', 0]);
  if (!o.metier || !o.nom || !o.ref || !o.lot || !o.date || !o.desc || !o.mat || !o.usage) r.push(['Description de la création à compléter', 1]);
  const c = CHAMP.filter(x => !o.champ[x.id]).length;
  if (c) r.push([c > 1 ? c + ' questions sur les règles sans réponse' : '1 question sur les règles sans réponse', 2]);
  const x = risquesDe(o).filter(k => !o.risques[k]?.s).length, y = risquesDe(o).filter(k => o.risques[k]?.s === 'non').length;
  if (x) r.push([x > 1 ? x + ' risques à examiner' : '1 risque à examiner', 3]);
  if (y) r.push([y > 1 ? y + ' risques à traiter avant la vente' : '1 risque à traiter avant la vente', 3]);
  const z = risquesDe(o).filter(k => { const q = o.risques[k]; return q?.s === 'ok' && !q.m.length && !q.n.trim(); }).length;
  if (z) r.push([z > 1 ? z + ' risques maîtrisés sans mesure indiquée' : '1 risque maîtrisé sans mesure indiquée', 3]);
  if (absents(o).length) r.push(['Avertissement coché mais absent de la liste pour l’acheteur', 3]);
  return r;
}

/* Liste des dossiers */
function liste() {
  d = null; confirme = false; document.title = 'Mes dossiers, Petite Série';
  VUE.innerHTML = `<h1>Mes dossiers</h1>${S.dossiers.length ? `<ul class="liste">${S.dossiers.map(o => {
    const b = bloque(o).length, m = manques(o).length;
    return `<li><div class="qui"><b>${h(o.nom || 'Création sans nom')}</b><small>${h(METIERS[o.metier]?.n || 'Métier à choisir')}${o.ref ? ', ' + h(o.ref) : ''}. ${b ? 'D’autres règles s’appliquent' : m ? 'À compléter' : 'Complet'}</small></div>
    <button class="bouton clair" data-ouvre="${o.id}">Ouvrir</button><button class="lien" data-copie="${o.id}">Dupliquer</button><button class="lien danger" data-suppr="${o.id}">Supprimer</button></li>`;
  }).join('')}</ul>` : `<div class="vide"><h2>Votre premier dossier</h2><p>Prévoyez une dizaine de minutes. Gardez sous la main les fiches de vos fournisseurs. Vous pouvez vous arrêter et reprendre plus tard.</p></div>`}
  <button class="bouton" id="nouveau">Créer un dossier</button>
  <div class="gestion"><button class="lien" id="ex">Voir l’exemple</button><button class="lien" id="exporter">Exporter une sauvegarde</button><button class="lien" id="importer">Importer une sauvegarde</button><button class="lien" id="acces">${pro ? 'Accès complet : ' + h(pro.n) : 'Saisir une clé d’accès'}</button><input type="file" id="fichier" accept=".json,application/json" hidden></div>`;
  el('#nouveau').onclick = () => nouveau();
  el('#ex').onclick = exemple;
  el('#acces').onclick = () => demandeCle();
  el('#exporter').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ app: 'petite-serie', atelier: S.atelier, dossiers: S.dossiers }, null, 1)], { type: 'application/json' })); a.download = 'petite-serie-sauvegarde-' + jour() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5e3); };
  el('#importer').onclick = () => el('#fichier').click();
  el('#fichier').onchange = async e => {
    try {
      const j = JSON.parse(await e.target.files[0].text());
      if (j.app !== 'petite-serie' || !Array.isArray(j.dossiers)) throw 0;
      const propres = j.dossiers.map(nettoie).filter(Boolean), ids = new Set(S.dossiers.map(o => o.id)), neufs = propres.filter(o => !ids.has(o.id));
      const place = pro ? neufs.length : Math.max(0, LIMITE - S.dossiers.length);
      S.dossiers.push(...neufs.slice(0, place));
      if (!S.atelier.nom && j.atelier) for (const k of ['nom', 'marque', 'adresse', 'email', 'tel']) if (typeof j.atelier[k] === 'string') S.atelier[k] = j.atelier[k];
      garde(); liste();
      toast(neufs.length > place ? 'L’accès gratuit garde un seul dossier. Saisissez votre clé, puis importez de nouveau.' : neufs.length ? 'Sauvegarde importée.' : 'Ces dossiers sont déjà présents.');
    } catch { toast('Ce fichier n’est pas une sauvegarde Petite Série.'); }
    e.target.value = '';
  };
  VUE.querySelectorAll('[data-ouvre]').forEach(b => b.onclick = () => ouvre(S.dossiers.find(o => o.id === b.dataset.ouvre)));
  VUE.querySelectorAll('[data-copie]').forEach(b => b.onclick = () => { const o = S.dossiers.find(x => x.id === b.dataset.copie); nouveau({ ...structuredClone(o), nom: o.nom + ' (copie)', ref: '', lot: '' }); });
  VUE.querySelectorAll('[data-suppr]').forEach(b => b.onclick = () => { const o = S.dossiers.find(x => x.id === b.dataset.suppr); boite('Supprimer ce dossier ?', `<p>« ${h(o.nom || 'Création sans nom')} » sera effacé de cet appareil. Vous devez pouvoir présenter le dossier d’une création vendue pendant dix ans : gardez une copie imprimée ou en PDF.</p>`, 'Supprimer', () => { S.dossiers = S.dossiers.filter(x => x !== o); garde(); liste(); return true; }); });
}
// Une sauvegarde importée est ramenée à la structure attendue.
function nettoie(o) {
  if (!o || typeof o !== 'object') return null;
  const t = k => typeof o[k] === 'string' ? o[k] : '', r = { id: /^[\w-]{1,40}$/.test(o.id) ? o.id : crypto.randomUUID(), metier: Object.hasOwn(METIERS, o.metier) ? o.metier : '', champ: {}, risques: {}, avert: Array.isArray(o.avert) ? o.avert.filter(x => typeof x === 'string') : [] };
  for (const k of ['nom', 'ref', 'lot', 'date', 'desc', 'mat', 'dim', 'usage', 'public', 'maj']) r[k] = t(k);
  r.photo = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o.photo) ? o.photo : '';
  for (const c of CHAMP) if (['oui', 'non'].includes(o.champ?.[c.id])) r.champ[c.id] = o.champ[c.id];
  for (const k in R) { const q = o.risques?.[k]; if (q) r.risques[k] = { s: ['na', 'ok', 'non'].includes(q.s) ? q.s : '', m: Array.isArray(q.m) ? q.m.filter(i => Number.isInteger(i) && R[k].m[i]) : [], n: typeof q.n === 'string' ? q.n : '' }; }
  return r;
}
function nouveau(base) {
  if (!pro && S.dossiers.length >= LIMITE) return demandeCle('L’accès gratuit permet un dossier à la fois. Pour en créer d’autres, saisissez votre clé d’accès.');
  const o = { metier: '', nom: '', ref: '', lot: '', date: jour(), desc: '', mat: '', dim: '', usage: '', public: 'Adultes', photo: '', champ: {}, risques: {}, avert: [], ...base, id: crypto.randomUUID() };
  S.dossiers.push(o); d = o; garde(); etape = S.atelier.nom && S.atelier.adresse && S.atelier.email ? 1 : 0; rend();
}
function ouvre(o) { d = o; const m = manques(o); etape = bloque(o).length ? 2 : m.length ? m[0][1] : 4; onglet = 'dossier'; rend(); }
function exemple() { d = structuredClone(EXEMPLE); etape = 4; onglet = 'dossier'; rend(); }

function boite(titre, corps, oui, fait) {
  const b = document.createElement('dialog');
  b.innerHTML = `<form method="dialog"><h2>${titre}</h2>${corps}<p class="erreur" hidden></p><div class="bas"><button class="bouton clair" value="non" type="button">Annuler</button><button class="bouton" value="oui">${oui}</button></div></form>`;
  document.body.append(b); b.showModal();
  b.querySelector('[value=non]').onclick = () => b.close();
  b.querySelector('form').onsubmit = async e => { e.preventDefault(); const r = await fait(b); if (r === true) b.close(); else if (r) { const x = b.querySelector('.erreur'); x.hidden = false; x.textContent = r; } };
  b.onclose = () => b.remove();
}
function demandeCle(t) {
  boite('Clé d’accès', `<p>${t || (pro ? 'Votre clé est active sur cet appareil. Vous pouvez la remplacer.' : 'Collez la clé reçue par e-mail pour créer des dossiers sans limite et imprimer des planches d’étiquettes.')}</p><label class="ch"><span>Clé</span><textarea id="cle" required spellcheck="false" autocomplete="off"></textarea></label><p style="margin-top:14px"><a href="../#pilote">Comment obtenir une clé</a></p>`, 'Activer la clé', async b => {
    const c = b.querySelector('#cle').value, p = await verifie(c);
    if (!p) return 'Cette clé n’est pas reconnue. Vérifiez que vous l’avez copiée en entier.';
    pro = p; S.cle = c.replace(/\s+/g, ''); garde(); d ? rend() : liste(); toast('Accès complet activé.'); return true;
  });
}

/* Étapes */
function rend(haut = true) {
  confirme = false;
  document.title = (d.nom || 'Nouveau dossier') + ', Petite Série';
  VUE.innerHTML = `<h1>${h(d.nom || 'Nouveau dossier')}</h1>${d.exemple ? '<p class="etat">Ceci est un exemple fictif. Vos modifications ne sont pas enregistrées. <button class="lien" id="le-mien">Créer mon dossier</button></p>' : ''}
  <ol class="etapes">${ETAPES.map((t, i) => `<li><button type="button" data-e="${i}" ${i === etape ? 'aria-current="step"' : ''} class="${i < etape ? 'fait' : ''}" aria-label="${t}">${t}</button></li>`).join('')}</ol><div id="corps"></div>`;
  VUE.querySelectorAll('[data-e]').forEach(b => b.onclick = () => va(+b.dataset.e));
  if (d.exemple) el('#le-mien').onclick = () => { S.dossiers.length ? liste() : nouveau(); };
  [pAtelier, pCreation, pChamp, pRisques, pDocs][etape](el('#corps'));
  if (haut) { scrollTo(0, 0); VUE.tabIndex = -1; VUE.focus({ preventScroll: true }); }
}
function va(i) { etape = i; rend(); }
const bas = (suite, libre) => `<div class="bas">${etape ? '<button type="button" class="bouton clair" id="prec">Retour</button>' : '<span></span>'}<button class="bouton" ${libre ? 'type="button" id="suiv"' : ''}>${suite}</button></div>`;
const champ = (o, k, t, x = {}) => `<label class="ch ${x.l ? 'l' : ''}"><span>${t}${x.f ? ' <span style="font-weight:400">(facultatif)</span>' : ''}</span>${x.z ? `<textarea name="${k}" ${x.f ? '' : 'required'} placeholder="${h(x.p || '')}">${h(o[k])}</textarea>` : `<input type="${x.t || 'text'}" name="${k}" value="${h(o[k])}" ${x.f ? '' : 'required'} placeholder="${h(x.p || '')}" ${x.a ? `autocomplete="${x.a}"` : ''}>`}${x.i ? `<small>${x.i}</small>` : ''}</label>`;
function formulaire(c, o) {
  const f = c.querySelector('form'); f.noValidate = true;
  f.addEventListener('input', e => { if (e.target.name && e.target.type !== 'file') { o[e.target.name] = e.target.value; garde(); } if (e.target.getAttribute('aria-invalid')) { e.target.removeAttribute('aria-invalid'); e.target.closest('.ch')?.querySelector('.erreur')?.remove(); } });
  f.onsubmit = e => {
    e.preventDefault(); f.querySelectorAll('.erreur').forEach(x => x.remove()); let p;
    for (const i of f.querySelectorAll('[required]')) {
      const bad = i.type === 'radio' ? !f.querySelector(`[name=${i.name}]:checked`) : !i.value.trim() || !i.checkValidity();
      if (!bad || (i.type === 'radio' && f.querySelector('.metiers .erreur'))) continue;
      i.setAttribute('aria-invalid', 'true'); p ||= i;
      const m = document.createElement('p'); m.className = 'erreur'; m.textContent = i.type === 'radio' ? 'Choisissez un type de création.' : i.value.trim() ? 'Vérifiez ce format, par exemple nom@domaine.fr.' : 'À remplir pour continuer.';
      (i.closest('.ch') || i.closest('fieldset')).append(m);
    }
    if (p) return p.focus(); va(etape + 1);
  };
  const r = c.querySelector('#prec'); if (r) r.onclick = () => va(etape - 1);
}
function pAtelier(c) {
  const a = atelierDe(d);
  c.innerHTML = `<form class="feuille"><h2>Votre atelier</h2><p>Ces coordonnées figurent sur l’étiquette et dans l’annonce. Le règlement demande une adresse postale et une adresse électronique.</p><div class="champs">
  ${champ(a, 'nom', 'Nom ou raison sociale', { a: 'name' })}${champ(a, 'marque', 'Marque ou nom de l’atelier', { f: 1, a: 'organization' })}
  ${champ(a, 'adresse', 'Adresse postale', { z: 1, l: 1, a: 'street-address', i: 'Elle sera visible par vos clients. Si vous travaillez chez vous, renseignez-vous sur la domiciliation.' })}
  ${champ(a, 'email', 'E-mail pour les clients', { t: 'email', a: 'email' })}${champ(a, 'tel', 'Téléphone', { t: 'tel', f: 1, a: 'tel' })}</div>${bas('Continuer')}</form>`;
  formulaire(c, a);
}
function pCreation(c) {
  const m = METIERS[d.metier];
  c.innerHTML = `<form class="feuille"><h2>La création</h2><p>Un dossier couvre un modèle. Si les matières et la fabrication sont les mêmes, il vaut pour toutes les pièces de la série.</p>
  <fieldset class="metiers"><legend>Type de création</legend>${Object.entries(METIERS).map(([k, v]) => `<label class="puce"><input type="radio" name="metier" value="${k}" required ${d.metier === k ? 'checked' : ''}>${v.pl}</label>`).join('')}</fieldset><div class="champs">
  ${champ(d, 'nom', 'Nom de la création', { p: m ? m.ex : '' })}${champ(d, 'ref', 'Référence du modèle', { p: 'TAS-01', i: 'Choisissez un code court et gardez-le.' })}
  ${champ(d, 'lot', 'Numéro de lot ou de série', { p: jour().slice(0, 7), i: 'Le mois de fabrication convient bien.' })}${champ(d, 'date', 'Début de la vente', { t: 'date', i: 'Le dossier se garde dix ans après la mise sur le marché.' })}
  ${champ(d, 'desc', 'Description', { z: 1, l: 1, i: 'Ce que c’est, comment c’est fabriqué, et en quoi cela compte pour la sécurité.' })}
  ${champ(d, 'mat', 'Matières et composants', { z: 1, l: 1, i: 'Indiquez aussi les colles, vernis, teintures et apprêts.' })}
  ${champ(d, 'dim', 'Dimensions et poids', { f: 1 })}${champ(d, 'usage', 'Usage prévu', { p: 'Décorer un mur en intérieur' })}
  <label class="ch"><span>Public visé</span><select name="public">${['Adultes', 'Tout public, à partir de 14 ans', 'Enfants à partir de 3 ans'].map(v => `<option ${d.public === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
  <label class="ch"><span>Photo <span style="font-weight:400">(facultatif)</span></span><input type="file" id="photo" accept="image/*"><small>${d.photo ? 'Une photo est enregistrée. ' : ''}Elle reste sur votre appareil.</small></label></div>${bas('Continuer')}</form>`;
  formulaire(c, d);
  c.querySelector('#photo').onchange = async e => {
    const o = d;
    try { const b = await createImageBitmap(e.target.files[0]), k = Math.min(1, 700 / Math.max(b.width, b.height)), v = document.createElement('canvas'); v.width = b.width * k; v.height = b.height * k; const x = v.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, v.width, v.height); x.drawImage(b, 0, 0, v.width, v.height); o.photo = v.toDataURL('image/jpeg', .8); garde(); toast('Photo ajoutée.'); } catch { toast('Cette image ne peut pas être lue. Essayez un fichier JPG ou PNG.'); }
  };
}
function pChamp(c) {
  const b = bloque(d).length;
  c.innerHTML = `<div class="feuille"><h2>Les règles qui s’appliquent</h2><p>Certaines créations suivent des règles plus strictes. Ces questions vérifient que ce dossier suffit pour la vôtre.</p>
  ${CHAMP.map(q => `<fieldset class="oui-non"><legend>${q.q}</legend><div class="rep">${['oui', 'non'].map(v => `<label class="puce"><input type="radio" name="c-${q.id}" value="${v}" ${d.champ[q.id] === v ? 'checked' : ''}>${v === 'oui' ? 'Oui' : 'Non'}</label>`).join('')}</div>${d.champ[q.id] === 'oui' ? `<p class="avis ${q.stop ? 'stop' : ''}">${q.oui}</p>` : ''}</fieldset>`).join('')}
  ${b ? '<p class="avis stop"><b>Ce dossier ne suffit pas pour cette création.</b> Les documents ne sont pas produits, pour ne pas vous donner une fausse assurance.</p>' : ''}${bas('Continuer', 1)}</div>`;
  c.querySelectorAll('input').forEach(i => i.onchange = () => { d.champ[i.name.slice(2)] = i.value; garde(); rend(false); el(`[name="${i.name}"][value=${i.value}]`).focus({ preventScroll: true }); });
  const s = c.querySelector('#suiv'); s.disabled = !!b; s.onclick = () => { const v = CHAMP.find(q => !d.champ[q.id]); if (v) { toast('Répondez à toutes les questions pour continuer.'); el(`[name="c-${v.id}"]`).focus(); } else va(3); };
  c.querySelector('#prec').onclick = () => va(1);
}
const ETATS = { na: 'Non concerné', ok: 'Maîtrisé', non: 'À traiter' };
function pRisques(c) {
  if (!d.metier) { c.innerHTML = `<div class="feuille"><h2>Les risques</h2><p>La liste dépend de votre métier. Choisissez d’abord un type de création.</p><button class="bouton" id="m">Choisir le type de création</button></div>`; c.querySelector('#m').onclick = () => va(1); return; }
  const m = METIERS[d.metier];
  c.innerHTML = `<div class="feuille"><h2>Les risques</h2><p>Pensez à l’usage normal, mais aussi aux mauvais usages prévisibles. Cochez seulement ce que vous avez vraiment fait.</p>
  ${m.r.map(k => { const r = R[k], v = d.risques[k] || { s: '', m: [], n: '' }; return `<section class="risque" data-r="${k}"><h3>${r.t}</h3><p>${r.q}${r.ref ? `<br><span class="ref">${r.ref}</span>` : ''}</p>
    <div class="trois" role="radiogroup" aria-label="${r.t}">${Object.entries(ETATS).map(([a, b]) => `<label class="puce"><input type="radio" name="r-${k}" value="${a}" ${v.s === a ? 'checked' : ''}>${b}</label>`).join('')}</div>
    <div class="suite" ${v.s && v.s !== 'na' ? '' : 'hidden'}>${r.i ? `<p class="avis" style="margin-top:16px">${r.i}</p>` : ''}<fieldset class="mesures"><legend>Ce que j’ai fait</legend>${r.m.map((t, i) => `<label class="case"><input type="checkbox" value="${i}" ${v.m.includes(i) ? 'checked' : ''}><span>${t}</span></label>`).join('')}</fieldset></div>
    <label class="ch" ${v.s ? '' : 'hidden'}><span>Précisions <span style="font-weight:400">(facultatif)</span></span><input type="text" value="${h(v.n)}" placeholder="Essai réalisé, document conservé, raison"></label></section>`; }).join('')}
  <section class="risque"><h3>Avertissements pour l’acheteur</h3><p>Choisissez ceux qui sont utiles. Trop d’avertissements finissent par ne plus être lus. Un avertissement ne remplace pas une création sûre.</p>
    ${m.a.map((t, i) => `<label class="case"><input type="checkbox" data-a="${i}" ${d.avert.includes(t) ? 'checked' : ''}><span>${t}</span></label>`).join('')}
    <label class="ch"><span>Autres avertissements <span style="font-weight:400">(facultatif)</span></span><textarea id="autres" placeholder="Un par ligne">${h(d.avert.filter(t => !m.a.includes(t)).join('\n'))}</textarea></label></section>${bas('Voir mes documents', 1)}</div>`;
  c.querySelectorAll('[data-r]').forEach(s => {
    const k = s.dataset.r;
    s.querySelectorAll('[type=radio]').forEach(i => i.onchange = () => { aRisque(d, k).s = i.value; s.querySelector('.suite').hidden = i.value === 'na'; s.querySelector(':scope>.ch').hidden = false; garde(); });
    s.querySelectorAll('[type=checkbox]').forEach(i => i.onchange = () => { aRisque(d, k).m = [...s.querySelectorAll('[type=checkbox]:checked')].map(x => +x.value);
      const t = i.checked && cite(R[k].m[i.value]);
      if (t && !d.avert.some(a => a.includes(t))) { d.avert.push(m.a.find(a => a.includes(t)) || t + '.'); garde(); const y = scrollY; rend(false); scrollTo(0, y); el(`[data-r=${k}] [type=checkbox][value="${i.value}"]`).focus({ preventScroll: true }); toast('Avertissement ajouté pour l’acheteur.'); }
      garde(); });
    s.querySelector('[type=text]').oninput = e => { aRisque(d, k).n = e.target.value; garde(); };
  });
  const av = () => { d.avert = [...[...c.querySelectorAll('[data-a]:checked')].map(x => m.a[x.dataset.a]), ...c.querySelector('#autres').value.split('\n').map(t => t.trim()).filter(Boolean)]; garde(); };
  c.querySelectorAll('[data-a]').forEach(i => i.onchange = av); c.querySelector('#autres').oninput = av;
  c.querySelector('#suiv').onclick = () => va(4); c.querySelector('#prec').onclick = () => va(2);
}

/* Documents */
const tampon = o => o.exemple ? '<p class="brouillon exemple">Exemple fictif</p>' : manques(o).length ? `<p class="brouillon">Brouillon. ${manques(o).map(m => h(m[0])).join('. ')}.</p>` : '';
function docDossier(o) {
  const a = atelierDe(o), L = (t, v) => v ? `<tr><th>${t}</th><td>${v}</td></tr>` : '';
  return `<article class="doc"><h1>Dossier de sécurité du produit</h1><p>${h(o.nom)}, modèle ${h(o.ref)}. Établi le ${dateFr(o.maj ? jour(o.maj) : jour())}.</p>${tampon(o)}
  <h2>Fabricant</h2><table class="fiche">${L('Nom', h(a.nom))}${L('Marque', h(a.marque))}${L('Adresse', lignes(a.adresse))}${L('E-mail', h(a.email))}${L('Téléphone', h(a.tel))}</table>
  <h2>Produit</h2><table class="fiche">${L('Type', h(METIERS[o.metier]?.n))}${L('Modèle', h(o.ref))}${L('Lot ou série', h(o.lot))}${L('Début de la vente', dateFr(o.date))}${L('Description', lignes(o.desc))}${L('Matières et composants', lignes(o.mat))}${L('Dimensions et poids', h(o.dim))}${L('Usage prévu', h(o.usage))}${L('Public visé', h(o.public))}${o.photo ? L('Photo', `<img src="${o.photo}" alt="Photo du produit">`) : ''}</table>
  <h2>Règles examinées</h2><table class="fiche regles">${CHAMP.map(q => L(q.q, o.champ[q.id] === 'oui' ? 'Oui' : o.champ[q.id] === 'non' ? 'Non' : 'Sans réponse')).join('')}</table>
  <h2>Analyse des risques</h2><table><thead><tr><th style="width:30%">Risque</th><th style="width:17%">Conclusion</th><th>Mesures et justificatifs</th></tr></thead><tbody>${risquesDe(o).map(k => { const r = R[k], v = o.risques[k] || { s: '', m: [], n: '' }; return `<tr><td><b>${r.t}</b>${r.ref ? `<br>${r.ref}` : ''}</td><td>${ETATS[v.s] || 'À examiner'}</td><td>${v.s !== 'na' && v.m.length ? `<ul>${v.m.map(i => `<li>${r.m[i]}</li>`).join('')}</ul>` : ''}${h(v.n) || (v.s === 'na' ? 'Sans objet pour cette création.' : '')}</td></tr>`; }).join('')}</tbody></table>
  <h2>Avertissements fournis à l’acheteur</h2>${o.avert.length ? `<ul>${o.avert.map(t => `<li>${h(t)}</li>`).join('')}</ul>` : '<p>Aucun. Le produit peut être utilisé sans risque particulier sans instruction.</p>'}
  <h2>Déclaration du fabricant</h2><p>J’ai réalisé cette analyse des risques à la date indiquée en tête du dossier. Les informations ci-dessus décrivent le produit tel que je le fabrique. Je mets ce dossier à jour en cas de changement, et je le conserve dix ans après la mise sur le marché.</p>
  <div class="signe"><div>Date et lieu</div><div>Nom et signature</div></div>
  <p class="fin">Document établi par le fabricant en application de l’article 9 du règlement (UE) 2023/988. Il ne constitue ni un certificat ni un rapport d’essai.</p></article>`;
}
const docEtiquette = o => { const a = atelierDe(o); return `<div class="mini"><b>${h(o.nom)}</b><p>Modèle ${h(o.ref)}, lot ${h(o.lot)}${o.exemple ? ' (exemple)' : ''}</p><p>${h(a.marque ? a.marque + ', ' + a.nom : a.nom)}<br>${h((a.adresse || '').replace(/\n+/g, ', '))}<br>${h(a.email)}</p>${o.avert.length ? `<ul>${o.avert.map(t => `<li>${h(t)}</li>`).join('')}</ul>` : ''}</div>`; };
const texteAnnonce = o => { const a = atelierDe(o); return `Sécurité du produit\n\nProduit : ${o.nom}\nModèle : ${o.ref}. Lot : ${o.lot}\nMatières : ${o.mat}\n\nFabricant : ${a.marque ? a.marque + ', ' + a.nom : a.nom || ''}\n${a.adresse || ''}\n${a.email || ''}${o.avert.length ? '\n\nAvertissements :\n' + o.avert.map(t => '- ' + t).join('\n') : ''}`; };
const docRegistre = o => `<article class="doc"><h1>Registre des réclamations et incidents</h1><p>${h(atelierDe(o).marque || atelierDe(o).nom)}</p><p>Notez chaque réclamation liée à la sécurité, même légère. Ne gardez que les données personnelles utiles, cinq ans au plus.</p>
  <table><thead><tr><th style="width:13%">Date</th><th style="width:20%">Création et lot</th><th>Ce qui s’est passé</th><th style="width:25%">Décision prise</th><th style="width:13%">Clos le</th></tr></thead><tbody>${'<tr style="height:15mm"><td></td><td></td><td></td><td></td><td></td></tr>'.repeat(8)}</tbody></table>
  <h2>Si une création semble dangereuse</h2><ol><li>Arrêtez de la vendre et mettez le lot de côté.</li><li>Prévenez les acheteurs concernés et proposez une solution : réparation, remplacement ou remboursement.</li><li>Déclarez le danger sans attendre sur le portail européen Safety Business Gateway. Un accident grave doit aussi y être déclaré.</li><li>Notez ici ce que vous avez fait et mettez le dossier à jour.</li></ol></article>`;

function imprime(html, titre) {
  const z = document.getElementById('impression'), t = document.title; z.innerHTML = html; document.title = titre.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const img = [...z.querySelectorAll('img')].map(i => i.decode().catch(() => {}));
  Promise.all(img).then(() => { addEventListener('afterprint', () => { document.title = t; z.innerHTML = ''; }, { once: true }); print(); });
}
function pDocs(c) {
  if (bloque(d).length) return va(2);
  const m = manques(d);
  c.innerHTML = `${d.exemple ? '' : m.length ? `<div class="etat">Vos documents sont des brouillons.${m.map(x => `<br><button class="lien" data-va="${x[1]}">${x[0]}</button>`).join('')}</div>` : '<p class="etat ok">Votre dossier est complet. Relisez-le, imprimez-le et signez-le.</p>'}
  <div class="onglets" role="tablist">${Object.entries({ dossier: 'Dossier', etiquette: 'Étiquette', annonce: 'Texte d’annonce', registre: 'Registre' }).map(([k, t]) => `<button role="tab" id="t-${k}" aria-selected="${onglet === k}" aria-controls="rendu" data-o="${k}">${t}</button>`).join('')}</div><div class="rendu" role="tabpanel" id="rendu" aria-labelledby="t-${onglet}"></div>`;
  c.querySelectorAll('[data-va]').forEach(b => b.onclick = () => va(+b.dataset.va));
  c.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { onglet = b.dataset.o; pDocs(c); el('#t-' + onglet).focus({ preventScroll: true }); });
  const z = c.querySelector('#rendu'), f = d.ref + ' ' + d.nom;
  if (onglet === 'dossier') { z.innerHTML = `<div class="outils"><button class="bouton" id="i">Imprimer ou enregistrer en PDF</button></div><div class="defile">${docDossier(d)}</div>`; z.querySelector('#i').onclick = () => imprime(docDossier(d), 'Dossier ' + f); }
  if (onglet === 'registre') { z.innerHTML = `<div class="outils"><button class="bouton" id="i">Imprimer ou enregistrer en PDF</button></div><div class="defile">${docRegistre(d)}</div>`; z.querySelector('#i').onclick = () => imprime(docRegistre(d), 'Registre des réclamations'); }
  if (onglet === 'etiquette') {
    z.innerHTML = `<div class="outils"><button class="bouton" id="i">Imprimer une étiquette</button><label class="ch"><span>Nombre d’étiquettes</span><input type="number" id="nb" min="2" max="80" value="8"></label><button class="bouton clair" id="p">Imprimer la planche</button></div>${docEtiquette(d)}<p style="margin-top:20px">Placez-la sur le produit. Si la création est trop petite, mettez-la sur l’emballage ou sur une carte jointe. Vérifiez que tout reste lisible après l’impression.</p>${m.length && !d.exemple ? '<p class="erreur">Ce dossier est encore un brouillon. Terminez-le avant d’utiliser l’étiquette.</p>' : ''}`;
    z.querySelector('#i').onclick = () => imprime(docEtiquette(d), 'Étiquette ' + f);
    z.querySelector('#p').onclick = () => { if (!pro) return demandeCle('Les planches d’étiquettes font partie de l’accès complet. Saisissez votre clé pour les imprimer.'); const n = Math.min(80, Math.max(2, +z.querySelector('#nb').value || 8)); imprime(`<div class="planche">${docEtiquette(d).repeat(n)}</div>`, 'Planche ' + f); };
  }
  if (onglet === 'annonce') {
    z.innerHTML = `<div class="outils"><button class="bouton" id="i">Copier le texte</button></div><pre class="annonce"></pre><p style="margin-top:20px">Collez ce texte dans la partie sécurité de votre annonce, et ajoutez au moins une photo du produit.</p>${m.length && !d.exemple ? '<p class="erreur">Ce dossier est encore un brouillon. Terminez-le avant de publier ce texte.</p>' : ''}`;
    z.querySelector('pre').textContent = texteAnnonce(d);
    z.querySelector('#i').onclick = async () => { try { await navigator.clipboard.writeText(texteAnnonce(d)); toast('Texte copié.'); } catch { getSelection().selectAllChildren(z.querySelector('pre')); toast('Texte sélectionné. Copiez-le avec votre clavier.'); } };
  }
}

document.getElementById('vers-liste').onclick = liste;
(async () => { if (S.cle) pro = await verifie(S.cle); location.hash === '#exemple' ? exemple() : liste(); })();
addEventListener('hashchange', () => { if (location.hash === '#exemple') exemple(); });
