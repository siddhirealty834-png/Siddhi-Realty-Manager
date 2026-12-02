exports.handler = async () => {
  const supabaseUrl = process.env.SUPABASE_URL;
  // This is the app's public Supabase key. The view queried below exposes
  // provider + connected_at only; it never exposes the Meta access token.
  const publicKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (!supabaseUrl || !publicKey) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Supabase URL or public API key is missing from Netlify.' }) };
  }
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/meta_connection_status?provider=eq.facebook&select=provider,connected_at&limit=1`, {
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
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ connected: Array.isArray(rows) && rows.length > 0, connected_at: rows?.[0]?.connected_at || null })
    };
  } catch (_) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Could not reach Supabase while checking Facebook status.' }) };
  }
};
