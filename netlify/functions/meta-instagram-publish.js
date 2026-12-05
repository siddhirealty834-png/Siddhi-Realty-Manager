const graph='https://graph.facebook.com/v27.0';
const allowed=new Set(['siddhirealty834@gmail.com','siddhirealty8341@gmail.com','siddhirealty8342@gmail.com','siddhirealty8343@gmail.com']);
const json=(statusCode,body)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
exports.handler=async(event)=>{
 if(event.httpMethod!=='POST')return json(405,{error:'Use POST to publish to Instagram.'});
 const supabaseUrl=process.env.SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY,publicKey=process.env.SUPABASE_ANON_KEY||'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
 if(!supabaseUrl||!serviceKey||!publicKey)return json(500,{error:'Supabase server settings are incomplete.'});
 const token=(event.headers.authorization||event.headers.Authorization||'').match(/^Bearer\\s+(.+)$/i)?.[1];
 if(!token)return json(401,{error:'Please sign in before publishing.'});
 try{
  const ur=await fetch(supabaseUrl+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:'Bearer '+token}}),user=await ur.json(),email=String(user?.email||'').toLowerCase();
  if(!ur.ok||!allowed.has(email))return json(403,{error:'This team account is not authorized to publish.'});
  let body;try{body=JSON.parse(event.body||'{}')}catch(_){return json(400,{error:'Invalid request body.'})}
  const caption=String(body.caption||'').trim().slice(0,2100),imageUrl=String(body.media||'').trim();
  if(!caption)return json(400,{error:'Please enter an Instagram caption.'});
  if(!/^https:\\/\\//i.test(imageUrl)||imageUrl.length>2000)return json(400,{error:'Instagram requires a publicly accessible HTTPS image URL.'});
  const cr=await fetch(supabaseUrl+'/rest/v1/meta_connections?provider=eq.facebook&owner_user_id=eq.'+encodeURIComponent(user.id)+'&select=page_id,page_name,page_access_token,granted_scopes&limit=1',{headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,Accept:'application/json'}});
  if(!cr.ok)return json(502,{error:'Could not read the connected Facebook Page.'});
  const c=(await cr.json())?.[0];if(!c?.page_id||!c?.page_access_token)return json(409,{error:'Connect your Facebook Page first.'});
  const scopes=String(c.granted_scopes||'').split(',').filter(Boolean),missing=['instagram_basic','instagram_content_publish'].filter(x=>!scopes.includes(x));
  if(missing.length)return json(403,{error:'Reconnect Facebook and grant Instagram permissions: '+missing.join(', ')});
  const pr=await fetch(graph+'/'+encodeURIComponent(c.page_id)+'?fields=instagram_business_account{id,username}&access_token='+encodeURIComponent(c.page_access_token)),pd=await pr.json();
  const ig=pd.instagram_business_account;if(!pr.ok||pd.error||!ig?.id)return json(409,{error:'Link an Instagram Professional account to this Facebook Page first.'});
  const fullCaption=caption+'\\n\\nContact Siddhi Realty: +91 90049 20803';
  const create=await fetch(graph+'/'+encodeURIComponent(ig.id)+'/media',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({image_url:imageUrl,caption:fullCaption,access_token:c.page_access_token}).toString()});
  const container=await create.json();if(!create.ok||container.error||!container.id)return json(502,{error:'Instagram media creation failed: '+(container.error?.message||'Unknown Graph API error')});
  const publish=await fetch(graph+'/'+encodeURIComponent(ig.id)+'/media_publish',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({creation_id:container.id,access_token:c.page_access_token}).toString()});
  const result=await publish.json();if(!publish.ok||result.error||!result.id)return json(502,{error:'Instagram publish failed: '+(result.error?.message||'Unknown Graph API error')});
  return json(200,{success:true,username:ig.username||null,media_id:result.id});
 }catch(e){console.error('[meta-instagram-publish]',e?.message||'unknown error');return json(500,{error:'Instagram publishing failed unexpectedly. Check Netlify function logs.'})}
};
