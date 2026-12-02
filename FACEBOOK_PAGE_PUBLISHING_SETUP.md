# Siddhi Realty Facebook Page Publishing — Current Setup

## What the code now does

- Requests `pages_show_list`, `pages_read_engagement`, and `pages_manage_posts` during Facebook OAuth.
- Exchanges the OAuth code, checks the permissions Meta actually granted, and retrieves Pages the signed-in person can manage.
- Stores user/Page tokens only in `public.meta_connections`, using the Netlify server-side service-role key.
- Exposes only non-secret connection details and the actual granted permission names through `public.meta_connection_status`.
- Shows an error if one or more required permissions were not granted, if no Page is available, or if the Netlify service-role key cannot read the private token table.
- Adds a per-property **Post to Facebook** action. It posts the first public property photo (or a text post if no public photo exists), price, location, floor/area/furnishing details, and a link. Private phone numbers and private notes are excluded.

## Important finding about the existing Meta app

The existing **Siddhi Realty Marketing** app currently exposes only the Facebook Login use case and the Ads Manager use case in its Add use cases dialog. The Page permissions were not present in its Permissions and features list. Do not add the Ads Manager use case for this purpose.

Meta's own dialog says to create a new app when a required use case is unavailable for the current app. Create a separate Meta app and select the Business app type (if prompted) and the Page-management / Facebook Pages API use case (often described as managing everything on your Page). Do not choose the Ads Manager use case.

After creating the new app, configure Facebook Login / OAuth for web and use the exact redirect URI below. Then update Netlify with the new app's App ID and App Secret. The existing website code is already configured to read those values from environment variables; no Facebook App ID is hard-coded in the functions.

## 1. Supabase SQL — run the latest full script again

The status view was updated to include the actual granted permission names. Run the complete current `SUPABASE_META_CONNECTIONS_FIX.sql` again in the Siddhi Realty Manager Supabase project's SQL Editor. It is designed to be re-runnable.

- GitHub file: `SUPABASE_META_CONNECTIONS_FIX.sql`
- Keep `meta_connections` private. Do not grant its table access to `anon` or `authenticated`.
- The website reads only the safe `meta_connection_status` view; the Netlify functions use `service_role` for token storage and retrieval.

## 2. Netlify environment variables

In Netlify > Project configuration > Environment variables, verify these Production values:

- `META_APP_ID` = App ID from the new Page-capable Meta app
- `META_APP_SECRET` = App Secret from that same app
- `SUPABASE_URL` = the Siddhi Realty Manager Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY` = the real service-role secret for that same Supabase project, never the anon/publishable key

The public Supabase key is already used by the website and is not a substitute for the service-role key. Never paste App Secret or Supabase service-role key into chat or browser-visible code.

After changing environment variables, trigger a new Netlify Production deploy.

## 3. Meta Developers setup

In the new app:
1. Add/configure Facebook Login for web.
2. Enable Client OAuth Login, Web OAuth Login, and Enforce HTTPS.
3. Add this exact Valid OAuth Redirect URI (use the site's actual Production primary domain):
   `https://loquacious-syrniki-bb8f05.netlify.app/.netlify/functions/meta-oauth-callback`
4. Add/request these Page permissions:
   - `pages_show_list`
   - `pages_read_engagement`
   - `pages_manage_posts`
5. Keep the app in Development mode while testing with an app Admin, Developer, or Tester.
6. For use by other Facebook users, complete any Meta-required Business Verification, Advanced Access, and App Review. Meta controls these approvals; code cannot grant them.

## 4. Connect and test

1. Deploy the latest GitHub commit to Netlify.
2. Sign in to Siddhi Realty with one of the authorized team Google accounts.
3. Click **Connect Facebook Page** and approve the requested Page permissions.
4. The callback checks the actual granted permissions. The website will not claim the Page connection is ready unless the three required permissions are present and a manageable Page is found.
5. Confirm the website shows **Connected to Facebook Page: [Page name]. Required Page permissions verified.**
6. Open a test property and click **Post to Facebook**. Verify the post on the selected Facebook Page before using it for live listings.

If the account manages multiple Pages, the current first version saves the first eligible Page returned by Meta. Confirm that this is the Siddhi Realty Page before publishing.

## 5. What cannot be completed by code alone

Meta App creation, selecting the correct Page-management use case, App Review, Business Verification, and Advanced Access require an authorized person to complete Meta's own dashboard workflow. The code is prepared for those approvals but cannot bypass them.
