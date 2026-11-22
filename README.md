# Cryptum Chess

Cryptum Chess est un prototype web d’échecs classiques. Le dépôt présente une interface et des interactions de démonstration ; il ne constitue pas une plateforme de jeu ou de mise en production.

## À propos de Cryptum

Cryptum est le concept d’une arène d’échecs en tête-à-tête. La vision future est un duel 1v1 en USDC sur Polygon, avec une mise égale de chaque côté, des frais de plateforme fixes de 1,5 % et aucune exigence KYC selon le brief du projet. **Dans l’état actuel du dépôt, ces matchs et flux financiers ne sont pas actifs.**

### Ce que montre la démo

- **Échecs classiques uniquement.** L’échiquier 8 × 8 s’appuie sur `chess.js` pour les coups légaux et les états de partie standard, dont échec, mat, partie nulle et promotion. Les six pièces classiques (pion, cavalier, fou, tour, dame et roi) sont dessinées en SVG avec des dégradés et un aspect cristallin. La partie est locale : aucun adversaire distant ne joue.
- **Formats d’entraînement.** Bullet (1 minute), Blitz (3 minutes) et Rapide (10 minutes) règlent les horloges locales. Les profils, adversaires, classements, tournois et chiffres présentés dans l’interface sont des éléments de démonstration ; choisir un format ou afficher une prévisualisation ne crée pas de match en ligne.
- **Prémouvement et plein écran.** Un prémouvement peut être préparé puis exécuté s’il reste légal après le coup adverse joué sur l’échiquier local. Le plein écran utilise l’API du navigateur avec un mode de remplacement dans la page si elle n’est pas disponible.
- **Puzzles et XP locaux.** La démo propose jusqu’à trois puzzles par joueur local et par jour ; un puzzle résolu rapporte **10 XP**. Le suivi est stocké dans le navigateur, pas validé par le serveur : le quota et les XP peuvent être perdus ou modifiés et ne sont pas fiables comme progression par compte. L’XP est la seule récompense des puzzles ; ils ne donnent ni jeton ni USDC.
- **Audio.** Des effets sonores accompagnent les événements de jeu comme les coups, captures, échecs, mats, promotions et nulles. Le son est désactivé par défaut ; l’utilisateur peut l’activer, régler le volume ou le couper. Les fichiers de sons financiers présents dans les ressources ne signifient pas que des transactions existent.
- **Direction visuelle et accueil.** L’interface mêle verre dépoli, tons bleutés et accents cyan/glacier. L’accueil raconte le concept au défilement avec un effet parallaxe et des visuels d’échiquier en verre ; la bannière Cryptum officielle n’apparaît qu’à l’étape visuelle finale.
- **Aides d’accessibilité présentes dans le code.** L’échiquier peut être parcouru au clavier (flèches, Début/Fin et combinaisons Ctrl+Début/Ctrl+Fin), les changements d’état sont annoncés, des commandes portent des noms accessibles, et le focus clavier est visible. Les fenêtres gèrent le focus et Échap ; l’accueil tient compte de `prefers-reduced-motion`. Il s’agit de fonctions repérées dans le code, pas d’une déclaration de conformité à une norme.

### État des mises et portée future

Les montants affichés sont des **prévisualisations**. Le calcul local et `POST /api/matches/quote` peuvent illustrer la répartition d’une mise égale avec le taux fixe de 1,5 % : par exemple, 5 USDC chacun donnent un pot théorique de 10 USDC, des frais de 0,15 USDC et un gain net théorique de 9,85 USDC. Ce calcul ne réserve pas d’argent et ne déclenche pas de transaction.

Les éléments suivants sont désactivés ou absents : matchmaking réel, mises réelles, dépôts, retraits, règlement de matchs et tout mouvement de fonds. La route de création de match refuse les matchs en ligne en mode démo. Aucun contrat d’escrow/wagering Cryptum déployé, aucune ABI vérifiée et aucun adaptateur de transaction on-chain ne sont fournis ; aucun audit on-chain n’est inclus. L’adresse du portefeuille destinataire est vide par défaut et ne doit être renseignée qu’explicitement par un administrateur. La configuration administrateur ne rend pas les transferts actifs. Une éventuelle confirmation de disponibilité entre deux matchs est une action sur le site, sans signature wallet et sans transfert.

Pour toute évolution financière future, chaque dépôt, retrait ou autre transaction USDC devra être une opération distincte, avec sa propre approbation et signature de transaction dans le wallet. La connexion SIWE décrite ci-dessous ne remplace jamais cette autorisation financière.

### Connexion wallet SIWE — authentification seulement

Le dépôt contient des routes de connexion par SIWE (EIP-4361) pour Polygon, chaîne **137**. Le message SIWE sert à prouver le contrôle d’une adresse et ouvrir une session ; il ne donne pas d’approbation de jeton, n’autorise pas de paiement et n’envoie aucune transaction. Le code prévoit un nonce aléatoire à usage unique, une expiration de cinq minutes et une session de douze heures. Les empreintes du nonce et du jeton de session sont conservées en base, pas leurs valeurs brutes.

La présence de ces routes dans le dépôt ne prouve ni qu’une signature wallet réelle a été testée, ni que le parcours est activé en production. Le backend SIWE doit être déployé et configuré sur un environnement serveur compatible avec Next.js/Node, avec son origine, sa base et ses services nécessaires. **GitHub Pages est désactivé** pour ce dépôt et ne peut pas exécuter ces routes serveur.

## Architecture

- `app/` — interface Next.js App Router, page d’arène, composants d’échiquier, pièces, accueil parallaxe, connexion wallet et audio, ainsi que styles globaux.
- `app/api/auth/siwe/` et `app/api/auth/session/` — routes serveur de défi SIWE, vérification et session.
- `app/api/matches/` — données de présentation, prévisualisation des mises et création de match refusée en mode démo ; `app/api/health/` expose l’état de démonstration.
- `app/admin/` et `app/api/admin/settings/` — interface et route de configuration administrateur. L’adresse destinataire reste vide jusqu’à une configuration explicite ; les frais demeurent fixés à 1,5 %.
- `lib/` — logique SIWE, paramètres Polygon, calculs arithmétiques de prévisualisation, disponibilité serveur, rate limiting et configuration.
- `prisma/` — schéma PostgreSQL et migrations pour sessions/nonces SIWE et données de configuration. Le schéma prévoit également des entités de match et de suivi, mais cela ne signifie pas qu’un matchmaking ou des paiements sont opérationnels.
- `public/` — logos, images de l’accueil et fichiers audio.
- `test/` — tests ciblés de sécurité SIWE et d’intégration des routes.

La pile utilise Next.js, React, TypeScript, `chess.js`, `viem` et Prisma. Les routes d’API s’exécutent côté serveur ; une publication statique seule ne fournit pas le backend nécessaire.

## Démarrage local

Prérequis : Node.js et npm. Depuis la racine du dépôt :

```bash
npm install
npm run dev
```

Ouvrez ensuite `http://localhost:3000`. L’interface et l’échiquier d’entraînement sont destinés à la démonstration locale. Les routes SIWE nécessitent un serveur configuré et une base PostgreSQL ; elles ne deviennent pas fonctionnelles simplement parce que la page s’affiche.

Pour configurer les routes serveur, définissez les variables requises dans un fichier local ignoré par Git, par exemple `.env.local`, ou dans le gestionnaire de secrets de l’hébergeur :

- `APP_ORIGIN` — origine canonique exacte du site (en local, `http://localhost:3000`).
- `DATABASE_URL` — base PostgreSQL pour les nonces, sessions et paramètres.
- `REDIS_URL` et `RATE_LIMIT_HASH_SECRET` — rate limiting distribué ; requis en production pour les routes concernées.
- `POLYGON_RPC_URL` — RPC Polygon, notamment pour la vérification de certains wallets contractuels.
- `ADMIN_CONFIG_TOKEN` — protection des réglages administrateur.

En local, après configuration de `DATABASE_URL`, les commandes Prisma sont :

```bash
npm run db:generate
npm run db:migrate
```

Ne commitez jamais `.env.local`, de clé privée, de jeton ou de secret. Aucun secret n’est fourni dans le dépôt. En production, configurez une origine HTTPS exacte et les services serveur nécessaires ; le rate limiting doit être pris en charge par Redis. Le backend SIWE doit être hébergé séparément de GitHub Pages.

## Commandes de vérification

```bash
npm run test:security
npm run typecheck
npm run build
npm start
```

Ces commandes sont les scripts disponibles ; leur présence ne signifie pas qu’une connexion wallet réelle, un flux financier ou un contrat on-chain a été testé ou activé.
