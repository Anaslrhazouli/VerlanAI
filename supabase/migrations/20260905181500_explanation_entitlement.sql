-- Les explications linguistiques sont un droit des offres Basic et Pro.
-- L'API lit ce droit en base : le navigateur ne peut pas s'auto-attribuer
-- les registres, termes expliques ou notes de contexte.

alter table public.plan_limits
  add column explanations_enabled boolean not null default true;

update public.plan_limits
set explanations_enabled = plan <> 'free'
where plan in ('free', 'basic', 'pro');

drop function public.quota_status();
drop function public.consume_quota();

create function public.quota_status()
returns table(
  used int,
  quota int,
  period text,
  history_enabled boolean,
  explanations_enabled boolean
)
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
      pl.explanations_enabled,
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
    e.history_enabled,
    e.explanations_enabled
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
  history_enabled boolean,
  explanations_enabled boolean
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
  v_explanations boolean;
  v_scope text;
  v_count int;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '28000';
  end if;

  select
    pl.plan,
    pl.quota_limit,
    pl.quota_period,
    pl.history_enabled,
    pl.explanations_enabled
  into v_plan, v_limit, v_period, v_history, v_explanations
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

    return query select
      false,
      coalesce(v_count, v_limit),
      v_limit,
      v_period,
      v_history,
      v_explanations;
  else
    return query select
      true,
      v_count,
      v_limit,
      v_period,
      v_history,
      v_explanations;
  end if;
end;
$$;

revoke all on function public.consume_quota() from public, anon;
grant execute on function public.consume_quota() to authenticated;
