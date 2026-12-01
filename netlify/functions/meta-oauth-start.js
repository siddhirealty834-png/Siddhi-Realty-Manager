exports.handler = async () => {
  const appId = process.env.META_APP_ID;
  const siteUrl = process.env.URL || process.env.SITE_URL;
  if (!appId || !siteUrl) return { statusCode: 500, body: 'Missing META_APP_ID or SITE_URL environment variable.' };
  const redirectUri = `${siteUrl}/.netlify/functions/meta-oauth-callback`;
  const state = require('crypto').randomBytes(24).toString('hex');
  const url = new URL('https://www.facebook.com/v27.0/dialog/oauth');
  url.searchParams.set('client_id', appId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  url.searchParams.set('scope', 'public_profile');
  return { statusCode: 302, headers: { Location: url.toString(), 'Set-Cookie': `meta_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600` }, body: '' };
};
