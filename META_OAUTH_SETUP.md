# Siddhi Realty — Meta OAuth setup (starter)

This starter adds a server-side OAuth connection flow for Facebook Login using only the `public_profile` permission.

## Netlify environment variables
Set these in Netlify Site configuration → Environment variables:

- `META_APP_ID` — Meta app ID
- `META_APP_SECRET` — Meta app secret (server-side only)
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` — server-side only; never put in frontend code
- `SITE_URL` — deployed site origin, e.g. `https://your-site.netlify.app` (no trailing slash is required)

## Redirect URI
Add this exact redirect URI to the Meta app's Facebook Login settings:
`https://YOUR_SITE_DOMAIN/api/meta/callback`

## Database
Run `supabase-meta-connections.sql` in Supabase SQL Editor.

## Connect endpoint
A signed-in user with a valid Supabase session calls `GET /api/meta/connect` with:
`Authorization: Bearer <Supabase access token>`

## Important
- Current scope is `public_profile` only.
- Tokens are stored in Supabase and never returned to the browser.
- This is a starter integration; add a UI button and pass the user's current Supabase session token when integrating into the site.
- Do not enable publishing or other Meta permissions until they are reviewed/approved and the appropriate platform APIs are configured.
