const graph = 'https://graph.facebook.com/' + (process.env.WHATSAPP_API_VERSION || 'v25.0');
const allowed = new Set(['siddhirealty834@gmail.com','siddhirealty8341@gmail.com','siddhirealty8342@gmail.com','siddhirealty8343@gmail.com']);
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store' }, body: JSON.stringify(body) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST.' });
  const supabaseUrl = process.env.SUPABASE_URL;
  const publicKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  if (!supabaseUrl || !publicKey) return json(500, { error: 'Supabase server settings are incomplete.' });
  if (!phoneNumberId || !accessToken) return json(503, { error: 'WhatsApp Cloud API is not configured in Netlify yet.' });
  const auth = event.headers.authorization || event.headers.Authorization || '';
  const userToken = auth.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!userToken) return json(401, { error: 'Please sign in before sending.' });
  try {
    const userRes = await fetch(supabaseUrl.replace(/\/$/, '') + '/auth/v1/user', { headers: { apikey: publicKey, Authorization: 'Bearer ' + userToken } });
    const user = await userRes.json();
    if (!userRes.ok || !allowed.has(String(user.email || '').toLowerCase())) return json(403, { error: 'This team account is not authorized to send WhatsApp messages.' });
    let body;
    try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Invalid request body.' }); }
    const to = String(body.to || '').replace(/[\s()+-]/g, '');
    const templateName = String(body.template_name || '').trim();
    const language = String(body.language || 'en_US').trim();
    const optedIn = body.marketing_opt_in === true;
    const values = Array.isArray(body.parameters) ? body.parameters.map(v => String(v ?? '').trim()).slice(0, 10) : [];
    if (!/^\d{8,15}$/.test(to)) return json(400, { error: 'Enter the customer WhatsApp number with country code, e.g. 919876543210.' });
    if (!/^[a-z0-9_]{2,512}$/.test(templateName)) return json(400, { error: 'Enter the exact name of an approved WhatsApp template.' });
    if (!/^[a-z]{2,3}_[A-Z]{2}$/.test(language)) return json(400, { error: 'Language must look like en_US or hi_IN.' });
    if (!optedIn) return json(400, { error: 'Confirm that this customer has opted in to receive WhatsApp messages from Siddhi Realty.' });
    const headerImage = String(body.header_image_url || '').trim();
    if (headerImage && (!/^https:\/\//i.test(headerImage) || headerImage.length > 2000)) return json(400, { error: 'Header image must be a public HTTPS URL.' });
    const components = [];
    if (headerImage) components.push({ type: 'header', parameters: [{ type: 'image', image: { link: headerImage } }] });
    if (values.length) components.push({ type: 'body', parameters: values.map(text => ({ type: 'text', text })) });
    const payload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to,
      type: 'template',
      template: { name: templateName, language: { code: language }, ...(components.length ? { components } : {}) }
    };
    const response = await fetch(graph + '/' + encodeURIComponent(phoneNumberId) + '/messages', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json();
    if (!response.ok || result.error) {
      const metaError = result.error || {};
      const diagnostic = {
        http_status: response.status,
        code: metaError.code ?? null,
        error_subcode: metaError.error_subcode ?? null,
        type: metaError.type ?? null,
        fbtrace_id: metaError.fbtrace_id ?? null,
        is_transient: metaError.is_transient ?? null,
        message: metaError.message || 'Meta rejected the message.'
      };
      console.error('[whatsapp-send-template] Meta API rejected message', JSON.stringify(diagnostic));
      return json(502, {
        error: 'WhatsApp send failed: ' + (metaError.error_user_msg || metaError.message || 'Meta rejected the message.'),
        meta_error: {
          http_status: diagnostic.http_status,
          code: diagnostic.code,
          error_subcode: diagnostic.error_subcode,
          type: diagnostic.type,
          fbtrace_id: diagnostic.fbtrace_id,
          is_transient: diagnostic.is_transient
        }
      });
    }
    return json(200, { success: true, message_id: result.messages?.[0]?.id || null, recipient: to });
  } catch (error) {
    console.error('[whatsapp-send-template]', error?.message || 'unknown error');
    return json(500, { error: 'WhatsApp send failed unexpectedly. Check Netlify function logs.' });
  }
};
