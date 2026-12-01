# 🕵️ Bot WhatsApp — L'Imposteur

![deploy](https://github.com/CedricEpadie/imposteurBot/actions/workflows/deploy.yml/badge.svg)

Bot autonome (Baileys), prévu pour tourner dans **Docker** (recommandé) ou directement avec Node + pm2. Préfixe par défaut : `/`.
Mise en production complète (Docker, migration, CI/CD GitHub, alertes) : **[docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md)**.

## Démarrage rapide avec Docker (recommandé)

```bash
cp .env.example .env && nano .env      # PREFIX, ADMIN_NUMBERS, STATE_KEY…
docker compose build
docker compose run --rm bot            # 1re connexion : scanne le QR code, attends « ✅ Bot connecté », puis Ctrl+C
docker compose up -d                   # lancement permanent (redémarrage automatique)
docker compose logs -f                 # journaux
```

Variante sans QR : renseigne `PAIRING_NUMBER` dans `.env` (ex. `237600000000`) et lis le code de jumelage dans `docker compose logs -f`.
Le QR se scanne avec le téléphone du bot (WhatsApp → Appareils connectés → Connecter un appareil).

| Commande | Effet |
|---|---|
| `docker compose up -d --build` | démarre ou met à jour le bot |
| `docker compose ps` | état (`healthy` = connecté à WhatsApp) |
| `docker compose logs -f` | journaux en direct (`Ctrl+C` pour quitter, le bot continue) |
| `docker compose restart` | redémarre |
| `docker compose down` | arrête (les données restent dans le volume) |

## Sans Docker (Node + pm2)

Node.js **≥ 22.13** requis.

```bash
npm ci
cp .env.example .env
npm run dev          # 1re connexion au premier plan (QR) ; Ctrl+C après « ✅ Bot connecté »
npm start            # lancement en arrière-plan avec pm2 (installé avec le projet, hors image Docker)
npm run status       # état     |  npm run logs  # journaux  |  npm run restart / stop / delete
npx pm2 startup      # redémarrage automatique au boot : copie la commande sudo affichée, puis :  npm start && npx pm2 save
```

## Déploiement : ce qu'il faut savoir

- La base SQLite `node:sqlite` est intégrée à Node ; l'avertissement « experimental » au démarrage est sans conséquence.
- Garde `auth/` (`AUTH_DIR`) **et** `data/` (`DATA_DIR`) sur un **volume persistant** : sans `auth/`, il faut rescanner le QR ; sans `data/`, les scores, les parties en cours et les mots ajoutés sont perdus. Avec Docker, c'est le volume `imposteur-data`.
- **Une seule instance** par session WhatsApp (sinon déconnexions en boucle) : ne lance jamais Docker, pm2 et `npm run dev` en même temps.
- Si WhatsApp invalide la session (401), le bot en garde une copie, supprime `auth/` et réaffiche un QR / code (dans les journaux).
- **Alertes** : si `ADMIN_NUMBERS` est défini, les admins reçoivent un message privé au démarrage, au retour après une coupure d'au moins 10 min et si la sauvegarde quotidienne échoue. `HEALTHCHECK_URL` (Uptime Kuma, Healthchecks.io…) prévient aussi si le serveur entier tombe.

## Équité : l'hébergeur du bot peut-il voir les rôles ?

Trois modes d'envoi, au choix avec `ROLE_DELIVERY` dans `.env` :

| Mode | Ce que reçoit le joueur | Protection côté bot |
|---|---|---|
| `image` | carte à **vue unique** (une seule ouverture, sur téléphone) | le téléphone du bot ne peut pas la rouvrir |
| `photo` (défaut) | image normale | supprimée pour tout le monde après `ROLE_SELF_DESTRUCT` s (90 par défaut) |
| `text` | message texte | supprimé pour tout le monde après `ROLE_SELF_DESTRUCT` s (90 par défaut) |

Dans tous les modes, la conversation privée est **effacée côté bot** quelques secondes après l'envoi (`WIPE_DM_CHAT=true`)
et le bot n'écrit jamais les rôles dans ses logs. Un joueur qui a raté son message tape `/imposteur mot` en privé pour en recevoir un nouveau.

**Choisir le bon mode** : tape `/imposteur test` dans le groupe. Le bot envoie en privé 3 messages de test (A = vue unique,
B = photo, C = texte) et indique ce que WhatsApp a accepté. Regarde lesquels sont réellement arrivés, puis règle `ROLE_DELIVERY`.
La vue unique est la plus discrète, mais elle n'est pas livrée sur tous les comptes (c'est le cas si le test A n'arrive pas) : le mode par défaut est donc `photo`.
Pour renforcer `photo`, raccourcis `ROLE_SELF_DESTRUCT` (par exemple 45 s).

Limites honnêtes : celui qui contrôle le serveur et le code pourrait modifier le programme pour afficher les rôles.
La protection couvre ce que l'on voit sur le téléphone du bot, pas un hébergeur malveillant.
Conseils : utilise un **numéro dédié** au bot et joue avec ton compte habituel.

Les cartes utilisent des polices système : sur un serveur minimal, installe-en une (`sudo apt install fonts-dejavu-core`).

## Déroulement (6 phases avec décomptes)

1. **Salle d'attente** : rappels à 60 s, 30 s, 10 s ; démarrage immédiat si la salle est pleine.
2. **Distribution** : barre de progression modifiée en direct, joueur par joueur ; signalement des envois échoués.
3. **Indices** : ordre de passage annoncé, « C'est à @x » + « Ensuite : @y », décompte (20 / 10 / 5 s),
   chaque indice est annoncé aussitôt, les oublis sont signalés, récap à la fin de chaque tour.
   Règles : **un seul mot** (une phrase est refusée : « L'indice en un mot pas de phrase ! »), **pas son propre mot secret**,
   **pas l'indice déjà donné par un autre joueur**. Un indice refusé ne fait pas perdre de temps : le décompte continue.
4. **Débat** : **tableau des indices en image** (un joueur par ligne, un tour par colonne, éliminés barrés), rappels de temps.
5. **Vote** : on vote en **mentionnant (@)** le suspect, un seul @ par message (répondre à un message ne vote pas) ; chaque vote est notifié (sans révéler le suspect), qui reste à voter, fin anticipée quand tout le monde a voté, dépouillement détaillé.
6. **Verdict** : dernière chance de l'imposteur avec décompte, révélation des mots, **points de la partie**, **classement de la session** et récap des indices.

### Format de la partie (choix du lanceur)

À l'ouverture, le bot pose la question dans le groupe ; le **lanceur** répond par un chiffre (ou `/imposteur format 1|2`) :

1. **Un seul imposteur** : un seul vote, la partie est jouée.
2. **Plusieurs imposteurs / manches** : à chaque manche (indices → débat → vote) le joueur le plus accusé est **éliminé** et son rôle révélé,
   jusqu'à ce qu'il reste **3 joueurs**. Dès **8 joueurs**, il y a **2 imposteurs**. Les civils gagnent s'ils démasquent tous les imposteurs
   (le dernier démasqué a sa dernière chance de deviner le mot) ; les imposteurs gagnent s'il reste 3 joueurs avec au moins un imposteur.
   Il faut au moins 4 joueurs, sinon on joue en un seul vote. Une égalité n'élimine personne : on passe à la manche suivante.

### Points

| Événement | Points |
|---|---|
| Un civil vote pour un imposteur (à chaque vote) | +1 |
| Victoire des civils (chaque civil) | +2 |
| Imposteur gagnant (chaque imposteur encore en jeu) | +3 |
| Imposteur démasqué qui devine le mot | +2 en plus |

Le bot affiche les points de chaque manche (format 2) et, à la fin, les points de la partie et le total de chaque participant.
Les scores sont **hebdomadaires** (voir v1.11) : `/top` = la semaine, `/top global` = depuis le début ; `/stats [@joueur]` = la semaine, `/stats global` = depuis le début.
Les barèmes sont dans `src/config.js` (`scoring`).

### Identité visuelle (une seule charte)
Toutes les images (cartes de rôle, tableau des indices, règles de `/regles`, graphique du dépouillement, bilan de fin de partie, `/imposteur etat`) sont dessinées avec `src/render/theme.js` (palette, police, largeur) et `src/render/kit.js` (titres, lignes, pastilles, barres, signature). Pour changer l'apparence de tout le jeu, modifier `theme.js`. Chaque image a un repli texte si `sharp` est absent ou si le rendu échoue (`sayVisual`).

### Pseudos et polices embarquées
Le dossier `fonts/` contient DejaVu Sans (police de la charte) et GNU Unifont (secours pour presque tout Unicode) : les pseudos en alphabets rares, en lettres décoratives, en emojis ou en CJK s'affichent même sur un serveur sans ces polices. Au démarrage, `render/svg.js` crée une configuration fontconfig privée qui ajoute ce dossier. `cleanName` (game/players.js) normalise les lettres décoratives (𝐃𝐄𝐍𝐄𝐌 → DENEM) et retire invisibles et accents empilés ; un pseudo vide devient son numéro.

### Vocabulaire singulier / pluriel
Les messages qui parlent de l'imposteur passent par `src/game/wording.js` (`ie`, `pl`, `count`, `voteQuestion`…) : avec 2 imposteurs on lit « les imposteurs », « Il reste encore *1 imposteur* », etc.

### Persistance et reprise après plantage

Tout est enregistré dans une base **SQLite** (`data/imposteur.db`) : scores et statistiques, réglages par groupe, et **l'état de la partie en cours**
à chaque changement de phase. Si le bot plante ou redémarre, il **reprend la partie** là où elle s'était arrêtée (avec le temps restant)
et le prévient dans le groupe ; une partie interrompue depuis plus de 2 h est abandonnée.

### Packs de mots (hors du code)

Les mots sont dans des fichiers JSON : `packs/*.json` (fournis : `base`, `foot`, `musique`, `anime`, `jeuxvideo`, `yaounde`, `douala`) et `data/packs/*.json` (tes ajouts).
Chaque pack contient des catégories de **paires de mots proches** :

```json
{ "name": "Foot ⚽", "description": "…", "categories": { "⚽ Joueurs": [["Messi", "Ronaldo"], ["Eto'o", "Drogba"]] } }
```

Dépose simplement un nouveau fichier `.json` dans `data/packs/` (ou `packs/`) et redémarre : le pack apparaît. Un fichier de `data/packs/` portant le même nom
qu'un pack fourni est **fusionné** avec lui. Un fichier invalide est ignoré (avec un avertissement dans les logs).
Le lanceur choisit les packs avec `/imposteur packs foot musique` (ou `tous`) ; le choix est mémorisé par groupe.

### Commandes admin

Réservées au compte du bot et aux numéros listés dans `ADMIN_NUMBERS` (`.env`).

| Commande | Effet |
|---|---|
| `/imposteur ajouter [pack :] catégorie : mot1 / mot2` | ajoute une paire de mots (pack `perso` par défaut), utilisable aussi en privé avec le bot |
| `/imposteur reset` puis `reset confirmer` | efface les **scores** du groupe (`reset tout confirmer` : tous les groupes) ; les mots ne sont jamais touchés |

`/imposteur etat` affiche à tout moment la phase, le temps restant et qui doit parler / voter.

## Commandes du jeu (dans un groupe)

| Commande | Effet |
|---|---|
| `/imposteur` | ouvre une partie (mode classique) |
| `/imposteur proche` | ouvre une partie en mode « mot proche » |
| `/imposteur mode classique\|proche` | change le mode avant le lancement (lanceur) |
| `/imposteur join` | rejoindre |
| `/imposteur go` | lancer (lanceur) |
| `/imposteur mot` | renvoyer son rôle (utilisable aussi en privé) |
| `/imposteur etat` | phase en cours, temps restant, joueurs |
| `/imposteur test` | t'envoie une carte de test |
| `/imposteur vote` | passer au vote (lanceur) |
| `/imposteur stop` | annuler (lanceur) |
| `/imposteur format 1\|2` | choisit le format (lanceur) : un seul vote, ou plusieurs manches |
| `/imposteur packs [id…\|tous]` | voir ou choisir les packs de mots |
| `/top` · `/top global` | classement de la semaine · depuis le début |
| `/stats [@joueur]` · `/stats global` | statistiques de la semaine · depuis le début |
| `/defis` | les trois défis de la semaine et ta progression |
| `/records` | le panthéon du groupe (records à vie) |
| `/saison` | classement de la saison en cours (4 semaines) |
| `/pari @joueur` · `/pari civils` · `/pari imposteur` | spectateur (qui ne joue pas) : parie sur l'imposteur, et/ou sur le camp gagnant, jusqu'au vote ; `/voyants` (`global`) : classement de ceux qui devinent le plus souvent |
| `/versus @joueur` · `/versus @a @b` | carte de duel (toi contre lui, ou deux joueurs) ; ajoute `semaine` pour les stats de la semaine |
| `/revanche` | relance une partie avec les mêmes joueurs (réservé à ceux de la dernière partie) |
| `/imposteur ajouter …` / `reset` | admin : ajouter des mots / effacer les scores |
| `/aide` | liste des commandes (texte) |
| `/regles` | carte des règles du jeu (image) |

Raccourcis : `/defis` `/join` `/go` `/mot` `/etat` `/vote` `/stop` `/top` `/stats` `/test` `/aide` `/mode` `/format` `/packs`.

Les réglages du jeu (durées, nombre de joueurs, barème des points, règles des manches) sont dans `src/config.js`.

## Architecture du code

`index.js` ne fait que démarrer le bot ; tout le code vit dans `src/`.

```
index.js                 point d'entrée (vérifie Node, ouvre la base, charge les packs, lance la connexion)
packs/*.json             packs de mots fournis
src/
├── config.js            .env + réglages (durées, joueurs, manches, barème des points, admins)
├── core/                utilitaires purs, anti-spam, droits admin
├── content/packs.js     chargement des packs JSON, ajout de mots
├── storage/             base SQLite : db.js (schéma, migrations), scores.js, games.js, settings.js
├── whatsapp/            tout ce qui touche à Baileys
│   ├── connection.js      connexion, QR / code de jumelage, reconnexion, reprise des parties
│   ├── messageHandler.js  message reçu → commande ou message de jeu
│   ├── messenger.js       say / sayImage / editMsg / typing
│   ├── identity.js        qui écrit (jid numéro / LID, nom affiché)
│   └── socket.js          référence au socket courant
├── render/              images, toutes sur la même charte : theme.js (couleurs, police), kit.js (briques SVG), svg.js (SVG → JPEG + envoi avec repli texte),
│                        card.js (cartes de rôle), board.js (tableau), rules.js (règles), voteChart.js (dépouillement), summary.js (bilan), statusCard.js (/etat)
├── roles/               envoi des rôles en privé (delivery.js) et diagnostic (selfTest.js)
├── game/                le jeu lui-même, sans dépendance directe à Baileys
│   ├── modes/             un fichier par mode (classique, proche) + registre
│   ├── phases/            un fichier par phase (lobby → … → verdict)
│   ├── store.js           parties en cours
│   ├── lifecycle.js       minuteries de phase, fin de partie
│   ├── persistence.js     sauvegarde / chargement de l'état d'une partie
│   ├── resume.js          reprise des parties interrompues
│   ├── scoring.js         points (grand livre de la partie)
│   └── round.js, words.js, players.js, recap.js, phases-meta.js
└── commands/            une commande = un fichier + registre (index.js) + routeur
test/                    tests automatisés (faux WhatsApp, horloge virtuelle, base en mémoire)
```

Le déroulé d'une partie est : `lobby → distribution → clues → discussion → vote → verdict`.
Chaque phase démarre la suivante ; elle peut aussi écouter les messages du groupe (voir `game/phases/index.js`).

### Ajouter un mode de jeu
1. Copie `src/game/modes/classique.js` en `monmode.js` et adapte `id`, `aliases`, `label`, `secretFor`, `card`, `roleText`, `reveal`.
2. Ajoute-le à la liste `MODES` de `src/game/modes/index.js`.

Il est aussitôt disponible avec `/imposteur <alias>` et `/imposteur mode <alias>`, et apparaît dans l'aide s'il définit `helpLine`.

### Ajouter une commande
1. Copie un fichier de `src/commands/` (par ex. `top.js`) : `name`, `aliases`, `shortcut`, `groupOnly`, `run(ctx)`.
2. Ajoute-la à la liste `COMMANDS` de `src/commands/index.js`.

### Ajouter ou modifier une phase
Crée un fichier dans `src/game/phases/` (modèle : `discussion.js`), puis fais pointer la phase précédente vers lui.
Si la phase écoute les messages du groupe, déclare son gestionnaire dans `TEXT_HANDLERS` de `src/game/phases/index.js`.

### Autres points d'extension
- **Changer le barème, une durée ou une limite** : `src/config.js`.
- **Changer le schéma de la base** : ajoute une migration à la liste de `src/storage/db.js` (versionnée automatiquement).
- **Ajouter des mots** : un fichier JSON dans `packs/` ou `data/packs/`, ou la commande admin `ajouter`.

## Tests

```bash
npm test
```

La suite (`test/`) fait tourner le vrai code du bot contre un **faux WhatsApp** et une **horloge virtuelle** : une partie entière de plusieurs minutes
s'exécute en quelques secondes, sans réseau. Elle couvre les règles d'indices, le scoring, le classement, les manches d'élimination,
les 2 imposteurs, la reprise après plantage, les packs, les commandes admin et le tableau en image.
Définis `TEST_VERBOSE=1` pour voir les logs du bot pendant les tests.
### Lisibilité des images
Les images sont pensées pour un écran de téléphone (affichées ~2,4 fois plus petites que leur largeur de 900 px) : aucun texte sous 22 px, titres 48 px, valeurs clés 28–34 px, contrastes élevés, couleurs sémantiques (rouge = imposteur/danger, vert = civils, or = indices/points, bleu = information). Le bilan ne détaille que les joueurs qui ont marqué ; les autres tiennent sur une ligne.

### Carte de profil (`/imposteur stats [@joueur]`)
Image à la charte (`render/profile.js`) : rang dans le groupe, parties / victoires / points, bilan en imposteur et en civil, série de victoires en cours et meilleure série, forme des 10 dernières parties. Tout est calculé depuis la table `results` (`playerStats`), sans changement de base. Texte complet si l'image est impossible. Alias : `/imposteur profil`.

### Nombre d'imposteurs
Format 1 : toujours 1. Format 2 : 1 imposteur, 2 dès 8 joueurs, 3 dès 12 (`config.rounds.twoImpostersFrom` / `threeImpostersFrom`).

### Aléatoire (`core/random.js`, `game/fairness.js`, `game/words.js`)
- **Source** : aléa cryptographique (`crypto.randomInt`), plus de `Math.random`. Les tests injectent une source déterministe (`setRandomSource`).
- **Imposteurs** : tirage pondéré selon l'historique en base (donc persistant). Poids selon le nombre de parties *jouées par ce joueur* depuis son dernier rôle d'imposteur : 0,4 (à sa dernière partie), 0,7, 1, 1,25, 1,5, 1,7, 1,8. Un joueur sans historique (nouveau venu) reste neutre (poids 1). Poids bornés : rapport max 4,5, personne n'est exclu ni assuré. Barème dans `fairness.js` (`WEIGHTS`).
- **Mots** : mémoire persistante des paires jouées (pas de répétition avant épuisement, même après redémarrage) ; on tire d'abord une catégorie (hors les 3 dernières), puis une paire ; mots vus dans les dernières parties évités ; mot des civils / de l'imposteur tiré à pile ou face.
- **Ordre de parole** : mélange complet, avec un premier orateur toujours différent de la partie précédente. L'envoi des cartes privées se fait aussi dans un ordre aléatoire.

### Classement en image (`/imposteur top`)
Podium à la charte (`render/ranking.js`) : 1er au centre sur la marche la plus haute, 2e à gauche, 3e à droite, puis les rangs suivants en liste (10 au plus) et le bloc « Session en cours » (5 au plus). Fonctionne dès 1 joueur classé. Texte complet avec @mentions si l'image est impossible.

## Durcissement (v1.8)

- **Versions fixées** : `package.json` fixe Baileys (`7.0.0-rc14`, au moment de cette version « latest » pointait sur cette version candidate), sharp, pino, pm2, qrcode-terminal ; `package-lock.json` garantit des installations identiques (`npm ci`). Si ton installation actuelle tourne avec une autre version de Baileys, vérifie avec `npm ls @whiskeysockets/baileys` et reporte-la dans `package.json`. Mettre Baileys à jour est un choix volontaire, à tester avec `/imposteur test`.
- **Reconnexion** (`whatsapp/session.js`) : délai croissant 3 s, 6 s, 12 s… plafonné à 2 min (avec un peu de hasard). Cas particuliers : compte connecté ailleurs (440) → attente de 5 min au lieu d'une boucle de conflit ; accès refusé (403) → 10 min ; redémarrage demandé (515) → immédiat. Quand WhatsApp déconnecte la session (401), le dossier `auth/` est d'abord copié en `auth.sauvegarde-<date>` (3 copies gardées) avant d'être supprimé.
- **Doublons** : un message déjà traité (même identifiant, même conversation, dans les 10 minutes) est ignoré : un indice ne compte plus deux fois après une reconnexion.
- **Envoi des rôles** : pause aléatoire de 2 à 4 s entre deux envois (`dmDelayMinSeconds`, `dmDelayMaxSeconds`), 2 nouvelles tentatives par joueur (`dmRetries`), et le détail technique d'un échec va aux admins (`ADMIN_NUMBERS`) en message privé, plus au groupe.
- **État des parties chiffré** (AES-256-GCM, `storage/crypto.js`) : le mot secret et les imposteurs ne sont plus lisibles dans la base. Clé : `STATE_KEY` du `.env` (recommandé) ou `DATA_DIR/.state-key` créé automatiquement (droits 600). Ne range pas la clé avec les sauvegardes. Les anciennes parties non chiffrées restent lisibles ; une partie illisible (clé changée) est ignorée.
- **Sauvegarde de la base** (`storage/backup.js`) : un instantané cohérent par jour dans `DATA_DIR/backups` (`BACKUP_KEEP`, 7 par défaut, 0 = désactivé), fait aussi au démarrage si la dernière a plus de 24 h. `/imposteur sauvegarde` (admin) en fait une tout de suite. Restauration : arrêter le bot, `npm run restore` (liste), `npm run restore -- <fichier>` ; l'ancienne base est gardée en `.avant-restauration`.


## Surnoms, titres, saisons, voix du bot (v1.10)

- **Surnoms** (`src/game/titles.js`) : à partir de 5 parties, le bot donne à chaque joueur un surnom selon son style : *Le Silencieux*, *Le Bavard*,
  *L’Accusateur* (accuse souvent à tort), *Le Fin Limier* (démasque souvent), *Le Caméléon*, *Le Voleur de mots*, *Le Suspect n°1*, *Le Pacifiste*, *La Tortue*.
  Les compteurs (votes, accusations, messages, indices manqués…) sont enregistrés à chaque partie (migration 2 de la base : les anciennes parties comptent 0).
- **Titres et défis** : paliers par famille (*Menteur né* → *Maître du bluff*, *Détective* → *Inspecteur* → *Commissaire*, *Voleur de mots*, *Increvable*, *Vétéran*,
  *Champion de saison*…). La carte `/stats` affiche le surnom, les titres et le prochain défi avec sa progression ; la fin de partie annonce les nouveaux titres et surnoms.
  Pour ajouter un titre : une ligne dans `TITLES`.
- **Saisons** : `/imposteur top` montre le classement du **mois** (les compteurs repartent à zéro le 1er) ; `/imposteur top general` : tous les temps.
  Le 1er du mois, le bot annonce le podium de la saison écoulée dans chaque groupe qui a joué et retient le champion (titre *Champion de saison*).
  Les stats et les titres personnels ne sont jamais remis à zéro.
- **Cartes de saison** : décor Halloween (15 oct → 2 nov) et Noël (1er déc → 6 janv) dans les marges des images ; `THEME=noel|halloween|none` pour forcer.
- **Voix du bot** (`src/game/voice.js`) : ton de présentateur télé, phrases variées (jamais la même deux fois de suite) : ouverture, indices, débat, vote,
  suspense avant le dépouillement, ironie quand l’imposteur est démasqué, commentaires de victoire. Les phrases sont des listes faciles à modifier ;
  elles ne nomment jamais « l’imposteur » (accord singulier/pluriel) et utilisent un tirage séparé qui n’influence pas l’aléa du jeu.
- **Anti-spam** : `/etat` (10 s), `/stats` (15 s), `/top` (20 s) par joueur ; un seul avertissement, puis silence ; les admins en sont dispensés (`config.cooldowns`).
- **File de rendus** : au plus 2 images générées en même temps (`RENDER_CONCURRENCY`) : les pics de mémoire sont lissés quand plusieurs groupes jouent.
- **Test de charge** : `npm run loadtest` fait jouer 10 groupes de 15 joueurs en parallèle avec le vrai rendu d’images
  (`LOAD_GROUPS=30` pour plus). Résultat sur la machine de développement : 30 groupes terminent leur partie, mémoire maximale ≈ 300 Mo (limite du conteneur : 512 Mo).

## Éjection pour silence (v1.10.1)

Un joueur qui ne donne **aucun** de ses indices (temps écoulé à chacun de ses tours, 2 par défaut) est **éjecté** de la partie :
- **imposteur** : la partie s'arrête, pas de dernière chance, tous les civils marquent les points de victoire (`scoring.civilsWin`, 2 par défaut) ;
- **civil** : il sort du jeu (ni vote ni accusation, aucun point de victoire) et la partie continue, sauf s'il ne reste plus assez de joueurs (les imposteurs gagnent).

Le bot avertit après le premier indice manqué. Règle écrite dans `/aide`, dans l'image des règles et dans l'annonce du premier tour d'indices.


## Textes et cartes (v1.10.2)

- **Aucun texte ne déborde** : chaque texte d'image est mesuré avec les largeurs réelles de la police (`emWidth`), réduit jusqu'à une taille minimale, puis coupé par « … ».
  Les listes de mots (raisons, règles, votants) passent à la ligne selon la largeur en pixels (`wrapPx`). Un mot secret trop long se met sur 2 ou 3 lignes.
  Un test (`test/overflow.test.mjs`) vérifie le tableau, le dépouillement, le bilan, le classement et le profil avec des pseudos extrêmes.
- **Plus de score de session** nulle part : ni dans le bilan, ni dans `/top` (saison et général seulement).
- **Bilan de fin de partie** : pour chaque participant, les points de la partie (« PARTIE ») et son total de points (« TOTAL », tous les points du groupe).
- **Singulier / pluriel** : la devinette de l'imposteur accepte « mur » pour « murs » (et l'inverse), « cheval / chevaux », « eau / eaux », sans tenir compte des accents ni de la casse.
  Les indices suivent la même règle : donner le pluriel de son mot secret, ou répéter au pluriel l'indice d'un autre, est refusé.


## Semaines, défis, surnoms, fêtes (v1.11)

- **Scores hebdomadaires** (`storage/scores.js`) : la semaine va du **lundi 00:00 au dimanche 24:00** (heure du serveur, variable `TZ`). `/top` et `/stats` montrent la semaine en cours ;
  `/top global` et `/stats global` montrent tout depuis le début (rien n'est effacé : seule la vue change). Le lundi, le bot annonce dans chaque groupe qui a joué
  le **MVP de la semaine** (podium en image avec couronne, récompenses : Roi du bluff, Fin limier, Meilleure série, Voleur de mots, Le plus assidu, nombre de défis relevés)
  et retient le MVP (titres *MVP de la semaine* → *Double MVP* → *Légende des semaines*). Les anciens champions mensuels comptent toujours.
- **Défis de la semaine** (`game/challenges.js`, `/defis`) : 3 défis par groupe (bronze, argent, or), tirés au sort parmi 12 types, identiques pour tout le groupe et changeant chaque semaine
  (gagner N parties, jouer N jours différents, démasquer N imposteurs, donner N indices en moins de 10 s…). Barres de progression sur `/stats`, annonce à la fin de la partie qui en relève un.
  Aucun point en plus : c'est la gloire et le titre *Chasseur de défis*.
- **Séries** : victoires d'affilée, **jours de suite** et **semaines de suite** (avec records) sur la carte de profil.
- **Titres** : 15 familles à paliers bronze / argent / or (points, indices, rapidité, messages, régularité, défis, MVP, insaisissable…). Une ligne dans `TITLES` pour en ajouter.
- **Surnoms, analyse de style** (`game/style.js`) : 24 styles (Le Poète, Le Télégraphiste, L'Éclair, Le Mouton, Le Franc-tireur, Le Martyr, L'Anguille, Le Noctambule, Le Lève-tôt, Le Stratège, L'Équilibriste…).
  Chaque style repose sur une mesure avec échantillon minimum ; le score mélange le **seuil absolu** et la **position dans le groupe** (un « bavard » dans un groupe de bavards est atténué).
  La carte affiche le surnom, **la raison chiffrée** (« messages par partie : 8,0 (groupe : 4,1) »), jusqu'à 3 traits compatibles et la fiabilité (nombre de parties).
  Les nouvelles mesures (longueur et rapidité des indices, vote comme la majorité, éliminations, éjections) sont suivies depuis la v1.11 (migration 3 : version de suivi par partie) :
  les anciennes parties ne sont jamais comptées comme « zéro » dans ces mesures.
- **Thèmes de fête** (`render/seasonal.js`) : Halloween, Noël, Nouvel An, Saint-Valentin, Pâques (du vendredi saint au lundi), fête de l'Unité (Cameroun, 19-21 mai), **Ramadan**, **Aïd el-Fitr**, **Tabaski**
  (dates lunaires calculées avec le calendrier hégirien, ±1 jour). `THEME=ramadan|aid|tabaski|paques|…|none` dans `.env` pour forcer ou couper. Un vœu s'ajoute à l'annonce du MVP et au `/top`.
- **`/top` tague tout le groupe sans @ visible** (`whatsapp/members.js`) : la légende de l'image n'a aucun @, mais tous les membres sont mentionnés (liste du groupe mise en cache 10 min).
  Si WhatsApp ne donne pas la liste, repli sur les joueurs du classement.
- **CI/CD** : un seul workflow `.github/workflows/deploy.yml` (tests → image Docker → mise à jour du serveur sur `master`).


## Mots équilibrés, panthéon, voix de fête (v1.12)

- **Mots plus fins** (`game/balance.js`) : chaque partie terminée alimente la table `pair_stats` (migration 4, tous groupes confondus) : combien de fois la paire a été jouée, combien de fois l'imposteur a gagné.
  Une paire qui s'écarte du taux moyen (trop évidente pour les civils, ou trop vague) est **tirée moins souvent** dans sa catégorie : poids = 1 − 3 × écart (lissé, donc peu de parties = pas de jugement hâtif),
  jamais sous 0,15 ; une paire franchement extrême (≥ 20 parties, écart ≥ 25 points) tombe à 0,05. Rien n'est supprimé : les packs restent intacts. Une éjection pour silence n'est pas comptée (elle ne dit rien sur les mots).
  `npm run mots` (dans le conteneur : `docker compose exec imposteur npm run mots`) liste les paires les plus déséquilibrées, à corriger dans les packs.
- **Panthéon** (`/records`, `storage/records.js`, `render/records.js`) : records à vie du groupe calculés depuis l'historique, sans rien stocker de plus : plus longue série de victoires, plus gros score en une partie,
  meilleure semaine, plus grand bluff (victoire d'imposteur dans la plus grande partie, 4 joueurs minimum), meilleur flair en une partie, roi du vol de mots, plus de MVP, plus de jours de suite, plus de parties.
  Les ex æquo sont tous cités ; un record n'apparaît qu'à partir d'un seuil minimum. **Quand un record tombe**, la fin de partie l'annonce (2 au plus par partie ; jamais les tout premiers records d'un groupe).
- **Voix de fête** (`game/voice-fetes.js`) : pendant chaque fête (Ramadan, Aïd, Tabaski, Pâques, Noël, Nouvel An, Halloween, Saint-Valentin, fête de l'Unité), une phrase sur deux du présentateur vient de la voix de fête :
  ouverture, indices, débat, vote, dépouillement, joueur démasqué ou accusé à tort, victoire. Les moments absents gardent la voix habituelle. Mêmes règles que la voix normale (jamais le mot « imposteur », jamais deux fois de suite la même phrase).


## Duels, rivalités, revanche, rappel du dimanche (v1.13)

- **`/versus @joueur`** te compare à ce joueur, **`/versus @a @b`** compare deux joueurs (`semaine` pour les stats de la semaine). La carte met en gold le meilleur de chaque ligne
  (parties, victoires, points, imposteur, civil, votes justes, série, MVP), puis le **face-à-face** : votes l'un contre l'autre, victoires quand l'un est imposteur et l'autre civil, résultats côte à côte dans la même équipe.
  Le face-à-face utilise tout l'historique (table `accusations`, migration 5, + `results`).
- **Rivalités et duos** (`game/relations.js`) : à la fin d'une partie, le bot annonce (une ligne au plus, jamais deux fois le même palier) :
  une **rivalité** quand deux joueurs ont chacun voté contre l'autre 3, 6, 10, 15, 25 fois ; un **acharnement** quand l'un vote 5, 10, 20 fois contre l'autre qui ne rend presque rien (et que c'est au moins 40 % de ses votes) ;
  un **duo complice** quand deux joueurs, qui viennent de gagner ensemble, comptent 5, 10, 20, 40 parties dans la même équipe avec au moins 70 % de victoires. Les phrases changent à chaque fois.
- **`/revanche`** (`game/rematch.js`) : relance tout de suite avec les mêmes joueurs (même mode, même format), un nouveau mot, de nouveaux rôles ; les imposteurs de la partie précédente ne le sont pas deux fois de suite quand il reste assez d'autres joueurs.
  Réservé aux joueurs de la dernière partie terminée, pendant 6 h (`config.data.sessionGapHours`) ; refusée si une partie est déjà ouverte ou en cours.
- **Rappel du dimanche à 18 h** (`game/seasons.js`) : une fois par groupe et par semaine (groupes qui ont joué), le bot annonce le **MVP provisoire**, l'avance sur le 2e, les heures restantes et les **défis presque réussis** (au moins la moitié faite).


## Voyants, style annoncé, mode dégradé, nouveautés (v1.14)

- **Paris des spectateurs** (`commands/pari.js`, `storage/bets.js`, migration 6 → table `bets`) : un membre qui ne joue pas tape `/pari @joueur` pendant la partie (de la distribution au débat) ; il peut changer d'avis jusqu'au vote.
  À la fin, les paris sont résolus (réussi si le joueur désigné était imposteur), enregistrés, et une ligne « Voyants » annonce qui a flairé l'imposteur. Les paris survivent à un redémarrage (sauvegarde de la partie).
  Aucun effet sur les points des joueurs. **`/voyants`** : classement de la semaine (`global` : depuis le début), par bonnes devinettes puis taux de réussite. Le « Voyant de la semaine » s'ajoute à l'annonce du lundi.
- **Changement de style annoncé** (`game/stylechange.js`) : le premier surnom d'un joueur est annoncé à sa 5e partie, puis chaque vrai changement (« Le Bavard » → « Le Silencieux ») avec la raison chiffrée et une phrase d'humour.
  Anti yo-yo : au moins 3 parties depuis la dernière annonce, et le nouveau style doit dépasser l'ancien de plus de 20 %. 2 annonces au plus par partie ; mémoire dans les réglages (`style:<numéro>`), effacée par la remise à zéro des scores.
- **Mode dégradé automatique** (`render/health.js`) : tous les rendus d'images sont suivis. 3 problèmes d'affilée, ou la moitié des 5+ derniers rendus en échec ou trop lents (`RENDER_SLOW_MS`, 20 s), ou une file de plus de `RENDER_MAX_QUEUE` (30) images :
  le bot passe en **cartes texte** (chaque image a déjà son repli ; les rôles privés partent en texte), prévient les admins (`ADMIN_NUMBERS`), puis refait un essai toutes les `RENDER_PROBE_MIN` (5) minutes et revient aux images quand ça va mieux, avec une alerte de retour.
- **Nouveautés après mise à jour** (`game/updates.js`, `content/changelog.js`) : au démarrage d'une nouvelle version, chaque groupe connu reçoit **une fois** un court résumé (3 versions au plus) ; un groupe en pleine partie attend. Réglage `changelog_seen`. `ANNOUNCE_UPDATES=0` coupe la fonction.
  Pour une prochaine version : ajouter une entrée en tête de `src/content/changelog.js`.


## Moment fort, Œil de lynx, paris sur le camp, styles en duel, rappel privé (v1.15)

- **Moment fort** (`game/highlights.js`) : à la fin de la partie, une ligne `⭐ Moment fort` s'ajoute aux nouvelles (jamais plus d'une). Par ordre de priorité : un civil accusé par *tous* les autres joueurs à tort (≥ 3 votes) ;
  des imposteurs qui n'ont reçu *aucun* vote et gagnent ; une victoire volée sur le mot (dernière chance) ; un vote décidé à *une seule voix* (≥ 4 votes). Le décompte vient du dernier dépouillement (`g.voteStats`) ; une éjection pour silence n'en est pas un.
- **Paris sur le camp** : `/pari civils` ou `/pari imposteur` (en plus de `/pari @joueur`, les deux sont indépendants et modifiables jusqu'au vote). Migration 7 : colonne `kind` de la table `bets` (`imposteur` | `camp`). Les deux types comptent dans `/voyants`.
- **Œil de lynx** (`storage/bets.js`) : série de bonnes devinettes d'affilée (tous paris confondus, tout l'historique du groupe). Titre à 3 🥉, 5 🥈 et 10 🥇 (la meilleure série compte). Annoncé en fin de partie au moment où le palier est franchi ;
  `/voyants` affiche le titre et la série en cours (🔥 à partir de 2).
- **`/versus` : choc des styles** (`game/stylematch.js`) : une ligne drôle avec les deux surnoms et leurs chiffres (les mêmes que `/stats`) ; absente si l'un des deux est encore Novice.
- **Rappel en privé** : à 20 s de la fin de son tour d'indice, le joueur reçoit un message privé discret (en plus du rappel du groupe). Un seul rappel par tour.


## V2.0 — saisons, niveaux, reprises, résumé du lundi, déploiement verrouillé

- **Saisons** (`game/saisons.js`, `storage/scores.js`) : `SEASON_WEEKS` semaines (4 par défaut) à partir du lundi `SEASON_ANCHOR` (2026-11-09 : la saison 1). `/saison` affiche le classement de la saison (une image) et le champion en titre.
  Un classement de saison repart de zéro à chaque saison ; les statistiques, niveaux, titres et classements « depuis le début » ne bougent jamais. À la fin d'une saison (vérifiée toutes les 30 min), une annonce de clôture couronne le champion (réglage `saison_champ:<n>`, compté dans `seasonTitles` du profil) ; une seule fois par groupe (`saison_closed`).
  Le rappel du dimanche signale la dernière semaine de la saison.
- **Niveaux et XP** (`game/levels.js`) : XP = 10 par partie + 3 par point + 5 par victoire (calculé depuis l'historique, rien de plus à stocker, propre à chaque groupe). Niveau L = 25·L·(L−1) XP (niveau 2 à 50 XP, 5 à 500, 10 à 2 250). Rangs : Recrue, Enquêteur (5), Inspecteur (10), Commissaire (15), Légende (20).
  `/stats` affiche le niveau (pastille + barre de progression sur la carte) ; la fin de partie annonce « 🆙 @x passe niveau N » (3 annonces au plus).
- **Reprise intelligente** (`game/resume.js`) : à l'arrêt propre (`docker stop`, déploiement), le bot gèle les parties (temps restant de chaque phase enregistré), prévient les groupes (« 🔧 Mise à jour du bot… personne ne perd son temps ») ; au redémarrage il annonce « Je reviens de maintenance — on reprend au tour 2 » et chacun retrouve **exactement** son temps. Après un plantage : estimation de l'heure d'arrêt avec le dernier battement de cœur (≤ 30 s d'écart) au lieu de compter tout le temps d'arrêt.
- **Pause à la déconnexion** : si WhatsApp est coupé plus de `PAUSE_AFTER_S` (10) secondes, toutes les minuteries se figent (personne n'est éjecté ni sauté à cause d'une panne) et reprennent à la reconnexion avec le temps restant (« 🔌 Connexion rétablie »). Les micro-coupures ne changent rien.
- **Résumé du lundi** (`render/weekly.js`) : une seule carte pour la semaine écoulée (MVP, 2e et 3e, voyant, rivalité, record battu, récompenses, avancement de la saison) à la place de plusieurs messages. Rivalité : le duo qui s'est le plus accusé ; record battu : relevé du panthéon avant/après la semaine.
- **Verrouillage du déploiement** : le workflow construit d'abord la nouvelle image, puis exécute `scripts/wait-idle.mjs` **dans le bot en marche** : le script pose un verrou (`<DATA_DIR>/.maintenance`, rafraîchi toutes les 5 s, expire seul au bout de 3 min) — le bot refuse alors d'ouvrir ou de relancer une partie (« mise à jour imminente ») — et attend que `games` tombe à 0 dans le battement de cœur (15 min au plus). Puis `docker compose up -d` : arrêt propre, reprise des parties restantes. Sans effet (mise à jour immédiate) si le bot ne tourne pas ou s'il s'agit d'une ancienne version. `command_timeout: 30m` dans le workflow. Le verrou est effacé au démarrage du bot.

## v2.1 — prestige, spécialités, carte du groupe, /top silencieux

- **Prestige** (`/prestige`, `game/levels.js`) : dès le niveau 20, `/prestige` explique, `/prestige oui` confirme. Le réglage `prestige:<numéro>` = `{ n, base }` mémorise le prestige et l'XP totale du moment ; le niveau se calcule sur `XP − base`. Victoires, records et titres ne bougent pas. Une étoile (★) apparaît devant le nom sur les cartes (profil, classements) et dans `/stats`. `/imposteur reset` efface les prestiges.
- **Spécialité par pack** (`storage/packstats.js`) : le pack de chaque partie est enregistré (`results.pack`, migration 8 automatique ; les parties plus anciennes n'ont pas de pack et sont ignorées). `/stats` indique le meilleur pack (≥ 3 parties, ≥ 50 % de victoires) et le point faible (≥ 15 points en dessous).
- **`/groupe`** (`storage/groupinfo.js`, `render/groupe.js`) : parties jouées, taux de victoire de l'imposteur, jour et heure favoris (heure du serveur, variable `TZ`), pack favori, style dominant. Ne mentionne personne ; le panthéon des records reste dans `/records`.
- **`/top` et `/saison`** n'étiquettent plus personne (noms écrits en clair, même en texte de repli). Seul le champion de la saison précédente est cité dans `/saison`.

## v2.2 — classements par camp, duel par pack, hall des prestiges, tendance, retour

- **`/top imposteur` / `/top civils`** (`storage/scores.js` `roleRanking`) : taux de victoire dans le camp, depuis le début, minimum 3 parties en imposteur et 5 en civil. Même podium que les autres classements (`rankingSvg` accepte `big`, `unit`, `line2`, `line3`). Aucune mention.
- **`/versus`** : `packDuel` trouve le pack (≥ 3 parties chacun) où les deux joueurs sont le plus éloignés ; ligne dans le texte et encart sur la carte.
- **`/groupe`** : tendance (mois en cours contre mois précédent : parties, taux de victoire de l'imposteur) et hall des prestiges (les 5 plus hauts, avec la date, enregistrée dans `prestige:<numéro>`).
- **Bonus de retour** (`game/phases/verdict.js` `returnNews`) : en fin de partie, un joueur absent depuis plus de 14 jours (et ayant déjà 3 parties) reçoit un mot de bienvenue (2 au maximum par partie).

## v2.3 — relations dans /stats, /aide détaillée

- **Bête noire, chasseur, victime** (`storage/relations.js` `playerTies`) : calculés depuis la table `accusations` croisée avec le rôle de la cible dans la partie (`results`). Bête noire : au moins 3 votes contre toi, avec la part à tort ; chasseur et victime : au moins 2. Carte (section RELATIONS) et texte de repli, sans mention.
- **`/aide <commande>`** (`commands/help.js` `DETAILS`) : fiche courte par commande, avec les alias (`/aide vs`, `/aide join`…). Sans argument, la liste habituelle.

## v2.3.1 — débat et vote plus longs

Le débat dure 90 s (avant : 60 s) et le vote 60 s (avant : 45 s). Réglable avec `DISCUSS_SECONDS` et `VOTE_SECONDS` dans `.env` (minimum 15 s). Les tests fixent les anciennes durées pour rester déterministes.

## v2.4 — plus de paires

Chaque catégorie de chaque pack a été complétée (627 paires au total, contre environ 300). Les identifiants de paires étant `pack|catégorie|mot`, les ajouts n'affectent pas l'historique des paires déjà jouées. Les paires ajoutées avec la commande des admins (dossier de données) restent fusionnées avec les packs fournis.

## v2.4.1 — annonces fiables, tests indépendants du `.env`

- **Annonces** (`game/broadcast.js`) : `say` ne lève pas d'erreur (il renvoie `null` si l'envoi échoue) et les annonces étaient marquées « faites » même quand le message n'était pas parti : le groupe ne le recevait alors jamais. Désormais nouveautés, résumé de la semaine, fin de saison et rappel du dimanche ne sont marqués qu'après un envoi réussi, retentés toutes les 30 minutes (6 essais, puis arrêt jusqu'au redémarrage), un groupe en échec ne bloque pas les suivants, et une pause de 3 à 8 s sépare deux groupes. Les nouveautés partent aussi vers les groupes où le bot est présent sans partie terminée (liste WhatsApp, `whatsapp/groups.js`). Les annonces déjà perdues avant cette version ne sont pas renvoyées.
- **Tests** : `SKIP_ENV_FILE=1` (posé par les tests) ignore le `.env` de la machine ; les tests fixent aussi la durée des saisons et désactivent les couleurs du terminal.

## v2.5 — thèmes vraiment aléatoires, mises à jour immédiates

- **Tirage des mots** (`game/words.js`) : on tire d'abord un **pack** (même chance pour tous, quel que soit leur nombre de catégories ou de paires ; jamais le même que l'un des 2 derniers), puis une catégorie du pack (hors les 3 dernières), puis une paire (équilibrage inchangé). Avant, la catégorie était tirée parmi toutes celles de tous les packs : les packs riches en catégories (Jeux vidéo, Anime, Foot, Musique : 4 chacun) sortaient bien plus que Base, Douala ou Yaoundé.
- **Déploiement immédiat** : le workflow n’attend plus la fin des parties. Dès le push : construction de l'image, `docker compose up -d`. Les parties en cours sont gelées puis reprises avec leur temps restant (V2.0). `scripts/wait-idle.mjs` et le verrou `.maintenance` ne sont plus utilisés par le workflow (ils restent disponibles à la main).
- **Annonce des nouveautés** : 20 s après le démarrage, puis vérification toutes les 2 minutes (au lieu de 30) ; un groupe en pleine partie reçoit l'annonce dès la fin de la partie. En cas d'échec d'envoi : nouvel essai après 2, 4, 6, 8 puis 10 minutes (8 essais au plus).

## v2.5.1 — audit de sécurité et de qualité

Voir `docs/AUDIT.md` : `sharp` 0.35.6 et `pm2` retiré de la production (0 vulnérabilité), `ALLOWED_GROUPS` (liste blanche de groupes, facultative), messages et pseudos bornés, arrêt propre après des exceptions en rafale, durcissement Docker (`no-new-privileges`, `cap_drop`), ESLint (`npm run lint`, aussi exécuté par le workflow), empreinte SSH facultative (`SSH_FINGERPRINT`).

## v2.5.3 — correctif connexion (erreur 405, pas de QR)

WhatsApp a relevé sa version minimale de WhatsApp Web : Baileys 7.0.0-rc14 annonçait encore l'ancienne et se
faisait refuser (`connexion fermée (code 405)`, aucun QR code). Le bot lit désormais la version **en direct**
(`fetchLatestWaWebVersion`) et ne se rabat sur celle de Baileys qu'en cas d'échec. Aucun changement de données.

## v2.5.2 — revue de code

Voir `docs/REVUE.md` : index unique sur les résultats (migration 9 automatique), annonces de fin de partie isolées, reconnexion qui réessaie toujours, `/groupe` plus léger, remise à zéro atomique.
