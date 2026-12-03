# Démonstration — 7 minutes

## Avant de commencer

Deux backends sont possibles :

- **démo locale hors ligne** : `npm run demo` (émulateurs, `.env.demo`, aucun accès Cloud) ;
- **Firebase Cloud** : `npm run dev` après la configuration du projet réel `vanguard-301805` (voir le README). Les données de démo sont déjà seedées ; ne relancer le seed destructif que sur ce projet dédié.

Pour le mode local :

```bash
npm install
npm run demo
```

Attendre `Seed terminé`, puis ouvrir :

- application : http://localhost:5173
- API Swagger : http://localhost:4000/api/docs

Tous les comptes utilisent le mot de passe **`Demo123!`**.

> En local, le seed réinitialise les données à chaque lancement. La séance M1/G1 de démonstration est placée autour de l’heure du seed (début − 30 min, fin + 30 min) afin que la fenêtre QR ± 15 min soit immédiatement utilisable. Une clôture anticipée compte quand même dans les séances tenues.
>
> Pour scanner avec un téléphone, définir `APP_PUBLIC_URL` avec l’IP du poste avant `npm run demo` ou `npm run dev` (voir `docs/QR.md`).

---

## 0:00–0:45 — Contexte et garde-fou

1. Se connecter avec `n1@demo.local`.
2. Montrer le tableau de bord N1 : périmètre département, brouillons, justificatifs.
3. Rappeler : **aucune note** dans le module ; les résultats restent dans PROGRES.

## 0:45–2:00 — M1 : conflit, correction, publication

1. Aller dans **Emploi du temps**.
2. Cliquer **Nouvelle séance**. Le formulaire reprend la séance de démo du jour (même module, groupe, enseignant, salle, créneau).
3. Cliquer **Créer le brouillon** → **3 conflits** serveur : enseignant, salle et groupe.
4. Modifier pour créer un brouillon sans impact sur le seuil : G2, M2, Dr. Leila Mansouri, B201, **demain**, 14:00–15:30 → créer.
5. Cliquer **Publier** : passage en `publiee`, verrouillage, notifications.
6. Mentionner R13 : `MAINT-1` est refusée car en maintenance.

## 2:00–3:30 — M2 : QR, validation et appel

1. Se connecter avec `enseignant@demo.local`.
2. **Emploi du temps** → séance **Algorithmique avancée · L3 Informatique A · aujourd’hui** → **Faire l’appel**.
3. Cliquer **Afficher le QR de la séance**. Montrer le QR tournant, le lien de scan et la fenêtre ± 15 min.
4. Dans un second navigateur (ou sur téléphone), se connecter avec `etudiant.a@demo.local`, ouvrir le lien de scan copié, cliquer **Envoyer ma présence**. La demande apparaît **en temps réel** côté enseignant.
5. Cliquer **Valider** pour Amine. Côté étudiant, le statut passe à **Présence validée**.
6. Revenir à la liste d’appel : **Tous présents**, puis mettre **Sara Khelifi** en **Absent**. Enregistrer.
7. **Clôturer** : 1 absence, seuils vérifiés. La clôture aurait été bloquée s’il restait un scan en attente.
8. Se connecter avec `etudiant.b@demo.local` → **Mes absences** : Sara est à **33 %** d’absences injustifiées (5 absences / 15 séances) pour un seuil de **30 %** ; alerte et notification.

> Variante pour montrer le refus : faire scanner Sara, puis cliquer **Refuser** au lieu de la marquer manuellement. Elle devient absente après la décision.

## 3:30–4:45 — W2 : justificatif

1. Rester sur `etudiant.b@demo.local` → **Mes absences** → **Déposer un justificatif** (PDF/JPG/PNG).
2. Montrer le statut **En attente**.
3. Se connecter avec `n1@demo.local` → **Justificatifs** → ouvrir le fichier → **Accepter** avec un motif.
4. Revenir sur le compte de Sara : justificatif **Accepté**, taux injustifié **0 %**, notification.
5. Mentionner l’audit `JUSTIFICATIF_ACCEPTE`.

## 4:45–5:45 — M3 : ressources et RBAC

1. Se connecter avec `etudiant.autre@demo.local` (G2).
2. **Ressources** : le module M1 n’est pas proposé ; la ressource M2 limitée à G1 n’apparaît pas.
3. Ouvrir **Contrôle d’accès direct (démonstration)**, tester `RESS-M2-TD-G1` → **403**.
4. Se connecter avec `etudiant.a@demo.local` (G1), même test → téléchargement autorisé.
5. Option : compte `enseignant@demo.local`, ressource M1, **Nouvelle version**.

## 5:45–6:30 — Profils de supervision

1. `doyen@demo.local` (N2) : lecture faculté, pas d’écriture.
2. `ats@demo.local` (A3) : emploi du temps en lecture seule, pas de justificatifs.
3. `rectorat@demo.local` (N3) : vue globale, lecture seule.

## 6:30–7:00 — Clôture

- Ouvrir `http://localhost:4000/api/docs` : Swagger UI séparé de l’interface MUI.
- Montrer `docs/DATA_MODEL.md` : collections, index, absence de notes.
- Montrer `docs/QR.md` : QR + validation, jeton, idempotence, limites.
- Rappeler : disque local = une instance API ; mocks R13/PROGRES explicites ; QR sans MFA.

---

## Plan B si un port est occupé

```bash
# Arrêter les anciens processus, puis :
npm run demo
```

## Réinitialiser pendant la démo

En local (émulateurs) :

```bash
npm run seed:demo:reset
```

En Cloud, uniquement sur le projet de démonstration dédié :

```bash
ALLOW_PROD_SEED=true npm run seed:reset
```

Les comptes Firebase restent les mêmes ; se reconnecter après le reset.
