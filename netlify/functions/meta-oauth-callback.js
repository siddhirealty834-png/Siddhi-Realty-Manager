const crypto = require('crypto');
exports.handler = async (event) => {
  const params = new URLSearchParams(event.queryStringParameters || {});
  const code = params.get('code');
  const state = params.get('state');
  const cookie = event.headers.cookie || event.headers.Cookie || '';
  const expected = cookie.match(/(?:^|;\s*)meta_oauth_state=([^;]+)/)?.[1];
  const siteUrl = process.env.URL || process.env.SITE_URL;
  const appId = process.env.META_APP_ID, appSecret = process.env.META_APP_SECRET;
  if (!siteUrl || !appId || !appSecret || !code || !state || !expected || state !== expected) return { statusCode: 400, body: 'OAuth validation failed. Close this page and retry Connect.' };
  const redirectUri = `${siteUrl}/.netlify/functions/meta-oauth-callback`;
  const tokenUrl = new URL('https://graph.facebook.com/v27.0/oauth/access_token');
  tokenUrl.searchParams.set('client_id', appId); tokenUrl.searchParams.set('client_secret', appSecret);
  tokenUrl.searchParams.set('redirect_uri', redirectUri); tokenUrl.searchParams.set('code', code);
  const tokenRes = await fetch(tokenUrl);
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) return { statusCode: 502, body: 'Meta token exchange failed. Please retry after checking the app configuration.' };
  const supabaseUrl = process.env.SUPABASE_URL, serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return { statusCode: 500, body: 'Missing Supabase server environment settings.' };
  const saveRes = await fetch(`${supabaseUrl}/rest/v1/meta_connections?on_conflict=provider`, {
    method: 'POST', headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ provider: 'facebook', access_token: tokenData.access_token, token_type: tokenData.token_type || 'bearer', expires_in: tokenData.expires_in || null, connected_at: new Date().toISOString() })
  });
  if (!saveRes.ok) return { statusCode: 502, body: 'Token obtained but secure storage failed. Check Supabase table and environment settings; do not share the token.' };
  return { statusCode: 302, headers: { Location: `${siteUrl}/#platforms?facebook=connected`, 'Set-Cookie': 'meta_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0' }, body: '' };
};
