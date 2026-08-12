-- =============================================================================
-- Supabase compatibility shim - FOR LOCAL TESTING ONLY
-- =============================================================================
-- Recreates the small slice of a Supabase project that the migrations depend
-- on, so `supabase/tests/run.sh` can apply and exercise them against a plain
-- PostgreSQL container.
--
-- Do NOT run this against a real Supabase project - it already provides all of
-- this, and redefining auth.uid() there would be catastrophic.
-- =============================================================================

create schema if not exists extensions;
create schema if not exists auth;

-- Supabase ships these roles; the migrations grant to them by name.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin noinherit;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin noinherit bypassrls;
  end if;
end
$$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema extensions to anon, authenticated, service_role;

-- Real Supabase grants this too. RLS policies call auth.uid() directly (see
-- guess_coords_select_own), and a policy expression is evaluated with the
-- querying role's privileges, so the role needs to reach into the schema.
grant usage on schema auth to anon, authenticated, service_role;

-- Supabase derives auth.uid() from the request JWT. Locally we back it with a
-- session GUC so a test can "become" a given player:
--     set local request.jwt.claim.sub = '<uuid>';
create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;
