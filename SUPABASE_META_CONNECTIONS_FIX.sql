-- Facebook connection storage and safe status-view migration
-- Run the complete file once in Supabase SQL Editor.

ALTER TABLE public.meta_connections
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS access_token text,
  ADD COLUMN IF NOT EXISTS token_type text DEFAULT 'bearer',
  ADD COLUMN IF NOT EXISTS expires_in bigint,
  ADD COLUMN IF NOT EXISTS connected_at timestamptz;

CREATE UNIQUE INDEX IF NOT EXISTS meta_connections_provider_uidx
  ON public.meta_connections (provider);

-- Only the trusted server role may read or write the table containing tokens.
REVOKE ALL ON TABLE public.meta_connections FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON TABLE public.meta_connections TO service_role;

-- Expose only non-secret connection status fields to the signed-in website.
-- The access_token column is deliberately excluded from this view.
CREATE OR REPLACE VIEW public.meta_connection_status AS
  SELECT provider, connected_at
  FROM public.meta_connections;

REVOKE ALL ON TABLE public.meta_connection_status FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.meta_connection_status TO anon, authenticated;
