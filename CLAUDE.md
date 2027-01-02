# corentinbzy.github.io

Menu « Mes applis » de Corentin (appli installable, style sombre premium), publié par GitHub Pages depuis la branche `main` (racine) à l'adresse https://corentinbzy.github.io/.

- Chaque nouveau site va dans son propre dossier à la racine (`/nom-du-site/index.html`), et sera en ligne à `https://corentinbzy.github.io/nom-du-site/`.
- Ordre du menu, voulu par Corentin (01/01/2027) : en haut, côte à côte (`.haut`, cartes `.une`), Généalogie en premier puis Dépenses ; toutes les autres en dessous, en lignes compactes, sous « Pour apprendre et m'amuser ».
- Ajouter une carte pour chaque nouveau site dans `index.html`, dans `.grid` (en dessous) sauf demande contraire : icône, nom et une ligne courte. La phrase `<p>` n'est affichée que sur les grandes cartes, sur ordinateur.
- Chaque appli doit avoir un bouton maison qui ramène à `/`.
- Sur téléphone, le menu s'utilise à la verticale (écran « Tournez votre téléphone » sinon).
- Noms de dossiers en minuscules, sans espaces ni accents.
- Cadence vit dans son propre dépôt (`CorentinBzy/cadence`) et est servi à `/cadence/` : ne pas créer de dossier `cadence/` ici, il masquerait ce site.
- Le site des votes des députés vit dans le dépôt `CorentinBzy/votes-deputes` (dossier `docs/`) et est servi à `/votes-deputes/` : même règle, pas de dossier `votes-deputes/` ici.
- Fichier `.nojekyll` à garder : les fichiers sont servis tels quels.
- Patrimoine (`/patrimoine/`) : suivi de patrimoine, comptes illimités. Données chiffrées sur l'appareil (mot de passe, AES-GCM, clé `patrimoine.enc` du localStorage), jamais dans le dépôt. Emprunts : capital restant calculé (montant, taux, durée, 1re mensualité).
- Synchro bancaire de Patrimoine : API Enable Banking (mode restreint gratuit, comptes perso reliés dans leur Control Panel, accord à renouveler ≤ 180 j). L'API refuse les appels directs du navigateur (pas de CORS), d'où un relais Cloudflare Worker (`patrimoine/relais/worker.js`, sans secret) : secrets EB_APP_ID, EB_PRIVATE_KEY, APP_TOKEN + stockage KV lié sous le nom `KV`. Redirect URL à déclarer chez Enable Banking : `https://<relais>/callback`. Adresse du relais et jeton saisis dans l'appli (réglage chiffré).
- Patrimoine : calculateur de frais Revolut X (Réglages). Taux par défaut 0,09 % au marché / 0 % à cours limité (grille du 17/12/2026), modifiables. Pas de prévision ni de conseil d'investissement (limite ferme).
- Test NIS 2 (`/nis2/`) : page unique « mon entreprise est-elle concernée ? » (formulaire : secteur, salariés, CA, bilan facultatif → bouton Valider → résultat ; voulu ainsi par Corentin, pas de questionnaire pas à pas ; sur ordinateur ≥ 900 px : 2 colonnes, formulaire à gauche, résultat + Sanctions + Contexte à droite, tout visible sans défiler, vérifié en 1536×730 avec un résultat affiché ; mention drapeau UE + « Directive (UE) 2022/2555 · Loi Résilience » à droite sur la ligne du titre ; le formulaire est l'élément mis en avant (carte lumineuse), Sanctions et Contexte restent sobres, en gris, sans rouge ni orange ; palette « Union européenne » : bleu très profond #06122e et or #ffcc00, petit drapeau UE dans la mention « Directive (UE) » demandé par Corentin, avec la mention « Site indépendant, sans lien officiel avec l'Union européenne ni avec l'ANSSI » en bas de page à garder) (essentielle / importante / non concernée), sans aucune donnée envoyée. Règles = seuils de la directive repris par la loi Résilience (adoptée le 15/12/2026, décrets à venir) : grande = ≥ 250 pers. ou CA > 50 M€ et bilan > 43 M€ ; moyenne = ≥ 50 pers. ou CA > 10 M€ et bilan > 10 M€. Grande + secteur hautement critique = essentielle ; moyenne, ou autre secteur critique = importante. Cases « Cas particuliers » (repli, facultatif, libellés en mots simples avec exemples, ex. « avoir un site en .fr ne compte pas ») : DNS, registre de premier niveau, confiance qualifiée, administration centrale = essentielle quelle que soit la taille ; télécoms publics = essentielle si moyenne+, sinon importante ; confiance non qualifiée = essentielle si grande, sinon importante ; « seul fournisseur / impact majeur » = petite entreprise d'un secteur visé → « Désignation possible » par l'État. Collectivités renvoyées au test ANSSI. Chiffres affichés : ≈ 500 → ≈ 15 000 entités, sanctions 10 M€/2 % et 7 M€/1,4 %. À revoir quand les décrets sortent.

## Dépenses (`/depenses/`)

Calendrier des abonnements et des frais fixes : ce qui sera prélevé, combien, quel jour. Le dépôt est public : **aucun nom d'abonnement ni montant de Corentin en clair**, ni dans les fichiers, ni dans les messages de commit. Le code n'est jamais écrit dans le dépôt : le demander à Corentin.

- `donnees.js` : règles (mois, rythmes, fusion, chiffrement), partagées avec `outil.mjs`. `app.js` : affichage. `donnees.bin` : données publiées, chiffrées avec le code.
- Ce que Corentin change dans l'appli reste sur son appareil (`depenses.lignes` dans localStorage) et n'arrive jamais dans le dépôt. À chaque ouverture, l'appli y fusionne `donnees.bin` : champ par champ, le changement le plus récent gagne.
- Mettre à jour à sa demande : `git pull`, `CODE=… node depenses/outil.mjs ouvrir /tmp/depenses.json`, modifier, puis la même commande avec `fermer`, et publier. Une ligne qu'il a ajoutée lui-même n'y figure pas : ne pas la recréer (doublon), lui demander sa sauvegarde (Réglages) ou de la modifier dans l'appli.
- Une ligne : `id`, `type` (`abonnement`, `fixe`), `nom`, `montant`, `jour` (31 = dernier jour des mois courts), `tous` (1, 2, 3, 6 ou 12 mois), `mois` (un mois prélevé, si `tous` > 1), `pause`, `note`, `fin` (AAAA-MM-JJ, fin d'essai ou d'engagement). Le budget mensuel est aussi une ligne : `id` et `type` `budget`, `nom` `Budget`, `tous` 1, `montant`. Sans montant, jour ou mois, elle va dans « À vérifier ». Le total par mois répartit les dépenses non mensuelles et ignore les pauses.
- Logos (voulus par Corentin, plutôt que des initiales) : `logos.js` les reconnaît d'après le nom. C'est un catalogue large et public, qui ne doit pas dire ce que Corentin a : ne jamais y ajouter un logo juste après qu'il a pris un abonnement. Un logo manquant va dans sa ligne, champ `logo` (image en `data:image/…;base64,`, petite), donc chiffré. Sans logo : pictogramme pour les dépenses courantes, sinon l'initiale.
- Écran principal, voulu par Corentin (01/01/2027) : d'abord ce qui est **actif en ce moment** (chaque dépense une seule fois, avec son prochain prélèvement), puis le calendrier du mois en cours avec les logos. Pas de mois suivants ni de liste qui répète les prélèvements au-delà de 31 jours.
- **Avant de publier une modification du code** (`index.html`, `style.css`, `.js`) : `node depenses/outil.mjs version`. Sans ça, le navigateur peut mélanger pendant dix minutes d'anciens et de nouveaux fichiers, et la page s'affiche vide (arrivé le 01/01/2027).
- Ajouts validés par Corentin (01/01/2027) : coût par an, reste par mois (selon le budget saisi), lien « Comment résilier » dans la fiche (pages officielles dans `RESILIER` de `logos.js`, sinon recherche web), rappel d'agenda `.ics` pour une fin d'essai ou une échéance non mensuelle. « À vérifier » affiche aussi ces dates 7 jours avant. Ne pas surcharger : pas de graphiques, pas de conseils par IA.
- Pas de lien avec la banque. Design épuré : abonnements en ambre, frais fixes en bleu.

## Généalogie (`/genealogie/`)

Arbre de la famille, partagé par lien : `https://corentinbzy.github.io/genealogie/#CODE`. Le dépôt est public et l'arbre cite des personnes vivantes. **Règle absolue : aucun nom, date ou lieu de la famille en clair**, ni dans les fichiers, ni dans le menu, ni dans les messages de commit. Le code famille n'est jamais écrit dans le dépôt : le demander à Corentin.

Le code est lisible, les données sont chiffrées à part :

- `index.html` (squelette), `style.css`, et un fichier par sujet : `app.js` (entrée et onglets), `commun.js` (données et ce qui s'en déduit), `gestes.js` (déplacer, zoomer), `eventail.js` et `arbre.js` (onglet Arbre), `actes.js`, `dates.js`, `lieux.js` (et `projection.js`, partagée avec `outil.mjs`), `recit.js`, `classements.js` (métiers et prénoms), `parcours.js` (film sur la carte), `fiche.js`. Pas de bibliothèque, pas de compilation.
- `donnees.bin` : toutes les données, chiffrées avec le code famille.
- `fichiers/*.bin` : images d'actes, photos et fond de carte, chiffrés un par un avec la clé rangée dans `reglages.json`, et chargés à la demande.

### Modifier les données

```
git pull
CODE=… node genealogie/outil.mjs ouvrir /tmp/genea     # écrit les données en clair, hors du dépôt
# modifier les fichiers de /tmp/genea
CODE=… node genealogie/outil.mjs fermer /tmp/genea     # vérifie, puis rechiffre donnees.bin
```

`fermer` refuse si une vérification échoue (`verifier` les lance seules) ou si un autre fil a publié depuis l'ouverture : dans ce cas, `git pull`, rouvrir dans un autre dossier et y reporter ses modifications. Ne jamais fusionner `donnees.bin` à la main.

Un fait ne s'écrit qu'une fois. Les dates, les lieux, la carte, les frères et sœurs, l'arbre et les couleurs s'en déduisent :

- `personnes.json` : `nom`, `court` (« Prénom|Nom »), `niveau`, `pere`, `mere`, `naissance`, `deces`, `metier`, `histoire`, `sources`, `photo`, `faits`, `sexe` (« F » seulement pour une femme qui n'est la mère de personne dans l'arbre ; les mères sont reconnues seules).
- `couples.json` : `pere`, `mere`, `mariage`, `enfants` dans l'ordre (identifiant, ou simple texte pour quelqu'un sans fiche), `complet` si la fratrie est sûre.
- Un événement (`naissance`, `deces`, `mariage`, ou une ligne de `faits` avec `texte`) : `date`, `lieu`, `note`, et sa preuve : `source` (identifiant) ou à défaut `niveau`. Un fait avec une date va dans Dates, avec un lieu dans Lieux. Le site n'écrit « acte lu » sur un événement que si sa `source` est un acte : la renseigner dès qu'on la connaît.
- Niveaux : `acte` (acte réellement lu), `releve`, `famille`, `hypothese`.
- `sources.json` : `type` (`acte`, `releve`, `document`, `famille`), `titre`, `url`.
- `actes.json` : `source`, `titre`, `date`, `lieu`, `texte`, `image`, `cadrage` ([x, y, largeur, hauteur] de la vignette dans l'image, en 4/3, facultatif). Sans `image`, la vignette affiche « Image à ajouter ».
- `lieux.json` : une ligne par commune (région et GPS). Une commune nouvelle s'ajoute là, la carte suit : `fermer` dessine seul son contour (télécharge les communes de France, IGN 2018, et refait les fichiers du département, rangés dans `fonds`, à publier avec le reste). Ne pas écrire dans `fonds` à la main.
- `metiers.json` : `types`, chacun avec `nom` et `personnes` rangées de la plus à la moins prestigieuse (c'est le seul endroit où changer cet ordre). Toute personne qui a un `metier` y figure une seule fois, sous le premier métier cité ; `horsCompte` : hors des pourcentages (étudiant). `fermer` refuse un oubli.
- `parcours` (dans une personne, facultatif) : les étapes de sa vie dans l'ordre, jouées en film sur une carte dans sa fiche. Chacune : `date` (texte affiché), `an` (nombre, absent si la date est inconnue), `lieu` (commune de `lieux.json`, ou autre lieu avec `gps` ; absent si inconnu), `texte`, `source`, et `niveau` (`deduction`, `hypothese`, `famille`) si la source ne prouve pas l'étape. Fond de carte : `monde` dans `lieux.json` (Atlantique, Europe et Amérique ; Natural Earth, domaine public).
- `recit.md` : `## titre`, paragraphes, `[nom](identifiant)` pour ouvrir une fiche. Sous chaque paragraphe, `> source, source`, puis si besoin `> déduction : …`. Les années citées doivent se trouver dans les fiches liées ou les sources.
- `a-trouver.md` : les pièces à chercher, affichées sous les actes. Les questions à la famille vont dans le document Claude dédié, pas ici.
- `reglages.json` : titre, personne de départ, couleurs par nom (facultatives), `prenomsComposes` (prénoms qui en forment un seul avec le suivant), clé des fichiers.

Ajouter une image : la recadrer sur l'acte seul, en `.webp`, puis `node genealogie/outil.mjs ajouter /tmp/genea acte.webp` ; mettre le nom affiché dans `image` (acte) ou `photo` (personne). Photo d'une personne vivante : seulement avec son accord.

### Voulu par Corentin

- Cinq onglets : Arbre, Actes, Dates, Lieux, Récit. Code léger et facile à modifier.
- Arbre : Éventail ou Arbre au choix (gardé sur l'appareil dans `genea-vue`), avec zoom et plein écran. Fluidité et lisibilité d'abord : un nom ne déborde jamais de sa case et reste caché tant qu'il ferait moins de 7 px à l'écran ; à vérifier avec plus de générations qu'aujourd'hui.
- Forme Arbre seulement : les frères et sœurs de la personne de départ, leur conjoint et leurs enfants sont dessinés en bas, d'après `couples.json`. Pas dans l'éventail.
- L'éventail est l'élément le plus important : il tient en entier dans le premier écran, sans défiler.
- Métiers et prénoms : deux boutons à droite de l'arbre, sobres, sans prendre le pas sur lui. Au clic, le classement en grand, filtrable (tout, paternel, maternel ; pour les prénoms, aussi masculins ou féminins), puis les noms. Métiers : du plus au moins prestigieux. Prénoms : seulement le premier de chaque fiche (`nom`), prénoms composés gardés entiers (`prenomsComposes`) ; rien à saisir.
- Fiche : « Afficher dans l'arbre » ouvre la forme Arbre, fait ressortir la lignée et estompe le reste ; pour quelqu'un qui n'est pas un ancêtre direct, son plus proche parent dessiné.
- Parcours : dessiné par le site, jamais un fichier vidéo ; ce qui n'est pas prouvé reste en pointillés.
- Lieux : en zoomant, chaque région se divise seule en communes, partout, sans avoir à toucher un numéro ; seules les bulles qui se chevauchent restent groupées.
- Actes : recherche et vignettes sans texte explicatif ; il n'apparaît que dans la visionneuse (à droite, dessous sur téléphone). « Télécharger l'acte » enregistre l'image en JPEG, nommée d'après le titre et l'année (menu de partage sur iPhone et iPad).
- Récit : rien qui ne soit dans les données sourcées, et toute déduction signalée.
- Le bouton maison n'apparaît que si l'appli a été ouverte depuis le menu, pour que la famille n'arrive pas sur les autres applis.
- Changer de code invalide les anciens liens. Une modification du code du site peut mettre dix minutes à arriver (cache de GitHub Pages).

## Partitions (`/transposition/`)

Bibliothèque de partitions pour la grand-mère de Corentin, surtout sur son téléphone : chercher un morceau, choisir la tonalité, imprimer ou enregistrer le PDF. Très simple, gros boutons, aucun mot technique. Partagée par lien : `https://corentinbzy.github.io/transposition/#CODE`.

- Fonctionnement choisi par Corentin (01/01/2027) : il donne les photos, Claude lit la partition **une seule fois** dans un fil, puis elle est disponible dans toutes les tonalités, gratuitement. Pas de clé API payante dans le site.
- **Ajouter une partition : suivre `transposition/LIRE.md`.** `decouper.py` prépare les photos (redresse, agrandit chaque système) ; erreurs mesurées notées dans LIRE.md.
- Nouveaux dépôts : vérifiés une fois par jour par la tâche planifiée « Partitions » (voir LIRE.md, « Passage automatique »).
- Le dépôt est public et des partitions peuvent être protégées : rien en clair (ni titre, ni notes, ni photo), ni dans les fichiers, ni dans les messages de commit. Le code n'est jamais écrit dans le dépôt.
- `partitions.bin` : la bibliothèque chiffrée. `coffre.js` : chiffrement, partagé avec `outil.mjs`. `musique.js` : transposition exacte (décalage de lettres et de demi-tons, armure comprise) et contrôle des temps par mesure. `rendu.js` : gravure ABCJS, feuilles A4, PDF. `app.js` : bibliothèque et affichage. `lib/` : ABCJS 6.7.3 (MIT), copié tel quel, chargé après la liste (réseau lent).
- « Je dépose ma partition » (voulu par Corentin, 01/01/2027) : `depot.js` envoie les photos dans le dépôt privé `CorentinBzy/partitions-a-lire`, par l'API GitHub. Le jeton (limité à ce seul dépôt, Contents en écriture) est saisi par Corentin dans l'appli (« Régler le dépôt », qui accepte aussi le lien partagé entier, car l'appli installée sur iPhone ne partage pas la mémoire de Safari ; visible seulement depuis le menu, et seulement sans clé ou si GitHub la refuse) et voyage dans le lien partagé : `#CODE~JETON`. Jamais dans ce dépôt public. Sans jeton, le bouton n'apparaît pas.
- Corriger (voulu par Corentin, 02/01/2027) : toucher une mesure, elle s'affiche en grand (`corriger.js`), changer hauteur, signe ou durée d'une note, confirmer une mesure orange, ou expliquer l'erreur en mots. Enregistré dans le dépôt privé, dans la tonalité d'origine, visible par tous ceux qui ont le lien avec clé. `notes.js` : repère et remplace les notes dans l'ABC ; une correction ne peut contenir que des notes bien écrites. Suite à donner : LIRE.md.
- Limite : 20 partitions par jour, tous utilisateurs confondus (dossiers du jour dans `a-lire/` et `lues/`), vérifiée à l'ouverture du dépôt et à l'envoi. Au-delà, message chaleureux pour la famille et les amis. Nombre, message et téléphone de Corentin : `reglages.json` du dépôt **privé**, jamais ici.
- Écran d'une partition (voulu par Corentin, 02/01/2027) : titre avec le compositeur, pas dans le bandeau ; petits boutons avec libellé sur une seule rangée (Imprimer, PDF, Préférée, Corriger) ; pages à la suite, sans rien entre elles. Passages à vérifier : colonne fixe à droite sur ordinateur (≥ 1000 px) ; sur téléphone, pastille et panneau en bas, ouvert aussi en touchant une mesure orange.
- Transposer (voulu par Corentin, 02/01/2027) : boutons « −1 », « −0,5 », « Ton original », « +0,5 », « +1 », sans le mot « ton » ; les clics s'ajoutent, jusqu'à une octave ; signes + et − sans « plus haut / plus bas ». Les boutons ne bougent pas pendant qu'on clique. Choix direct de la tonalité gardé, avec à côté l'écart avec l'original en pastille bordeaux (« +1,5 ton », toujours à virgule, jamais ½), absente dans le ton original.
- Tonalité écrite en petit en haut à gauche de chaque feuille transposée, à l'écran, à l'impression et dans le PDF (voulu par Corentin, 02/01/2027) ; rien sur l'original. C'est la tonalité réelle, pas celle de l'armure.
- Accueil (voulu par Corentin, 02/01/2027) : épuré, intuitif pour la personne qui dépose. Sous « Je dépose ma partition », une petite barre à deux onglets, « Prêtes » et « En attente » (déposées, pas encore recopiées), sans chiffre à côté (il prêtait à confusion), puis la recherche avec le rangement en petit menu sur la même ligne ; pas de gros boutons de tri. Après un dépôt, retour sur « En attente ». Sans clé de dépôt, pas d'onglets.
- Rangement : recherche (titre ou compositeur, sans tenir compte des accents), par compositeur, par titre, plus récentes, préférées en haut. Sous chaque titre, seulement le nombre de pages (« 3 pages », voulu par Corentin, 02/01/2027), et le compositeur si la liste n'est pas rangée par compositeur. Préférées et dernière tonalité choisie restent sur l'appareil.
- La tonalité réelle est écrite à la lecture, pas déduite de la seule armure (éditions anciennes). Les passages douteux sont listés et en orange à l'écran, en noir sur le papier.
- Aspect voulu par Corentin : bandeau bordeaux, « Je dépose ma partition » en or pour s'en détacher, mode sombre selon l'appareil avec la partition toujours sur feuille claire (impression et PDF sur blanc). Flèche de partage en haut à droite, visible pour tous (voulu par Corentin le 02/01/2027, en connaissance du risque : le lien contient la clé du dépôt). À l'appui : petite pression transparente et fluide, puis brève coche si le lien est copié ; pas de bandeau dans la page.
- Changer de code : `ouvrir` avec l'ancien, supprimer `partitions.bin`, `fermer` avec le nouveau. Les anciens liens demandent alors le nouveau code, une fois par appareil ; la clé du dépôt est gardée.
- Bouton maison seulement si l'appli est ouverte depuis le menu.
- **Avant de publier une modification du code** : `node transposition/outil.mjs version`.
