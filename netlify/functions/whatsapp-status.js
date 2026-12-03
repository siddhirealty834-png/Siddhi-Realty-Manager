const graph = 'https://graph.facebook.com/' + (process.env.WHATSAPP_API_VERSION || 'v27.0');
const allowed = new Set(['siddhirealty834@gmail.com','siddhirealty8341@gmail.com','siddhirealty8342@gmail.com','siddhirealty8343@gmail.com']);
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return json(405, { error: 'Use GET.' });
  const supabaseUrl = process.env.SUPABASE_URL;
  const publicKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const auth = event.headers.authorization || event.headers.Authorization || '';
  const userToken = auth.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!supabaseUrl || !publicKey) return json(500, { error: 'Supabase server settings are incomplete.' });
  if (!userToken) return json(401, { error: 'Please sign in to Siddhi Realty.' });
  try {
    const userRes = await fetch(supabaseUrl.replace(/\\/$/, '') + '/auth/v1/user', { headers: { apikey: publicKey, Authorization: 'Bearer ' + userToken } });
    const user = await userRes.json();
    if (!userRes.ok || !allowed.has(String(user.email || '').toLowerCase())) return json(403, { error: 'This team account is not authorized.' });
    if (!phoneNumberId || !accessToken) return json(200, { connected: false, configured: false, missing: [!phoneNumberId ? 'WHATSAPP_PHONE_NUMBER_ID' : null, !accessToken ? 'WHATSAPP_ACCESS_TOKEN' : null].filter(Boolean), message: 'Add the WhatsApp Cloud API secrets in Netlify environment variables.' });
    const response = await fetch(graph + '/' + encodeURIComponent(phoneNumberId) + '?fields=id,display_phone_number,verified_name', { headers: { Authorization: 'Bearer ' + accessToken } });
    const data = await response.json();
    if (!response.ok || data.error) return json(200, { connected: false, configured: true, error: 'Meta could not verify the WhatsApp phone number: ' + (data.error?.message || 'Check the Phone Number ID and access token.') });
    return json(200, { connected: true, configured: true, phone_number_id: String(data.id), display_phone_number: data.display_phone_number || null, verified_name: data.verified_name || null });
  } catch (error) {
    console.error('[whatsapp-status]', error?.message || 'unknown error');
    return json(500, { error: 'Could not check WhatsApp Cloud API status. Check Netlify function logs.' });
  }
};
