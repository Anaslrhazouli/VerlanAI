-- Vote de qualite sur une traduction : 1 = utile, -1 = mauvaise, null = pas d'avis.
--
-- Le vote vit sur la ligne `translations` plutot que dans une table separee :
-- une traduction appartient a un seul utilisateur, il n'y a donc jamais
-- plusieurs votants pour une meme ligne.

alter table public.translations
  add column if not exists vote     smallint,
  add column if not exists voted_at timestamptz;

do $$
begin
  alter table public.translations
    add constraint translations_vote_valide check (vote is null or vote in (-1, 1));
exception when duplicate_object then null;
end $$;

-- Une policy UPDATE doit porter USING *et* WITH CHECK : sans WITH CHECK, un
-- utilisateur pourrait reassigner user_id et deplacer sa ligne chez un autre.
create policy translations_update_own on public.translations
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Index partiel : les statistiques ne lisent que les lignes votees, qui
-- resteront une minorite. Inutile d'indexer les null.
create index if not exists translations_vote_idx
  on public.translations (vote, created_at desc)
  where vote is not null;
