-- Profils publics uniquement par leur image ; noms et facturation restent privés.
alter table public.profiles
  add column full_name text not null default '' check (char_length(full_name) <= 80),
  add column avatar_path text,
  add column avatar_updated_at timestamptz,
  add constraint profiles_avatar_owned check (avatar_path is null or avatar_path = id::text || '/avatar.jpg');

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id, full_name)
  values (new.id, left(trim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 80))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
update public.profiles p set full_name = left(trim(coalesce(u.raw_user_meta_data ->> 'full_name', '')), 80)
from auth.users u where p.id = u.id and p.full_name = '';

revoke all on public.profiles from anon;
revoke insert, update, delete on public.profiles from authenticated;
grant update(full_name, avatar_path, avatar_updated_at) on public.profiles to authenticated;
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Le bucket existant est public. Les droits d'écriture restent nominatifs.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('profilepic', 'profilepic', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy profilepic_select_own on storage.objects for select to authenticated
  using (bucket_id = 'profilepic' and name = (select auth.uid())::text || '/avatar.jpg');
create policy profilepic_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'profilepic' and name = (select auth.uid())::text || '/avatar.jpg');
create policy profilepic_update_own on storage.objects for update to authenticated
  using (bucket_id = 'profilepic' and name = (select auth.uid())::text || '/avatar.jpg')
  with check (bucket_id = 'profilepic' and name = (select auth.uid())::text || '/avatar.jpg');
create policy profilepic_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'profilepic' and name = (select auth.uid())::text || '/avatar.jpg');
-- Une policy permissive préexistante ne doit pas permettre d'écrire chez autrui.
create policy profilepic_write_guard on storage.objects as restrictive for all to authenticated
  using (bucket_id <> 'profilepic' or name = (select auth.uid())::text || '/avatar.jpg')
  with check (bucket_id <> 'profilepic' or name = (select auth.uid())::text || '/avatar.jpg');
create policy profilepic_anon_guard on storage.objects as restrictive for all to anon
  using (bucket_id <> 'profilepic') with check (bucket_id <> 'profilepic');

create table public.subscriptions (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  stripe_customer_id text not null unique,
  stripe_subscription_id text unique,
  status text not null default 'none' check (status in ('none','incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  paid_plan text not null default 'free' references public.plan_limits(plan),
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now()
);
create index subscriptions_plan_idx on public.subscriptions(paid_plan);
alter table public.subscriptions enable row level security;
alter table public.subscriptions force row level security;
revoke all on public.subscriptions from anon, authenticated;
grant select on public.subscriptions to authenticated;
grant all on public.subscriptions to service_role;
create policy subscriptions_select_own on public.subscriptions for select to authenticated
  using ((select auth.uid()) = user_id);

-- Verrou court distribué : Checkout et les webhooks d'un même compte sont sérialisés.
create table public.billing_locks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  owner uuid not null,
  expires_at timestamptz not null
);
alter table public.billing_locks enable row level security;
alter table public.billing_locks force row level security;
revoke all on public.billing_locks from anon, authenticated;
grant all on public.billing_locks to service_role;

create function public.acquire_billing_lock(p_user_id uuid, p_owner uuid)
returns boolean language sql security invoker set search_path = '' as $$
  with acquired as (
    insert into public.billing_locks(user_id, owner, expires_at)
    values (p_user_id, p_owner, now() + interval '2 minutes')
    on conflict(user_id) do update set owner = excluded.owner, expires_at = excluded.expires_at
      where public.billing_locks.expires_at < now()
    returning owner
  ) select exists(select 1 from acquired);
$$;
revoke all on function public.acquire_billing_lock(uuid, uuid) from public, anon, authenticated;
grant execute on function public.acquire_billing_lock(uuid, uuid) to service_role;

create function public.renew_billing_lock(p_user_id uuid, p_owner uuid)
returns boolean language sql security invoker set search_path = '' as $$
  with renewed as (
    update public.billing_locks set expires_at = now() + interval '2 minutes'
    where user_id = p_user_id and owner = p_owner and expires_at > now()
    returning owner
  ) select exists(select 1 from renewed);
$$;
revoke all on function public.renew_billing_lock(uuid, uuid) from public, anon, authenticated;
grant execute on function public.renew_billing_lock(uuid, uuid) to service_role;

create function public.sync_subscription(
  p_user_id uuid, p_owner uuid, p_customer text, p_subscription text,
  p_status text, p_plan text, p_period_end timestamptz, p_cancel boolean
) returns void language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.billing_locks
    where user_id = p_user_id and owner = p_owner and expires_at > now() for update;
  if not found then raise exception 'BILLING_LOCK_LOST'; end if;
  update public.subscriptions set stripe_subscription_id = p_subscription, status = p_status,
    paid_plan = p_plan, current_period_end = p_period_end, cancel_at_period_end = p_cancel, updated_at = now()
    where user_id = p_user_id and stripe_customer_id = p_customer;
  if not found then raise exception 'BILLING_CUSTOMER_MISMATCH'; end if;
  update public.profiles set plan = case when p_status = 'active' and p_period_end > now() then p_plan else 'free' end
    where id = p_user_id;
end;
$$;
revoke all on function public.sync_subscription(uuid, uuid, text, text, text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.sync_subscription(uuid, uuid, text, text, text, text, timestamptz, boolean) to service_role;
grant select, update on public.profiles to service_role;

-- Même si un webhook tarde, un abonnement expiré ne garde pas son quota payant.
create function public.effective_plan()
returns text language sql security invoker set search_path = '' stable as $$
  select case when s.status = 'active' and s.current_period_end > now() then s.paid_plan else 'free' end
  from public.profiles p left join public.subscriptions s on s.user_id = p.id
  where p.id = (select auth.uid());
$$;
revoke all on function public.effective_plan() from public, anon;
grant execute on function public.effective_plan() to authenticated;

create or replace function public.quota_status()
returns table(used int, quota int) language sql security invoker set search_path = '' stable as $$
  select coalesce(u.count, 0)::int, pl.daily_limit
  from public.profiles p
  join public.plan_limits pl on pl.plan = public.effective_plan()
  left join public.usage_daily u on u.user_id = p.id and u.day = current_date
  where p.id = (select auth.uid());
$$;

create or replace function public.consume_quota()
returns table(allowed boolean, used int, quota int)
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit int;
  v_count int;
begin
  if v_uid is null then raise exception 'AUTH_REQUIRED' using errcode = '28000'; end if;
  select pl.daily_limit into v_limit from public.plan_limits pl where pl.plan = public.effective_plan();
  if not found then raise exception 'PROFILE_MISSING' using errcode = 'P0002'; end if;
  insert into public.usage_daily(user_id, day, count) values(v_uid, current_date, 1)
    on conflict(user_id, day) do update set count = public.usage_daily.count + 1
      where v_limit is null or public.usage_daily.count < v_limit
    returning count into v_count;
  if v_count is null then
    select count into v_count from public.usage_daily where user_id = v_uid and day = current_date;
    return query select false, coalesce(v_count, v_limit), v_limit;
  else
    return query select true, v_count, v_limit;
  end if;
end;
$$;
revoke execute on function public.consume_quota() from public, anon;
grant execute on function public.consume_quota() to authenticated;
