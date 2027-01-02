const sharp = require('sharp');

const GRAPH = 'https://graph.facebook.com/v27.0';
const json = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  body: JSON.stringify(body)
});

function indiaParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return { date: value.year + '-' + value.month + '-' + value.day, time: value.hour + ':' + value.minute,
    minute: Number(value.hour) * 60 + Number(value.minute) };
}

async function rest(base, key, path, options = {}) {
  const response = await fetch(base + '/rest/v1/' + path, {
    ...options,
    headers: {
      apikey: key, Authorization: 'Bearer ' + key, Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {})
    }
  });
  const raw = await response.text();
  let data = null;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = raw; }
  if (!response.ok) throw new Error('Supabase HTTP ' + response.status + ': ' + (data?.message || raw.slice(0, 300)));
  return data;
}

async function normalizedPublicImage(base, key, propertyId, photoUrl, date, slot, index) {
  const response = await fetch(photoUrl);
  if (!response.ok) throw new Error('Property photo could not be downloaded (HTTP ' + response.status + ').');
  const source = Buffer.from(await response.arrayBuffer());
  const output = await sharp(source, { failOn: 'none' })
    .rotate()
    .resize(1080, 1350, { fit: 'cover', position: 'attention' })
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  const path = 'scheduled/' + date + '/' + slot.replace(':', '') + '/' + propertyId + '-' + index + '.jpg';
  const upload = await fetch(base + '/storage/v1/object/property-creatives/' + path, {
    method: 'POST',
    headers: { apikey: key, Authorization: 'Bearer ' + key, 'Content-Type': 'image/jpeg', 'x-upsert': 'true' },
    body: output
  });
  if (!upload.ok) throw new Error('Normalized image upload failed (HTTP ' + upload.status + ').');
  return base + '/storage/v1/object/public/property-creatives/' + path;
}

function captionFor(property, siteUrl) {
  const price = property.deal_type === 'sale'
    ? (property.sale_price || property.price || 'Price on request')
    : (property.price || 'Price on request');
  const title = [property.category || 'Property', property.building || ''].filter(Boolean).join(' - ');
  return [
    title,
    property.deal_type === 'sale' ? 'FOR SALE' : 'FOR RENT',
    'Price: ' + price,
    property.location ? 'Location: ' + property.location : '',
    property.carpet_area ? 'Carpet Area: ' + property.carpet_area + ' sq.ft.' : '',
    property.builtup_area ? 'Built-up Area: ' + property.builtup_area + ' sq.ft.' : '',
    property.furnishing ? 'Furnishing: ' + property.furnishing : '',
    'Contact Siddhi Realty: +91 90049 20803',
    siteUrl ? 'View property: ' + siteUrl.replace(/\/$/, '') + '/?property_share=' + encodeURIComponent(property.id) : ''
  ].filter(Boolean).join('\n');
}

async function publishFacebook(page, imageUrl, caption) {
  const response = await fetch(GRAPH + '/' + encodeURIComponent(page.page_id) + '/photos', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ url: imageUrl, caption, published: 'true', access_token: page.page_access_token }).toString()
  });
  const result = await response.json();
  if (!response.ok || result.error || !result.id) throw new Error(result.error?.message || 'Facebook photo post failed.');
  return result.id;
}

async function publishInstagram(page, imageUrl, caption) {
  const response = await fetch(GRAPH + '/' + encodeURIComponent(page.page_id) +
    '?fields=instagram_business_account{id,username}&access_token=' + encodeURIComponent(page.page_access_token));
  const data = await response.json();
  const ig = data.instagram_business_account;
  if (!response.ok || data.error || !ig?.id) throw new Error(data.error?.message || 'No linked Instagram Professional account.');
  const create = await fetch(GRAPH + '/' + encodeURIComponent(ig.id) + '/media', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ image_url: imageUrl, caption, access_token: page.page_access_token }).toString()
  });
  const container = await create.json();
  if (!create.ok || container.error || !container.id) throw new Error(container.error?.message || 'Instagram media creation failed.');
  const publish = await fetch(GRAPH + '/' + encodeURIComponent(ig.id) + '/media_publish', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ creation_id: container.id, access_token: page.page_access_token }).toString()
  });
  const result = await publish.json();
  if (!publish.ok || result.error || !result.id) throw new Error(result.error?.message || 'Instagram publish failed.');
  return result.id;
}

async function runSlot(base, key, siteUrl, schedule, slot, slotDate) {
  const owner = schedule.owner_user_id;
  const count = slot === '18:00' ? 1 : 2;
  const [connectionRows, properties, history] = await Promise.all([
    rest(base, key, 'meta_connections?owner_user_id=eq.' + encodeURIComponent(owner) +
      '&provider=eq.facebook&select=page_id,page_name,page_access_token,granted_scopes&limit=1'),
    rest(base, key, 'properties?listing_source=eq.owner&or=(listing_status.eq.available,listing_status.is.null)' +
      '&select=id,category,building,location,deal_type,price,sale_price,carpet_area,builtup_area,furnishing,photos' +
      '&order=created_at.desc&limit=500'),
    rest(base, key, 'marketing_post_runs?owner_user_id=eq.' + encodeURIComponent(owner) +
      '&slot_date=gte.' + slotDate.slice(0, 8) + '01&select=property_id,slot_date,created_at&limit=1000')
  ]);
  const connection = connectionRows?.[0];
  if (!connection?.page_id || !connection?.page_access_token) throw new Error('Facebook Page connection is missing.');
  const platforms = (schedule.platforms || []).filter(p => p === 'facebook' || p === 'instagram');
  if (!platforms.length) return { skipped: true, reason: 'No supported platform selected.' };

  const usedToday = new Set((history || []).filter(x => x.slot_date === slotDate).map(x => String(x.property_id)));
  const usage = new Map();
  for (const item of history || []) {
    const id = String(item.property_id);
    usage.set(id, (usage.get(id) || 0) + 1);
  }
  const candidates = (properties || []).filter(p => Array.isArray(p.photos) && p.photos.length &&
    !usedToday.has(String(p.id)) && (p.photos.some(x => typeof x === 'string' ? /^https:\/\//i.test(x) : /^https:\/\//i.test(x?.url || x?.src || ''))));
  candidates.sort((a, b) => (usage.get(String(a.id)) || 0) - (usage.get(String(b.id)) || 0));
  const chosen = candidates.slice(0, count);
  const outcomes = [];

  for (let i = 0; i < chosen.length; i++) {
    const property = chosen[i];
    const photo = property.photos.map(x => typeof x === 'string' ? x : (x?.url || x?.src || '')).find(x => /^https:\/\//i.test(x));
    for (const platform of platforms) {
      const lookup = 'owner_user_id=eq.' + encodeURIComponent(owner) + '&slot_date=eq.' + slotDate +
        '&slot_time=eq.' + encodeURIComponent(slot) + '&platform=eq.' + platform + '&post_index=eq.' + (i + 1) + '&select=id,status&limit=1';
      const existing = await rest(base, key, 'marketing_post_runs?' + lookup);
      if (existing?.[0]?.status === 'published') {
        outcomes.push({ platform, property_id: property.id, status: 'already_published' });
        continue;
      }
      const row = {
        owner_user_id: owner, property_id: property.id, slot_date: slotDate, slot_time: slot,
        platform, status: 'processing', post_index: i + 1, post_type: 'property', error: null,
        updated_at: new Date().toISOString()
      };
      let runId = existing?.[0]?.id;
      if (runId) {
        await rest(base, key, 'marketing_post_runs?id=eq.' + encodeURIComponent(runId), {
          method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify(row)
        });
      } else {
        const inserted = await rest(base, key, 'marketing_post_runs', {
          method: 'POST', headers: { Prefer: 'return=representation' }, body: JSON.stringify(row)
        });
        runId = inserted?.[0]?.id;
      }
      try {
        const imageUrl = await normalizedPublicImage(base, key, property.id, photo, slotDate, slot, i + 1);
        const caption = captionFor(property, siteUrl);
        const externalId = platform === 'facebook'
          ? await publishFacebook(connection, imageUrl, caption)
          : await publishInstagram(connection, imageUrl, caption);
        await rest(base, key, 'marketing_post_runs?id=eq.' + encodeURIComponent(runId), {
          method: 'PATCH', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'published', external_post_id: externalId, caption, error: null, updated_at: new Date().toISOString() })
        });
        outcomes.push({ platform, property_id: property.id, status: 'published', external_post_id: externalId });
      } catch (error) {
        await rest(base, key, 'marketing_post_runs?id=eq.' + encodeURIComponent(runId), {
          method: 'PATCH', headers: { Prefer: 'return=minimal' },
          body: JSON.stringify({ status: 'failed', error: String(error?.message || error).slice(0, 1500), updated_at: new Date().toISOString() })
        });
        outcomes.push({ platform, property_id: property.id, status: 'failed', error: String(error?.message || error) });
      }
    }
  }
  return { outcomes, selected: chosen.length, requested: count };
}

exports.config = { schedule: '*/5 * * * *' };
exports.handler = async () => {
  const base = String(process.env.SUPABASE_URL || '').replace(/\/$/, '');
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const siteUrl = process.env.URL || process.env.SITE_URL || '';
  if (!base || !key) return json(500, { error: 'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be configured in Netlify.' });
  const now = indiaParts();
  const slots = ['10:00', '14:00', '18:00'];
  const due = slots.find(slot => {
    const [h, m] = slot.split(':').map(Number);
    return now.minute >= h * 60 + m && now.minute <= h * 60 + m + 4;
  });
  if (!due) return json(200, { skipped: true, india_time: now.time, reason: 'No posting slot is due.' });
  try {
    const schedules = await rest(base, key, 'marketing_schedules?enabled=eq.true&select=owner_user_id,platforms,posting_times,timezone');
    const results = [];
    if ((schedules || []).length > 1) {
      return json(409, { error: 'Multiple enabled marketing accounts exist, but properties are not linked to owner_user_id. Posting paused to prevent cross-account publishing.' });
    }
    for (const schedule of schedules || []) {
      if (schedule.timezone && schedule.timezone !== 'Asia/Kolkata') continue;
      if (!(schedule.posting_times || []).includes(due)) continue;
      try {
        results.push({ owner_user_id: schedule.owner_user_id, slot: due,
          ...(await runSlot(base, key, siteUrl, schedule, due, now.date)) });
      } catch (error) {
        results.push({ owner_user_id: schedule.owner_user_id, slot: due, status: 'failed', error: String(error?.message || error) });
      }
    }
    return json(200, { india_time: now.time, slot: due, results });
  } catch (error) {
    console.error('[scheduled-property-posts]', error?.message || 'unknown error');
    return json(500, { error: String(error?.message || error) });
  }
};
