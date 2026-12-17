# corentinbzy.github.io

Menu « Mes applis » de Corentin (appli installable, style sombre premium), publié par GitHub Pages depuis la branche `main` (racine) à l'adresse https://corentinbzy.github.io/.

- Chaque nouveau site va dans son propre dossier à la racine (`/nom-du-site/index.html`), et sera en ligne à `https://corentinbzy.github.io/nom-du-site/`.
- Ajouter une carte pour chaque nouveau site dans `index.html` : icône, nom, une ligne courte (affichée sur téléphone) et une phrase (affichée sur ordinateur seulement).
- Chaque appli doit avoir un bouton maison qui ramène à `/`.
- Sur téléphone, le menu s'utilise à la verticale (écran « Tournez votre téléphone » sinon).
- Noms de dossiers en minuscules, sans espaces ni accents.
- Cadence vit dans son propre dépôt (`CorentinBzy/cadence`) et est servi à `/cadence/` : ne pas créer de dossier `cadence/` ici, il masquerait ce site.
- Le site des votes des députés vit dans le dépôt `CorentinBzy/votes-deputes` (dossier `docs/`) et est servi à `/votes-deputes/` : même règle, pas de dossier `votes-deputes/` ici.
- Fichier `.nojekyll` à garder : les fichiers sont servis tels quels.
- Patrimoine (`/patrimoine/`) : suivi de patrimoine, comptes illimités. Données chiffrées sur l'appareil (mot de passe, AES-GCM, clé `patrimoine.enc` du localStorage), jamais dans le dépôt. Emprunts : capital restant calculé (montant, taux, durée, 1re mensualité).
- Synchro bancaire de Patrimoine : API Enable Banking (mode restreint gratuit, comptes perso reliés dans leur Control Panel, accord à renouveler ≤ 180 j). L'API refuse les appels directs du navigateur (pas de CORS), d'où un relais Cloudflare Worker (`patrimoine/relais/worker.js`, sans secret) : secrets EB_APP_ID, EB_PRIVATE_KEY, APP_TOKEN + stockage KV lié sous le nom `KV`. Redirect URL à déclarer chez Enable Banking : `https://<relais>/callback`. Adresse du relais et jeton saisis dans l'appli (réglage chiffré).
- Patrimoine : calculateur de frais Revolut X (Réglages). Taux par défaut 0,09 % au marché / 0 % à cours limité (grille du 17/12/2026), modifiables. Pas de prévision ni de conseil d'investissement (limite ferme).
- Test NIS 2 (`/nis2/`) : page unique « mon entreprise est-elle concernée ? » (formulaire : secteur, salariés, CA, bilan facultatif → bouton Valider → résultat ; voulu ainsi par Corentin, pas de questionnaire pas à pas ; sur ordinateur ≥ 900 px : 2 colonnes, formulaire à gauche, résultat + Sanctions + Contexte à droite, tout visible sans défiler) (essentielle / importante / non concernée), sans aucune donnée envoyée. Règles = seuils de la directive repris par la loi Résilience (adoptée le 15/12/2026, décrets à venir) : grande = ≥ 250 pers. ou CA > 50 M€ et bilan > 43 M€ ; moyenne = ≥ 50 pers. ou CA > 10 M€ et bilan > 10 M€. Grande + secteur hautement critique = essentielle ; moyenne, ou autre secteur critique = importante. DNS/registres/confiance qualifiée = essentielle quelle que soit la taille ; télécoms et confiance non qualifiée : cas particuliers. Collectivités renvoyées au test ANSSI. Chiffres affichés : ≈ 500 → ≈ 15 000 entités, sanctions 10 M€/2 % et 7 M€/1,4 %. À revoir quand les décrets sortent.
