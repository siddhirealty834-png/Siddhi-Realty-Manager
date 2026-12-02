-- Facebook connection storage compatibility migration
-- Run once in Supabase Dashboard > SQL Editor > New query.

ALTER TABLE public.meta_connections
  ADD COLUMN IF NOT EXISTS provider text,
  ADD COLUMN IF NOT EXISTS access_token text,
  ADD COLUMN IF NOT EXISTS token_type text DEFAULT 'bearer',
  ADD COLUMN IF NOT EXISTS expires_in bigint,
  ADD COLUMN IF NOT EXISTS connected_at timestamptz;

-- The Netlify OAuth callback upserts one row per provider.
CREATE UNIQUE INDEX IF NOT EXISTS meta_connections_provider_uidx
  ON public.meta_connections (provider);
