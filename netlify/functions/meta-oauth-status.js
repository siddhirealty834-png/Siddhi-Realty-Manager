exports.handler = async () => {
  const supabaseUrl = process.env.SUPABASE_URL;
  // Public key is safe here because the view excludes every token column.
  const publicKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (!supabaseUrl || !publicKey) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Supabase URL or public API key is missing from Netlify.' }) };
  }
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/meta_connection_status?provider=eq.facebook&select=provider,connected_at,page_id,page_name,granted_scopes&limit=1`, {
      headers: { apikey: publicKey, Authorization: `Bearer ${publicKey}`, Accept: 'application/json' }
    });
    if (!response.ok) {
      const raw = await response.text();
      let detail = '';
      try {
        const parsed = JSON.parse(raw);
        detail = [parsed.code, parsed.message, parsed.details, parsed.hint].filter(Boolean).join(' | ');
      } catch (_) { detail = raw.slice(0, 400); }
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Facebook status view unavailable (HTTP ' + response.status + '): ' + (detail || 'Database request failed') }) };
    }
    const rows = await response.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    const requiredScopes = ['pages_show_list', 'pages_read_engagement', 'pages_manage_posts'];
    const grantedScopes = String(row?.granted_scopes || '').split(',').filter(Boolean);
    const missingPermissions = requiredScopes.filter(scope => !grantedScopes.includes(scope));
    let serverRoleReady = false;
    if (serviceKey) {
      const privateCheck = await fetch(`${supabaseUrl}/rest/v1/meta_connections?select=provider&limit=1`, {
        headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: 'application/json' }
      });
      serverRoleReady = privateCheck.ok;
    }
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        connected: !!row,
        page_id: row?.page_id || null,
        page_name: row?.page_name || null,
        has_page: !!(row?.page_id && row?.page_name),
        granted_scopes: grantedScopes,
        missing_permissions: missingPermissions,
        server_role_ready: serverRoleReady,
        connected_at: row?.connected_at || null
      })
    };
  } catch (_) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Could not reach Supabase while checking Facebook status.' }) };
  }
};
