create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create role authenticator login password 'authenticator' noinherit;
grant anon, authenticated, service_role to authenticator;
create schema auth; create schema extensions;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as
  $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
grant usage on schema auth, public, extensions to anon, authenticated, service_role;
create publication supabase_realtime;
alter database postgres set search_path = public, extensions;
alter default privileges in schema public grant all on tables to service_role;
