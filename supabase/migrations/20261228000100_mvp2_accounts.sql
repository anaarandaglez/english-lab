-- English Lab · MVP 2: accounts, settings, course content access and backup support.
-- Security model (ARQUITECTURA FUNCIONAL, section 10): everything is enforced here, in the server.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Schemas. `app` = per-user data, `content` = course content (signed-in only),
-- `app_private` = never exposed through the API.
-- ---------------------------------------------------------------------------
create schema if not exists app;
create schema if not exists content;
create schema if not exists app_private;

revoke all on schema app, content, app_private from public, anon, authenticated;
grant usage on schema app, content to authenticated;

-- New objects get no privileges unless granted explicitly below.
alter default privileges in schema app revoke all on tables from public, anon, authenticated;
alter default privileges in schema content revoke all on tables from public, anon, authenticated;
alter default privileges in schema app_private revoke all on tables from public, anon, authenticated;
alter default privileges in schema app revoke execute on functions from public, anon, authenticated;
alter default privileges in schema content revoke execute on functions from public, anon, authenticated;
alter default privileges in schema app_private revoke execute on functions from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Per-user data
-- ---------------------------------------------------------------------------
create table app.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table app.settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  daily_minutes smallint not null default 25 check (daily_minutes in (10, 25, 45)),
  interests text[] not null default '{}'
    check (interests <@ array['fashion','marketing','culture','music','technology','travel','current_affairs']::text[]),
  theme text not null default 'system' check (theme in ('system', 'light', 'dark')),
  text_size text not null default 'normal' check (text_size in ('normal', 'large', 'larger')),
  audio_rate numeric(3,2) not null default 1.00 check (audio_rate between 0.50 and 1.50),
  voice_accent text not null default 'uk' check (voice_accent in ('uk', 'us')),
  notifications_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

-- Unit progress (filled from MVP 5 on). Created now so isolation and restores cover it.
create table app.unit_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  unit_code text not null check (unit_code ~ '^[ABC][12]\.M\d{2}\.U\d+$'),
  status text not null default 'started' check (status in ('started', 'completed', 'mastered')),
  updated_at timestamptz not null default now(),
  primary key (user_id, unit_code)
);

create function app_private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create trigger profiles_touch before update on app.profiles for each row execute function app_private.touch_updated_at();
create trigger settings_touch before update on app.settings for each row execute function app_private.touch_updated_at();
create trigger progress_touch before update on app.unit_progress for each row execute function app_private.touch_updated_at();

alter table app.profiles enable row level security;
alter table app.settings enable row level security;
alter table app.unit_progress enable row level security;

-- Each person only sees and changes their own rows.
create policy own_profile on app.profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy own_settings on app.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_progress on app.unit_progress for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on app.profiles, app.settings, app.unit_progress to authenticated;

-- ---------------------------------------------------------------------------
-- Course content: readable only with a session. Rows are loaded from the
-- private content repository, never from the public app repository.
-- ---------------------------------------------------------------------------
create table content.levels (
  code text primary key check (code in ('A1', 'A2', 'B1', 'B2', 'C1')),
  position smallint not null unique
);
create table content.modules (
  code text primary key check (code ~ '^[ABC][12]\.M\d{2}$'),
  level_code text not null references content.levels (code),
  number smallint not null,
  title text not null,
  character text not null,
  position smallint not null
);
create table content.units (
  code text primary key check (code ~ '^[ABC][12]\.M\d{2}\.U\d+$'),
  module_code text not null references content.modules (code),
  number smallint not null,
  title text not null
);

alter table content.levels enable row level security;
alter table content.modules enable row level security;
alter table content.units enable row level security;
create policy signed_in_read on content.levels for select to authenticated using (true);
create policy signed_in_read on content.modules for select to authenticated using (true);
create policy signed_in_read on content.units for select to authenticated using (true);
grant select on content.levels, content.modules, content.units to authenticated;

-- ---------------------------------------------------------------------------
-- Shared access code, checked by the "Before User Created" Auth hook.
-- The browser sends SHA-256 of the normalised code; only hashes are stored.
-- ---------------------------------------------------------------------------
create table app_private.access_codes (
  id bigint generated always as identity primary key,
  code_sha256 text not null unique check (code_sha256 ~ '^[0-9a-f]{64}$'),
  active boolean not null default true,
  note text,
  created_at timestamptz not null default now()
);
alter table app_private.access_codes enable row level security;

-- Restores create accounts through the Auth admin API without an access code.
-- Only an administrator with database access can switch this on, for the restore only.
create table app_private.maintenance (
  id boolean primary key default true check (id),
  restore_mode boolean not null default false
);
insert into app_private.maintenance default values;
alter table app_private.maintenance enable row level security;

create function app_private.before_user_created(event jsonb) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  supplied text := lower(coalesce(event #>> '{user,user_metadata,access_code_sha256}', ''));
begin
  if (select restore_mode from app_private.maintenance) then
    return '{}'::jsonb;
  end if;
  if supplied ~ '^[0-9a-f]{64}$'
     and exists (select 1 from app_private.access_codes where code_sha256 = supplied and active) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'El código de acceso no es válido.'));
end $$;

grant usage on schema app_private to supabase_auth_admin;
grant execute on function app_private.before_user_created(jsonb) to supabase_auth_admin;
grant select on app_private.access_codes, app_private.maintenance to supabase_auth_admin;
create policy auth_admin_read on app_private.access_codes for select to supabase_auth_admin using (true);
create policy auth_admin_read on app_private.maintenance for select to supabase_auth_admin using (true);
revoke execute on function app_private.before_user_created(jsonb) from public, anon, authenticated;

-- Removes the access-code hash from the person's own metadata once signed in.
create function app.forget_signup_code() returns void
language sql security definer set search_path = '' as $$
  update auth.users
     set raw_user_meta_data = raw_user_meta_data - 'access_code_sha256'
   where id = (select auth.uid());
$$;
revoke execute on function app.forget_signup_code() from public, anon;
grant execute on function app.forget_signup_code() to authenticated;

-- ---------------------------------------------------------------------------
-- Backups and keep-alive: a least-privilege role used only by the scheduled
-- jobs in the private repository. It can read user data and a password-free
-- export of accounts, never auth.users itself.
-- ---------------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'backup_reader') then
    create role backup_reader nologin;
  end if;
end $$;

grant usage on schema app, content, app_private to backup_reader;
grant select on all tables in schema app to backup_reader;
grant select on all tables in schema content to backup_reader;
create policy backup_read on app.profiles for select to backup_reader using (true);
create policy backup_read on app.settings for select to backup_reader using (true);
create policy backup_read on app.unit_progress for select to backup_reader using (true);
create policy backup_read on content.levels for select to backup_reader using (true);
create policy backup_read on content.modules for select to backup_reader using (true);
create policy backup_read on content.units for select to backup_reader using (true);

create table app_private.heartbeat (
  id boolean primary key default true check (id),
  last_seen timestamptz not null default now(),
  source text not null default 'init'
);
insert into app_private.heartbeat default values;
grant select on app_private.heartbeat to backup_reader;

create function app_private.keepalive(src text default 'scheduled') returns timestamptz
language sql security definer set search_path = '' as $$
  update app_private.heartbeat set last_seen = now(), source = src returning last_seen;
$$;

-- Accounts without passwords, tokens, sessions or MFA secrets.
create function app_private.export_accounts()
returns table (id uuid, email text, email_confirmed_at timestamptz, created_at timestamptz,
               last_sign_in_at timestamptz, user_metadata jsonb, banned_until timestamptz)
language sql security definer stable set search_path = '' as $$
  select u.id, u.email::text, u.email_confirmed_at, u.created_at, u.last_sign_in_at,
         coalesce(u.raw_user_meta_data, '{}'::jsonb) - 'access_code_sha256', u.banned_until
    from auth.users u
   where u.deleted_at is null
   order by u.created_at;
$$;

revoke execute on function app_private.keepalive(text), app_private.export_accounts() from public, anon, authenticated;
grant execute on function app_private.keepalive(text), app_private.export_accounts() to backup_reader;
