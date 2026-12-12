const graph = 'https://graph.facebook.com/v27.0';
const allowed = new Set(['siddhirealty834@gmail.com','siddhirealty8341@gmail.com','siddhirealty8342@gmail.com','siddhirealty8343@gmail.com']);
const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type':'application/json', 'Cache-Control':'no-store' }, body: JSON.stringify(body) });
exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405,{error:'Use POST to publish.'});
  const supabaseUrl=process.env.SUPABASE_URL, serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  const publicKey=process.env.SUPABASE_ANON_KEY||'sb_publishable_1oG5cJuXwGMipPLIyEDBEQ_FjaqfaCs';
  if(!supabaseUrl||!serviceKey||!publicKey)return json(500,{error:'Supabase server settings are incomplete.'});
  const token=(event.headers.authorization||event.headers.Authorization||'').match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return json(401,{error:'Please sign in before publishing.'});
  try{
    const userRes=await fetch(supabaseUrl+'/auth/v1/user',{headers:{apikey:publicKey,Authorization:'Bearer '+token}});
    const user=await userRes.json(),email=String(user?.email||'').toLowerCase();
    if(!userRes.ok||!allowed.has(email))return json(403,{error:'This team account is not authorized to publish.'});
    let body;try{body=JSON.parse(event.body||'{}')}catch(_){return json(400,{error:'Invalid request body.'})}
    const title=String(body.title||'').trim().slice(0,180),caption=String(body.caption||'').trim().slice(0,5000),media=String(body.media||'').trim();
    if(!caption)return json(400,{error:'Please enter a caption.'});
    if(media&&(!/^https:\/\//i.test(media)||media.length>2000))return json(400,{error:'Photo URL must be a valid HTTPS URL.'});
    const connUrl=supabaseUrl+'/rest/v1/meta_connections?provider=eq.facebook&owner_user_id=eq.'+encodeURIComponent(user.id)+'&select=page_id,page_name,page_access_token&limit=1';
    const cr=await fetch(connUrl,{headers:{apikey:serviceKey,Authorization:'Bearer '+serviceKey,Accept:'application/json'}});
    if(!cr.ok)return json(502,{error:'Could not read your saved Facebook Page connection.'});
    const conn=(await cr.json())?.[0];
    if(!conn?.page_id||!conn?.page_access_token)return json(409,{error:'Connect your Facebook Page first.'});
    const message=(title?title+'\n\n':'')+caption+'\n\nContact Siddhi Realty: +91 90049 20803';
    const mediaType=String(body.mediaType||'image');
    let mediaItems=[];
    if(media){try{mediaItems=media.trim().startsWith('[')?JSON.parse(media):[media]}catch{return json(400,{error:'Invalid media selection.'})}}
    let result;
    if(mediaType==='carousel'&&mediaItems.length>1){
      const attached=[];
      for(const url of mediaItems){const photo=await fetch(graph+'/'+encodeURIComponent(conn.page_id)+'/photos',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({url,published:'false',access_token:conn.page_access_token}).toString()});const pd=await photo.json();if(!photo.ok||pd.error||!pd.id)return json(502,{error:'Facebook photo upload failed: '+(pd.error?.message||'Unknown error')});attached.push({media_fbid:pd.id})}
      const params=new URLSearchParams({access_token:conn.page_access_token,message});attached.forEach((item,index)=>params.set('attached_media['+index+']',JSON.stringify(item)));
      const post=await fetch(graph+'/'+encodeURIComponent(conn.page_id)+'/feed',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params.toString()});result=await post.json();if(!post.ok||result.error)return json(502,{error:'Facebook album publish failed: '+(result.error?.message||'Unknown error')});
    }else{
      const mediaUrl=mediaItems[0]||'',endpoint=mediaUrl&&mediaType==='video'?graph+'/'+encodeURIComponent(conn.page_id)+'/videos':mediaUrl?graph+'/'+encodeURIComponent(conn.page_id)+'/photos':graph+'/'+encodeURIComponent(conn.page_id)+'/feed';
      const params=new URLSearchParams({access_token:conn.page_access_token});
      if(mediaUrl&&mediaType==='video'){params.set('file_url',mediaUrl);params.set('description',message)}else if(mediaUrl){params.set('url',mediaUrl);params.set('caption',message);params.set('published','true')}else params.set('message',message);
      const post=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params.toString()});result=await post.json();if(!post.ok||result.error)return json(502,{error:'Facebook rejected the post: '+(result.error?.message||'Unknown error')});
    }

    const pr=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:params.toString()});
    const result=await pr.json();
    if(!pr.ok||result.error)return json(502,{error:'Facebook rejected the post: '+(result.error?.message||'Unknown Graph API error')});
    return json(200,{success:true,page_name:conn.page_name,post_id:result.post_id||result.id||null});
  }catch(e){console.error('[meta-post-marketing]',e?.message||'unknown error');return json(500,{error:'Publishing failed unexpectedly. Check Netlify function logs.'})}
};