-- quota_status() n'a besoin d'aucun privilege eleve : l'utilisateur possede
-- deja les policies SELECT sur profiles, plan_limits et usage_daily. En
-- SECURITY INVOKER, c'est la RLS qui filtre — une fonction privilegiee de
-- moins exposee sur /rest/v1/rpc.
--
-- Signale par `supabase get_advisors --type security`
-- (lint 0029_authenticated_security_definer_function_executable).
--
-- consume_quota() reste SECURITY DEFINER a dessein : elle ecrit dans
-- usage_daily, ou l'utilisateur n'a volontairement aucune policy d'ecriture,
-- afin qu'il ne puisse pas remettre son compteur a zero. L'avertissement
-- restant de l'advisor est donc attendu et accepte.

create or replace function public.quota_status()
returns table (used int, quota int)
language sql
security invoker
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
