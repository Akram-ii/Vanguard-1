# PUI — R2 Pédagogie

Prototype de hackathon (48 h) pour le module **R2 Pédagogie** du Portail Universitaire Interactif.

Le module couvre :

- **M1 — Emploi du temps** : séances, conflits enseignant / salle / groupe, brouillon, publication verrouillée, vues étudiant / enseignant / N1 / N2 / N3.
- **M2 — Présences** : appel web, appel QR avec validation enseignant, clôture avec absents automatiques, justificatifs, taux d’absence injustifiée, alertes de seuil.
- **M3 — Ressources** : dépôt, versionnement, audience par groupe, téléchargement protégé par RBAC.

> **Aucune note n’est saisie dans ce module.** Les résultats restent exclusivement dans PROGRES. Aucun champ, écran ou endpoint de note n’existe dans le code.

---

## 1. Démarrage local en une commande (émulateurs)

Prérequis : **Node.js ≥ 22**, npm, Java (émulateur Firestore), un navigateur récent.

```bash
npm install
npm run demo
```

`npm run demo` :

1. démarre les émulateurs **Firebase Auth** et **Firestore** ;
2. attend les ports 9099 / 8080 ;
3. réinitialise et injecte les données de démonstration ;
4. démarre l’API Express (port `4000`) et Vite (port `5173`).

> `npm run demo` charge **`.env.demo`** et reste strictement sur les émulateurs locaux. Même si le `.env` local pointe vers le projet Firebase Cloud, les valeurs de démonstration prennent le dessus. C’est le mode sûr pour une démo hors ligne.

Ouvrir : **http://localhost:5173**

Documentation OpenAPI / Swagger UI : **http://localhost:4000/api/docs**

Mot de passe commun des comptes : **`Demo123!`**

| Compte | Profil | Usage démo |
|---|---|---|
| `etudiant.a@demo.local` | A1 | EDT, absence, justificatif |
| `etudiant.b@demo.local` | A1 | au-dessus du seuil, alerte et justificatif |
| `etudiant.autre@demo.local` | A1 | groupe G2, accès ressource M1 refusé |
| `enseignant@demo.local` | A2 | appel web + QR, ressources |
| `enseignant2@demo.local` | A2 | second enseignant |
| `n1@demo.local` | N1 | EDT, publication, justificatifs |
| `doyen@demo.local` | N2 | supervision faculté |
| `ats@demo.local` | A3 | EDT en lecture seule |
| `rectorat@demo.local` | N3 | lecture globale |

Commandes utiles :

```bash
npm run demo          # émulateurs + seed + API + front (mode local)
npm run dev:demo      # API + front sur émulateurs, sans relancer le seed
npm run dev           # API + front avec .env (Firebase Cloud si configuré)
npm run emulators     # émulateurs Firebase seulement
npm run seed:demo     # injecte / met à jour les données dans les émulateurs
npm run seed:demo:reset # réinitialise les données des émulateurs
npm run seed          # injecte / met à jour les données via .env
npm run seed:reset    # réinitialise via .env (garde-fou sur projet réel)
npm run firebase:deploy # règles + index Firestore du projet cible
npm run typecheck     # vérification TypeScript
npm run build         # build Vite dans dist/
npm run start         # API de production, sert dist/ si présent
```

Si des émulateurs tournent déjà, arrêter le processus avant `npm run demo` (ports 4000, 5173, 8080, 9099).

Pour scanner depuis un téléphone, définir `APP_PUBLIC_URL` avec l’IP du poste :

```bash
APP_PUBLIC_URL=http://192.168.1.20:5173 npm run demo
```

### Mode Firebase Cloud (projet `vanguard-301805`)

Le dépôt est aussi configuré pour le projet Firebase dédié **`vanguard-301805`** (Firestore `europe-west9`, Auth Email/Password). Les étapes ci-dessous sont à exécuter une fois, puis `npm run dev` utilise Firebase Cloud.

1. Créer un `.env` local à partir de `.env.example` et renseigner le projet réel :

```dotenv
VITE_USE_FIREBASE_EMULATORS=false
VITE_FIREBASE_API_KEY=<clé web>
VITE_FIREBASE_AUTH_DOMAIN=vanguard-301805.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=vanguard-301805
VITE_FIREBASE_APP_ID=<appId web>

USE_EMULATORS=false
FIREBASE_PROJECT_ID=vanguard-301805
GOOGLE_APPLICATION_CREDENTIALS=/chemin/absolu/hors/depot/vanguard-301805-admin.json
```

2. Dans la console Firebase : Firestore créé, **Authentication → Email/Password** activé, et le compte de service autorisé à administrer Auth + Firestore.
3. Déployer les règles et index :

```bash
firebase login
npm run firebase:deploy
```

4. Injecter les données initiales. **`vanguard-301805` est un projet de démonstration dédié** : le reset est destructif sur les collections de démo.

```bash
ALLOW_PROD_SEED=true npm run seed:reset
```

5. Démarrer l’application réelle :

```bash
npm run dev
```

Pour une démo téléphone en Cloud :

```bash
APP_PUBLIC_URL=http://192.168.1.20:5173 npm run dev
```

La séance de démo est placée autour de l’heure du seed. Si le seed a été lancé trop tôt, le relancer avant la démo sur ce projet dédié pour rouvrir la fenêtre QR.

> Le seed refuse `--reset` quand `USE_EMULATORS=false` sauf avec `ALLOW_PROD_SEED=true`. Ne jamais utiliser ce garde-fou sur un projet Firebase partagé ou contenant des données réelles.

---

## 2. Stack et choix d’architecture

| Couche | Choix | Raison |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript + Material UI | widgets réactifs, UI française responsive dès 360 px |
| Temps réel | Firestore `onSnapshot` | mise à jour des widgets EDT / présences / notifications sans rechargement |
| Auth | Firebase Authentication | identité, jetons, comptes de démo |
| Données | Firestore (NoSQL) | pas de tables de jointure, collections dénormalisées |
| API métier | Express + Firebase Admin SDK | conflits, publication, RBAC, seuils, fichiers : logique serveur obligatoire |
| Fichiers | disque local persistant via Express | pas de Firebase Storage ; `/server/uploads`, hors racine web |
| Docs API | OpenAPI 3 + Swagger UI | documentation séparée de l’interface MUI |

### Pourquoi les écritures passent par l’API

Les règles Firestore sont des règles de **lecture** pour les collections métier. Toutes les écritures passent par l’API Admin :

- un client ne peut pas contourner la détection de conflits ;
- un client ne peut pas publier ou modifier un EDT verrouillé ;
- un client ne peut pas créer une présence pour un autre étudiant ;
- un client ne peut pas valider son propre justificatif ;
- les seuils et notifications sont calculés côté serveur.

Les requêtes Firestore côté React sont **toujours cadrées** par rôle / département / faculté / groupe. Les règles Firestore ne sont pas des filtres : une requête non cadrée est refusée.

### Stockage local

Les fichiers sont écrits dans `server/uploads`, jamais dans `public/` ou `dist/`. Ils sont servis uniquement par des routes API authentifiées :

- nom UUID, extension contrôlée ;
- MIME et taille contrôlés ;
- protection contre la traversée de chemin (`safeJoin`) ;
- téléchargement après contrôle des claims ;
- une seule instance API nécessaire pour le disque local.

**Limite d’architecture** : le disque local n’est pas compatible avec Firebase Functions (système de fichiers éphémère) ni avec un déploiement multi-instances sans volume partagé. Pour une mise en production à l’échelle, remplacer le stockage par un objet S3-compatible, tout en conservant les mêmes contrôles d’accès API.

---

## 3. Périmètre fonctionnel

### M1 — Emploi du temps

- Création de séance par N1, statut `brouillon`.
- Détection serveur de trois conflits : enseignant, salle, groupe.
- R13 simulé : salle `MAINT-1` en maintenance refusée.
- Publication N1 : vérifie les conflits, passe les brouillons en `publiee`, verrouille les séances, notifie étudiants et enseignant.
- Séance publiée immuable via l’API ; une évolution doit passer par un rattrapage / remplacement lié (champ prévu `replacesSeanceId`).
- Vues :
  - A1 : ses groupes ;
  - A2 : ses séances ;
  - N1 : son département, brouillons inclus ;
  - N2 : sa faculté ;
  - A3/N3 : lecture globale.
- Vue semaine / semestre, responsive.

### M2 — Présences

- Appel web par l’enseignant titulaire de la séance.
- Appel QR signé et tournant, avec validation ou refus de chaque demande par l’enseignant.
- Un document déterministe par `(seanceId, etudiantId)` : `presences/{seanceId}_{uid}`.
- Clôture : les étudiants non pointés deviennent absents.
- Taux calculé sur les séances tenues :
  - taux global ;
  - taux d’absence injustifiée = absences non couvertes par un justificatif accepté / séances tenues.
- Alerte si le taux injustifié dépasse le seuil du module (`seuilAbsence`).
- Notification à l’étudiant et au N1, journalisation d’audit.
- Justificatif PDF/JPG/PNG (10 Mo max), stocké sur disque, téléchargement protégé.
- Validation / refus N1 avec motif, notification étudiant.

### M3 — Ressources

- Dépôt par l’enseignant sur les modules qu’il enseigne.
- Types : cours, TD, annales, bibliographie, vidéo.
- Audience optionnelle par groupe.
- Versionnement : l’ancienne version reste accessible dans l’historique.
- Téléchargement avec contrôle RBAC côté API, pas seulement masquage UI.
- Compteur de téléchargements.

### Hors périmètre volontaire

- Saisie / consultation de notes ;
- forum ;
- i18n complète ;
- Keycloak / MFA ;
- M4–M6 complets (stages, assiduité avancée, etc.) ;
- messagerie temps réel hors notifications ;
- génération PDF de PV.

---

## 4. RBAC

Le rôle et le périmètre sont portés par des **custom claims Firebase** :

```ts
{
  role: 'A1' | 'A2' | 'A3' | 'N1' | 'N2' | 'N3',
  departement?: string,
  faculte?: string,
  groupeIds?: string[],
  moduleIds?: string[]
}
```

| Profil | EDT | Présences | Justificatifs | Ressources | Écritures |
|---|---|---|---|---|---|
| A1 étudiant | ses groupes (lecture) | ses absences (lecture) | dépose les siens | modules autorisés | justificatif uniquement |
| A2 enseignant | ses séances | appel de ses séances | lit celles de ses séances | modules enseignés | appel, dépôt/version |
| A3 ATS | lecture globale | — | — | — | aucune |
| N1 chef dept | dept, brouillons + publication | lecture dept | valide / refuse dept | lecture dept | EDT, décisions justificatifs |
| N2 doyen | faculté, lecture | lecture faculté | lecture faculté | lecture faculté | aucune |
| N3 rectorat | lecture globale | lecture globale | lecture globale | lecture globale | aucune |
| N4 | aucun accès | — | — | — | — |

Contrôles appliqués :

- middleware `requireAuth` : vérification du jeton Firebase ;
- `requireRole` et contrôles de périmètre dans les services ;
- règles Firestore en lecture ;
- requêtes React cadrées par claims ;
- aucune route de note.

---

## 5. Modèle de données Firestore

Voir la documentation détaillée : [docs/DATA_MODEL.md](docs/DATA_MODEL.md).

Collections principales :

```text
users/{uid}
  notifications/{notificationId}

groupes/{groupeId}
modules/{moduleId}
salles/{salleCode}
seances/{seanceId}
presences/{seanceId}_{etudiantId}
justificatifs/{justificationId}
ressources/{resourceId}
  versions/{versionId}
auditLogs/{logId}
```

Points clés :

- `presences` : identifiant déterministe, donc un seul pointage par étudiant et par séance ;
- `seances` : champs dénormalisés (`moduleIntitule`, `groupeLibelle`, `enseignantNom`, `salleLibelle`) pour éviter les jointures ;
- `justificatifs` : `presenceId`, `seanceId`, `moduleId`, statut, validateur, fichier ;
- `ressources/versions` : version courante + historique ;
- `auditLogs` : acteur, action, entité, périmètre, horodatage ;
- notifications en sous-collection de l’utilisateur.

Index Firestore déclarés dans `firestore.indexes.json` pour les requêtes EDT, présences, justificatifs, ressources et notifications.

---

## 6. API

Base : `http://localhost:4000/api`

Documentation interactive : `GET /api/docs` (Swagger UI), schéma JSON : `GET /api/openapi.json`.

Routes principales :

| Méthode | Route | Profil | Rôle |
|---|---|---|---|
| GET | `/health` | public | santé |
| GET | `/me` | authentifié | profil + claims |
| GET | `/catalog` | authentifié | modules / groupes / enseignants / salles visibles |
| GET | `/sessions` | authentifié | séances visibles |
| POST | `/sessions` | N1 | créer un brouillon, conflits 409 |
| PATCH | `/sessions/:id` | N1 | modifier un brouillon |
| POST | `/timetable/publish` | N1 | publier + verrouiller |
| GET | `/rooms/:code/availability` | authentifié | R13 mock |
| GET | `/sessions/:id/roster` | A2/N1/N2/N3 | liste d’appel |
| POST | `/sessions/:id/attendance` | A2 titulaire | enregistrer l’appel |
| POST | `/sessions/:id/close` | A2 titulaire | clôturer + absents |
| GET | `/sessions/:id/qr/token` | A2 titulaire | QR tournant signé |
| POST | `/qr/scan` | A1 | demande de présence QR |
| POST | `/sessions/:id/qr/validate` | A2 titulaire | valider / refuser un scan |
| GET | `/me/absences` | A1 | taux + absences |
| POST | `/absences/:presenceId/justification` | A1 | déposer un fichier |
| GET | `/justifications` | N1/N2/N3 | file |
| PATCH | `/justifications/:id` | N1 | accepter / refuser |
| GET | `/justifications/:id/file` | ayants droit | télécharger |
| GET | `/resources?moduleId=` | ayants droit | lister |
| POST | `/resources` | A2 | déposer |
| POST | `/resources/:id/versions` | A2 | versionner |
| GET | `/resources/:id/download` | ayants droit | télécharger |
| POST | `/notifications/:id/read` | propriétaire | marquer lu |
| GET | `/mock/r13/availability` | démo | mock R13 |
| GET | `/mock/progres/groupes/:id/etudiants` | démo | mock PROGRES |
| POST | `/mock/progres/absences` | démo | mock PROGRES idempotent |

---

## 7. Scénario de démonstration (7 minutes)

Voir le script détaillé : [docs/DEMO.md](docs/DEMO.md).

Résumé :

1. **N1** : créer une séance en conflit avec la séance de démo → 3 conflits serveur.
2. **N1** : créer une séance libre puis publier → verrouillage + notification.
3. **Enseignant** : ouvrir la séance, afficher le QR ; **étudiant A** scanne, l’enseignant valide.
4. **Enseignant** : « Tous présents », enregistrer (les scans en attente sont ignorés), marquer Sara absente, clôturer.
5. **Étudiant B** : constater l’alerte de seuil (33 % > 30 %), déposer un justificatif.
6. **N1** : accepter le justificatif de Sara → notification et taux recalculé à 0 %.
7. **Étudiant autre groupe** : tester l’accès direct à une ressource M1 → `403`.
8. **N2/N3/ATS** : montrer la lecture seule et l’absence totale de notes.

---

## 8. Temps réel

Les widgets utilisent `onSnapshot` :

- emploi du temps : `useSessions` ;
- présences d’une séance : `usePresences` ;
- notifications : `useNotifications`.

Après une écriture API (création, publication, appel, validation), Firestore met à jour les abonnements sans rechargement de page. Les vues agrégées (taux d’absence, catalogues, file de justificatifs) sont rechargées par API après action ; une évolution possible consiste à les passer en listeners dédiés.

---

## 9. Appel QR — QR + validation enseignant

L’appel QR est implémenté avec le niveau de protection retenu :

- QR tournant signé (HMAC SHA-256, TTL 90 s), renouvelé toutes les 25 s dans l’interface ;
- fenêtre de scan de ± 15 min autour du créneau ;
- identité issue uniquement du jeton Firebase de l’étudiant connecté ;
- document déterministe `presences/{seanceId}_{uid}` : un rescan est idempotent ;
- contrôle serveur du groupe, de la séance, de la fenêtre et de l’état de l’appel ;
- le scan crée une **demande en attente**, jamais une présence définitive ;
- l’enseignant valide ou refuse chaque demande dans la liste d’appel ;
- la clôture est bloquée tant qu’il reste des demandes ;
- validation/refus notifiés à l’étudiant et journalisés.

Le QR ne contient aucun nom. Un QR partagé ne suffit donc pas : l’enseignant doit valider la demande, et le compte connecté détermine l’étudiant. Limite honnête : le partage de mot de passe reste possible sans MFA / attestation d’appareil.

Voir [docs/QR.md](docs/QR.md) pour le parcours complet, l’API et la configuration `APP_PUBLIC_URL` pour une démo sur téléphone.

## 10. Vérifications effectuées

- `npm run typecheck` : OK.
- `npm run build` : OK.
- Seed émulateurs : OK ; seed du projet réel `vanguard-301805` : OK.
- Connexion Firebase Auth + claims (émulateurs et Cloud) : OK.
- Requêtes Firestore client avec règles : OK (étudiant, enseignant, N1, N3).
- Règles et index Firestore déployés sur `vanguard-301805`.
- Création de séance en conflit : 3 conflits renvoyés.
- Création + publication : OK.
- Appel + clôture : 30 étudiants, 2 absents.
- Seuil : Sara passe à 33 % (5 absences / 15 séances) pour un seuil de 30 %.
- Justificatif : dépôt, validation, recalcul à 0 %.
- Ressources : accès autorisé pour A1, `403` pour l’étudiant G2 sur M1/M2-G1.
- QR : jeton, rescan idempotent, validation/refus, blocage de clôture et seuil vérifiés par API.
- UI desktop et largeur réduite vérifiées avec Firefox headless.

---

## 11. Structure du projet

```text
.
├── firebase.json
├── firestore.rules
├── firestore.indexes.json
├── .env.demo               # configuration démo locale (émulateurs)
├── scripts/
│   └── deploy-firestore.mjs # règles + index via la session Firebase CLI
├── server/
│   ├── index.ts             # Express, Swagger, static
│   ├── firebase.ts          # Admin SDK / émulateurs
│   ├── auth.ts              # vérification des jetons
│   ├── rbac.ts              # règles métier
│   ├── seed.ts              # données de démo
│   ├── openapi.ts           # spec OpenAPI
│   ├── routes/api.ts        # routes REST
│   ├── services/            # conflits, présences, taux, ressources, audit
│   └── uploads/             # fichiers locaux (hors web root)
├── src/
│   ├── auth/AuthProvider.tsx
│   ├── components/          # shell, cartes, notifications
│   ├── hooks/               # listeners Firestore
│   ├── pages/               # login, EDT, appel, scan QR, absences, justificatifs, ressources
│   └── firebase.ts
├── shared/types.ts
└── docs/
```

---

## 12. Limites et suite

- Disque local : une instance API, pas de scaling horizontal sans volume partagé.
- R13 et PROGRES sont des mocks explicitement identifiés.
- Les notifications N1 sur seuil sont créées, mais la déduplication ne réinitialise pas une alerte déjà lue.
- Les taux sont recalculés à la clôture et à la décision de justificatif ; un recalcul batch nocturne serait nécessaire à l’échelle.
- Aucun test unitaire automatisé n’est encore branché ; les vérifications ont été faites par API, Firestore client et UI headless.
- Le seeding local (`npm run demo`) réinitialise les données à chaque lancement ; la séance de démo est placée autour de l’heure de lancement pour que le QR soit immédiatement utilisable. En Cloud, le reset destructif est réservé au projet dédié et exige `ALLOW_PROD_SEED=true`.
- Pour la production : MFA / Keycloak, stockage objet, audit immuable, rate limiting, sauvegarde, supervision.
