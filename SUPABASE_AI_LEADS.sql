-- Siddhi Realty AI Lead Manager table
-- Run in Supabase SQL Editor. Existing property/client tables are not changed.
create table if not exists public.siddhi_ai_leads (
  id uuid primary key default gen_random_uuid(),
  customer_name text not null,
  phone text not null,
  source text,
  bhk text,
  preferred_area text,
  budget numeric,
  deal_type text,
  notes text,
  call_consent boolean not null default false,
  call_status text not null default 'not_configured',
  created_at timestamptz not null default now()
);
alter table public.siddhi_ai_leads enable row level security;
drop policy if exists "Siddhi Realty team admins manage AI leads" on public.siddhi_ai_leads;
create policy "Siddhi Realty team admins manage AI leads"
on public.siddhi_ai_leads for all to authenticated
using (lower(coalesce(auth.jwt()->>'email','')) in (
  'siddhirealty834@gmail.com',
  'siddhirealty8341@gmail.com',
  'siddhirealty8342@gmail.com',
  'siddhirealty8343@gmail.com'
))
with check (lower(coalesce(auth.jwt()->>'email','')) in (
  'siddhirealty834@gmail.com',
  'siddhirealty8341@gmail.com',
  'siddhirealty8342@gmail.com',
  'siddhirealty8343@gmail.com'
));
