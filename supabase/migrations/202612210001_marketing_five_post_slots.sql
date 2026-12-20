-- Expand one slot/platform from one run to five individually tracked content items.
alter table public.marketing_post_runs
  add column if not exists post_index integer not null default 1,
  add column if not exists post_type text not null default 'property',
  add column if not exists finance_service text,
  add column if not exists caption text;

alter table public.marketing_post_runs
  drop constraint if exists marketing_post_runs_owner_user_id_slot_date_slot_time_platf_key;

drop index if exists public.marketing_post_runs_owner_user_id_slot_date_slot_time_platf_key;

create unique index if not exists marketing_post_runs_slot_item_unique
  on public.marketing_post_runs(owner_user_id, slot_date, slot_time, platform, post_index);

create index if not exists marketing_post_runs_slot_report_idx
  on public.marketing_post_runs(owner_user_id, slot_date desc, slot_time, platform, post_index);
