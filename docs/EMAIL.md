# E-mails (EmailJS)

Certains événements méritent plus qu’une notification dans l’application : l’utilisateur doit agir
ou se déplacer, ou la décision est officielle. R2 Pédagogie envoie alors aussi un e-mail via
[EmailJS](https://www.emailjs.com), depuis le serveur.

| Événement | Destinataire | Pourquoi un e-mail |
|---|---|---|
| Planning des EMD publié | chaque surveillant (un seul e-mail listant toutes ses surveillances : date, horaire, salle, épreuve, effectif) | convocation : il doit être présent |
| EMD annulé | ses surveillants | éviter un déplacement inutile |
| Remplaçant désigné | le remplaçant | il doit assurer une séance qu’il n’attend pas |
| Séance publiée déplacée | l’enseignant de la séance | changement d’horaire ou de salle |
| Absence présumée (+15 min sans appel) | l’enseignant | il doit régulariser |
| Campagne de vœux ouverte, relance | les enseignants (relance : retardataires seulement) | action attendue avant une date limite |
| Affectation validée ou modifiée | chaque enseignant concerné | charge définitive (document de référence) |
| Seuil d’absences dépassé | l’étudiant | risque d’exclusion avant la délibération |
| Décision d’exclusion (N2) | l’étudiant | décision officielle |

Les notifications de routine (EDT publié, justificatif accepté, préavis…) restent dans l’application
et le navigateur, pour ne pas épuiser le quota EmailJS.

## Configuration

1. Créer un compte EmailJS, ajouter un **Email Service** (Gmail, Outlook…) et un **Email Template**.
2. *Account → Security* : cocher **Allow EmailJS API for non-browser applications** (l’envoi part du serveur).
3. Renseigner dans `.env` : `EMAILJS_SERVICE_ID`, `EMAILJS_TEMPLATE_ID`, `EMAILJS_PUBLIC_KEY`,
   `EMAILJS_PRIVATE_KEY` (recommandé, *Account → API keys*) et `APP_PUBLIC_URL`.
4. Démonstration : `EMAIL_REDIRECT_TO=votre.adresse@exemple.org` envoie tout vers une seule boîte ;
   le destinataire réel apparaît dans le message. Les comptes de démo (`@demo.local`) n’ont pas de
   vraie boîte mail.
5. Adresses : colonne `users.email` (migration 0019) ; à défaut, l’adresse du compte de connexion.

Sans configuration, rien n’échoue : chaque e-mail est seulement journalisé dans la console du serveur.

## Modèle (template) EmailJS

Champs du modèle : **To Email** = `{{to_email}}`, **Subject** = `{{subject}}`. Contenu (HTML) :

```html
<div style="font-family:Arial,sans-serif;max-width:560px;color:#111827">
  <p style="color:#6B7280;font-size:13px;margin:0">PUI · R2 Pédagogie — Université Badji Mokhtar Annaba</p>
  <h2 style="font-size:20px;margin:12px 0">{{heading}}</h2>
  <p>Bonjour {{to_name}},</p>
  <p>{{message}}</p>
  <pre style="font-family:inherit;white-space:pre-wrap;background:#F5F6F8;padding:12px;border-radius:6px">{{details}}</pre>
  <p><a href="{{action_url}}" style="background:#0F1D32;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">{{action_label}}</a></p>
  <p style="color:#6B7280;font-size:12px">{{original_recipient}}</p>
</div>
```
