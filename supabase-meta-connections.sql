-- Store Meta OAuth tokens server-side only. Never expose this table or token to browser clients.
create table if not exists public.meta_connections (
  owner_user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  token_type text not null default 'bearer',
  connected_at timestamptz not null default now()
);
alter table public.meta_connections enable row level security;
revoke all on public.meta_connections from anon, authenticated;
-- Service-role access is used only by the Netlify callback function.
