# Verlan.ai

**Comprends le français d'aujourd'hui.**

Verlan.ai décode et transforme le français réel : verlan, argot, darija (DZ / MA / TN), Arabizi, langage SMS, internet et anglicismes. Colle une phrase, l'IA te l'explique — ou écris en français standard et récupère la version slang.

- **Décode** — complexe → clair, avec explication terme par terme
- **Transforme** — standard → familier / argot / street

Ce n'est pas un dictionnaire : c'est une interprétation contextuelle par l'API OpenAI (Responses API + Structured Outputs). Le produit analyse la **langue**, jamais la personne.

## Modèle d'accès

| | Sans compte | Avec un compte |
| --- | --- | --- |
| Moteur | Dictionnaire local, **sans IA** | OpenAI, analyse contextuelle |
| Où | Dans le navigateur | Serveur |
| Quota | Illimité | **2 au total** (plan `free`) |
| Historique | Session uniquement | Basic et Pro uniquement |
| Explications détaillées | Non | Basic et Pro uniquement |

Le verrou est **côté serveur** : `/api/translate` répond `401` sans session, et le quota est consommé par une fonction Postgres atomique dont la limite est lue depuis le plan de l'utilisateur — jamais transmise par le client.

Les offres `basic` (2 €/mois, 15/semaine avec explications et historique) et `pro` (5 €/mois, traductions illimitées avec explications et historique) sont intégrées à Stripe Checkout et au portail client. Les protections anti-abus s'appliquent à toutes les offres. Sans configuration Stripe, les achats restent désactivés. [Configuration et recette des abonnements](docs/subscriptions.md).

L'inscription demande un **nom complet**, puis une **photo de profil** après connexion/confirmation. L'espace `/account` permet de les modifier ; le menu affiche le nom et l'avatar. Les photos sont stockées dans le bucket public Supabase `profilepic`, avec des écritures limitées au propriétaire.

## Prérequis

- Node.js ≥ 20.12
- pnpm ≥ 10
- Une clé API OpenAI

## Installation

```bash
pnpm install
cp .env.example .env.local
# renseigner OPENAI_API_KEY dans .env.local
pnpm dev
```

L'application tourne sur [http://localhost:3000](http://localhost:3000) — landing sur `/`, application sur `/app`.

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `OPENAI_API_KEY` | Clé API OpenAI. **Serveur uniquement** — jamais exposée au navigateur, jamais commitée, jamais logguée. |
| `OPENAI_MODEL` | Modèle utilisé (défaut : `gpt-5.6-terra`). |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase. Publique par conception. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Clé publique Supabase. **Publique par conception** — la sécurité repose sur la Row Level Security. L’ancien nom `NEXT_PUBLIC_SUPABASE_ANON_KEY` reste accepté. |
| `UPSTASH_REDIS_REST_URL` | Endpoint HTTPS Redis pour les compteurs partagés. Obligatoire sur Vercel ; facultatif en développement. |
| `UPSTASH_REDIS_REST_TOKEN` | Token Redis en écriture. Serveur uniquement. Ne jamais utiliser le préfixe `NEXT_PUBLIC_`. |
| `APP_URL` | Origine canonique pour les retours Stripe ; HTTPS en production. |
| `SUPABASE_SECRET_KEY` | Secret serveur réservé à la synchronisation de facturation. L’ancien nom `SUPABASE_SERVICE_ROLE_KEY` reste accepté. |
| `STRIPE_SECRET_KEY` | Clé secrète Stripe, côté serveur uniquement. |
| `STRIPE_WEBHOOK_SECRET` | Secret de signature de la destination webhook. |
| `STRIPE_PRICE_BASIC`, `STRIPE_PRICE_PRO` | Deux prix mensuels EUR Stripe, respectivement 2 € et 5 €. |

### Changer de modèle OpenAI

Modifier `OPENAI_MODEL` dans `.env.local` puis redémarrer :

```bash
OPENAI_MODEL=gpt-5.6-luna   # test coût/qualité plus agressif
```

Après un changement de modèle, lancer `pnpm eval` pour vérifier la qualité linguistique.

## Commandes

```bash
pnpm dev         # serveur de développement
pnpm build       # build de production
pnpm start       # serveur de production
pnpm lint        # ESLint
pnpm typecheck   # tsc --noEmit
pnpm test        # tests unitaires (OpenAI mocké — rapide, gratuit, déterministe)
pnpm eval        # evals linguistiques (VRAIE API — ~12 appels payants, hors CI)
```

## Partager une traduction

Après un décodage ou une transformation, **Partager** ouvre l'aperçu d'une carte
PNG avec la phrase analysée, le résultat et le logo Verlan.ai. Le format habituel
est 1080 × 1920 (9:16) ; les textes longs produisent une carte plus haute pour
rester complets. Les résultats du dictionnaire portent la mention **DÉMO · SANS IA**.

Le fichier est généré dans le navigateur, sans nouvel appel IA, stockage public,
ni texte dans une URL. **Choisir une application** utilise le menu natif quand
le navigateur accepte le partage de fichiers ; les destinations dépendent des
apps installées. Le bouton **Télécharger l'image** reste disponible.
Le partage natif demande un contexte sécurisé (HTTPS, ou localhost pour le développement).

## Tests

Deux suites, volontairement séparées :

- **`pnpm test`** — validation Zod, `buildUserInput`, contrat de `/api/translate` (200 / 400 / 401 / 429 / 502 / 503), limitation des requêtes, confirmation email, cartes, profils et facturation. Les transports externes sont simulés ; PostgreSQL/PGlite exécute les migrations et vérifie la RLS, Sharp traite les images et le vrai SDK Stripe vérifie les signatures. Aucune clé requise, aucun coût.
- **`pnpm eval`** — les 12 fixtures linguistiques du cahier des charges (verlan, mélange fr-darija, Arabizi, ambiguïté, 3 intensités…) contre la vraie API, avec des assertions sémantiques souples. À lancer quand le prompt ou le modèle change.

## Build

```bash
pnpm build && pnpm start
```

## Déploiement Vercel

1. Importer le repo dans Vercel.
2. Déclarer `OPENAI_API_KEY` et `OPENAI_MODEL` dans *Project Settings → Environment Variables*.
3. Déclarer aussi `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
4. Appliquer les migrations `supabase/migrations/` sur le projet Supabase.
5. Configurer `UPSTASH_REDIS_REST_URL` et `UPSTASH_REDIS_REST_TOKEN`.
6. Suivre [la configuration de production](docs/production.md) pour les emails et Google, puis déployer.

Le limiteur est branché : 20 tentatives de traduction par minute et 100 par fenêtre de 24 heures par adresse, plus 5 inscriptions/renvois d'email par heure. Il s'ajoute au quota par compte. Redis exécute les compteurs atomiquement, sans nouvelle dépendance npm. Les adresses sont pseudonymisées par HMAC avant leur envoi à Redis ; les clés expirent au plus tard après 24 heures. Les utilisateurs qui partagent une connexion partagent aussi ces limites.

Sur Vercel, seul l'en-tête d'adresse fourni par la plateforme est accepté ; les IPv6 sont regroupées par préfixe /64. Si Redis ou l'adresse de confiance manque en production, les opérations protégées échouent temporairement avant tout débit du quota. `pnpm dev` fonctionne sans Redis, avec des compteurs en mémoire qui repartent au redémarrage. `pnpm start` utilise les exigences de production ; un autre hébergeur demanderait un adaptateur d'adresse de confiance.

## Architecture

```text
app/
  page.tsx                 # landing (hero + démo réelle, sections produit)
  app/page.tsx             # écran principal de l'app
  api/translate/route.ts   # POST /api/translate — validation, appel OpenAI, revalidation
  layout.tsx               # fonts, metadata, tokens
  globals.css              # design tokens (DESIGN.md) + Tailwind

components/
  translator.tsx           # orchestrateur client (modes, chips, textarea, états)
  mode-switch.tsx          # switch Décode / Transforme
  result-panel.tsx         # phrase analysée, résultat, alternative, registres, termes
  term-card.tsx            # ligne de terme expliqué
  register-badges.tsx      # badges linguistiques neutres
  copy-button.tsx          # Copier → Copié ✓
  share-button.tsx         # Partager → aperçu de la carte
  share-dialog.tsx         # dialogue accessible, partage natif et téléchargement
  logo.tsx                 # « Le Retourné » + wordmark
  permutation-cycle.tsx    # dispositif MERCI ↓ CIMER

lib/
  constants.ts             # MAX_INPUT_CHARS (source unique)
  share-card.ts            # rendu Canvas → fichier PNG, chargé à la demande
  share-card-layout.ts     # mise en page, retours à la ligne et textes longs
  share-image.ts           # capacité de partage et gestion de l'annulation
  patterns/                # dictionnaire local du mode démo (sans IA)
  supabase/                # clients navigateur et serveur (@supabase/ssr)
  openai.ts                # client Responses API (store:false, effort low)
  rate-limit.ts            # abstraction checkRateLimit
  prompts/translator.ts    # prompt versionné + buildUserInput
  schemas/translate.ts     # Zod : requête + réponse (même contrat que le JSON Schema)
  schemas/translation-json-schema.ts  # Structured Output strict

supabase/
  migrations/              # schéma, RLS, consume_quota() atomique

tests/
  *.test.ts                # suite unitaire (mockée)
  evals/translator.eval.ts # 12 fixtures linguistiques (vraie API)
```

Flux d'une requête :

```text
Sans compte
  Browser → translateWithPatterns()   # dictionnaire local, aucun réseau

Avec un compte
  Browser → POST /api/translate
          → validation Zod                    (400 si invalide)
          → session Supabase                  (401 si absente)
          → limitation par adresse            (429 RATE_LIMITED / 503 si indisponible)
          → consume_quota()                   (429 si le quota est atteint)
          → OpenAI Responses API              (JSON Schema strict, store:false)
          → revalidation Zod de la sortie     (502 si invalide)
          → historique si Basic/Pro           (best-effort, n'échoue jamais la requête)
          → réponse JSON + usage { used, quota, period }
```

## Confidentialité

- `store: false` sur chaque requête OpenAI — rien n'est conservé par le fournisseur.
- **Mode démo (sans compte)** : le décodage se fait par dictionnaire local, dans le navigateur. Aucun appel réseau, aucune donnée enregistrée.
- **Avec Basic ou Pro** : les traductions sont enregistrées dans un historique privé, isolé par Row Level Security et supprimable par l'utilisateur. L’offre gratuite ne conserve aucun historique.
- Les logs serveur ne contiennent **jamais** le texte utilisateur — uniquement `request_id`, mode, longueur, latence, statut, usage tokens.
- Aucun contenu utilisateur dans les URLs.
- Le partage crée une image locale ; seul le choix explicite d'une application la transmet à cette application.
- La clé API n'existe que côté serveur (`.env.local`, ignoré par git).
