# Modèle de données — R2 Pédagogie

Firestore en mode natif. Le projet local de démonstration est `demo-vanguard` (émulateurs) ; le projet Cloud cible est `vanguard-301805`. Les documents métier sont **écrits uniquement par l’API Express** (Admin SDK). Les clients React lisent les collections autorisées via les règles Firestore.

## Conventions

- Dates et horodatages : chaînes ISO 8601 (`2026-12-03T16:54:56.820Z`) pour faciliter l’affichage et les index.
- `jour` : date locale `YYYY-MM-DD`.
- `creneau` : objet `{ debut: "HH:mm", fin: "HH:mm" }`.
- Champs dénormalisés : `moduleIntitule`, `groupeLibelle`, `enseignantNom`, `salleLibelle`, `departement`, `faculte`.
- Aucun champ de note, de résultat ou de moyenne.
- Les identifiants de présence sont déterministes : `{seanceId}_{etudiantId}`.

## Collections

### `users/{uid}`

Profil métier. L’`uid` est celui de Firebase Auth.

| Champ | Type | Description |
|---|---|---|
| `nom` | string | nom affiché |
| `profil` | `A1`/`A2`/`A3`/`N1`/`N2`/`N3` | rôle métier |
| `departement` | string | périmètre département |
| `faculte` | string | périmètre faculté |

Les claims Firebase contiennent aussi `role`, `departement`, `faculte`, `groupeIds`, `moduleIds`.

Sous-collection `users/{uid}/notifications/{notificationId}` :

| Champ | Type |
|---|---|
| `type` | `edt_publie` / `justificatif` / `seuil` / `systeme` |
| `titre`, `message` | string |
| `lien` | string ou null |
| `readAt` | ISO string ou null |
| `createdAt` | ISO string |

### `groupes/{groupeId}`

| Champ | Type |
|---|---|
| `libelle` | string (ex. `L3 Informatique A`) |
| `specialite` | string |
| `niveau` | string |
| `section` | string |
| `etudiants` | tableau `{ id, nom }` |
| `departement` | string |
| `faculte` | string |

Le tableau `etudiants` évite une collection de jointure. Il est utilisé pour la liste d’appel et les notifications.

### `modules/{moduleId}`

| Champ | Type |
|---|---|
| `intitule` | string |
| `niveau` | string |
| `volumes` | `{ cm, td, tp }` |
| `seuilAbsence` | number entre 0 et 1 |
| `departement` | string |
| `faculte` | string |
| `specialite` | string |

### `salles/{salleCode}`

| Champ | Type |
|---|---|
| `code` | string (aussi ID) |
| `batiment` | string |
| `capacite` | number |
| `equipements` | string[] |
| `statut` | `disponible` / `maintenance` |

`MAINT-1` est en maintenance pour démontrer R13.

### `seances/{seanceId}`

| Champ | Type | Description |
|---|---|---|
| `moduleId` | string | référence module |
| `type` | `CM`/`TD`/`TP` | |
| `groupeId` | string | référence groupe |
| `enseignantId` | string | uid enseignant |
| `salleCode` | string | référence salle |
| `jour` | `YYYY-MM-DD` | |
| `creneau` | `{ debut, fin }` | |
| `semestre` | string | `2026-S1` |
| `statut` | `brouillon`/`publiee`/`rattrapage`/`annulee` | |
| `departement`, `faculte` | string | dénormalisés |
| `moduleIntitule`, `groupeLibelle`, `enseignantNom`, `salleLibelle` | string | dénormalisés |
| `createdAt` | ISO string | |
| `publishedAt` | ISO string | |
| `appelClosAt` | ISO string | |
| `replacesSeanceId` | string | réservé remplacement / rattrapage |

Règles métier :

- conflit si même enseignant, même salle ou même groupe avec chevauchement de créneaux ;
- publication uniquement si aucun conflit et aucune salle en maintenance ;
- une séance `publiee` ne peut plus être modifiée par l’API ;
- un brouillon n’est visible que dans le périmètre N1.

### `presences/{seanceId}_{etudiantId}`

| Champ | Type |
|---|---|
| `seanceId` | string |
| `etudiantId` | string |
| `etudiantNom` | string |
| `statut` | `present` / `absent` |
| `mode` | `web` / `qr` |
| `validation` | `en_attente` / `validee` / `refusee` (QR) |
| `horodatage` | ISO string |
| `valideeAt`, `valideePar` | champs techniques de validation QR |
| `moduleId`, `groupeId`, `enseignantId` | string |
| `departement`, `faculte` | string |

L’ID déterministe garantit l’idempotence : deux appels pour le même étudiant et la même séance écrivent le même document. Un scan QR crée `validation: en_attente` et `statut: present` ; la validation enseignant confirme `present`, le refus passe `absent`. La clôture est refusée tant qu’un scan est en attente.

### `justificatifs/{justificationId}`

| Champ | Type |
|---|---|
| `presenceId` | string |
| `seanceId` | string |
| `etudiantId`, `etudiantNom` | string |
| `moduleId`, `moduleIntitule` | string |
| `fichier`, `fichierNom` | string |
| `statut` | `en_attente` / `accepte` / `refuse` |
| `motif` | string |
| `validateurId` | uid ou null |
| `submittedAt`, `decidedAt` | ISO string |
| `departement`, `faculte`, `enseignantId` | string |
| `seanceDate` | `YYYY-MM-DD` |

Un justificatif en attente ou accepté bloque un nouveau dépôt pour la même présence. Un refus autorise un nouveau dépôt.

### `ressources/{resourceId}`

| Champ | Type |
|---|---|
| `moduleId` | string |
| `intitule` | string |
| `type` | `cours`/`td`/`annales`/`bibliographie`/`video` |
| `version` | number |
| `currentVersion` | number |
| `fichier` | chemin relatif sous `server/uploads` |
| `fichierNom` | nom original |
| `mime`, `taille` | string / number |
| `auteurId`, `auteurNom` | string |
| `date` | ISO string |
| `audienceGroupeId` | string ou null |
| `departement`, `faculte`, `moduleIntitule` | string |
| `telechargements` | number |

Sous-collection `ressources/{resourceId}/versions/{versionId}` :

| Champ | Type |
|---|---|
| `version` | number |
| `fichier`, `fichierNom`, `mime`, `taille` | |
| `auteurId`, `auteurNom` | |
| `date` | ISO string |
| `commentaire` | string |

### `auditLogs/{logId}`

| Champ | Type |
|---|---|
| `acteurId`, `acteurNom` | string |
| `action` | string |
| `entite`, `entiteId` | string |
| `metadata` | objet |
| `departement`, `faculte` | string ou null |
| `createdAt` | ISO string |

Actions : `SEANCE_CREEE`, `SEANCE_MODIFIEE`, `EDT_PUBLIE`, `APPEL_ENREGISTRE`, `APPEL_CLOTURE`, `QR_SCAN_EN_ATTENTE`, `QR_PRESENCE_VALIDEE`, `QR_PRESENCE_REFUSEE`, `JUSTIFICATIF_DEPOSE`, `JUSTIFICATIF_ACCEPTE`, `JUSTIFICATIF_REFUSE`, `SEUIL_ABSENCE_DEPASSE`, `RESSOURCE_DEPOSEE`, `RESSOURCE_VERSIONNEE`.

## Requêtes et index

Les index composites sont dans `firestore.indexes.json` :

- `seances` : `semestre + groupeId + jour`, `semestre + enseignantId + jour`, `semestre + departement + jour`, `semestre + faculte + jour`, `semestre + jour + statut` ;
- `presences` : `etudiantId + moduleId`, `seanceId` ;
- `justificatifs` : `departement + statut + submittedAt`, `etudiantId + submittedAt` ;
- `ressources` : `moduleId + date` ;
- `notifications` : `createdAt` ;
- `auditLogs` : `entite + entiteId + createdAt` ;
- `users` : `profil + departement`.

Pour le projet Cloud cible, déployer les règles et index :

```bash
firebase login
npm run firebase:deploy
```

Le script utilise le projet par défaut de `.firebaserc` (`vanguard-301805`).

## Règles Firestore

`firestore.rules` :

- lecture uniquement, écritures refusées ;
- `users` : soi-même, N1 département, N2 faculté, N3 ;
- `groupes` / `seances` : selon rôle et périmètre ;
- `presences` : étudiant propriétaire, enseignant de la séance, N1/N2/N3 ;
- `justificatifs` : étudiant, enseignant de la séance, N1/N2/N3 ;
- `ressources` : module dans les claims + audience groupe ;
- `notifications` : propriétaire uniquement ;
- `auditLogs` : N1/N2/N3.

Toute requête côté React est cadrée par les claims ; une requête non cadrée est refusée par Firestore.

## Calcul du taux

Pour un étudiant et un module :

```text
séances tenues = séances publiées/rattrapage dont la fin est passée ou dont l’appel a été clôturé
absences = présences "absent" sur ces séances
absences justifiées = absences avec justificatif "accepte"
absences injustifiées = absences - absences justifiées
taux = absences / séances tenues
taux injustifié = absences injustifiées / séances tenues
alerte = taux injustifié >= seuilAbsence du module
```

Le taux est recalculé à la clôture de l’appel et au refus d’un justificatif. Une alerte est dédupliquée par notification `seuil_{moduleId}` pour l’étudiant.
