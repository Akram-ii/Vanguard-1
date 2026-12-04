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
npm test             # Tests de fumée (conflits, RBAC, jetons QR, chemins Storage)
npm run build        # Build Vite dans dist/
npm run start        # Serveur de production Express + dist/
```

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
- **Indicateurs** N1 / N2 / N3 sur le tableau de bord.

### Transversal
- **Journal d’audit horodaté** (`GET /api/audit-logs`, vue `/audit` pour N1/N2/N3).
- **Résilience** : Bascule de panne simulée R13 / PROGRES avec mode dégradé explicite.
- **Multilingue** : Français (obligatoire) + Anglais + Arabe (RTL).
