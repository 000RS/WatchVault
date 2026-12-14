-- One-off repair, safe to run more than once.
-- Version 5.2 briefly turned "Seen clips" into "Plan to watch" the first time the app was opened.
-- The History log still knows each title's status before that, so this puts Seen clips back
-- on exactly those titles. Run it once in Supabase → SQL Editor.

-- 1) Optional: see what will change first (select this part only and run it).
with moved as (
  select distinct on (a.entry_id) a.entry_id, a.created_at
  from public.activity a
  join public.entries e on e.id = a.entry_id
  where e.status = 'plan' and a.status = 'plan' and a.kind = 'status' and a.created_at >= '2026-12-03'
  order by a.entry_id, a.created_at
), before as (
  select m.entry_id,
         (select b.status from public.activity b
           where b.entry_id = m.entry_id and b.created_at < m.created_at and b.status is not null
           order by b.created_at desc limit 1) as was
  from moved m
)
select e.title, e.year from public.entries e join before b on b.entry_id = e.id where b.was = 'clips' order by e.title;

-- 2) Put them back.
with moved as (
  select distinct on (a.entry_id) a.entry_id, a.created_at
  from public.activity a
  join public.entries e on e.id = a.entry_id
  where e.status = 'plan' and a.status = 'plan' and a.kind = 'status' and a.created_at >= '2026-12-03'
  order by a.entry_id, a.created_at
), before as (
  select m.entry_id,
         (select b.status from public.activity b
           where b.entry_id = m.entry_id and b.created_at < m.created_at and b.status is not null
           order by b.created_at desc limit 1) as was
  from moved m
)
update public.entries e set status = 'clips'
from before b
where e.id = b.entry_id and b.was = 'clips' and e.status = 'plan';
