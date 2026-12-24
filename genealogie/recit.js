// Onglet Récit : le texte est dans recit.md, avec les sources et les déductions de chaque passage.
import { $, D, texte } from './commun.js';

export function monterRecit() {
  $('#recit').innerHTML = `<p class="gris">Touchez un nom pour ouvrir sa fiche. Sous chaque passage, « D’après » donne ses sources, et ce qui est déduit est signalé.</p>${texte(D.recit)}`;
}
