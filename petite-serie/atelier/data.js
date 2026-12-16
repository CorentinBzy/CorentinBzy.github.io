// Contenu métier : risques à examiner, mesures proposées et avertissements, par type de création.
// Rien n'est coché d'avance : la créatrice ou le créateur confirme lui-même chaque point.

const R = {
  coupure: {
    t: 'Coupure ou piqûre', q: 'Une arête, une pointe ou un bord peut-il blesser ?',
    m: ['Arêtes et pointes poncées, limées ou repliées', 'Contrôle au toucher de chaque pièce avant la vente', 'Pointe protégée dans l’emballage']
  },
  petites: {
    t: 'Petites pièces à avaler', q: 'Un élément peut-il se détacher et être avalé par un jeune enfant ?',
    m: ['Éléments collés, cousus ou sertis, puis testés à la traction', 'Avertissement « Ne convient pas aux enfants de moins de 36 mois »', 'Présentation qui n’évoque pas un jouet']
  },
  sachet: {
    t: 'Étouffement avec l’emballage', q: 'La création est-elle livrée dans un sachet plastique ?',
    m: ['Emballage en papier ou en carton, sans sachet plastique', 'Sachet trop petit pour couvrir le visage d’un enfant', 'Avertissement « Tenir le sachet hors de portée des enfants »']
  },
  chute: {
    t: 'Chute ou basculement', q: 'L’objet peut-il tomber, basculer ou se décrocher ?',
    m: ['Base stable, vérifiée sur une surface plane', 'Charge maximale testée et indiquée', 'Système de fixation adapté au poids, avec consigne de pose']
  },
  feu: {
    t: 'Inflammabilité', q: 'La matière peut-elle prendre feu près d’une flamme ou d’une source de chaleur ?',
    m: ['Avertissement « Tenir éloigné des flammes et des sources de chaleur »', 'Matière peu inflammable, attestée par la fiche du fournisseur']
  },
  finitions: {
    t: 'Produits de finition', q: 'Vernis, colle, huile ou peinture peuvent-ils irriter ou dégager des vapeurs ?',
    m: ['Produits utilisés selon la fiche du fournisseur', 'Temps de séchage complet respecté avant la vente', 'Fiches de données de sécurité conservées']
  },
  nickel: {
    t: 'Allergie au nickel', q: 'Une partie métallique touche-t-elle la peau de façon prolongée ?', ref: 'Règlement REACH, annexe XVII, entrée 27',
    m: ['Apprêts avec attestation du fournisseur sur la libération de nickel', 'Métaux utilisés : argent 925, or, titane ou acier inoxydable, avec justificatif', 'Composition du métal indiquée à l’acheteur']
  },
  plomb: {
    t: 'Plomb et cadmium', q: 'Les métaux, perles ou émaux peuvent-ils contenir du plomb ou du cadmium ?', ref: 'Règlement REACH, annexe XVII, entrées 23 et 63',
    m: ['Attestation du fournisseur de métal, de perles ou d’émaux', 'Analyse en laboratoire conservée au dossier']
  },
  etranglement: {
    t: 'Étranglement', q: 'Un collier, un cordon ou un lien peut-il serrer ou s’accrocher ?',
    m: ['Longueur réglable ou fermoir qui cède en cas de traction', 'Avertissement « Retirer pour dormir et faire du sport »', 'Création réservée aux adultes, indiqué sur l’annonce']
  },
  alimentaire: {
    t: 'Contact avec les aliments', q: 'La pièce peut-elle servir à manger, boire ou cuisiner ?', ref: 'Règlement (CE) n° 1935/2004',
    m: ['Émail ou finition attesté apte au contact alimentaire par le fournisseur', 'Essai de migration du plomb et du cadmium conservé au dossier', 'Pièce décorative, indiquée « Ne convient pas au contact alimentaire »', 'Déclaration écrite de conformité au contact alimentaire rédigée et conservée'],
    i: 'Les objets au contact des aliments ont leurs propres règles. La vaisselle en céramique doit notamment être accompagnée d’une déclaration écrite de conformité, que ce dossier ne remplace pas.'
  },
  thermique: {
    t: 'Choc thermique ou brûlure', q: 'La pièce peut-elle casser ou brûler avec un liquide chaud, au four ou au micro-ondes ?',
    m: ['Essais à l’eau bouillante réalisés sur la série', 'Consignes four, micro-ondes et lave-vaisselle indiquées', 'Anse ou prise testée avec un contenu chaud']
  },
  incendie: {
    t: 'Incendie pendant la combustion', q: 'La flamme peut-elle devenir trop haute, ou le contenant casser ou surchauffer ?', ref: 'Normes NF EN 15493 (sécurité au feu) et NF EN 15494 (étiquettes de sécurité)',
    i: 'La norme NF EN 15494 prévoit aussi des pictogrammes de sécurité sur les bougies. L’étiquette produite ici ne les contient pas : ajoutez-les à la vôtre.',
    m: ['Mèche choisie selon le diamètre, après essais de combustion complets', 'Contenant prévu pour les bougies, testé jusqu’à la fin de la combustion', 'Relevés des essais (durée, hauteur de flamme) conservés au dossier']
  },
  clp: {
    t: 'Parfum : allergènes et substances classées', q: 'La bougie ou le fondant contient-il du parfum ou une huile essentielle ?', ref: 'Règlement CLP (CE) n° 1272/2008',
    m: ['Étiquette CLP établie à partir de la fiche de données de sécurité, au dosage utilisé', 'Dosage sous la limite indiquée par le fournisseur', 'Création sans parfum'],
    i: 'Une bougie parfumée peut avoir besoin d’une étiquette CLP, avec pictogrammes et mentions de danger. L’étiquette produite ici ne la remplace pas. Demandez la fiche de données de sécurité à votre fournisseur de parfum.'
  },
  imite: {
    t: 'Ressemblance avec un aliment', q: 'La création imite-t-elle un gâteau, un bonbon ou un fruit ?',
    m: ['Forme modifiée pour éviter la confusion', 'Création qui n’imite pas un aliment'],
    i: 'Un objet qui ressemble à un aliment peut être porté à la bouche, surtout par un enfant. La DGCCRF a déjà contrôlé de petits fabricants de bougies et de fondants sur ce point. Un avertissement seul ne suffit pas.'
  },
  teinture: {
    t: 'Teintures et substances sur la peau', q: 'Le tissu, le fil ou la teinture touche-t-il la peau ?', ref: 'Règlement REACH, annexe XVII, entrée 43 (colorants azoïques)',
    m: ['Tissus certifiés (par exemple OEKO-TEX Standard 100), certificat conservé', 'Attestation du fournisseur de teinture', 'Premier lavage effectué avant la vente'],
    i: 'Un article textile doit aussi porter l’étiquette de composition des fibres prévue par le règlement (UE) n° 1007/2011.'
  },
  cordons: {
    t: 'Cordons sur un vêtement d’enfant', q: 'Le vêtement est-il destiné à un enfant et comporte-t-il un cordon ou un lien ?', ref: 'Norme EN 14682',
    m: ['Aucun cordon au cou ni à la capuche', 'Longueurs vérifiées avec la norme', 'Vêtement destiné aux adultes']
  },
  chrome: {
    t: 'Chrome VI dans le cuir', q: 'Le cuir touche-t-il la peau ?', ref: 'Règlement REACH, annexe XVII, entrée 47',
    m: ['Cuir au tannage végétal, justificatif du fournisseur conservé', 'Attestation du tanneur sur le chrome VI']
  },
  solidite: {
    t: 'Rupture d’une attache', q: 'Une anse, une couture ou un mousqueton peut-il céder sous le poids ?',
    m: ['Coutures renforcées aux points de tension', 'Charge maximale testée et indiquée']
  }
};

const METIERS = {
  bijou: {
    n: 'Bijou', pl: 'Bijoux', ex: 'Boucles d’oreilles en laiton et perles de verre', r: ['nickel', 'plomb', 'petites', 'coupure', 'etranglement', 'sachet'],
    a: ['Ne convient pas aux enfants de moins de 36 mois : petites pièces, risque d’étouffement.', 'Retirer pour dormir et faire du sport.', 'Cesser de porter le bijou en cas de réaction de la peau.']
  },
  ceramique: {
    n: 'Céramique', pl: 'Céramique', ex: 'Tasse en grès émaillé', r: ['alimentaire', 'plomb', 'thermique', 'coupure', 'chute'],
    a: ['Pièce décorative. Ne convient pas au contact alimentaire.', 'Ne pas utiliser une pièce ébréchée ou fendue.', 'Éviter les chocs thermiques. Ne pas passer du froid au très chaud.']
  },
  bougie: {
    n: 'Bougie', pl: 'Bougies', ex: 'Bougie en cire de colza, 180 g', r: ['incendie', 'clp', 'thermique', 'imite', 'petites'],
    a: ['Ne jamais laisser une bougie allumée sans surveillance.', 'Tenir hors de portée des enfants et des animaux.', 'Laisser au moins 10 cm entre deux bougies allumées.', 'Ne pas faire brûler près d’un objet qui peut prendre feu.', 'Couper la mèche à 5 mm avant chaque allumage.', 'Ne jamais éteindre la bougie avec un liquide.']
  },
  textile: {
    n: 'Textile', pl: 'Textile et couture', ex: 'Écharpe en laine mérinos', r: ['teinture', 'petites', 'cordons', 'etranglement', 'feu', 'sachet'],
    a: ['Tenir éloigné des flammes et des sources de chaleur.', 'Laver avant la première utilisation.', 'Ne convient pas aux enfants de moins de 36 mois : petites pièces, risque d’étouffement.']
  },
  cuir: {
    n: 'Cuir', pl: 'Maroquinerie', ex: 'Porte-cartes en cuir à tannage végétal', r: ['chrome', 'nickel', 'solidite', 'finitions', 'petites'],
    a: ['Ne pas dépasser la charge indiquée.', 'La couleur peut déteindre sur un vêtement clair ou humide.', 'Cesser l’utilisation en cas de réaction de la peau.']
  },
  bois: {
    n: 'Bois', pl: 'Objets en bois', ex: 'Planche à découper en hêtre', r: ['coupure', 'finitions', 'alimentaire', 'chute', 'feu'],
    a: ['Ne pas dépasser la charge indiquée.', 'Utiliser une fixation adaptée au mur et au poids de l’objet.', 'Tenir éloigné des flammes et des sources de chaleur.']
  },
  papier: {
    n: 'Papeterie', pl: 'Papeterie et illustration', ex: 'Carnet relié à la main', r: ['coupure', 'petites', 'finitions', 'sachet'],
    a: ['Tenir le sachet d’emballage hors de portée des enfants.', 'Ce produit n’est pas un jouet.']
  },
  deco: {
    n: 'Décoration', pl: 'Décoration', ex: 'Suspension murale en macramé', r: ['chute', 'feu', 'etranglement', 'petites', 'coupure', 'finitions'],
    a: ['Objet décoratif. Ce produit n’est pas un jouet.', 'Tenir éloigné des flammes et des sources de chaleur.', 'Suspendre hors de portée des jeunes enfants.']
  },
  autre: {
    n: 'Autre', pl: 'Autre création', ex: 'Votre création', r: ['coupure', 'petites', 'chute', 'feu', 'finitions', 'sachet'],
    a: ['Ce produit n’est pas un jouet.', 'Tenir éloigné des flammes et des sources de chaleur.']
  }
};

// Questions qui décident si l'outil suffit. stop = un autre texte s'applique d'abord.
const CHAMP = [
  { id: 'jouet', q: 'Est-ce un jouet, ou un objet dont un enfant de moins de 14 ans se servira pour jouer ?', stop: 1, oui: 'Les jouets ont leurs propres règles européennes : essais, marquage CE et dossier spécifique. Ce dossier ne les remplace pas. Rapprochez-vous d’un laboratoire spécialisé dans les jouets.' },
  { id: 'cosmetique', q: 'Est-ce un produit à appliquer sur le corps : savon, baume, parfum, maquillage ?', stop: 1, oui: 'C’est un cosmétique, encadré par le règlement (CE) n° 1223/2009. Il faut une évaluation de la sécurité par une personne qualifiée.' },
  { id: 'electrique', q: 'La création fonctionne-t-elle avec une prise, une pile ou une batterie ?', stop: 1, oui: 'Les produits électriques relèvent de règles propres, avec marquage CE. Ce dossier ne suffit pas pour les vendre.' },
  { id: 'bebe', q: 'Est-elle destinée à un bébé ou à un enfant de moins de 3 ans ?', stop: 1, oui: 'Les articles pour bébés, comme les attache-tétines ou les gigoteuses, ont des normes et des essais précis. Cet outil ne couvre pas ces exigences.' },
  { id: 'art', q: 'Est-ce une œuvre d’art originale, vendue comme telle ?', stop: 0, oui: 'Les œuvres d’art peuvent être en dehors du règlement. Vous pouvez quand même remplir ce dossier si votre pièce a aussi un usage courant.' },
  { id: 'export', q: 'La vendez-vous aussi hors de France ?', stop: 0, oui: 'Traduisez les avertissements dans la langue de chaque pays où vous vendez. Les documents produits ici sont en français.' }
];

const EXEMPLE = {
  id: 'exemple', exemple: 1, metier: 'ceramique', nom: 'Tasse Brume', ref: 'TAS-01', lot: '2026-11', date: '2026-11-20',
  desc: 'Tasse tournée à la main en grès, émaillée à l’intérieur et à l’extérieur. Contenance 25 cl.', mat: 'Grès blanc, émail blanc satiné sans plomb ajouté', dim: '8 × 9 cm, 280 g', usage: 'Boire des boissons chaudes ou froides à la maison', public: 'Adultes',
  champ: { jouet: 'non', cosmetique: 'non', electrique: 'non', bebe: 'non', art: 'non', export: 'non' },
  risques: {
    alimentaire: { s: 'ok', m: [0, 1, 3], n: 'Fiche de l’émail et rapport d’essai rangés dans le classeur « Émaux 2026 ».' },
    plomb: { s: 'ok', m: [0], n: '' },
    thermique: { s: 'ok', m: [0, 1, 2], n: 'Trois tasses testées par cuisson.' },
    coupure: { s: 'ok', m: [0, 1], n: 'Pied poncé après cuisson.' },
    chute: { s: 'ok', m: [0], n: '' }
  },
  avert: ['Ne pas utiliser une pièce ébréchée ou fendue.', 'Éviter les chocs thermiques. Ne pas passer du froid au très chaud.'],
  atelier: { nom: 'Camille Exemple', marque: 'Atelier Brume', adresse: '12 rue de l’Exemple\n35000 Rennes', email: 'bonjour@atelier-brume.example', tel: '' }
};
