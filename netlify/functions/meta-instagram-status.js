const allowed=new Set(['siddhirealty834@gmail.com','siddhirealty8341@gmail.com','siddhirealty8342@gmail.com','siddhirealty8343@gmail.com']);
const json=(statusCode,body)=>({statusCode,headers:{'Content-Type':'application/json','Cache-Control':'no-store'},body:JSON.stringify(body)});
exports.handler=async(event)=>{
 const supabaseUrl=process.env.SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY,publicKey=process.env.SUPABASE_ANON_KEY||'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
 const token=(event.headers.authorization||event.headers.Authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];
 if(!supabaseUrl||!serviceKey||!publicKey)return json(500,{error:'Supabase server settings are incomplete.'});
 if(!token)return json(401,{error:'Please sign in to Siddhi Realty.'});
 try{
  const ur=await fetch(supabaseUrl+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:'Bearer '+token}}),user=await ur.json(),email=String(user?.email||'').toLowerCase();
  if(!ur.ok||!allowed.has(email))return json(403,{error:'This team account is not authorized.'});
  const cr=await fetch(supabaseUrl+'/rest/v1/meta_connections?provider=eq.facebook&owner_user_id=eq.'+encodeURIComponent(user.id)+'&select=page_id,page_name,page_access_token,granted_scopes&limit=1',{headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,Accept:'application/json'}});
  if(!cr.ok)return json(502,{error:'Could not read the saved Facebook Page connection.'});
  const c=(await cr.json())?.[0];if(!c?.page_id||!c?.page_access_token)return json(409,{connected:false,error:'Connect the Facebook Page first.'});
  const scopes=String(c.granted_scopes||'').split(',').filter(Boolean);
  const required=['instagram_basic','instagram_content_publish'];
  const missing=required.filter(x=>!scopes.includes(x));
  // Do not misreport an API permission problem as an Instagram-Page unlinking problem.
  // The connected Page may be correct while the Meta Login configuration has not granted Instagram scopes.
  if(missing.length)return json(200,{connected:false,page_name:c.page_name,page_id:c.page_id,missing_permissions:missing,needs_meta_setup:true,error:'Facebook Page is connected, but the Meta app has not granted the required Instagram permissions: '+missing.join(', ')+'. Update the Meta Login for Business configuration and reconnect Facebook to approve them.'});
  const url='https://graph.facebook.com/v27.0/'+encodeURIComponent(c.page_id)+'?fields=instagram_business_account{id,username}&access_token='+encodeURIComponent(c.page_access_token);
  const gr=await fetch(url),data=await gr.json();
  if(!gr.ok||data.error)return json(200,{connected:false,page_name:c.page_name,missing_permissions:missing,error:'Meta could not read a linked Instagram Professional account: '+(data.error?.message||'No linked Instagram account found.'),needs_meta_setup:true});
  const ig=data.instagram_business_account;
  if(!ig?.id)return json(200,{connected:false,page_name:c.page_name,missing_permissions:missing,error:'No Instagram Professional account is linked to this Facebook Page.',needs_page_link:true});
  return json(200,{connected:missing.length===0,instagram_id:String(ig.id),username:ig.username||null,page_name:c.page_name,missing_permissions:missing,needs_meta_setup:missing.length>0});
 }catch(e){console.error('[meta-instagram-status]',e?.message||'unknown error');return json(500,{error:'Could not check Instagram connection. See Netlify function logs.'})}
};