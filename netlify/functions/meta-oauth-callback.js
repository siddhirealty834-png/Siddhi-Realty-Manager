const graph = 'https://graph.facebook.com/v27.0';
exports.handler = async (event) => {
  const params = new URLSearchParams(event.queryStringParameters || {});
  const code = params.get('code');
  const state = params.get('state');
  const cookie = event.headers.cookie || event.headers.Cookie || '';
  const appSecret = process.env.META_APP_SECRET;
  const cookieValue = cookie.match(/(?:^|;\s*)meta_oauth_state=([^;]+)/)?.[1];
  let ownerUserId = null;
  let returnTo = '/';
  try {
    const [payload, signature] = decodeURIComponent(cookieValue || '').split('.');
    const expectedSignature = require('crypto').createHmac('sha256', appSecret || '').update(payload || '').digest('hex');
    if (payload && signature && signature.length === expectedSignature.length && require('crypto').timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature))) {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
      if (parsed.state === state && parsed.userId) { ownerUserId = parsed.userId; returnTo = parsed.returnTo === '/marketing-center.html' ? '/marketing-center.html' : '/'; }
    }
  } catch (_) {}
  const siteUrl = (process.env.URL || process.env.SITE_URL || '').replace(/\/$/, '');
  const appId = process.env.META_APP_ID;
  const clearCookie = 'meta_oauth_state=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0';
  const page = (path) => {
    const destination = returnTo === '/marketing-center.html'
      ? returnTo + path.replace(/^\//, '')
      : path;
    return {
      statusCode: 302,
      headers: {
        Location: siteUrl + destination,
        'Set-Cookie': clearCookie,
        'Cache-Control': 'no-store'
      },
      body: ''
    };
  };

  if (params.get('error')) return page('/#facebook=denied');
  if (!siteUrl || !appId || !appSecret || !code || !state || !ownerUserId) {
    return { statusCode: 400, headers: { 'Content-Type': 'text/plain' }, body: 'Facebook login validation failed. Return to Siddhi Realty and try Connect Facebook Page again.' };
  }

  try {
    const redirectUri = `${siteUrl}/.netlify/functions/meta-oauth-callback`;
    const exchangeUrl = new URL(graph + '/oauth/access_token');
    exchangeUrl.searchParams.set('client_id', appId);
    exchangeUrl.searchParams.set('client_secret', appSecret);
    exchangeUrl.searchParams.set('redirect_uri', redirectUri);
    exchangeUrl.searchParams.set('code', code);
    const exchangeRes = await fetch(exchangeUrl);
    const exchangeData = await exchangeRes.json();
    if (!exchangeRes.ok || !exchangeData.access_token) {
      return { statusCode: 502, body: 'Facebook authorization succeeded, but token exchange failed. Check the Meta app settings and callback URL.' };
    }

    // Exchange the short-lived user token for a long-lived token before requesting Page tokens.
    let userToken = exchangeData.access_token;
    let userExpiresIn = exchangeData.expires_in || null;
    const longUrl = new URL(graph + '/oauth/access_token');
    longUrl.searchParams.set('grant_type', 'fb_exchange_token');
    longUrl.searchParams.set('client_id', appId);
    longUrl.searchParams.set('client_secret', appSecret);
    longUrl.searchParams.set('fb_exchange_token', userToken);
    const longRes = await fetch(longUrl);
    const longData = await longRes.json();
    if (longRes.ok && longData.access_token) {
      userToken = longData.access_token;
      userExpiresIn = longData.expires_in || userExpiresIn;
    }

    const meRes = await fetch(graph + '/me?fields=id,name&access_token=' + encodeURIComponent(userToken));
    const me = await meRes.json();
    if (!meRes.ok || !me.id) {
      return { statusCode: 502, body: 'Facebook user profile could not be verified. Please reconnect and approve the requested permissions.' };
    }

    // Verify which permissions Meta actually granted; do not treat requested scopes as approved.
    const permissionsRes = await fetch(graph + '/me/permissions?access_token=' + encodeURIComponent(userToken));
    const permissionsData = await permissionsRes.json();
    const grantedScopes = permissionsRes.ok && Array.isArray(permissionsData.data)
      ? permissionsData.data.filter(x => x.status === 'granted').map(x => x.permission)
      : [];

    const pagesUrl = new URL(graph + '/me/accounts');
    pagesUrl.searchParams.set('fields', 'id,name,access_token,tasks');
    pagesUrl.searchParams.set('limit', '100');
    pagesUrl.searchParams.set('access_token', userToken);
    const pagesRes = await fetch(pagesUrl);
    const pagesData = await pagesRes.json();
    if (!pagesRes.ok && grantedScopes.includes('pages_show_list')) {
      const detail = pagesData?.error?.message || 'Facebook did not return managed Pages.';
      return { statusCode: 502, body: 'Facebook account connected, but Page lookup failed: ' + detail + '. Check the Facebook Page role and Meta app permissions.' };
    }

    const pages = pagesRes.ok && Array.isArray(pagesData.data) ? pagesData.data : [];
    const chosen = pages.find(p => p.access_token && (!Array.isArray(p.tasks) || p.tasks.includes('CREATE_CONTENT') || p.tasks.includes('MANAGE'))) || pages.find(p => p.access_token);
    const supabaseUrl = process.env.SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceKey) {
      return { statusCode: 500, body: 'Facebook login worked, but secure storage is not configured. Netlify needs SUPABASE_URL and a real SUPABASE_SERVICE_ROLE_KEY.' };
    }

    const row = {
      owner_user_id: ownerUserId,
      provider: 'facebook',
      access_token: userToken,
      token_type: 'bearer',
      expires_in: userExpiresIn,
      token_expires_at: userExpiresIn ? new Date(Date.now() + Number(userExpiresIn) * 1000).toISOString() : null,
      facebook_user_id: String(me.id),
      page_id: chosen ? String(chosen.id) : null,
      page_name: chosen ? String(chosen.name || '') : null,
      page_access_token: chosen ? chosen.access_token : null,
      granted_scopes: grantedScopes.join(','),
      connected_at: new Date().toISOString()
    };
    const saveRes = await fetch(`${supabaseUrl}/rest/v1/meta_connections?on_conflict=owner_user_id`, {
      method: 'POST',
      headers: {
        apikey: serviceKey,
        Authorization: 'Bearer ' + serviceKey,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal'
      },
      body: JSON.stringify(row)
    });
    if (!saveRes.ok) {
      const detail = await saveRes.text();
      console.error('[meta-oauth-callback] Supabase token save failed', JSON.stringify({ http_status: saveRes.status, owner_user_id_present: !!row.owner_user_id, provider: row.provider, page_selected: !!chosen, supabase_error: detail.slice(0, 500) }));
      return { statusCode: 502, body: 'Facebook authorized, but secure token storage failed. Supabase HTTP ' + saveRes.status + ': ' + detail.slice(0, 500) };
    }
    console.info('[meta-oauth-callback] Facebook connection saved', JSON.stringify({ owner_user_id_present: !!row.owner_user_id, page_selected: !!chosen, granted_scope_count: grantedScopes.length }));
    return chosen ? page('/#facebook=connected') : page('/#facebook=no-page');
  } catch (error) {
    console.error('[meta-oauth-callback] unexpected failure', error?.message || 'unknown error');
    return { statusCode: 500, body: 'Facebook connection could not be completed. Check the Netlify function logs and try again.' };
  }
};
