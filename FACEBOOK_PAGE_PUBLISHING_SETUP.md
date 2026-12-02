# Siddhi Realty Facebook Page Publishing Setup

The repository now includes:
- Facebook OAuth requesting `pages_show_list`, `pages_read_engagement`, and `pages_manage_posts`.
- A callback that retrieves the Pages the signed-in Facebook user can manage and securely stores the first Page access token.
- A status endpoint that reads only the non-secret `meta_connection_status` view.
- A per-property `Post to Facebook` action for authorized Siddhi Realty team users.
- Server-side posting through the selected Page token. Private phone numbers and private notes are not included in the post.

## 1. Run the latest Supabase SQL

Run the entire `SUPABASE_META_CONNECTIONS_FIX.sql` file in the Siddhi Realty Manager Supabase project's SQL Editor. This latest version adds Page-token columns, restricts the token table to `service_role`, creates a safe status view, and grants read access only to the view.

Do not grant `anon` or `authenticated` access to `meta_connections`.

## 2. Verify Netlify environment variables

In Netlify > Project configuration > Environment variables, confirm these are set for the Production deploy context:
- `META_APP_ID`
- `META_APP_SECRET`
- `SUPABASE_URL` = the Siddhi Realty Manager Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` = the actual Supabase service-role secret/JWT for this project (not the anon/publishable key)

The status endpoint uses the public Supabase publishable key only against the safe status view. The OAuth callback and publishing function require the real service-role key to write/read the private token table.

After changing environment variables, trigger a new Netlify deploy.

## 3. Meta Developers settings

In Meta Developers > Facebook Login > Settings, add this exact Valid OAuth Redirect URI (must match the Production site's primary URL):

`https://loquacious-syrniki-bb8f05.netlify.app/.netlify/functions/meta-oauth-callback`

Enable Client OAuth Login, Web OAuth Login, and Enforce HTTPS.

In the app's Facebook Login permissions/features, request:
- `pages_show_list`
- `pages_read_engagement`
- `pages_manage_posts`

Meta may require Advanced Access / App Review and Business Verification before non-app-role users can grant these permissions. In Development mode, only app admins, developers, and testers can generally authorize the app.

## 4. Connect and publish

1. Sign in to Siddhi Realty with an authorized team Google account.
2. Click **Connect Facebook Page**.
3. In Facebook, choose the account and approve the requested Page permissions.
4. The callback automatically saves the first Page returned for which the account has a Page access token.
5. Confirm the website shows **Connected to Facebook Page: [Page name]**.
6. On a property card, click **Post to Facebook**. The first public property photo is posted with listing details and a link. If there is no public photo, a text/link post is made.

If Facebook reports missing permissions or no managed Page, check the Facebook user's Page access and the Meta app's permission review status. If secure token storage fails, re-check the Netlify service-role key; never paste that secret into chat or the website.
