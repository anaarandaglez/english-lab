-- Security tests for English Lab. Run with: psql -v ON_ERROR_STOP=1 -f security.test.sql
-- Each check raises an exception on failure. Runs inside a transaction that is rolled back.
begin;

create schema t;
create function t.fails(q text) returns boolean language plpgsql as $$
begin execute q; return false; exception when others then return true; end $$;
create function t.ok(cond boolean, label text) returns void language plpgsql as $$
begin if not coalesce(cond, false) then raise exception 'FAIL: %', label; end if; raise notice 'ok  %', label; end $$;
grant usage on schema t to anon, authenticated, backup_reader, supabase_auth_admin;
grant execute on all functions in schema t to anon, authenticated, backup_reader, supabase_auth_admin;

-- Fixtures: two people, one access code, a bit of content.
insert into auth.users (id, email, encrypted_password, raw_user_meta_data) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'suite-ana@example.test', '$2a$10$hashA', '{"display_name":"Ana","access_code_sha256":"x"}'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'suite-bea@example.test', '$2a$10$hashB', '{}');
insert into app_private.access_codes (code_sha256) values (encode(extensions.digest('suite-code', 'sha256'), 'hex'));
insert into content.levels values ('A1', 1) on conflict do nothing;
insert into content.modules values ('A1.M00', 'A1', 0, 'Test module', 'alex', 0) on conflict do nothing;
insert into content.units values ('A1.M00.U1', 'A1.M00', 1, 'Test unit') on conflict do nothing;
insert into content.lessons (unit_code, body) values ('A1.M00.U1', '{"test": true}') on conflict do nothing;
insert into content.audio (key, unit_code, bytes, data_b64) values ('A1.M00.U1/0123456789.mp3', 'A1.M00.U1', 3, 'AAAA') on conflict do nothing;

-- ---------------------------------------------------------------- Ana signed in
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","role":"authenticated"}';
insert into app.profiles (id, display_name) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Ana');
insert into app.settings (user_id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
insert into app.unit_progress (user_id, unit_code) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'A1.M00.U1');
select t.ok(t.fails($$insert into app.profiles (id) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')$$), 'cannot create a profile for someone else');
select t.ok(t.fails($$insert into app.unit_progress (user_id, unit_code) values ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','A1.M00.U1')$$), 'cannot write progress for someone else');
select t.ok(t.fails($$update app.settings set daily_minutes = 25$$), 'invalid daily minutes rejected');
select t.ok(t.fails($$update app.settings set interests = array['hacking']$$), 'unknown interests rejected');
update app.settings set theme = 'dark', interests = array['music','travel'];
select t.ok((select count(*) from content.units) >= 1, 'signed-in user reads course content');
select t.ok(t.fails($$insert into content.units values ('A1.M00.U9','A1.M00',9,'x')$$), 'signed-in user cannot change content');
select t.ok((select count(*) from content.lessons) >= 1, 'signed-in user reads lessons');
select t.ok(t.fails($$update content.lessons set body = '{}'$$) or not exists (select 1 from content.lessons where body = '{}'), 'signed-in user cannot change lessons');
select t.ok((select count(*) from content.audio) >= 1, 'signed-in user hears lesson audio');
select t.ok(t.fails($$update content.audio set bytes = 1$$), 'signed-in user cannot change audio');
select t.ok(t.fails($$select * from app_private.access_codes$$), 'access codes are not readable');
select t.ok(t.fails($$select * from auth.users$$), 'auth.users is not readable');
select t.ok(t.fails($$select app_private.before_user_created('{}'::jsonb)$$), 'the hook cannot be called by users');
select t.ok(t.fails($$select * from app_private.export_accounts()$$), 'account export is not available to users');
select app.forget_signup_code();
reset role;
select t.ok((select not (raw_user_meta_data ? 'access_code_sha256') from auth.users where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'), 'signup code hash removed from own metadata');

-- ---------------------------------------------------------------- Bea signed in
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb","role":"authenticated"}';
select t.ok((select count(*) from app.profiles where id <> 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 0, 'Bea does not see Ana''s profile');
select t.ok((select count(*) from app.settings where user_id <> 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 0, 'Bea does not see Ana''s settings');
select t.ok((select count(*) from app.unit_progress where user_id <> 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb') = 0, 'Bea does not see Ana''s progress');
update app.profiles set display_name = 'hacked' where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
delete from app.unit_progress;
reset role;
select t.ok((select display_name from app.profiles where id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 'Ana', 'Bea cannot change Ana''s profile');
select t.ok((select count(*) from app.unit_progress where user_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa') = 1, 'Bea cannot delete Ana''s progress');

-- ---------------------------------------------------------------- Anonymous (no session)
set local role anon;
select t.ok(t.fails($$select * from app.profiles$$), 'anonymous cannot read profiles');
select t.ok(t.fails($$select * from content.units$$), 'anonymous cannot read course content');
select t.ok(t.fails($$select * from content.lessons$$), 'anonymous cannot read lessons');
select t.ok(t.fails($$select * from content.audio$$), 'anonymous cannot hear lesson audio');
select t.ok(t.fails($$select app.forget_signup_code()$$), 'anonymous cannot call account functions');
reset role;

-- ---------------------------------------------------------------- Access-code hook (as Supabase Auth runs it)
select encode(extensions.digest('suite-code','sha256'),'hex') as code_hash \gset
set local role supabase_auth_admin;
select t.ok(app_private.before_user_created(jsonb_build_object('user', jsonb_build_object('user_metadata', jsonb_build_object('access_code_sha256', :'code_hash')))) = '{}'::jsonb, 'valid access code accepted');
select t.ok(app_private.before_user_created('{"user":{"user_metadata":{"access_code_sha256":"0000000000000000000000000000000000000000000000000000000000000000"}}}') ? 'error', 'wrong access code rejected');
select t.ok(app_private.before_user_created('{"user":{"user_metadata":{}}}') ? 'error', 'missing access code rejected');
reset role;
update app_private.access_codes set active = false where code_sha256 = :'code_hash';
set local role supabase_auth_admin;
select t.ok(app_private.before_user_created(jsonb_build_object('user', jsonb_build_object('user_metadata', jsonb_build_object('access_code_sha256', :'code_hash')))) ? 'error', 'deactivated code rejected');
reset role;

-- ---------------------------------------------------------------- Backup role
set local role backup_reader;
select t.ok((select count(*) from app.profiles) >= 1 and (select count(*) from app.unit_progress) >= 1, 'backup role reads all user data');
select t.ok(t.fails($$select * from auth.users$$), 'backup role cannot read auth.users');
select t.ok(t.fails($$select * from app_private.access_codes$$), 'backup role cannot read access codes');
select t.ok(t.fails($$update app.profiles set display_name = 'x'$$), 'backup role cannot write');
select t.ok((select count(*) from app_private.export_accounts()) >= 2, 'account export lists every account');
select t.ok(not exists (select 1 from app_private.export_accounts() where user_metadata ? 'access_code_sha256'), 'account export has no access-code hash');
select t.ok(app_private.keepalive('test') > now() - interval '1 minute', 'keep-alive updates the heartbeat');
reset role;
select t.ok(not exists (
  select 1 from information_schema.routines r join information_schema.parameters p using (specific_schema, specific_name)
   where r.specific_schema = 'app_private' and r.routine_name = 'export_accounts' and p.parameter_name ilike '%password%'), 'account export has no password column');

rollback;
