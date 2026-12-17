# corentinbzy.github.io

Menu « Mes applis » de Corentin (appli installable, style sombre premium), publié par GitHub Pages depuis la branche `main` (racine) à l'adresse https://corentinbzy.github.io/.

- Chaque nouveau site va dans son propre dossier à la racine (`/nom-du-site/index.html`), et sera en ligne à `https://corentinbzy.github.io/nom-du-site/`.
- Ajouter une carte pour chaque nouveau site dans `index.html` : icône, nom, une ligne courte (affichée sur téléphone) et une phrase (affichée sur ordinateur seulement).
- Chaque appli doit avoir un bouton maison qui ramène à `/`. Exception : Petite Série, destinée à des clients, ne doit contenir aucun lien vers le menu ni vers les autres applis.
- Sur téléphone, le menu s'utilise à la verticale (écran « Tournez votre téléphone » sinon).
- Noms de dossiers en minuscules, sans espaces ni accents.
- Cadence vit dans son propre dépôt (`CorentinBzy/cadence`) et est servi à `/cadence/` : ne pas créer de dossier `cadence/` ici, il masquerait ce site.
- Le site des votes des députés vit dans le dépôt `CorentinBzy/votes-deputes` (dossier `docs/`) et est servi à `/votes-deputes/` : même règle, pas de dossier `votes-deputes/` ici.
- Fichier `.nojekyll` à garder : les fichiers sont servis tels quels.
- Patrimoine (`/patrimoine/`) : suivi de patrimoine, comptes illimités. Données chiffrées sur l'appareil (mot de passe, AES-GCM, clé `patrimoine.enc` du localStorage), jamais dans le dépôt. Emprunts : capital restant calculé (montant, taux, durée, 1re mensualité).
- Synchro bancaire de Patrimoine : API Enable Banking (mode restreint gratuit, comptes perso reliés dans leur Control Panel, accord à renouveler ≤ 180 j). L'API refuse les appels directs du navigateur (pas de CORS), d'où un relais Cloudflare Worker (`patrimoine/relais/worker.js`, sans secret) : secrets EB_APP_ID, EB_PRIVATE_KEY, APP_TOKEN + stockage KV lié sous le nom `KV`. Redirect URL à déclarer chez Enable Banking : `https://<relais>/callback`. Adresse du relais et jeton saisis dans l'appli (réglage chiffré).
- Petite Série (`/petite-serie/`) : projet expérimental, dossiers de sécurité RSGP (règlement (UE) 2023/988) pour créateurs. Style clair propre au projet. Contenu métier dans `atelier/data.js`, adresse de contact et clé publique dans `config.js`. Clés d'accès signées ECDSA : la clé privée n'est jamais dans ce dépôt. Pour supprimer le projet : effacer le dossier et sa carte dans `index.html`.
