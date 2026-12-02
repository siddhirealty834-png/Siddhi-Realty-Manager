-- Siddhi Realty: Facebook Page connection and safe status view
-- Run this complete script in Supabase SQL Editor after the GitHub update.

ALTER TABLE public.meta_connections
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS access_token text,
  ADD COLUMN IF NOT EXISTS token_type text DEFAULT 'bearer',
  ADD COLUMN IF NOT EXISTS expires_in bigint,
  ADD COLUMN IF NOT EXISTS connected_at timestamptz,
  ADD COLUMN IF NOT EXISTS facebook_user_id text,
  ADD COLUMN IF NOT EXISTS page_id text,
  ADD COLUMN IF NOT EXISTS page_name text,
  ADD COLUMN IF NOT EXISTS page_access_token text,
  ADD COLUMN IF NOT EXISTS token_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS granted_scopes text;

CREATE UNIQUE INDEX IF NOT EXISTS meta_connections_provider_uidx
  ON public.meta_connections (provider);

-- Keep every Meta token private to the trusted Netlify server role.
REVOKE ALL ON TABLE public.meta_connections FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.meta_connections TO service_role;

-- Website can read only the non-secret status fields; never expose tokens.
CREATE OR REPLACE VIEW public.meta_connection_status AS
  SELECT provider, connected_at, page_id, page_name, granted_scopes
  FROM public.meta_connections;

REVOKE ALL ON TABLE public.meta_connection_status FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.meta_connection_status TO anon, authenticated;

NOTIFY pgrst, 'reload schema';
