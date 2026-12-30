# Cadence pour Chrome

1. Exécuter `npm run extension:local` à la racine du projet.
2. Démarrer le site et PostgreSQL avec `npm run local`. Se connecter sur http://127.0.0.1:3000 dans le même profil Chrome. Les comptes locaux sont séparés de la production.
3. Dans `chrome://extensions`, activer le mode développeur puis charger le dossier non empaqueté `release/chrome-local`. Actualiser les onglets Cadence déjà ouverts puis épingler l’extension.
4. Utiliser le bouton coloré pour un ajout rapide ou le bouton + pour une quantité libre. Faire défiler pour les suivis hebdomadaires.

Dans le menu **+**, choisir **Raccourci**, saisir la quantité puis cliquer sur **Enregistrer**. Cette préférence est liée au suivi dans PostgreSQL. Elle revient à la suggestion initiale avec **Rétablir** ou lors d’un changement d’unité. **Saisie unique** enregistre uniquement une entrée.

Après modification, reconstruire le dossier et actualiser l’extension. La commande `npm run test:extension` utilise le port 17391, un profil Edge isolé et une base temporaire.

## Synchronisation

La fenêtre React demande au service worker de charger les suivis et les saisies depuis lundi à chaque ouverture ou actualisation. Le navigateur transmet le cookie de session à Cadence. Aucune copie des identifiants ou des suivis n’est enregistrée dans le stockage de l’extension.

Après un ajout confirmé, le script de contenu prévient les onglets Cadence pour qu’ils relisent leurs propres données. En cas de doute après une coupure réseau, actualiser avant de saisir à nouveau.

## Publication

`npm run extension` cible webcadence.app dans `release/chrome`. Déployer les changements API et web avant usage. Installer une seule variante à la fois, car la clé publique du manifeste fixe le même identifiant pour les deux. Avant publication sur le Chrome Web Store, aligner la clé et l’origine autorisée dans api/auth.ts sur l’identifiant attribué par le store, puis relancer les tests avec cet identifiant.
