const graph='https://graph.facebook.com/v27.0';
const allowed=new Set(['siddhirealty834@gmail.com','siddhirealty8341@gmail.com','siddhirealty8342@gmail.com','siddhirealty8343@gmail.com']);
const json=(statusCode,body)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
exports.handler=async(event)=>{
 if(event.httpMethod!=='POST')return json(405,{error:'Use POST to publish.'});
 const supabaseUrl=process.env.SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY,publicKey=process.env.SUPABASE_ANON_KEY||'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
 const token=(event.headers.authorization||event.headers.Authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];
 if(!supabaseUrl||!serviceKey||!publicKey)return json(500,{error:'Supabase server settings are incomplete.'});
 if(!token)return json(401,{error:'Please sign in before publishing.'});
 try{
  const ur=await fetch(supabaseUrl+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:'Bearer '+token}}),user=await ur.json(),email=String(user?.email||'').toLowerCase();
  if(!ur.ok||!allowed.has(email))return json(403,{error:'This team account is not authorized.'});
  let body;try{body=JSON.parse(event.body||'{}')}catch(_){return json(400,{error:'Invalid request body.'})}
  const caption=String(body.caption||'').trim().slice(0,2200),imageUrl=String(body.image_url||'').trim();
  if(!caption)return json(400,{error:'Instagram caption is required.'});
  if(!/^https:\/\//i.test(imageUrl)||imageUrl.length>2000)return json(400,{error:'Instagram needs a public HTTPS image URL.'});
  const cr=await fetch(supabaseUrl+'/rest/v1/meta_connections?provider=eq.facebook&owner_user_id=eq.'+encodeURIComponent(user.id)+'&select=page_id,page_name,page_access_token,granted_scopes&limit=1',{headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,Accept:'application/json'}});
  if(!cr.ok)return json(502,{error:'Could not read the saved Facebook Page connection.'});
  const c=(await cr.json())?.[0];if(!c?.page_id||!c?.page_access_token)return json(409,{error:'Connect Facebook Page first.'});
  const scopes=String(c.granted_scopes||'').split(',').filter(Boolean),missing=['instagram_basic','instagram_content_publish'].filter(x=>!scopes.includes(x));
  if(missing.length)return json(409,{error:'Instagram permissions are not yet approved in Meta: '+missing.join(', ')+'. Configure these permissions in your Meta Login for Business setup, then reconnect Facebook.'});
  const pr=await fetch(graph+'/'+encodeURIComponent(c.page_id)+'?fields=instagram_business_account{id,username}&access_token='+encodeURIComponent(c.page_access_token)),pd=await pr.json();
  const ig=pd.instagram_business_account;if(!pr.ok||pd.error||!ig?.id)return json(409,{error:'No linked Instagram Professional account was found for this Facebook Page.'});
  const createParams=new URLSearchParams({image_url:imageUrl,caption,access_token:c.page_access_token});
  const createRes=await fetch(graph+'/'+encodeURIComponent(ig.id)+'/media',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:createParams.toString()}),created=await createRes.json();
  if(!createRes.ok||created.error||!created.id)return json(502,{error:'Instagram media container failed: '+(created.error?.message||'Unknown Meta error')});
  const publishParams=new URLSearchParams({creation_id:created.id,access_token:c.page_access_token});
  const publishRes=await fetch(graph+'/'+encodeURIComponent(ig.id)+'/media_publish',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:publishParams.toString()}),published=await publishRes.json();
  if(!publishRes.ok||published.error)return json(502,{error:'Instagram publish failed: '+(published.error?.message||'Unknown Meta error')});
  return json(200,{success:true,username:ig.username||null,media_id:published.id||null});
 }catch(e){console.error('[meta-instagram-post]',e?.message||'unknown error');return json(500,{error:'Instagram publishing failed. Check Netlify function logs.'})}
};