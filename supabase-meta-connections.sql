-- Siddhi Realty Meta OAuth connection storage
create table if not exists public.meta_connections (
  provider text primary key,
  access_token text not null,
  token_type text not null default 'bearer',
  expires_in integer,
  connected_at timestamptz not null default now()
);
alter table public.meta_connections enable row level security;
revoke all on public.meta_connections from anon, authenticated;
