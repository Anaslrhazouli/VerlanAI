# Verlan.ai — Backlog

État : MVP construit, testé et vérifié en local. **Pas encore en ligne.**
Voir le bandeau en tête de [CLAUDE.md](CLAUDE.md) pour l'état technique détaillé.

---

## Les 3 prochaines étapes

### ~~1. Finir l'historique~~ — FAIT (2026-08-28)

- [x] L'historique est relu en base dans [app/app/page.tsx](app/app/page.tsx) (20 dernières)
- [x] Suppression par ligne et « tout supprimer » avec confirmation
- [x] Vérifié après rechargement : historique et votes persistent

### ~~1 bis. Vote de qualité~~ — FAIT (2026-08-28)

Pouce haut / bas sous chaque traduction et dans l'historique, stockés en base
(`translations.vote`, `voted_at`). Re-cliquer annule le vote.

Statistiques disponibles par requête SQL, par exemple :

```sql
select mode,
       count(*) filter (where vote = 1)  as utiles,
       count(*) filter (where vote = -1) as mauvaises,
       round(100.0 * count(*) filter (where vote = 1)
             / nullif(count(vote), 0), 1) as pct_utile
from public.translations group by mode;
```

- [ ] Écran d'administration pour lire ces statistiques sans passer par SQL
- [ ] Croiser les votes négatifs avec le prompt : un pic après modification = régression

### 2. Mettre en ligne — en fermant d'abord la faille de coût

**Le produit ne vaut rien tant que personne ne peut l'utiliser.** Mais en
l'état, une mise en ligne coûterait cher.

> ⚠️ **Faille identifiée** : le quota protège **par compte**, mais la création
> de compte est illimitée et gratuite. La confirmation par email étant
> désactivée, une seule personne peut créer 1 000 comptes avec des adresses
> qu'elle ne possède pas — soit **5 000 appels OpenAI gratuits**. Le quota par
> compte ne suffit pas tant que les comptes eux-mêmes sont gratuits et infinis.

À faire **avant** le déploiement :

- [ ] Réactiver la confirmation par email dans Supabase (*Authentication → Providers → Email → Confirm email*)
- [ ] Brancher un SMTP tiers — le service par défaut est restreint et inadapté à la production ; voir [la configuration](docs/production.md)
- [x] Implémenter et brancher `checkRateLimit()` — 20/minute et 100/24 h par adresse, Redis partagé en production, mémoire locale en développement (2026-09-04)
- [x] Rate limiting sur l'inscription et le renvoi de confirmation — 5/heure par adresse ; ne protège pas les appels directs à Supabase Auth
- [x] Renvoi du lien, confirmation sur un autre appareil, affichage des erreurs de callback (2026-09-04)
- [ ] Renseigner les deux variables Upstash et vérifier le stockage partagé réel
- [ ] Protéger aussi les endpoints publics Supabase Auth (confirmation, limites natives et protection antibot adaptée)
- [ ] Activer Google dans *Authentication → Providers* — le bouton existe mais renvoie une erreur

Déploiement :

- [ ] Importer le dépôt dans Vercel
- [ ] Déclarer les variables d'environnement, dont les deux variables Redis (voir [.env.example](.env.example))
- [ ] Vérifier que `OPENAI_API_KEY` n'est **pas** préfixée `NEXT_PUBLIC_`
- [ ] Ajouter l'URL de production aux *Redirect URLs* Supabase, sinon le callback OAuth cassera en prod
- [ ] Mettre un plafond de dépense sur le compte OpenAI
- [ ] Tester le parcours complet sur l'URL de production

---

### 3. Brancher le paiement

Les plans existent déjà en base : `free` (2 traductions au total, sans
explications ni historique), `basic` (15/semaine avec explications et
historique) et `pro` (illimité avec explications et historique).
`consume_quota()` lit ces droits depuis le plan de l'utilisateur.

- [x] Stripe Checkout pour `basic` (2 €/mois) et `pro` (5 €/mois) — achats désactivés sans configuration
- [x] Synchronisation privée des abonnements et de `profiles.plan` via `service_role`, avec verrou par compte
- [x] Page Tarifs, accès depuis le quota atteint et espace Abonnement
- [x] Résiliation en fin de période, expiration et impayés → droits gratuits et compteur gratuit conservé
- [x] Signature Stripe, doublons, ordre des événements et concurrence testés
- [x] Nom complet, photo `profilepic`, modification du profil et menu avec avatar
- [x] Migration profils/abonnements `20260905131807_subscription_profiles.sql` appliquée à distance (confirmé par le propriétaire, 2026-09-05)
- [ ] Appliquer la migration distante `20260905151751_tier_entitlements.sql`
- [ ] Appliquer ensuite `20260905181500_explanation_entitlement.sql`
- [ ] Renseigner les secrets/prix Stripe, `APP_URL` et la clé serveur Supabase ; configurer le portail et le webhook
- [ ] Recette Stripe test puis live selon [le guide](docs/subscriptions.md)

> Avant de construire ça : est-ce que des gens créent un compte ? Si la
> conversion démo → compte est nulle, le paiement ne sauvera rien. Voir
> « Mesurer » plus bas.

---

## Backlog

### Sécurité et robustesse

- [ ] Lancer le skill `security-review` sur l'ensemble du code avant la mise en ligne
- [ ] Revoir `get_advisors` Supabase après tout changement de schéma
- [ ] Décider si `.mcp.json` doit rester versionné (il expose le `project_ref` — sans danger, mais inutile aux collaborateurs)
- [ ] Politique de confidentialité réelle, maintenant qu'on stocke du texte utilisateur
- [ ] Page de suppression de compte (RGPD) — le `on delete cascade` est déjà en place côté base

### Qualité

- [ ] Tests E2E Playwright — le skill `e2e-testing-patterns` est installé mais aucun test n'existe. Parcours : démo → inscription → décodage → quota atteint
- [ ] Audit `web-design-guidelines` sur l'interface finie
- [ ] Test du mode `transform` aux 3 intensités avec un compte (vérifié une seule fois en `street`)
- [ ] Vérifier le rendu sur un vrai téléphone — le responsive n'a été testé qu'en navigateur redimensionné
- [ ] `prefers-reduced-motion` : écrit dans le CSS, jamais vérifié en conditions réelles

### Produit

- [ ] Les 8 termes du lexique de la landing sont écrits en dur dans [app/page.tsx](app/page.tsx). C'est du contenu éditorial, pas une sortie IA — acceptable, mais à ne pas laisser grossir : ça finirait par ressembler au dictionnaire que le produit n'est pas
- [ ] Bouton « signaler une mauvaise traduction » — présent dans la maquette, retiré faute de backend
- [x] Partage d'une traduction en image : aperçu, PNG vertical, téléchargement et menu natif. Carte démo marquée « SANS IA », textes longs conservés. Validation sur iPhone physique à faire avant publication.
- [x] L'espace Abonnement distingue la limite gratuite totale, la semaine Basic et Pro illimité
- [ ] Favoris de traductions/termes et recherche dans l'historique — prochaine amélioration recommandée ([audit produit](docs/product-review.md))
- [ ] Mode sombre : les tokens existent dans [app/globals.css](app/globals.css), aucun sélecteur ne les active

### Mesurer

La question centrale du MVP (§2 de CLAUDE.md) : **le manque du mode démo
convertit-il ?** Sans mesure, on avance à l'aveugle.

- [ ] Compter : visites → essais démo → inscriptions → 2ᵉ traduction → retour le lendemain
- [ ] Analytics sans cookie (Plausible, Vercel Analytics) — surtout **ne jamais** envoyer le contenu du textarea
- [ ] Relancer `pnpm eval` après chaque modification du prompt

### Plus tard

OCR de screenshots · audio · extension navigateur · clavier mobile · API B2B ·
glossaire éditorial · vote sur la qualité des traductions.

---

## Dette connue

| Sujet | État |
| --- | --- |
| `checkRateLimit()` | Implémenté et testé ; activation Redis réelle en attente de configuration |
| ~~Historique~~ | ~~Écrit en base, jamais relu~~ — résolu 2026-08-28 |
| Confirmation email | Désactivée (dev) — dangereux en production |
| Google OAuth | Code prêt, provider non activé |
| Tests E2E | Aucun |
| `consume_quota()` | Avertissement `security definer` de l'advisor — **intentionnel et documenté** dans la migration `0002`, ne pas « corriger » |
| GRANT par défaut | Supabase donne **tous** les privilèges à `authenticated` sur toute nouvelle table de `public`. Un `grant update (colonnes)` n'y change rien : il faut **révoquer** d'abord (migration `0004`). À refaire pour chaque table ajoutée |
