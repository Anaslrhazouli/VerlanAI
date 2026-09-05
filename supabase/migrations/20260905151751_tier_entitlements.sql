-- Nouveaux droits commerciaux :
--   free  = 2 traductions IA au total, sans historique ;
--   basic = 15 traductions IA par semaine, avec historique ;
--   pro   = traductions illimitees, avec historique.
--
-- `usage_daily` reste disponible comme historique technique des anciens
-- compteurs. Les nouveaux droits vivent dans `usage_periods`, avec une cle de
-- fenetre stable : cela evite qu'une utilisation Basic consomme le forfait
-- Free apres une resiliation, et rend l'increment concurrent atomique.

alter table public.plan_limits
  rename column daily_limit to quota_limit;

alter table public.plan_limits
  rename constraint plan_limits_daily_limit_positive
  to plan_limits_quota_limit_positive;

alter table public.plan_limits
  add column quota_period text not null default 'day',
  add column history_enabled boolean not null default true;

update public.plan_limits set
  quota_limit = case plan when 'free' then 2 when 'basic' then 15 else null end,
  quota_period = case plan when 'free' then 'lifetime' when 'basic' then 'week' else 'none' end,
  history_enabled = plan <> 'free'
where plan in ('free', 'basic', 'pro');

alter table public.plan_limits
  add constraint plan_limits_quota_period_valid
    check (quota_period in ('lifetime', 'week', 'none')),
  add constraint plan_limits_quota_shape_valid
    check ((quota_period = 'none') = (quota_limit is null));

create table public.usage_periods (
  user_id uuid not null references auth.users(id) on delete cascade,
  scope_key text not null check (char_length(scope_key) between 1 and 32),
  count int not null default 0 check (count >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope_key)
);

alter table public.usage_periods enable row level security;
alter table public.usage_periods force row level security;
revoke all on public.usage_periods from anon, authenticated;
grant select on public.usage_periods to authenticated;

create policy usage_periods_select_own on public.usage_periods
  for select to authenticated
  using ((select auth.uid()) = user_id);

-- Les comptes gratuits existants conservent leur consommation anterieure :
-- quelqu'un ayant deja utilise deux appels ne recoit pas deux appels gratuits
-- supplementaires au moment de la migration.
insert into public.usage_periods(user_id, scope_key, count)
select p.id, 'free:lifetime', least(sum(u.count), 2)::int
from public.profiles p
join public.usage_daily u on u.user_id = p.id
where p.plan = 'free'
group by p.id
on conflict(user_id, scope_key) do nothing;

insert into public.usage_periods(user_id, scope_key, count)
select
  p.id,
  'basic:' || to_char(date_trunc('week', (now() at time zone 'UTC')::date), 'YYYY-MM-DD'),
  least(sum(u.count), 15)::int
from public.profiles p
join public.usage_daily u on u.user_id = p.id
where p.plan = 'basic'
  and u.day >= date_trunc('week', (now() at time zone 'UTC')::date)::date
group by p.id
on conflict(user_id, scope_key) do nothing;

create function public.history_enabled()
returns boolean
language sql
security invoker
set search_path = ''
stable
as $$
  select coalesce((
    select pl.history_enabled
    from public.plan_limits pl
    where pl.plan = public.effective_plan()
  ), false);
$$;

revoke all on function public.history_enabled() from public, anon;
grant execute on function public.history_enabled() to authenticated;

-- La RLS est la source de verite : un client modifie ne peut ni lire, ni
-- creer, ni modifier l'historique d'un compte Free.
drop policy if exists translations_select_own on public.translations;
drop policy if exists translations_insert_own on public.translations;
drop policy if exists translations_update_own on public.translations;
drop policy if exists translations_delete_own on public.translations;

create policy translations_select_with_history on public.translations
  for select to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.history_enabled())
  );

create policy translations_insert_with_history on public.translations
  for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and (select public.history_enabled())
  );

create policy translations_update_with_history on public.translations
  for update to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.history_enabled())
  )
  with check (
    (select auth.uid()) = user_id
    and (select public.history_enabled())
  );

create policy translations_delete_with_history on public.translations
  for delete to authenticated
  using (
    (select auth.uid()) = user_id
    and (select public.history_enabled())
  );

drop function public.quota_status();
drop function public.consume_quota();

create function public.quota_status()
returns table(used int, quota int, period text, history_enabled boolean)
language sql
security invoker
set search_path = ''
stable
as $$
  with entitlement as (
    select
      p.id as user_id,
      pl.plan,
      pl.quota_limit,
      pl.quota_period,
      pl.history_enabled,
      case pl.quota_period
        when 'lifetime' then pl.plan || ':lifetime'
        else pl.plan || ':' || to_char(
          date_trunc('week', (now() at time zone 'UTC')::date),
          'YYYY-MM-DD'
        )
      end as scope_key
    from public.profiles p
    join public.plan_limits pl on pl.plan = public.effective_plan()
    where p.id = (select auth.uid())
  )
  select
    coalesce(up.count, 0)::int,
    e.quota_limit,
    e.quota_period,
    e.history_enabled
  from entitlement e
  left join public.usage_periods up
    on up.user_id = e.user_id and up.scope_key = e.scope_key;
$$;

revoke all on function public.quota_status() from public, anon;
grant execute on function public.quota_status() to authenticated;

create function public.consume_quota()
returns table(
  allowed boolean,
  used int,
  quota int,
  period text,
  history_enabled boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_plan text;
  v_limit int;
  v_period text;
  v_history boolean;
  v_scope text;
  v_count int;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select pl.plan, pl.quota_limit, pl.quota_period, pl.history_enabled
  into v_plan, v_limit, v_period, v_history
  from public.plan_limits pl
  where pl.plan = public.effective_plan();

  if not found then
    raise exception 'PROFILE_MISSING' using errcode = 'P0002';
  end if;

  v_scope := case v_period
    when 'lifetime' then v_plan || ':lifetime'
    else v_plan || ':' || to_char(
      date_trunc('week', (now() at time zone 'UTC')::date),
      'YYYY-MM-DD'
    )
  end;

  insert into public.usage_periods(user_id, scope_key, count)
  values(v_uid, v_scope, 1)
  on conflict(user_id, scope_key) do update
    set count = public.usage_periods.count + 1, updated_at = now()
    where v_limit is null or public.usage_periods.count < v_limit
  returning count into v_count;

  if v_count is null then
    select up.count into v_count
    from public.usage_periods up
    where up.user_id = v_uid and up.scope_key = v_scope;

    return query select false, coalesce(v_count, v_limit), v_limit, v_period, v_history;
  else
    return query select true, v_count, v_limit, v_period, v_history;
  end if;
end;
$$;

revoke all on function public.consume_quota() from public, anon;
grant execute on function public.consume_quota() to authenticated;
