// Scheduled owner-property publisher for Siddhi Realty.
// Netlify invokes this function every five minutes around the three IST posting windows.
// A durable run row makes retries idempotent per owner/date/slot/platform/post_index.
const GRAPH = 'https://graph.facebook.com/v27.0';
const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const dbHeaders = { apikey: SERVICE_KEY, Authorization: 'Bearer ' + SERVICE_KEY, 'Content-Type': 'application/json' };

async function db(path, options = {}) {
  if (!SUPABASE_URL || !SERVICE_KEY) throw new Error('Netlify needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
  const response = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
    ...options,
    headers: { ...dbHeaders, ...(options.headers || {}) }
  });
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch (_) { data = raw; }
  if (!response.ok) throw new Error('Supabase HTTP ' + response.status + ': ' + JSON.stringify(data).slice(0, 500));
  return data;
}

const clean = (value, max = 140) => String(value ?? '').replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);\nconst cleanEnglish = (value, max = 140) => clean(String(value ?? '').replace(/[^\\x20-\\x7E]/g, ' '), max);
const photosFor = (property) => (Array.isArray(property.photos) ? property.photos : [])
  .map(item => typeof item === 'string' ? item : item?.url || item?.publicUrl || '')
  .filter(url => typeof url === 'string' && /^https:\/\//i.test(url) && url.length < 4000)
  .slice(0, 10);


function escapeXml(value) {
  return cleanEnglish(value, 100).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));
}

function creativeSvg(property) {
  // English-only property creatives use system Arial/Helvetica fonts; no Hindi font dependency.
  const category = escapeXml(property.category || 'Property');
  const building = escapeXml(property.building || 'Available Property');
  const location = escapeXml(property.location || 'Location on request');
  const priceValue = property.deal_type === 'sale' ? (property.sale_price || property.price || 'Price on request') : (property.price || 'Rent on request');
  const price = escapeXml(cleanEnglish(priceValue, 60) || 'Price on request');
  const area = property.carpet_area || property.builtup_area ? escapeXml((property.carpet_area || property.builtup_area) + ' sq.ft.') : '';
  const furnishing = escapeXml(cleanEnglish(property.furnishing, 40));
  // A branded information poster, not a fabricated photograph of the actual flat.
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">',
    '<defs><style>text{font-family:Arial,Helvetica,sans-serif;}</style><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#101b36"/><stop offset="1" stop-color="#263f69"/></linearGradient><linearGradient id="gold"><stop offset="0" stop-color="#d5ad62"/><stop offset="1" stop-color="#f3d99a"/></linearGradient></defs>',
    '<rect width="1080" height="1350" fill="#f4f1e9"/><rect width="1080" height="800" fill="url(#bg)"/>',
    '<circle cx="875" cy="270" r="220" fill="#fff" opacity=".045"/><path d="M0 710 L1080 570 L1080 800 L0 800Z" fill="#d2a85d" opacity=".16"/>',
    '<text x="76" y="105" fill="#f0d69d" font-family="Arial,sans-serif" font-size="35" font-weight="700" letter-spacing="4">SIDDHI REALTY</text>',
    '<text x="76" y="240" fill="#fff" font-family="Arial,sans-serif" font-size="64" font-weight="700">' + category + '</text>',
    '<text x="76" y="325" fill="#f0d69d" font-family="Arial,sans-serif" font-size="40" font-weight="700">' + (property.deal_type === 'sale' ? 'AVAILABLE FOR SALE' : 'AVAILABLE FOR RENT') + '</text>',
    '<rect x="76" y="390" width="928" height="2" fill="url(#gold)"/>',
    '<text x="76" y="500" fill="#fff" font-family="Arial,sans-serif" font-size="52" font-weight="700">' + building + '</text>',
    '<text x="76" y="570" fill="#e8edf5" font-family="Arial,sans-serif" font-size="38">' + location + '</text>',
    '<rect x="76" y="670" width="928" height="170" rx="24" fill="#fff" opacity=".10"/>',
    '<text x="112" y="735" fill="#f0d69d" font-family="Arial,sans-serif" font-size="28" letter-spacing="3">PRICE</text>',
    '<text x="112" y="800" fill="#fff" font-family="Arial,sans-serif" font-size="54" font-weight="700">' + price + '</text>',
    '<text x="76" y="940" fill="#17233d" font-family="Arial,sans-serif" font-size="34" font-weight="700">' + (area ? 'AREA  ' + area : '') + '</text>',
    '<text x="76" y="1005" fill="#17233d" font-family="Arial,sans-serif" font-size="32">' + (furnishing ? 'Furnishing: ' + furnishing : '') + '</text>',
    '<rect x="76" y="1080" width="928" height="4" fill="#d2a85d"/>',
    '<text x="76" y="1155" fill="#17233d" font-family="Arial,sans-serif" font-size="38" font-weight="700">Contact Siddhi Realty</text>',
    '<text x="76" y="1215" fill="#17233d" font-family="Arial,sans-serif" font-size="38">+91 90049 20803</text>',
    '<text x="76" y="1290" fill="#596273" font-family="Arial,sans-serif" font-size="23">Illustrative property creative - Actual photos on request</text></svg>'
  ].join('');
}

async function creativePhotoUrl(property) {
  const sharp = require('sharp');
  const bucket = process.env.PROPERTY_CREATIVE_BUCKET || 'property-creatives';
  const safeId = String(property.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = 'owner-properties/' + safeId + '.png';
  const png = await sharp(Buffer.from(creativeSvg(property))).png().toBuffer();
  const create = await fetch(SUPABASE_URL + '/storage/v1/bucket', {
    method: 'POST', headers: dbHeaders,
    body: JSON.stringify({ id: bucket, name: bucket, public: true, file_size_limit: 5242880, allowed_mime_types: ['image/png'] })
  });
  if (!create.ok) {
    const check = await fetch(SUPABASE_URL + '/storage/v1/bucket/' + encodeURIComponent(bucket), { headers: dbHeaders });
    if (!check.ok) throw new Error('Could not prepare public creative storage (HTTP ' + create.status + ').');
  }
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const upload = await fetch(SUPABASE_URL + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + encodedPath, {
    method: 'POST', headers: { ...dbHeaders, 'Content-Type': 'image/png', 'x-upsert': 'true' }, body: png
  });
  if (!upload.ok) throw new Error('Could not upload generated property creative (HTTP ' + upload.status + ').');
  return SUPABASE_URL + '/storage/v1/object/public/' + encodeURIComponent(bucket) + '/' + encodedPath;
}

function captionFor(property) {
  const price = property.deal_type === 'sale'
    ? (property.sale_price || property.price || 'Price on request')
    : (property.price || 'Rent on request');
  const area = property.carpet_area ? property.carpet_area + ' sq.ft.'
    : property.builtup_area ? property.builtup_area + ' sq.ft.' : '';
  return [
    [clean(property.category, 60), property.deal_type === 'sale' ? 'For Sale' : 'For Rent'].filter(Boolean).join(' '),
    clean(property.building, 100),
    clean(property.location, 100),
    area ? 'Area: ' + area : '',
    cleanEnglish(property.furnishing, 60) ? 'Furnishing: ' + cleanEnglish(property.furnishing, 60) : '',
    'Price: ' + clean(price, 80),
    ...(property._photos?.length ? [] : ['Illustrative creative; actual photos available on request']),
    'Contact Siddhi Realty: +91 90049 20803'
  ].filter(Boolean).join('\n');
}

async function uploadCreativeBuffer(property, suffix, buffer, contentType, extension) {
  const bucket = process.env.PROPERTY_CREATIVE_BUCKET || 'property-creatives';
  const safeId = String(property.id).replace(/[^a-zA-Z0-9_-]/g, '_');
  const objectPath = 'owner-properties/' + safeId + '-' + suffix + '.' + extension;
  const create = await fetch(SUPABASE_URL + '/storage/v1/bucket', {
    method: 'POST', headers: dbHeaders,
    body: JSON.stringify({ id: bucket, name: bucket, public: true, file_size_limit: 10485760, allowed_mime_types: ['image/png', 'image/jpeg'] })
  });
  if (!create.ok) {
    const check = await fetch(SUPABASE_URL + '/storage/v1/bucket/' + encodeURIComponent(bucket), { headers: dbHeaders });
    if (!check.ok) throw new Error('Could not prepare public creative storage (HTTP ' + create.status + ').');
  }
  const encodedPath = objectPath.split('/').map(encodeURIComponent).join('/');
  const upload = await fetch(SUPABASE_URL + '/storage/v1/object/' + encodeURIComponent(bucket) + '/' + encodedPath, {
    method: 'POST', headers: { ...dbHeaders, 'Content-Type': contentType, 'x-upsert': 'true' }, body: buffer
  });
  if (!upload.ok) throw new Error('Could not upload normalized property photo (HTTP ' + upload.status + ').');
  return SUPABASE_URL + '/storage/v1/object/public/' + encodeURIComponent(bucket) + '/' + encodedPath;
}

async function instagramReadyPhotos(property, photos) {
  const sharp = require('sharp');
  const ready = [];
  for (let index = 0; index < photos.length; index++) {
    const response = await fetch(photos[index]);
    if (!response.ok) throw new Error('Could not download property photo ' + (index + 1) + ' for Instagram (HTTP ' + response.status + ').');
    const source = Buffer.from(await response.arrayBuffer());
    const jpeg = await sharp(source, { failOn: 'none' })
      .rotate()
      .resize(1080, 1350, { fit: 'contain', background: { r: 244, g: 241, b: 233, alpha: 1 } })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    ready.push(await uploadCreativeBuffer(property, 'instagram-' + (index + 1), jpeg, 'image/jpeg', 'jpg'));
  }
  return ready;
}

async function graphPost(path, params) {
  const response = await fetch(GRAPH + '/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(params).toString()
  });
  const result = await response.json();
  if (!response.ok || result.error || !result.id) {
    throw new Error(result.error?.message || 'Meta publishing failed (HTTP ' + response.status + ').');
  }
  return String(result.id);
}

async function publishFacebook(connection, caption, photos) {
  if (!connection?.page_id || !connection?.page_access_token) throw new Error('Facebook Page connection/token is missing.');
  if (photos.length > 1) {
    const attached = [];
    for (const url of photos) {
      const photoId = await graphPost(encodeURIComponent(connection.page_id) + '/photos', {
        url, published: 'false', access_token: connection.page_access_token
      });
      attached.push(photoId);
    }
    const params = { access_token: connection.page_access_token, message: caption };
    attached.forEach((id, index) => { params['attached_media[' + index + ']'] = JSON.stringify({ media_fbid: id }); });
    return graphPost(encodeURIComponent(connection.page_id) + '/feed', params);
  }
  return graphPost(encodeURIComponent(connection.page_id) + '/photos', {
    url: photos[0], caption, published: 'true', access_token: connection.page_access_token
  });
}

async function publishInstagram(connection, caption, photos) {
  if (!connection?.page_id || !connection?.page_access_token) throw new Error('Facebook Page connection/token is missing for Instagram.');
  const scopes = String(connection.granted_scopes || '').split(',').map(value => value.trim());
  const missing = ['instagram_basic', 'instagram_content_publish'].filter(scope => !scopes.includes(scope));
  if (missing.length) throw new Error('Instagram permissions missing: ' + missing.join(', ') + '. Reconnect Facebook and approve these permissions.');
  const lookup = await fetch(GRAPH + '/' + encodeURIComponent(connection.page_id)
    + '?fields=instagram_business_account{id,username}&access_token=' + encodeURIComponent(connection.page_access_token));
  const account = await lookup.json();
  const instagram = account.instagram_business_account;
  if (!lookup.ok || account.error || !instagram?.id) {
    throw new Error('No Instagram Professional account is linked to the connected Facebook Page.');
  }

  let creationId;
  if (photos.length > 1) {
    const children = [];
    for (const url of photos) {
      children.push(await graphPost(encodeURIComponent(instagram.id) + '/media', {
        image_url: url, is_carousel_item: 'true', access_token: connection.page_access_token
      }));
    }
    creationId = await graphPost(encodeURIComponent(instagram.id) + '/media', {
      media_type: 'CAROUSEL', children: children.join(','), caption,
      access_token: connection.page_access_token
    });
  } else {
    creationId = await graphPost(encodeURIComponent(instagram.id) + '/media', {
      image_url: photos[0], caption, access_token: connection.page_access_token
    });
  }
  return graphPost(encodeURIComponent(instagram.id) + '/media_publish', {
    creation_id: creationId, access_token: connection.page_access_token
  });
}

function getDueSlots(now) {
  // Work in India time and allow delayed scheduler invocations to catch up.
  const local = new Date(now.getTime() + 330 * 60000);
  const date = local.toISOString().slice(0, 10);
  const minuteOfDay = Number(local.toISOString().slice(11, 13)) * 60 + Number(local.toISOString().slice(14, 16));
  return ['10:00', '14:00', '18:00']
    .filter(slot => {
      const [hour, minute] = slot.split(':').map(Number);
      return minuteOfDay >= hour * 60 + minute;
    })
    .map(slot => ({ date, slot }));
}

async function writeRun(ownerId, date, slot, platform, index, property, existing) {
  const now = new Date().toISOString();
  if (existing) {
    const age = Date.now() - new Date(existing.updated_at || existing.created_at || 0).getTime();
    if (existing.status === 'published') return { skip: true };
    if (existing.status === 'processing' && age < 12 * 60000) return { skip: true };
    await db('marketing_post_runs?id=eq.' + encodeURIComponent(existing.id), {
      method: 'PATCH',
      body: JSON.stringify({
        property_id: property.id, status: 'processing', post_index: index,
        post_type: 'property', finance_service: null, caption: captionFor(property),
        error: null, updated_at: now
      })
    });
    return { id: existing.id };
  }
  const inserted = await db('marketing_post_runs', {
    method: 'POST',
    headers: { Prefer: 'return=representation' },
    body: JSON.stringify({
      owner_user_id: ownerId, property_id: property.id, slot_date: date,
      slot_time: slot, platform, status: 'processing', post_index: index,
      post_type: 'property', finance_service: null, caption: captionFor(property),
      created_at: now, updated_at: now
    })
  });
  if (!inserted?.[0]?.id) throw new Error('Could not create the posting run record.');
  return { id: inserted[0].id };
}

async function buildSlotAssignments(schedule, slotInfo, properties) {
  const { date, slot } = slotInfo;
  const counts = { '10:00': 2, '14:00': 2, '18:00': 1 };
  const starts = { '10:00': 1, '14:00': 3, '18:00': 5 };
  const count = counts[slot];
  const startIndex = starts[slot];
  // One shared property plan for the day/slot, regardless of how many platforms are enabled.
  const runs = await db('marketing_post_runs?owner_user_id=eq.' + encodeURIComponent(schedule.owner_user_id)
    + '&slot_date=eq.' + date
    + '&select=id,slot_time,post_index,property_id,status,platform,updated_at,created_at');
  const slotRuns = (runs || []).filter(run => run.slot_time === slot);
  const alreadyPublishedToday = new Set((runs || [])
    .filter(run => run.status === 'published' && run.property_id)
    .map(run => run.property_id));
  const assignments = {};
  const used = new Set();

  for (let index = startIndex; index < startIndex + count; index++) {
    const existing = slotRuns.find(run => Number(run.post_index) === index && run.property_id);
    let property = existing ? properties.find(item => item.id === existing.property_id) : null;
    if (!property) {
      property = properties.find(item => !alreadyPublishedToday.has(item.id) && !used.has(item.id));
    }
    if (property) {
      assignments[index] = property;
      used.add(property.id);
      // Reserve this property for the corresponding slot on every enabled platform.
      alreadyPublishedToday.add(property.id);
    }
  }
  return { assignments, startIndex, count };
}

async function publishForPlatform(schedule, platform, slotInfo, assignments, startIndex, count, connection) {
  const { date, slot } = slotInfo;
  const dayRuns = await db('marketing_post_runs?owner_user_id=eq.' + encodeURIComponent(schedule.owner_user_id)
    + '&slot_date=eq.' + date + '&platform=eq.' + platform
    + '&select=id,slot_time,post_index,property_id,status,updated_at,created_at');
  const results = [];

  for (let index = startIndex; index < startIndex + count; index++) {
    const property = assignments[index];
    if (!property) {
      results.push({ platform, index, error: 'No additional available owner property.' });
      continue;
    }
    const existing = (dayRuns || []).find(run => run.slot_time === slot && Number(run.post_index) === index);
    if (existing?.status === 'published') {
      results.push({ platform, index, skipped: true, property_id: property.id });
      continue;
    }
    let run;
    try {
      run = await writeRun(schedule.owner_user_id, date, slot, platform, index, property, existing);
      if (run.skip) { results.push({ platform, index, skipped: true, property_id: property.id }); continue; }
      const caption = captionFor(property);
      const publishPhotos = property._photos.length ? property._photos : [await creativePhotoUrl(property)];
      const postId = platform === 'facebook'
        ? await publishFacebook(connection, caption, publishPhotos)
        : await publishInstagram(connection, caption, publishPhotos);
      await db('marketing_post_runs?id=eq.' + encodeURIComponent(run.id), {
        method: 'PATCH',
        body: JSON.stringify({ status: 'published', external_post_id: postId, error: null, updated_at: new Date().toISOString() })
      });
      results.push({ platform, index, property_id: property.id, status: 'published', post_id: postId });
    } catch (error) {
      if (run?.id) {
        try {
          await db('marketing_post_runs?id=eq.' + encodeURIComponent(run.id), {
            method: 'PATCH',
            body: JSON.stringify({ status: 'failed', error: String(error?.message || error).slice(0, 1000), updated_at: new Date().toISOString() })
          });
        } catch (_) {}
      }
      results.push({ platform, index, property_id: property.id, error: String(error?.message || error).slice(0, 500) });
    }
  }
  return results;
}

exports.handler = async () => {
  const dueSlots = getDueSlots(new Date());
  if (!dueSlots.length) return json(200, { success: true, skipped: true, reason: 'No India posting slot is due yet.' });
  if (!SUPABASE_URL || !SERVICE_KEY) return json(500, { error: 'Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in Netlify environment variables.' });

  try {
    const schedules = await db('marketing_schedules?enabled=eq.true&select=owner_user_id,timezone,posting_times,platforms');
    const summary = [];
    for (const schedule of schedules || []) {
      if (schedule.timezone !== 'Asia/Kolkata') continue;
      const platforms = (schedule.platforms || []).filter(value => ['facebook', 'instagram'].includes(value));
      if (!platforms.length) continue;
      // Process the oldest due but incomplete slot. This lets a delayed invocation catch up
      // without posting all missed slots at once; the next five-minute invocation advances.
      const slotInfo = await (async () => {
        for (const candidate of dueSlots) {
          if (!(schedule.posting_times || []).includes(candidate.slot)) continue;
          const counts = { '10:00': 2, '14:00': 2, '18:00': 1 };
          const startIndexes = { '10:00': 1, '14:00': 3, '18:00': 5 };
          const rows = await db('marketing_post_runs?owner_user_id=eq.' + encodeURIComponent(schedule.owner_user_id)
            + '&slot_date=eq.' + candidate.date
            + '&select=slot_time,platform,status,post_index');
          const complete = platforms.every(platform => {
            for (let index = startIndexes[candidate.slot]; index < startIndexes[candidate.slot] + counts[candidate.slot]; index++) {
              if (!(rows || []).some(row => row.slot_time === candidate.slot && row.platform === platform
                && Number(row.post_index) === index && row.status === 'published')) return false;
            }
            return true;
          });
          if (!complete) return candidate;
        }
        return null;
      })();
      if (!slotInfo) continue;

      // Do not select broker listings or expose owner_name, phone, flat_no, or private details.
      const rows = await db('properties?listing_source=eq.owner&or=(listing_status.eq.available,listing_status.is.null)'
        + '&select=id,category,building,location,price,sale_price,deal_type,carpet_area,builtup_area,furnishing,photos,created_at'
        + '&order=created_at.desc&limit=500');
      // Keep properties with or without photos. Missing-photo properties get a branded PNG creative at publish time.
      const properties = (rows || []).map(property => ({ ...property, _photos: photosFor(property) }));
      const history = await db('marketing_post_runs?owner_user_id=eq.' + encodeURIComponent(schedule.owner_user_id)
        + '&status=eq.published&post_type=eq.property&select=property_id,created_at&order=created_at.desc&limit=1000');
      const lastPosted = new Map();
      for (const run of history || []) {
        if (run.property_id && !lastPosted.has(run.property_id)) lastPosted.set(run.property_id, new Date(run.created_at).getTime());
      }
      properties.sort((a, b) => (lastPosted.get(a.id) || 0) - (lastPosted.get(b.id) || 0));

      const connectionRows = await db('meta_connections?owner_user_id=eq.' + encodeURIComponent(schedule.owner_user_id)
        + '&provider=eq.facebook&select=page_id,page_name,page_access_token,granted_scopes&limit=1');
      const connection = connectionRows?.[0];
      if (!connection?.page_id || !connection?.page_access_token) {
        summary.push({ owner: schedule.owner_user_id, date: slotInfo.date, slot: slotInfo.slot, error: 'Facebook Page connection or Page token is missing.' });
        continue;
      }

      const slotPlan = await buildSlotAssignments(schedule, slotInfo, properties);
      for (const platform of platforms) {
        const result = await publishForPlatform(
          schedule, platform, slotInfo, slotPlan.assignments,
          slotPlan.startIndex, slotPlan.count, connection
        );
        summary.push({ owner: schedule.owner_user_id, date: slotInfo.date, slot: slotInfo.slot, platform, results: result });
      }
    }
    const failed = summary.some(item => item.error || item.results?.some(result => result.error));
    return json(200, { success: !failed, processed_slots: [...new Set(summary.filter(item => item.date && item.slot).map(item => item.date + ' ' + item.slot))], property_posts_per_day: 5, slot_distribution: { '10:00': 2, '14:00': 2, '18:00': 1 }, results: summary });
  } catch (error) {
    console.error('[marketing-scheduler]', error?.message || 'unknown error');
    return json(500, { error: String(error?.message || error).slice(0, 1000) });
  }
};

// Every five minutes in the three UTC hours that cover the 10 AM, 2 PM and 6 PM IST slots.
// Repeated invocations retry failed/stale runs; successful run rows prevent duplicate posts.
exports.config = { schedule: '*/5 * * * *' };
