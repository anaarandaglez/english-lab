-- Daily study time: 10, 15, 20 or 30 minutes (25 and 45 are no longer offered).
-- Saved values move to the closest option: 45 -> 30; 25 is as close to 20 as to 30 and goes up to 30.
alter table app.settings drop constraint if exists settings_daily_minutes_check;
update app.settings set daily_minutes = 30 where daily_minutes in (25, 45);
update app.settings set daily_minutes = case
    when daily_minutes < 13 then 10 when daily_minutes < 18 then 15 when daily_minutes < 25 then 20 else 30 end
  where daily_minutes not in (10, 15, 20, 30);
alter table app.settings
  alter column daily_minutes set default 20,
  add constraint settings_daily_minutes_check check (daily_minutes in (10, 15, 20, 30));
