exports.handler = async () => {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
  if (!supabaseUrl || !serviceKey) {
    const missing = [!supabaseUrl && 'SUPABASE_URL', !serviceKey && 'SUPABASE_SERVICE_ROLE_KEY'].filter(Boolean);
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Netlify environment variable missing: ' + missing.join(', ') }) };
  }
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/meta_connections?provider=eq.facebook&select=provider,connected_at&limit=1`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: 'application/json' }
    });
    if (!response.ok) {
      const raw = await response.text();
      let detail = '';
      try {
        const parsed = JSON.parse(raw);
        detail = [parsed.code, parsed.message, parsed.details, parsed.hint].filter(Boolean).join(' | ');
      } catch (_) {
        detail = raw.slice(0, 500);
      }
      return { statusCode: 502, headers, body: JSON.stringify({ error: 'Supabase HTTP ' + response.status + ': ' + (detail || 'Unknown database request error') }) };
    }
    const rows = await response.json();
    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({ connected: Array.isArray(rows) && rows.length > 0, connected_at: rows?.[0]?.connected_at || null })
    };
  } catch (error) {
    return { statusCode: 500, headers, body: JSON.stringify({ error: 'Status function could not reach Supabase. Check Netlify function logs and Supabase environment settings.' }) };
  }
};
