-- Role used only by the private content repository to load course content.
-- It can replace rows in `content` and nothing else.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'content_writer') then
    create role content_writer nologin;
  end if;
end $$;

grant usage on schema content to content_writer;
grant select, insert, update, delete on content.levels, content.modules, content.units to content_writer;
create policy content_write on content.levels for all to content_writer using (true) with check (true);
create policy content_write on content.modules for all to content_writer using (true) with check (true);
create policy content_write on content.units for all to content_writer using (true) with check (true);
