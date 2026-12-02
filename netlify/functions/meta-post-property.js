const graph = 'https://graph.facebook.com/v27.0';
const allowed = new Set([
  'siddhirealty834@gmail.com',
  'siddhirealty8341@gmail.com',
  'siddhirealty8342@gmail.com',
  'siddhirealty8343@gmail.com'
]);
const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body)
});

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST for Facebook publishing.' });
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey = process.env.SUPABASE_ANON_KEY || 'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  if (!supabaseUrl || !serviceKey || !publicKey) {
    return json(500, { error: 'Supabase server settings are incomplete. Check Netlify environment variables.' });
  }

  const authHeader = event.headers.authorization || event.headers.Authorization || '';
  const userToken = authHeader.match(/^Bearer\\s+(.+)$/i)?.[1];
  if (!userToken) return json(401, { error: 'Please sign in to Siddhi Realty before posting.' });

  try {
    const userRes = await fetch(supabaseUrl + '/auth/v1/user', {
      headers: { apikey: publicKey, Authorization: 'Bearer ' + userToken }
    });
    const user = await userRes.json();
    const email = String(user?.email || '').toLowerCase();
    if (!userRes.ok || !allowed.has(email)) return json(403, { error: 'This team account is not authorized to publish properties.' });

    let body;
    try { body = JSON.parse(event.body || '{}'); } catch (_) { return json(400, { error: 'Invalid request body.' }); }
    const propertyId = String(body.property_id || '').trim();
    if (!propertyId || propertyId.length > 100) return json(400, { error: 'Property ID is missing or invalid.' });

    const connectionRes = await fetch(supabaseUrl + '/rest/v1/meta_connections?provider=eq.facebook&select=page_id,page_name,page_access_token&limit=1', {
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, Accept: 'application/json' }
    });
    if (!connectionRes.ok) return json(502, { error: 'Could not read the saved Facebook Page connection. Check the Netlify service-role key and Supabase permissions.' });
    const connections = await connectionRes.json();
    const connection = connections?.[0];
    if (!connection?.page_id || !connection?.page_access_token) {
      return json(409, { error: 'No Facebook Page is connected yet. Use Connect Facebook Page and grant Page access.' });
    }

    const propertyRes = await fetch(supabaseUrl + '/rest/v1/properties?id=eq.' + encodeURIComponent(propertyId) + '&select=*&limit=1', {
      headers: { apikey: serviceKey, Authorization: 'Bearer ' + serviceKey, Accept: 'application/json' }
    });
    if (!propertyRes.ok) return json(502, { error: 'Could not load the property from Supabase.' });
    const properties = await propertyRes.json();
    const p = properties?.[0];
    if (!p) return json(404, { error: 'Property not found.' });

    const deal = p.deal_type === 'sale' ? 'FOR SALE' : 'FOR RENT';
    const price = p.deal_type === 'sale' ? (p.sale_price || p.price || 'Price on request') : (p.price || 'Price on request');
    const title = [p.category, p.building].filter(Boolean).join(' - ') || 'Property Listing';
    const details = [
      title,
      deal,
      'Price: ' + price,
      p.location ? 'Location: ' + p.location : '',
      p.floor_no ? 'Floor: ' + p.floor_no : '',
      p.carpet_area ? 'Carpet Area: ' + p.carpet_area + ' sq.ft.' : '',
      p.builtup_area ? 'Built-up Area: ' + p.builtup_area + ' sq.ft.' : '',
      p.furnishing ? 'Furnishing: ' + p.furnishing : '',
      p.details ? String(p.details).slice(0, 700) : '',
      'Contact Siddhi Realty for details.',
      'View property: ' + ((process.env.URL || process.env.SITE_URL || '').replace(/\\/$/, '') + '/#property-' + encodeURIComponent(propertyId))
    ].filter(Boolean);
    const caption = details.join('\\n');
    const photos = Array.isArray(p.photos) ? p.photos : [];
    const firstPhoto = photos.map(x => typeof x === 'string' ? x : x?.url).find(x => typeof x === 'string' && /^https:\\/\\//i.test(x));

    const endpoint = firstPhoto ? graph + '/' + encodeURIComponent(connection.page_id) + '/photos' : graph + '/' + encodeURIComponent(connection.page_id) + '/feed';
    const params = new URLSearchParams();
    params.set('access_token', connection.page_access_token);
    if (firstPhoto) {
      params.set('url', firstPhoto);
      params.set('caption', caption);
      params.set('published', 'true');
    } else {
      params.set('message', caption);
    }
    const postRes = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params.toString()
    });
    const postData = await postRes.json();
    if (!postRes.ok || postData.error) {
      return json(502, { error: 'Facebook rejected the post: ' + (postData?.error?.message || 'Unknown Graph API error') });
    }
    return json(200, { success: true, page_name: connection.page_name, post_id: postData.post_id || postData.id || null });
  } catch (_) {
    return json(500, { error: 'Facebook publishing failed unexpectedly. Check the Netlify function logs.' });
  }
};
