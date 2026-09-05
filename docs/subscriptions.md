# Profils et abonnements

## Ce que la branche fournit

Le parcours d'inscription demande le nom complet. Après confirmation email (si activée), la première connexion mène à `/account` pour ajouter une photo. Les comptes existants incomplets passent par le même écran. La photo est ensuite modifiable, comme le nom, et apparaît dans les en-têtes de l'application, de l'accueil, des tarifs et du compte.

`/pricing` présente Gratuit (2 traductions au total, sans explications ni historique), Basic (2 €/mois, 15/semaine avec explications et historique) et Pro (5 €/mois, illimité avec explications et historique). Les protections existantes de 20 demandes/minute et 100/24 h par adresse restent applicables. La semaine Basic repart le lundi à 00:00 UTC ; le quota gratuit ne se renouvelle pas.

Checkout, portail de facturation, webhooks et quotas sont implémentés. **Sans la configuration complète ci-dessous, les boutons payants sont désactivés et les routes de facturation refusent l'opération.** Un retour `?checkout=success` ne donne aucun droit : seule la synchronisation serveur d'un abonnement Stripe actif, non expiré et au prix reconnu le fait.

## 1. Appliquer la migration Supabase avant le déploiement

Projet : `odjfxslgzyqlmrdsubzn`. Après la migration profils/abonnements déjà appliquée, appliquer aussi :

```text
supabase/migrations/20260905151751_tier_entitlements.sql
supabase/migrations/20260905181500_explanation_entitlement.sql
```

Avec le CLI authentifié et le projet lié :

```bash
supabase migration list
supabase db push --dry-run
supabase db push
```

Vérifier que seules les migrations attendues sont proposées. Si le projet n'est pas lié, utiliser `supabase login`, puis `supabase link --project-ref odjfxslgzyqlmrdsubzn` ; saisir le mot de passe de base dans le terminal si demandé. Autre possibilité : exécuter la nouvelle migration dans le SQL Editor, en une transaction, puis réconcilier son historique CLI avant un futur `db push`.

La première migration ajoute les profils et la facturation. Les deux nouvelles migrations appliquent les trois droits commerciaux, ajoutent les compteurs par période, bloquent l’historique gratuit par RLS et exposent à l’API le droit aux explications. Les rôles clients n'ont aucun droit d'écriture sur la facturation ni sur `profiles.plan`.

Le bucket public **`profilepic`** existant est réutilisé. La migration fixe ses types d'image et sa limite de stockage, et restreint les écritures au chemin `<auth.uid()>/avatar.jpg`, y compris en présence d'une ancienne policy permissive. Les autres buckets ne changent pas. Le lien d'une photo reste public ; les noms et les abonnements sont privés.

L'application accepte JPG/PNG/WebP jusqu'à **4 Mio**, décode réellement l'image, la recadre en 512 × 512 JPEG et supprime EXIF/GPS. La limite laisse une marge sous les [4,5 Mo des Functions Vercel](https://vercel.com/docs/functions/limitations). Les fichiers HEIC ne sont pas pris en charge : les exporter en JPG. Le bucket accepte jusqu'à 5 Mio, mais l'upload applicatif est volontairement plus petit.

## 2. Configurer Stripe en mode test

Créer deux produits avec un prix récurrent mensuel en EUR, quantité 1 :

| Offre | Montant | Variable serveur |
| --- | --- | --- |
| Basic | 2,00 € / mois | `STRIPE_PRICE_BASIC=price_...` |
| Pro | 5,00 € / mois | `STRIPE_PRICE_PRO=price_...` |

Garder les montants finaux cohérents avec ceux affichés : ne pas ajouter une taxe exclusive qui augmenterait le total annoncé. La fiscalité et les informations commerciales du compte Stripe restent à configurer selon l'activité. Le code n'active ni essai gratuit ni promotion. Un prix erroné (montant, devise, périodicité ou désactivé) bloque Checkout.

Renseigner `.env.local`, puis les secrets Vercel correspondants :

```dotenv
APP_URL=http://localhost:3005
SUPABASE_SECRET_KEY=
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_BASIC=price_...
STRIPE_PRICE_PRO=price_...
```

`APP_URL` doit correspondre au port réel en développement. En production : origine HTTPS canonique sans chemin, query ou fragment. Les trois clés secrètes restent strictement serveur, sans préfixe `NEXT_PUBLIC_`. Aucune clé publishable Stripe n'est nécessaire : Checkout est hébergé chez Stripe. Ne pas mélanger les identifiants test et live.

Le SDK officiel est épinglé à `stripe@22.6.1`, API `2026-08-26.dahlia`. Le module de facturation et le client admin sont utilisés uniquement par les routes serveur.

## 3. Webhook et portail client

Créer une destination webhook vers :

```text
https://TON-DOMAINE/api/billing/webhook
```

Utiliser les événements du compte (pas les événements Connect), format snapshot, avec la version d'API ci-dessus :

```text
customer.subscription.created
customer.subscription.updated
customer.subscription.deleted
checkout.session.completed
checkout.session.async_payment_succeeded
checkout.session.async_payment_failed
invoice.paid
invoice.payment_failed
```

Copier son secret de signature dans `STRIPE_WEBHOOK_SECRET`. Pour tester localement, le CLI Stripe relaie les événements :

```bash
stripe login
stripe listen --forward-to localhost:3005/api/billing/webhook
```

Utiliser alors le `whsec_...` donné par le CLI, qui diffère du secret de la destination de production. Redémarrer Next.js après modification des variables.

Dans le **Customer Portal**, activer la gestion des moyens de paiement, l'historique/factures, le changement entre les deux produits et la résiliation **en fin de période**. Désactiver les quantités modifiables, les produits supplémentaires et les essais. Pour un changement d'offre, choisir les règles de facturation/prorata voulues ; pour un passage immédiat vers Pro, exiger le paiement avant l'attribution du nouveau niveau. Si les changements en attente de paiement ne sont pas disponibles avec la configuration du portail, planifier les changements à la fin de période. Vérifier ces réglages pendant la recette Stripe.

L'application relit l'état actuel chez Stripe sous un verrou par compte, au lieu de faire confiance à l'ordre des événements. Les webhooks retardés/doublons ne remettent donc pas un ancien plan. Une panne renvoie `503` pour que Stripe réessaie. Un paiement ouvert est réutilisé ; choisir une autre offre expire l'ancien Checkout. Les états `past_due`, `unpaid`, `paused`, `incomplete`, `canceled` et `trialing` n'accordent pas de quota payant. Une résiliation en fin de période conserve les droits jusqu'à son échéance. L'expiration est vérifiée en base à chaque consommation, même si le webhook tarde.

Sources : [Checkout pour abonnements](https://docs.stripe.com/billing/subscriptions/build-subscriptions?platform=web), [webhooks](https://docs.stripe.com/webhooks), [objet Subscription](https://docs.stripe.com/api/subscriptions/object).

## 4. Recette avant activation réelle

1. Inscription, confirmation email, photo, modification du nom/photo, déconnexion/reconnexion. Vérifier l'objet dans `profilepic` et l'avatar après rechargement.
2. Deux comptes distincts : aucune modification de l'autre profil, photo ou abonnement ; aucune auto-attribution de plan avec la clé publique.
3. Checkout Basic puis Pro en mode test, carte refusée, authentification supplémentaire, fermeture/retour arrière. Le quota reste gratuit sans paiement confirmé.
4. Livraison/rejeu du webhook, renouvellement, changement d'offre, impayé et résiliation. Comparer `/account/billing`, `subscriptions` et `quota_status()` ; vérifier les périodes `lifetime`, `week` et `none`, puis l’accès à l’historique.
5. Portail : facture, carte et résiliation ; revenir dans l'app et actualiser l'état si le webhook est encore en cours. Ne pas modifier manuellement `profiles.plan` pour simuler une réussite.
6. Activer les alertes d'échec de webhook dans Stripe. En cas d'incident, corriger la configuration puis renvoyer l'événement depuis le dashboard ; l'API relit l'abonnement actuel. Plusieurs abonnements vivants pour le même client bloquent la synchronisation et nécessitent une résolution dans Stripe.
7. Remplacer les secrets/prix test par ceux du mode live, configurer son propre webhook et son portail, puis refaire une recette. Compléter aussi [les prérequis SMTP, OAuth et Redis](production.md).

## Vérification reproductible sans comptes distants

`pnpm test` teste les routes avec les transports externes simulés, le vrai SDK pour les signatures, Sharp pour les photos et PostgreSQL/PGlite pour toutes les migrations et la RLS. Aucun paiement ni appel OpenAI réel.

Pour inspecter le parcours dans un navigateur sans clés, lancer d'abord :

```bash
node tests/fixtures/profile-server.mjs
```

Puis dans un deuxième terminal PowerShell :

```powershell
$env:VERLAN_UI_TEST = '1'
$env:NEXT_PUBLIC_SUPABASE_URL = 'http://127.0.0.1:54329'
$env:NEXT_PUBLIC_SUPABASE_ANON_KEY = 'local-fixture-anon'
$env:OPENAI_API_KEY = ''
$env:STRIPE_SECRET_KEY = ''
pnpm dev --port 3006
```

Ouvrir `/signup` sur `http://localhost:3006`, utiliser une adresse `@example.test` et une image factice. Cette fixture locale utilise un compte fixe, ne vérifie pas un vrai mot de passe et conserve ses données en mémoire. Ne jamais l'exposer ni l'utiliser comme service de production. L'isolation de build évite de perturber le serveur habituel. Les traductions IA et les paiements y sont désactivés. Arrêter les deux processus à la fin.

**Limite de la recette de cette branche :** aucune clé Stripe ni accès administrateur au Supabase distant n'était disponible. Les migrations et parcours locaux sont vérifiés ; l'application de la migration distante, le vrai bucket, le portail configuré et les transactions Stripe restent à valider avec la procédure ci-dessus.

Recette locale effectuée le 5 septembre 2026 : 97 tests réussis, dont les trois périodes de quota et la RLS de l’historique. TypeScript, ESLint et build de production validés. Parcours navigateur : inscription avec nom, finalisation du profil, aperçu, erreur d'upload puis nouvelle tentative réussie, modification du nom/photo, avatar chargé dans la navigation, accès au compte au clavier, tarifs et quota gratuit. Rendus inspectés à 320 px, 390 px et sur desktop. Une URL de retour de paiement fabriquée n'active aucune offre.
