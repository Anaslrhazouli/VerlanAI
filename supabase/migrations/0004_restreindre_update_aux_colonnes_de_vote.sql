-- CORRECTIF DE SECURITE — a lire avant de toucher aux GRANT de ce projet.
--
-- Supabase accorde par defaut TOUS les privileges au role `authenticated` sur
-- les nouvelles tables du schema `public`. Un `grant update (colonnes)` ne
-- restreint donc rien : il s'ajoute a un droit deja total, il ne le remplace pas.
--
-- Tant que `translations` n'avait aucune policy UPDATE, la RLS bloquait quand
-- meme toute ecriture. Mais la migration 0003 a ajoute cette policy pour
-- permettre le vote — ce qui a ouvert d'un coup TOUTES les colonnes.
--
-- Consequence constatee en test : un utilisateur pouvait reecrire `result` sur
-- sa propre ligne, c'est-a-dire falsifier la donnee meme que le vote sert a
-- mesurer. Des statistiques de qualite modifiables par le votant ne valent rien.
--
-- Regle a retenir : la RLS choisit les LIGNES, jamais les COLONNES. Pour
-- restreindre des colonnes il faut REVOQUER le droit large d'abord, puis
-- accorder le droit etroit.

revoke update on public.translations from authenticated;
grant  update (vote, voted_at) on public.translations to authenticated;

-- Meme precaution ailleurs : ne pas dependre de l'absence de policy comme
-- unique protection. Si quelqu'un ajoute un jour une policy UPDATE sur
-- `profiles`, un utilisateur pourrait se promouvoir en `pro` — les changements
-- de plan doivent rester reserves au service_role (webhook de paiement).
revoke insert, update, delete on public.profiles    from authenticated;
revoke insert, update, delete on public.usage_daily from authenticated;
revoke insert, update, delete on public.plan_limits from authenticated;
