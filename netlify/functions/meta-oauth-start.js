const crypto = require('crypto');

exports.handler = async (event) => {
  const appId = process.env.META_APP_ID;
  const siteUrl = (process.env.URL || process.env.SITE_URL || '').replace(/\/$/, '');
  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  const appSecret = process.env.META_APP_SECRET;
  const configId = process.env.META_LOGIN_CONFIG_ID || '1406857187969721';
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (!appId || !siteUrl || !supabaseUrl || !supabaseKey || !appSecret) return { statusCode: 500, headers, body: JSON.stringify({ error: 'Facebook or Supabase server configuration is missing.' }) };
  const authorization = event.headers.authorization || event.headers.Authorization || '';
  const accessToken = authorization.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!accessToken) return { statusCode: 401, headers, body: JSON.stringify({ error: 'Please sign in to Siddhi Realty again.' }) };
  try {
    const verify = await fetch(supabaseUrl.replace(/\/$/, '') + '/auth/v1/user', { headers: { apikey: supabaseKey, Authorization: 'Bearer ' + accessToken } });
    const user = await verify.json();
    if (!verify.ok || !user.id || (user.email || '').toLowerCase() !== 'siddhirealty834@gmail.com') return { statusCode: 403, headers, body: JSON.stringify({ error: 'Only the authorized Siddhi Realty admin can connect the Facebook Page.' }) };
    const state = crypto.randomBytes(24).toString('hex');
    const requestedReturn = event.queryStringParameters?.return_to === 'marketing-center.html' ? '/marketing-center.html' : '/';
    const payload = Buffer.from(JSON.stringify({ state, userId: user.id, returnTo: requestedReturn })).toString('base64url');
    const signature = crypto.createHmac('sha256', appSecret).update(payload).digest('hex');
    const redirectUri = siteUrl + '/.netlify/functions/meta-oauth-callback';
    const url = new URL('https://www.facebook.com/v27.0/dialog/oauth');
    url.searchParams.set('client_id', appId); url.searchParams.set('redirect_uri', redirectUri); url.searchParams.set('state', state);
    url.searchParams.set('response_type', 'code'); url.searchParams.set('config_id', configId); url.searchParams.set('override_default_response_type', 'true');
    // Ask Meta to show the permission review again when this app was previously authorized.
    // Login for Business permissions are controlled by config_id in the Meta configuration.
    url.searchParams.set('auth_type', 'rerequest');
    return { statusCode: 200, headers: { ...headers, 'Set-Cookie': 'meta_oauth_state=' + payload + '.' + signature + '; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600' }, body: JSON.stringify({ url: url.toString() }) };
  } catch (_) { return { statusCode: 502, headers, body: JSON.stringify({ error: 'Could not verify the Siddhi Realty login with Supabase.' }) }; }
};
