# Configuration de production

État vérifié le 2026-09-04 : l'API publique de configuration du projet Supabase indique `mailer_autoconfirm: true` et `external.google: false`. Ces réglages n'ont pas été modifiés. Le code de protection et le parcours email sont prêts ; Redis réel, livraison SMTP et Google restent à configurer et à vérifier.

## Compteurs partagés sur Vercel

Créer ou utiliser une base Upstash Redis, puis définir côté serveur `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN` avec un token en écriture. Aucun de ces noms ne doit commencer par `NEXT_PUBLIC_`. L'implémentation utilise [l'API REST Redis](https://upstash.com/docs/redis/features/restapi) et une commande EVAL atomique.

Les limites par adresse sont de 20 tentatives de traduction/minute et 100/24 heures, ainsi que 5 inscriptions ou renvois de confirmation/heure. Les fenêtres commencent à la première tentative acceptée. Le quota du plan reste indépendant. Les réseaux partagés (famille, école, entreprise) partagent ces limites ; réévaluer les seuils avec le trafic réel.

Vercel fournit `VERCEL=1` et l'[adresse de confiance](https://vercel.com/docs/headers/request-headers#x-vercel-forwarded-for). Ne pas définir artificiellement cette variable ailleurs : un autre hébergeur nécessite son propre adaptateur de proxy fiable. En production, une configuration incomplète ou une panne suspend les appels protégés ; il n'y a aucun repli sur un compteur local. La démo continue à fonctionner sans réseau.

## Confirmation email et SMTP

Dans le projet Supabase `odjfxslgzyqlmrdsubzn` :

1. Configurer le SMTP avec un domaine expéditeur vérifié, l'adresse d'expédition, l'hôte, le port, l'utilisateur et le mot de passe du fournisseur. Garder ces identifiants dans Supabase. Le [SMTP par défaut](https://supabase.com/docs/guides/auth/auth-smtp) n'est pas destiné à la production.
2. Activer **Confirm email**. Cela protège les nouvelles inscriptions ; les comptes automatiquement confirmés auparavant ne sont pas rétroactivement vérifiés.
3. Renseigner la **Site URL** de production et autoriser son URL `/auth/callback`. Ajouter séparément les callbacks de développement nécessaires, sans wildcard de production.
4. Pour ouvrir une confirmation depuis un autre appareil, utiliser ce lien dans le modèle **Confirm signup** :

```html
<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&amp;type=email">Confirmer mon email</a>
```

Le serveur vérifie le token puis redirige uniquement vers `/app`. Le parcours PKCE existant reste pris en charge. Un lien invalide ou expiré mène à la connexion, avec un message et un formulaire de renvoi. Ce fonctionnement suit le [parcours email Supabase](https://supabase.com/docs/guides/auth/passwords).

La limite de notre Server Action ne couvre pas les appels directs à `/auth/v1/signup` ou `/resend` chez Supabase : la clé publique permet de les appeler. Régler aussi les [limites natives Auth](https://supabase.com/docs/guides/auth/rate-limits). Avant d'activer un CAPTCHA côté fournisseur, intégrer son widget et transmettre son token ; l'activer seul casserait les formulaires actuels.

## Google OAuth

Suivre la [configuration Google officielle](https://supabase.com/docs/guides/auth/social-login/auth-google) : créer/utiliser un client OAuth Web, configurer l'écran de consentement et fournir son client ID et son secret dans le provider Google de Supabase. La redirection autorisée dans Google est :

```text
https://odjfxslgzyqlmrdsubzn.supabase.co/auth/v1/callback
```

Supabase redirige ensuite vers `/auth/callback` sur le site. Les secrets OAuth restent dans le dashboard Supabase. Vérifier les utilisateurs de test ou la publication de l'écran de consentement selon le statut de l'application Google.

## Vérifications avant ouverture

- Exécuter `pnpm lint`, `pnpm typecheck`, `pnpm test` et `pnpm build`.
- Avec Redis configuré, vérifier une limite depuis plusieurs instances et le délai `Retry-After` ; les tests unitaires simulent son transport HTTP, ils ne certifient pas la configuration du service réel.
- Vérifier inscription, réception, confirmation dans un autre navigateur, lien expiré et renvoi, puis connexion Google.
- Vérifier qu'un utilisateur anonyme reçoit `401` et qu'un blocage temporaire ne débite ni quota ni appel IA.
- Vérifier aussi les réglages Supabase via un appel direct : les seules protections du frontend ou du serveur Next.js ne suffisent pas pour son API publique.
