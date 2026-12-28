-- Lessons (MVP 5 structure, first unit brought forward): one row per unit with its explanation,
-- vocabulary and exercises. Same protection as the rest of the course content: readable only
-- with a session, written only by the content loader, copied by the backup role.
create table content.lessons (
  unit_code text primary key references content.units (code) on delete cascade,
  version int not null default 1,
  body jsonb not null check (jsonb_typeof(body) = 'object'),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array'),
  updated_at timestamptz not null default now()
);
alter table content.lessons enable row level security;

create policy signed_in_read on content.lessons for select to authenticated using (true);
grant select on content.lessons to authenticated;

create policy content_write on content.lessons for all to content_writer using (true) with check (true);
grant select, insert, update, delete on content.lessons to content_writer;

create policy backup_read on content.lessons for select to backup_reader using (true);
grant select on content.lessons to backup_reader;
