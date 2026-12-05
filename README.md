# PUI — R2 Pédagogie (Supabase)

Prototype de hackathon (48 h) pour le module **R2 Pédagogie** du Portail Universitaire Interactif, propulsé par **Supabase (PostgreSQL, Auth, RLS, Realtime)** + **Express** + **React / Material UI**.

> **Aucune note n’est saisie dans ce module.** Les résultats restent exclusivement dans PROGRES. Aucun champ, écran ou endpoint de note n’existe dans le code.

---

## 1. Démarrage local en une commande

Prérequis : **Node.js ≥ 22**, npm, un projet **Supabase** avec **toutes** les migrations de `supabase/migrations/` appliquées dans l’ordre (`0001` à `0017`). Les migrations `0012` à `0017` (paramètres, calendrier, EMD, absences enseignants, dettes, vœux/affectation) doivent être appliquées **avant** `npm run seed`.

1. Configurer `.env` à partir de `.env.example` (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`).
2. Installer, injecter les données de démo et lancer :

```bash
npm install
npm run seed:reset
npm run dev
```

Ouvrir : **http://localhost:5173**

### Variante Docker Compose

Même prérequis Supabase et même `.env` ; Docker remplace Node.js en local. Une seule image construit le frontend et lance l’API, qui sert aussi l’application :

```bash
docker compose up --build -d                       # http://localhost:4000
docker compose --profile seed run --rm seed        # données de démo (équivaut à npm run seed:reset)
docker compose logs -f app
docker compose down
```

`VITE_SUPABASE_URL` et `VITE_SUPABASE_PUBLISHABLE_KEY` sont lues dans `.env` au moment du build : relancer `docker compose up --build` après les avoir changées. `HOST_PORT=8080` change le port publié. Pour les notifications du navigateur sur un téléphone, renseigner `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY` dans `.env` afin que les clés survivent à la recréation du conteneur, et `APP_PUBLIC_URL` pour les liens des QR codes.

Les buckets Supabase Storage privés `ressources` et `justifications` sont créés automatiquement par la migration `0004_storage_buckets.sql` ou par `npm run seed`. Aucun fichier n’est écrit sur le disque du serveur.

Documentation OpenAPI / Swagger UI : **http://localhost:4000/api/docs** (JSON : `http://localhost:4000/api/openapi.json`)

Mot de passe commun des comptes de démo : **`Demo123!`**

| Compte | Profil | Usage démo |
|---|---|---|
| `etudiant.a@demo.local` | A1 | EDT, scan QR, ressources G1 |
| `etudiant.b@demo.local` | A1 | Au-dessus du seuil (33 % > 30 %), alerte, justificatif |
| `etudiant.autre@demo.local` | A1 | Groupe G2, accès ressource M1/G1 refusé (403) |
| `enseignant@demo.local` | A2 | Appel web + QR, rattrapage W4, ressources M1/M2 |
| `enseignant2@demo.local` | A2 | Second enseignant (M2, M3, M5) |
| `n1@demo.local` | N1 | EDT, conflits, publication W1, justificatifs W2, seuils, exclusions W3, campagne de vœux ouverte |
| `n1.math@demo.local` | N1 | Département Mathématiques : EMD en brouillon, campagne de vœux à moitié remplie |
| `n1.genie@demo.local` | N1 | Département Ingénieurs : affectation validée (vacataires, heures complémentaires) |
| `doyen@demo.local` | N2 | Supervision faculté, décision finale exclusion W3 |
| `ats@demo.local` | A3 | Consultation logistique EDT (lecture seule) |
| `rectorat@demo.local` | N3 | Consultation globale et indicateurs (lecture seule) |

Commandes utiles :

```bash
npm run dev          # API Express (4000) + Frontend Vite (5173)
npm run seed         # Injecte / met à jour les données dans Supabase
npm run seed:reset   # Réinitialise les données de démo Supabase
npm run seed:check   # Construit le jeu de données et vérifie l’absence de conflits, sans rien écrire
npm run storage:migrate # Envoie les anciens fichiers de server/uploads vers Supabase Storage
npm run typecheck    # Vérification TypeScript
npm test             # Tests (conflits, RBAC, jetons QR, chemins Storage, cockpit Aujourd’hui, favoris/récents, copilote)
npm run build        # Build Vite dans dist/
npm run start        # Serveur de production Express + dist/
```

### Variante Vercel

`vercel.json` sert le frontend compilé (`dist/`) et envoie toutes les requêtes `/api/*` vers une
fonction serverless (`api/index.ts`) qui exécute la même application Express (`server/app.ts`).
Les autres chemins (`/emploi-du-temps`, `/emd`…) renvoient `index.html` : plus de 404 au
rafraîchissement d’une page.

1. Vercel → *Settings → Environment Variables* : recopier les variables du `.env`
   (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_URL`, `SUPABASE_SECRET_KEY`,
   `QR_SECRET`, `EMAILJS_*`…), avec `APP_PUBLIC_URL=https://<votre-projet>.vercel.app` et
   `CRON_SECRET` (chaîne aléatoire). Les `VITE_*` sont lues au build : redéployer après les avoir
   changées.
2. Redéployer.
3. Tâches planifiées (détection des absences d’enseignants, synthèse mensuelle, relances de vœux) :
   pas de minuterie en serverless, elles passent par `GET /api/cron/tick` (en-tête
   `Authorization: Bearer <CRON_SECRET>`). Vercel Cron l’appelle une fois par jour (offre Hobby) ;
   pour la détection des absences à la minute près, faire appeler cette adresse toutes les
   5 minutes par un service externe (cron-job.org…) ou utiliser le déploiement Node/Docker.

---

## 2. Architecture et choix techniques

| Couche | Choix | Rôle |
|---|---|---|
| Frontend | React 19 + Vite + TypeScript + MUI | Interface responsive dès 360 px, FR / EN / AR (RTL) |
| Temps réel | Supabase Realtime (`postgres_changes`) | Synchronisation instantanée EDT, présences, notifications, ressources |
| Auth & Claims | Supabase Auth (`app_metadata`) | Rôle (`A1`..`N3`), département, faculté, `groupeIds`, `moduleIds` |
| Base de données | Supabase PostgreSQL + RLS | Schéma relationnel normalisé, index composites, policies RLS |
| API métier | Express + Supabase Secret Key | Conflits, publication, RBAC, seuils, QR, rattrapages, exclusions, fichiers |
| Fichiers | Supabase Storage (buckets privés `ressources` / `justifications`) | URL signées courtes après contrôle RBAC serveur |
| Docs API | OpenAPI 3.0 + Swagger UI | `/api/docs` — 41 routes documentées |

---

## 3. Couverture fonctionnelle

### M1 — Emploi du temps
- **E-01 / E-02 / E-03** : Saisie et modification des brouillons N1, détection serveur des conflits enseignant / salle / groupe (409), vérification R13 (`MAINT-1` refusée).
- **E-04 / E-05** : Vues personnalisées par rôle (brouillons invisibles hors N1), bascule Semaine / Semestre sans rechargement.
- **E-06 / W1** : Publication et verrouillage N1 avec notifications et timeline W1 horodatée.
- **E-07 (Bonus)** : Export `.ics` (Google Calendar / Outlook) et impression PDF.
- **E-08 / W4 (Bonus)** : Signalement d’absence enseignant, proposition de rattrapage, validation N1 avec contrôle conflits/R13 et notifications.

### M2 — Présences et absences
- **P-01 / P-02** : Appel web pré-rempli + appel QR Code tournant signé (HMAC SHA-256) avec validation enseignant et refus hors groupe / expiré.
- **P-03 / W2** : Dépôt de justificatif étudiant et validation/refus N1 avec motif, notification et timeline W2 horodatée.
- **P-04 / P-05** : Calcul automatique du taux d’absence injustifiée, alerte étudiant + N1, seuils configurables par module (`PATCH /api/modules/:id/threshold`).
- **P-06 (Bonus)** : Rapport d’assiduité par groupe (CSV + PV imprimable).
- **P-07 / W3 & P-08 (Bonus)** : Instruction N1 → décision N2 avec QR de vérification, transmission idempotente vers PROGRES mock.

### M3 — Ressources pédagogiques
- **R-01 / R-02 / R-03 / R-04** : Dépôt multi-formats (25 Mo max), arborescence **Spécialité → Niveau → Module**, contrôle d’accès RBAC serveur (y compris lien direct), historique des versions, accès enseignant complet même sur audience ciblée par groupe.
- **R-05 & CEIL (Bonus)** : Compteur de téléchargements et statistiques par module côté enseignant, lien CEIL.

### Jeu de données de démonstration
3 départements, 15 groupes (≈ 440 étudiants aux noms réalistes), 19 enseignants avec grade, 20 modules, 23 salles.
Environ 830 séances sur 14 semaines (vacances, jours fériés et examens exclus ; grille Ramadan appliquée), planifiées sans conflit,
plus 8 semaines d’historique d’appels (≈ 16 000 présences, 60 justificatifs). Dans chaque groupe, un étudiant atteint le seuil
(justificatif en attente) et un autre est au préavis. 26 EMD de fin de semestre, 6 absences enseignants (remplacements, rattrapage,
régularisation, déclaration à venir), 3 campagnes de vœux (ouverte, à moitié remplie, affectation validée) et 5 étudiants endettés.
`npm run seed:check` reconstruit tout hors ligne et vérifie qu’il n’y a aucun conflit.

### Extensions du CDC (migrations 0012 → 0017)
- **Paramètres N1** (`/parametres`) : grille horaire normale (avec pause) et grille Ramadan de même rang (RG-02), pondérations CM/TD/TP (RG-15), charge de référence par grade (RG-18), matière comptée / absences en CM / seuil en nombre d’absences, 5 par défaut (RG-11, RG-12).
- **Attribution des salles** : le doyen (N2) attribue les salles aux départements ; séances et EMD sont limités aux salles attribuées.
- **Calendrier universitaire** (N3) : jours fériés et vacances exclus de la génération des séances, bascule automatique sur la grille Ramadan (RG-19, RG-20).
- **Déplacement d’une séance publiée** (glisser-déposer N1) : contrôles complets puis notification de l’enseignant et des étudiants.
- **EMD** (`/emd`) : conflits surveillant / salle / section / capacité / calendrier, désignation automatique des surveillants (E-11), publication et notifications (E-09, E-12).
- **Absences enseignants** (`/absences-enseignants`) : détection automatique à +15 min sans appel (RG-14), déclaration, régularisation, décision N1, remplacement contrôlé ou rattrapage, tableau de bord AE-05.
- **Étudiants endettés** (`/dettes`) : inscription N1, choix d’un groupe compatible par l’étudiant, séances ajoutées à son EDT et à la liste d’appel, conflit « endetté » dans la détection E-03 (RG-21).
- **Vœux & affectation** (`/voeux`) : campagne de département, relance, clôture, proposition automatique à partir des vœux, vacataires, heures complémentaires, validation (V-01 → V-06).
- **Éditions** (`/editions`) : PDF D-01 (EDT groupe), D-02 (EDT enseignant), D-03 (occupation des salles), D-04 (planning EMD + convocations), D-05 (état des charges).
- **Indicateurs** N1 / N2 / N3 dans la section repliable « Pilotage » de la page Aujourd’hui.

### Expérience utilisateur (Aujourd’hui, ressources, revue, copilote)
- **Aujourd’hui** (`/`) : cockpit selon le rôle. Salutation et contexte, carte « Maintenant / Prochaine séance » avec compte à rebours (rafraîchi toutes les 30 s, jamais une séance annulée ou brouillon) et une action principale (A2 : faire l’appel ; A1 : scanner le QR / voir les ressources ; autres : voir l’EDT). Boîte « À traiter » (4 cartes max, GET existants en `Promise.allSettled`, dégradation silencieuse), « Radar » (A1 : modules en préavis/alerte et absences restantes avant l’alerte ; A2 : séances à clôturer ; N1/N2 : étudiants au-delà du seuil), prochaines séances, puis « Pilotage » repliable (N1/N2/N3, `IndicatorsPanel`).
- **Mon profil académique** (`/profil-academique`, menu du compte) : CV académique et mémoires (A2), publications ORCID (A1, A2, N1–N3) — déplacés hors du tableau de bord.
- **Liens profonds** : `/justificatifs?tab=0|1|2|3`, `/justificatifs?review=1` (ouvre la revue rapide), `/emploi-du-temps#rattrapages`.
- **Ressources** (`/ressources`) : aperçu intégré (PDF, images, MP4, texte) via une URL `blob:` locale obtenue avec l’authentification de l’application (`fetchBlobUrl`, jamais d’URL publique du stockage) ; DOC/PPT : « Aperçu non disponible » + téléchargement. Favoris et récents par utilisateur (`localStorage`, `vanguard:favorites:<uid>` / `vanguard:recents:<uid>`), recherche titre/auteur, filtres par type, favoris, récents, tri (plus récent, plus téléchargé, A-Z), zone de glisser-déposer (plusieurs fichiers déposés l’un après l’autre dans la fenêtre de métadonnées existante), statistiques du module repliées, arborescence collante sur grand écran. *L’aperçu passe par `/resources/:id/download` : il incrémente le compteur de téléchargements comme un téléchargement.*
- **Revue rapide des justificatifs** (`/justificatifs`, bouton « Revue rapide (N) ») : aperçu du document à gauche, contexte et décision à droite (onglets sur mobile), motifs types, raccourcis ←/→, A, R, Entrée (ignorés dans les champs), progression et annonce `aria-live`. N2/N3 : lecture seule (le serveur réserve le fichier au N1 du département et à l’étudiant).
- **Copilote pédagogique** (bouton « Copilote » de la barre supérieure) : questions en français ou en anglais analysées localement (`src/utils/copilot.ts`, aucune IA externe, aucune dépendance), réponses structurées avec liens de navigation, suggestions par rôle. **Lecture seule** : uniquement des GET existants via `apiFetch`, mis en cache 60 s ; une demande de modification renvoie vers la page concernée.
- **E-mails aux enseignants** (N1, boutons verts « Envoyer aux enseignants » sur l’EDT, « Envoyer aux surveillants » sur les EMD, « Relancer les enseignants sans ressources » sur les ressources) : après chaque publication de l’EDT ou des EMD, une fenêtre propose d’envoyer l’e-mail ou non. Aperçu du message exact par enseignant, sélection des destinataires, puis e-mail (EmailJS) et notification. Une relance d’un type par enseignant et par jour ; journalisée (`RELANCE_ENSEIGNANTS`). La publication des EMD n’envoie plus de convocation automatique. API : `GET/POST /api/relances/:type` (`edt`, `emd`, `ressources`) ; refusé en mode adjoint.
- **Justificatifs** : 2 Mo maximum ; les photos (JPG/PNG) sont redimensionnées et compressées dans le navigateur avant l’envoi.
- `npx tsx scripts/i18n-missing.ts <fichiers>` liste les textes `tr()` sans traduction EN/AR (les nouvelles traductions sont dans `src/i18nHub.ts`).

### Transversal
- **Journal d’audit horodaté** (`GET /api/audit-logs`, vue `/audit` pour N1/N2/N3).
- **Résilience** : Bascule de panne simulée R13 / PROGRES avec mode dégradé explicite.
- **Multilingue** : Français (obligatoire) + Anglais + Arabe (RTL).
- **Sécurité HTTP** (`server/security.ts`) :
  - en-têtes sur chaque réponse : Content-Security-Policy (aucun script externe), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` (caméra réservée au site), HSTS derrière HTTPS ;
  - limitation des requêtes, comptée par utilisateur connecté (empreinte du jeton) sinon par IP, pour ne pas bloquer un amphi derrière une même adresse : 1000 requêtes / 5 min, 300 écritures / 5 min, 15 scans QR / min (`RATE_LIMIT_MAX`, `RATE_LIMIT_WRITE_MAX`), réponse 429 avec `Retry-After` ;
  - CORS en liste blanche, même si `APP_ORIGIN` est vide : le site lui-même, `APP_ORIGIN`, `APP_PUBLIC_URL` et le réseau local (`APP_ALLOW_LAN=false` en production) ; `TRUST_PROXY=1` derrière Docker ou Nginx.
