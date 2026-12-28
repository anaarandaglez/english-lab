-- Lesson audio (MP3, normal and slow). Stored with the rest of the course content: readable only
-- with a session, written only by the content loader, included in the encrypted backups.
create table content.audio (
  key text primary key check (key ~ '^[ABC][12]\.M\d{2}\.U\d+/[0-9a-f]{10}(-slow)?\.mp3$'),
  unit_code text not null references content.units (code) on delete cascade,
  mime text not null default 'audio/mpeg' check (mime = 'audio/mpeg'),
  bytes int not null check (bytes > 0 and bytes <= 1048576),
  data_b64 text not null
);
create index audio_unit on content.audio (unit_code);
alter table content.audio enable row level security;

create policy signed_in_read on content.audio for select to authenticated using (true);
grant select on content.audio to authenticated;

create policy content_write on content.audio for all to content_writer using (true) with check (true);
grant select, insert, update, delete on content.audio to content_writer;

create policy backup_read on content.audio for select to backup_reader using (true);
grant select on content.audio to backup_reader;
