// Five content items per scheduled slot: 3 owner-property posts + 2 finance posts.
// Each content item is cross-posted to every enabled Meta platform.
const graph='https://graph.facebook.com/v27.0';
const SUPABASE_URL=process.env.SUPABASE_URL, SERVICE_KEY=process.env.SUPABASE_SERVICE_ROLE_KEY;
const SITE_ORIGIN=process.env.URL||process.env.DEPLOY_PRIME_URL||process.env.DEPLOY_URL||'';
const FINANCE_IMAGE_URL=process.env.FINANCE_POST_IMAGE_URL||(SITE_ORIGIN?SITE_ORIGIN.replace(/\/$/,'')+'/assets/siddhi-finance-creative.svg':'');
const OPENAI_API_KEY=process.env.OPENAI_API_KEY;
const headers={apikey:SERVICE_KEY,Authorization:'Bearer '+SERVICE_KEY,'Content-Type':'application/json'};
const json=(statusCode,body)=>({statusCode,body:JSON.stringify(body)});
const api=async(path,options={})=>{const r=await fetch(SUPABASE_URL+'/rest/v1/'+path,{...options,headers:{...headers,...options.headers}});const t=await r.text();let d;try{d=t?JSON.parse(t):null}catch{d=t}if(!r.ok)throw new Error('Supabase '+r.status+': '+JSON.stringify(d).slice(0,500));return d};
const graphPost=async(path,params)=>{const r=await fetch(graph+'/'+path,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params)});const d=await r.json();if(!r.ok||d.error||!d.id)throw new Error(d.error?.message||'Meta publish failed');return d.id};
const clean=v=>String(v??'').replace(/[\r\n]+/g,' ').trim().slice(0,160);
const photoUrls=p=>(Array.isArray(p.photos)?p.photos:[]).map(x=>typeof x==='string'?x:x?.url).filter(x=>typeof x==='string'&&/^https:\/\//i.test(x)).slice(0,10);
const captionFor=p=>{const price=p.deal_type==='sale'?(p.sale_price||p.price||'Price on request'):(p.price||'Rent on request');const area=p.carpet_area?p.carpet_area+' sq.ft.':p.builtup_area?p.builtup_area+' sq.ft.':'';return [clean(p.category)+' '+(p.deal_type==='sale'?'For Sale':'For Rent'),clean(p.building),clean(p.location),area?'Area: '+area:'',p.furnishing?'Furnishing: '+clean(p.furnishing):'','Price: '+clean(price),'Contact Siddhi Realty: +91 90049 20803'].filter(Boolean).join('\n')};
const financeServices=['Home Loan','Loan Against Property (LAP)','Personal Loan','Business Loan','Car Loan'];
const financeCaption=service=>[service+' Assistance','Siddhi Realty','Home Loan | LAP | Personal Loan | Business Loan | Car Loan','Guidance for suitable loan options, subject to eligibility and lender approval.','Call: +91 90049 20803'].join('\n');

async function makeFinanceCreativeImage(service,date){
  if(!OPENAI_API_KEY)throw new Error('OPENAI_API_KEY is missing in Netlify environment variables');
  const prompt='Create a premium, realistic finance-services promotional visual for '+service+' in India. Show a tasteful Indian home, keys, business desk or car depending on service. Add a clean, high-contrast navy-and-gold footer with the exact readable text 'Siddhi Realty' and '+91 90049 20803'. Keep all other text minimal. No bank logos, no misleading approval promises. Portrait 4:5 social media composition, clean navy blue and warm gold corporate palette, polished professional advertising photography.';
  const response=await fetch('https://api.openai.com/v1/images/generations',{method:'POST',headers:{Authorization:'Bearer '+OPENAI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({model:'gpt-image-1',prompt,size:'1024x1536',quality:'medium',n:1,output_format:'png'})});
  const payload=await response.json();
  if(!response.ok)throw new Error('OpenAI finance image failed ('+response.status+'): '+String(payload.error?.message||'Unknown API error').slice(0,300));
  const encoded=payload.data?.[0]?.b64_json;if(!encoded)throw new Error('OpenAI returned no finance image data');
  const bytes=Buffer.from(encoded,'base64');
  const slug=service.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const path='ai-generated/finance-'+slug+'-'+date+'.png';
  const upload=await fetch(SUPABASE_URL+'/storage/v1/object/property-photos/'+path,{method:'POST',headers:{apikey:SERVICE_KEY,Authorization:'Bearer '+SERVICE_KEY,'Content-Type':'image/png','x-upsert':'true'},body:bytes});
  if(!upload.ok)throw new Error('Supabase finance image upload failed ('+upload.status+'): '+(await upload.text()).slice(0,250));
  return SUPABASE_URL+'/storage/v1/object/public/property-photos/'+path;
}

async function makeIllustrativePropertyImage(property){
  if(!OPENAI_API_KEY)throw new Error('OPENAI_API_KEY is missing in Netlify environment variables');
  if(!SUPABASE_URL||!SERVICE_KEY)throw new Error('Supabase Storage credentials are missing');
  const prompt=[
    'Create a photorealistic, tasteful real-estate marketing illustration for a property listing.',
    'This is an illustrative concept image, NOT a photograph of the actual listed property.',
    'Show a generic modern Indian apartment building/interior appropriate to the property category.',
    'Do not include people, readable text, logos, signage, exact addresses, flat numbers, owner names, phone numbers, or identifying details.',
    'Property type: '+clean(property.category||'residential apartment'),
    'Area: '+clean(property.carpet_area||property.builtup_area||'not specified')+' square feet',
    'Furnishing: '+clean(property.furnishing||'not specified'),
    'Location context: '+clean(property.location||'Mira Road, Mumbai')+' (use only as broad visual context; no signs or labels).',
    'Portrait 4:5 composition, premium but realistic Indian real-estate brochure photography, natural daylight.'
  ].join(' ');
  const response=await fetch('https://api.openai.com/v1/images/generations',{
    method:'POST',
    headers:{Authorization:'Bearer '+OPENAI_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({model:'gpt-image-1',prompt,size:'1024x1536',quality:'medium',n:1,output_format:'png'})
  });
  const payload=await response.json();
  if(!response.ok)throw new Error('OpenAI image generation failed ('+response.status+'): '+String(payload.error?.message||'Unknown API error').slice(0,400));
  const encoded=payload.data?.[0]?.b64_json;
  if(!encoded)throw new Error('OpenAI returned no generated image data');
  const bytes=Buffer.from(encoded,'base64');
  const filePath='ai-generated/'+String(property.id||'property')+'-'+Date.now()+'.png';
  const upload=await fetch(SUPABASE_URL+'/storage/v1/object/property-photos/'+filePath,{
    method:'POST',
    headers:{apikey:SERVICE_KEY,Authorization:'Bearer '+SERVICE_KEY,'Content-Type':'image/png','x-upsert':'true'},
    body:bytes
  });
  if(!upload.ok)throw new Error('Supabase image upload failed ('+upload.status+'): '+(await upload.text()).slice(0,300));
  return SUPABASE_URL+'/storage/v1/object/public/property-photos/'+filePath;
}

async function publishFacebook(conn,caption,photos){if(!conn?.page_id||!conn?.page_access_token)throw new Error('Facebook Page is not connected');if(photos.length>1){const attached=[];for(const url of photos){attached.push(await graphPost(encodeURIComponent(conn.page_id)+'/photos',{url,published:'false',access_token:conn.page_access_token}))}const params={access_token:conn.page_access_token,message:caption};attached.forEach((id,i)=>params['attached_media['+i+']']=JSON.stringify({media_fbid:id}));return graphPost(encodeURIComponent(conn.page_id)+'/feed',params)}return graphPost(encodeURIComponent(conn.page_id)+'/photos',{url:photos[0],caption,published:'true',access_token:conn.page_access_token})}
async function publishInstagram(conn,caption,photos){if(!conn?.page_id||!conn?.page_access_token)throw new Error('Facebook Page connection missing for Instagram');const pr=await fetch(graph+'/'+encodeURIComponent(conn.page_id)+'?fields=instagram_business_account{id,username}&access_token='+encodeURIComponent(conn.page_access_token));const pd=await pr.json(),ig=pd.instagram_business_account;if(!pr.ok||pd.error||!ig?.id)throw new Error('Instagram Professional account is not linked to the connected Page');let creation;if(photos.length>1){const children=[];for(const url of photos)children.push(await graphPost(encodeURIComponent(ig.id)+'/media',{image_url:url,is_carousel_item:'true',access_token:conn.page_access_token}));creation=await graphPost(encodeURIComponent(ig.id)+'/media',{media_type:'CAROUSEL',children:children.join(','),caption,access_token:conn.page_access_token})}else creation=await graphPost(encodeURIComponent(ig.id)+'/media',{image_url:photos[0],caption,access_token:conn.page_access_token});return graphPost(encodeURIComponent(ig.id)+'/media_publish',{creation_id:creation,access_token:conn.page_access_token})}
async function publishItem({owner,platform,item,slot,date,conn}){let run;const existing=await api('marketing_post_runs?owner_user_id=eq.'+owner+'&slot_date=eq.'+date+'&slot_time=eq.'+slot+'&platform=eq.'+platform+'&post_index=eq.'+item.index+'&select=id,status,external_post_id&limit=1');run=existing?.[0];if(run?.status==='published'||run?.status==='queued'||run?.status==='processing')return {skipped:true};if(run){await api('marketing_post_runs?id=eq.'+run.id,{method:'PATCH',body:JSON.stringify({status:'processing',property_id:item.propertyId||null,post_type:item.type,finance_service:item.service||null,caption:item.caption,error:null,updated_at:new Date().toISOString()})})}else{const inserted=await api('marketing_post_runs',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({owner_user_id:owner,property_id:item.propertyId||null,slot_date:date,slot_time:slot,platform,post_index:item.index,post_type:item.type,finance_service:item.service||null,caption:item.caption,status:'processing'})});run=inserted?.[0];if(!run?.id)return {skipped:true}}
try{const external=platform==='facebook'?await publishFacebook(conn,item.caption,item.photos):await publishInstagram(conn,item.caption,item.photos);await api('marketing_post_runs?id=eq.'+run.id,{method:'PATCH',body:JSON.stringify({status:'published',external_post_id:external,error:null,updated_at:new Date().toISOString()})});return {published:true}}catch(e){await api('marketing_post_runs?id=eq.'+run.id,{method:'PATCH',body:JSON.stringify({status:'failed',error:String(e.message||e).slice(0,1000),updated_at:new Date().toISOString()})});return {error:e.message}}}
exports.handler=async()=>{if(!SUPABASE_URL||!SERVICE_KEY)return json(500,{error:'Missing Supabase server environment variables'});const now=new Date(),local=new Date(now.getTime()+330*60000),date=local.toISOString().slice(0,10),time=local.toISOString().slice(11,13)+':00';try{const schedules=await api('marketing_schedules?enabled=eq.true&select=owner_user_id,timezone,posting_times,platforms');let processed=0,skipped=0,errors=[];for(const s of schedules||[]){if(s.timezone!=='Asia/Kolkata'||!(s.posting_times||[]).includes(time))continue;const platforms=(s.platforms||[]).filter(x=>['facebook','instagram'].includes(x));if(!platforms.length)continue;
const rows=await api('properties?listing_source=eq.owner&listing_status=eq.available&select=id,category,building,location,price,sale_price,deal_type,carpet_area,builtup_area,furnishing,photos&limit=500');const eligible=(rows||[]).map(p=>({...p,_photos:photoUrls(p)}));const history=await api('marketing_post_runs?owner_user_id=eq.'+s.owner_user_id+'&post_type=eq.property&status=eq.published&select=property_id,created_at&order=created_at.desc&limit=1000');const last=new Map();for(const h of history||[])if(h.property_id&&!last.has(h.property_id))last.set(h.property_id,new Date(h.created_at).getTime());eligible.sort((a,b)=>(last.get(a.id)||0)-(last.get(b.id)||0));const chosen=eligible.slice(0,3);
if(chosen.length<3)errors.push({owner:s.owner_user_id,error:'Only '+chosen.length+' eligible direct-owner properties are available; 3 property posts are required.'});
const items=[];for(let i=0;i<chosen.length;i++){const p=chosen[i];let media=p._photos,caption=captionFor(p);if(!media.length){try{media=[await makeIllustrativePropertyImage(p)];caption+='\nAI-generated illustrative image — not an actual property photo.'}catch(e){errors.push({owner:s.owner_user_id,property_id:p.id,error:e.message});continue}}items.push({index:i+1,type:'property',propertyId:p.id,photos:media,caption})}
const slotOrdinal=({ '10:00':0,'14:00':1,'18:00':2 })[time]??0;const dayOrdinal=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);const offset=(dayOrdinal+slotOrdinal*2)%financeServices.length;for(let i=0;i<2;i++){const service=financeServices[(offset+i)%financeServices.length];try{const financeImage=await makeFinanceCreativeImage(service,date);items.push({index:4+i,type:'finance',service,photos:[financeImage],caption:financeCaption(service)})}catch(e){errors.push({owner:s.owner_user_id,finance_service:service,error:e.message})}}
for(const platform of platforms){let conn;try{const c=await api('meta_connections?owner_user_id=eq.'+s.owner_user_id+'&provider=eq.facebook&select=page_id,page_name,page_access_token,granted_scopes&limit=1');conn=c?.[0];if(platform==='instagram'){const scopes=String(conn?.granted_scopes||'').split(',');if(!scopes.includes('instagram_basic')||!scopes.includes('instagram_content_publish'))throw new Error('Instagram permissions missing; reconnect Facebook with Instagram permissions')}if(!conn?.page_id||!conn?.page_access_token)throw new Error('Facebook Page is not connected');for(const item of items){const result=await publishItem({owner:s.owner_user_id,platform,item,slot:time,date,conn});if(result.published)processed++;else if(result.skipped)skipped++;else errors.push({platform,post_index:item.index,error:result.error})}}catch(e){errors.push({platform,error:e.message})}}
}return json(200,{success:errors.length===0,date,time,posts_per_slot:5,property_posts:3,finance_posts:2,processed,skipped,errors})}catch(e){console.error('[marketing-scheduler]',e);return json(500,{error:e.message})}};
exports.config={schedule:'30 4,8,12 * * *'};
