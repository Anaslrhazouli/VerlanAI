-- Verlan.ai — comptes, quota journalier et historique.
--
-- Modele : anonyme = patterns locaux (aucun appel IA, aucune ligne ici).
--          connecte = IA, plafonnee par un quota journalier lu depuis le plan.
--
-- Regles appliquees (skill supabase-postgres-best-practices) :
--   - RLS activee ET forcee sur toutes les tables ;
--   - auth.uid() enveloppe dans (select ...) pour etre evalue une seule fois ;
--   - index sur chaque colonne de cle etrangere et de policy ;
--   - security definer avec search_path = '' et verification d'identite interne.

-- ---------------------------------------------------------------------------
-- 1. Plans et limites
-- ---------------------------------------------------------------------------
-- Table de correspondance plutot qu'un CASE fige : changer 5 -> 10 devient un
-- UPDATE, sans migration ni redeploiement. daily_limit NULL = illimite.

create table if not exists public.plan_limits (
  plan        text primary key,
  daily_limit int,
  constraint plan_limits_daily_limit_positive
    check (daily_limit is null or daily_limit > 0)
);

insert into public.plan_limits (plan, daily_limit) values
  ('free',   5),    -- aujourd'hui : 5 traductions IA par jour
  ('basic', 39),    -- futur abonnement 2 EUR / mois
  ('pro',   null)   -- futur abonnement 5 EUR / mois, illimite
on conflict (plan) do nothing;

alter table public.plan_limits enable row level security;
alter table public.plan_limits force row level security;

-- Lisible par tous les comptes (l'UI affiche la limite), jamais modifiable.
create policy plan_limits_select on public.plan_limits
  for select to authenticated using (true);

-- ---------------------------------------------------------------------------
-- 2. Profils
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  plan       text not null default 'free' references public.plan_limits (plan),
  created_at timestamptz not null default now()
);

-- Index de cle etrangere : Postgres ne le cree pas seul.
create index if not exists profiles_plan_idx on public.profiles (plan);

alter table public.profiles enable row level security;
alter table public.profiles force row level security;

-- Lecture de son seul profil. Aucune policy d'ecriture : un utilisateur ne
-- doit jamais pouvoir se promouvoir en 'pro'. Les changements de plan passeront
-- par le service_role (webhook Stripe), qui contourne la RLS.
create policy profiles_select_own on public.profiles
  for select to authenticated
  using ((select auth.uid()) = id);

-- Creation automatique du profil a l'inscription.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Fonction de trigger uniquement : personne ne doit pouvoir l'appeler en RPC.
-- Postgres accorde EXECUTE a PUBLIC par defaut sur toute nouvelle fonction.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- 3. Compteur de quota
-- ---------------------------------------------------------------------------
-- Volontairement separe de `translations` : si l'utilisateur supprime son
-- historique, son quota du jour ne doit pas se reinitialiser.

create table if not exists public.usage_daily (
  user_id uuid not null references auth.users (id) on delete cascade,
  day     date not null default current_date,
  count   int  not null default 0,
  primary key (user_id, day)
);

alter table public.usage_daily enable row level security;
alter table public.usage_daily force row level security;

-- Lecture seule : l'UI affiche « 2 / 5 ». L'ecriture passe exclusivement par
-- consume_quota(), sinon on pourrait remettre son compteur a zero.
create policy usage_daily_select_own on public.usage_daily
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 4. Historique
-- ---------------------------------------------------------------------------

create table if not exists public.translations (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  mode        text not null check (mode in ('decode', 'transform')),
  locale_hint text not null check (locale_hint in ('auto', 'fr', 'dz', 'ma', 'tn')),
  intensity   text check (intensity in ('familier', 'argot', 'street')),
  input_text  text not null,
  result      jsonb not null,
  created_at  timestamptz not null default now()
);

-- Sert la requete reelle de l'UI : « mon historique, du plus recent au plus
-- ancien ». Composite plutot que deux index simples.
create index if not exists translations_user_created_idx
  on public.translations (user_id, created_at desc);

alter table public.translations enable row level security;
alter table public.translations force row level security;

create policy translations_select_own on public.translations
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy translations_insert_own on public.translations
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy translations_delete_own on public.translations
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- 5. Consommation atomique du quota
-- ---------------------------------------------------------------------------
-- La limite n'est PAS un parametre : elle est lue depuis le plan de l'appelant.
-- Sinon, la cle anon etant publique, n'importe qui pourrait appeler la fonction
-- depuis le navigateur avec une limite arbitraire et contourner le plafond.
--
-- L'increment et la verification tiennent dans un seul INSERT ... ON CONFLICT :
-- deux onglets ou un double-clic ne peuvent pas passer au travers.

create or replace function public.consume_quota()
returns table (allowed boolean, used int, quota int)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_limit int;
  v_count int;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select pl.daily_limit into v_limit
  from public.profiles p
  join public.plan_limits pl on pl.plan = p.plan
  where p.id = v_uid;

  if not found then
    raise exception 'PROFILE_MISSING' using errcode = 'P0002';
  end if;

  -- Plan illimite : on compte pour les statistiques, sans plafonner.
  if v_limit is null then
    insert into public.usage_daily (user_id, day, count)
    values (v_uid, current_date, 1)
    on conflict (user_id, day)
      do update set count = public.usage_daily.count + 1
    returning public.usage_daily.count into v_count;

    return query select true, v_count, null::int;
    return;
  end if;

  insert into public.usage_daily (user_id, day, count)
  values (v_uid, current_date, 1)
  on conflict (user_id, day)
    do update set count = public.usage_daily.count + 1
    where public.usage_daily.count < v_limit
  returning public.usage_daily.count into v_count;

  -- Aucune ligne retournee => la clause WHERE a bloque : quota atteint.
  if v_count is null then
    select u.count into v_count
    from public.usage_daily u
    where u.user_id = v_uid and u.day = current_date;

    return query select false, coalesce(v_count, v_limit), v_limit;
    return;
  end if;

  return query select true, v_count, v_limit;
end;
$$;

revoke execute on function public.consume_quota() from public, anon;
grant  execute on function public.consume_quota() to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Etat du quota (lecture seule, sans consommer)
-- ---------------------------------------------------------------------------

create or replace function public.quota_status()
returns table (used int, quota int)
language sql
security definer
set search_path = ''
stable
as $$
  select
    coalesce(u.count, 0)::int as used,
    pl.daily_limit            as quota
  from public.profiles p
  join public.plan_limits pl on pl.plan = p.plan
  left join public.usage_daily u
    on u.user_id = p.id and u.day = current_date
  where p.id = (select auth.uid());
$$;

revoke execute on function public.quota_status() from public, anon;
grant  execute on function public.quota_status() to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Exposition a la Data API
-- ---------------------------------------------------------------------------
-- Une table creee en SQL n'est pas forcement jointe par les roles anon /
-- authenticated : sans ces GRANT, PostgREST repond « permission denied »
-- meme avec des policies RLS correctes. C'est distinct de la RLS — le GRANT
-- ouvre la table, la RLS filtre les lignes.
--
-- Aucun GRANT pour `anon` : un visiteur non connecte n'a rien a lire ici,
-- il utilise le mode demo local.

grant select                 on public.plan_limits  to authenticated;
grant select                 on public.profiles     to authenticated;
grant select                 on public.usage_daily  to authenticated;
grant select, insert, delete on public.translations to authenticated;
