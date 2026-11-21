# Cryptum by cue

Interface Next.js en français pour une arène d’échecs classiques (règles officielles), avec identité Cryptum, échiquier interactif, calcul des mises égales et affichage du prélèvement fixe de plateforme de 1,5 %.

## Structure du dépôt

- `app/` — interface App Router, styles globaux, page principale et composants de l’échiquier, du défilement/parallaxe, du portefeuille et des sons.
- `app/api/auth/siwe/` — création et vérification des défis de connexion wallet SIWE; `app/api/auth/session/` expose l’état de session.
- `app/api/matches/` — devis de mise et route de match en mode protégé; `app/api/health/` donne l’état de démonstration.
- `app/api/admin/settings/` et `app/admin/` — réglage administrateur de l’adresse destinataire, vide par défaut et activable explicitement.
- `lib/` — logique partagée de Polygon, SIWE, sessions, limitation de débit, disponibilité serveur et calcul des mises.
- `prisma/` — schéma de données PostgreSQL et migrations pour les réglages, sessions et nonces.
- `public/` — logos, images de l’arène et effets sonores du site.
- `test/` — tests de sécurité SIWE et tests d’intégration des routes.
- `package.json`, `package-lock.json`, `next.config.ts`, `postcss.config.mjs`, `tsconfig.json` — scripts, dépendances verrouillées et configuration Next.js/TypeScript.

## Démarrage local

```bash
npm install
npm run dev
```

Les fichiers d’environnement (`.env*`) ne sont volontairement pas inclus. Configurez les variables requises dans votre environnement local ou votre gestionnaire de secrets : `APP_ORIGIN`, `DATABASE_URL`, `REDIS_URL`, `POLYGON_RPC_URL`, `RATE_LIMIT_HASH_SECRET` et `ADMIN_CONFIG_TOKEN`, selon les fonctionnalités utilisées. Aucun secret n’est stocké dans ce dépôt.

L’interface de l’échiquier fonctionne localement. Les profils, adversaires, chiffres du lobby et montants affichés sont des données de démonstration. L’endpoint `POST /api/matches/quote` calcule le pot et les frais en unités entières USDC (6 décimales) sans effet de bord.

## Connexion wallet signée

La connexion utilise SIWE (EIP-4361) : le serveur crée un nonce CSPRNG de 32 octets, valable cinq minutes et utilisable une seule fois; le wallet signe le message, puis le serveur vérifie son contenu exact, l’adresse checksum, le domaine/URI, la chaîne Polygon (137) et la signature. Une validation réussie ouvre une session de 12 heures dans un cookie `HttpOnly`, `Secure`, `SameSite=Lax`; la base ne conserve que les empreintes SHA-256 du nonce et du jeton de session. Les sessions et nonces sont persistés dans PostgreSQL et le nonce est consommé atomiquement avec la création de session.

Configurez toujours `APP_ORIGIN` avec l’origine canonique exacte du site, staging compris; en local, utilisez par exemple `http://localhost:3000`, et en staging/production l’origine HTTPS exacte. Les routes SIWE échouent fermé si cette variable est absente ou invalide et ne dérivent jamais leur domaine de l’en-tête `Origin` reçu. En production, configurez également `DATABASE_URL`, `REDIS_URL` et un secret fort `RATE_LIMIT_HASH_SECRET`, puis exécutez `npm run db:generate` et `npm run db:migrate`. Les défis et validations sont limités par IP; les en-têtes IP doivent être nettoyés par le proxy de confiance. Redis peut être omis hors production. Les comptes de smart-contract wallet sont vérifiés via `POLYGON_RPC_URL` ou le RPC public Polygon par défaut. La signature SIWE authentifie seulement l’adresse : elle n’autorise aucun jeton et n’envoie aucune transaction.

Tout dépôt ou retrait futur d’USDC devra être un parcours distinct avec approbation explicite du wallet. Entre les matchs, « Confirmer » signifie uniquement accepter/disponibilité hors chaîne : aucun appel on-chain, popup wallet ni mouvement de fonds. Aucun transfert ni wagering réel n’est activé; les mises restent bloquées jusqu’à l’intégration et l’audit du contrat.

## État des flux d’argent réel

Le projet est prévu pour des mises égales en USDC sur Polygon et un prélèvement fixe de 1,5 %, mais aucun transfert réel n’est activé : il ne contient ni contrat `Cryptum.sol`, ni adresse d’un contrat de wagering déployé, ni ABI vérifiée, ni adaptateur de transactions on-chain pour les mises. PostgreSQL sert ici aux nonces et sessions SIWE, pas aux opérations de paiement; les contrôles AML et de géolocalisation ne sont pas intégrés. L’adresse USDC désigne le token, pas un contrat d’escrow Cryptum.

`POST /api/matches` refuse la création en ligne avec une réponse générique; `/api/health` ne révèle que l’état de démonstration et le fait que les mises réelles sont désactivées. Ne passez pas `WAGERING_ENABLED=true` avant d’avoir fourni et audité le contrat déployé et son ABI, relié le service de signature oracle à un KMS/HSM, configuré les contrôles AML, la politique géographique, le rate limiting distribué, les confirmations blockchain, le monitoring de solvabilité et les procédures de reprise. Le schéma de base est prévu pour l’historique de matchs, l’idempotence, les événements on-chain, les décisions géographiques, les décisions AML et les journaux d’audit — aucun workflow KYC n’est inclus.

Aucune clé privée, clé oracle ou transaction n’est présente dans le frontend.

## Règle de mise

Pour une mise `s` par joueur : pot `2s`, frais `pot × 15/1000`, paiement au gagnant `pot − frais`. Exemple : 5 USDC chacun → pot 10 USDC, frais 0,15 USDC, paiement net 9,85 USDC. Les devis sont des prévisualisations tant que l’intégration on-chain n’est pas fournie.

## Réglages administrateur

La page `/admin` permet à l’administrateur authentifié par `ADMIN_CONFIG_TOKEN` d’enregistrer l’adresse du portefeuille destinataire dans PostgreSQL. Les anciens paramètres d’environnement ou les anciennes valeurs de base ne sont pas repris : une migration ajoute un indicateur d’opt-in, faux pour tous les enregistrements existants. L’adresse est vide par défaut et n’est prise en compte qu’après une saisie explicite de l’administrateur. Les frais restent fixes à 1,50 % et ne peuvent pas être modifiés.

La mise à jour de l’adresse exige `ADMIN_CONFIG_TOKEN`, PostgreSQL et Redis; elle est soumise au rate limiting et enregistrée dans l’audit. Même après cela, les transferts restent désactivés : il manque toujours l’adresse et l’ABI vérifiée du contrat de wagering, son adaptateur et les contrôles de lancement. L’écran d’administration ne peut pas envoyer ou signer de transaction.

## Vérifications et limites

Les tests ciblés SIWE se lancent avec `npm run test:security`; le contrôle TypeScript avec `npm run typecheck`, et le build local avec `npm run build`. Les migrations PostgreSQL initiale et d’opt-in explicite du destinataire sont incluses. Après configuration de `DATABASE_URL`, lancer `npm run db:generate` puis `npm run db:migrate`. Aucune migration n’est appliquée à une base distante par le dépôt.

Le backend reste une base sécurisée de démonstration, pas un service multijoueur de production complet : matchmaking, transport temps réel autoritaire, oracle, anti-triche et opérations blockchain restent à intégrer. Aucun test de charge ni mesure de latence réseau n’est fourni. Les sons sont chargés à la demande après activation explicite; le mute et le volume zéro arrêtent immédiatement la lecture, et les échecs réseau peuvent être retentés.
