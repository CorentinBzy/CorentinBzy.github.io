// Projection de Mercator, calée sur le fond de carte de l'onglet Lieux ; partagée avec outil.mjs.
const ECHELLE = 66.02;
const mercator = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
export const projette = ([lat, lon]) => [504.97 + (lon - 2.3522) * ECHELLE, 240.78 - (mercator(lat) - mercator(48.8566)) * ECHELLE];
