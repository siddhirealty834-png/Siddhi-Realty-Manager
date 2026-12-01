# Siddhi Realty — Meta OAuth setup (starter)

This starter implements a server-side Meta OAuth flow using the `public_profile` scope only.

## Netlify environment variables
Set in Netlify Project configuration → Environment variables:
- `META_APP_ID`
- `META_APP_SECRET` (server-side only)
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (server-side only; never expose in frontend)
- `SITE_URL` (deployed origin, no trailing slash; Netlify's `URL` may be used automatically)

## Actual endpoints in this repository
- Start OAuth: `GET /connect/facebook` (redirects to the Netlify function)
- Callback: `GET /.netlify/functions/meta-oauth-callback`

Register this exact callback URL in Meta Facebook Login settings:
`https://YOUR_SITE_DOMAIN/.netlify/functions/meta-oauth-callback`

## Database
Run `supabase-meta-connections.sql` in Supabase SQL Editor before testing the callback.

## Important limitations — do not treat this as production-ready
- Only `public_profile` is requested.
- There is currently no frontend Connect button wired to this endpoint.
- The callback stores a Facebook token in the single shared `meta_connections` row using the service role. This is not user-scoped; do not use for multiple customers or production until the table and authorization model are redesigned.
- Never expose `META_APP_SECRET` or `SUPABASE_SERVICE_ROLE_KEY` in browser code.
- Facebook publishing, Instagram publishing, or other permissions are not implemented or approved by this starter.
