exports.handler = async () => {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return { statusCode: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify({ error: 'Facebook status service is not configured.' }) };
  }
  try {
    const response = await fetch(`${supabaseUrl}/rest/v1/meta_connections?provider=eq.facebook&select=provider,connected_at&limit=1`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, Accept: 'application/json' }
    });
    if (!response.ok) {
      return { statusCode: 502, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify({ error: 'Could not read Facebook connection from Supabase.' }) };
    }
    const rows = await response.json();
    return {
      statusCode: 200,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ connected: Array.isArray(rows) && rows.length > 0, connected_at: rows?.[0]?.connected_at || null })
    };
  } catch (error) {
    return { statusCode: 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify({ error: 'Facebook status check failed.' }) };
  }
};
