// Google Business Profile AI reply integration.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { generateReviewReply, loadReplyContext } from '../_shared/google-review-reply-runtime.ts';
const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(url,key,{auth:{autoRefreshToken:false,persistSession:false}});
const cid=Deno.env.get('GOOGLE_BUSINESS_CLIENT_ID')??'',secret=Deno.env.get('GOOGLE_BUSINESS_CLIENT_SECRET')??'';
const cors={'Content-Type':'application/json','Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type, x-supabase-api-version'};
const json=(d:unknown,s=200)=>new Response(JSON.stringify(d),{status:s,headers:cors});
async function refresh(r:string){const b=new URLSearchParams({refresh_token:r,client_id:cid,client_secret:secret,grant_type:'refresh_token'});const x=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:b});const d=await x.json();if(!x.ok)throw new Error(d?.error_description??'Token refresh failed');return d}
async function getReview(reviewId:string){
 const {data:review,error}=await db.from('google_business_reviews').select('*, google_business_locations!inner(connection_id,google_business_account_id,google_account_id,google_location_id,mapped_establishment_id)').eq('id',reviewId).maybeSingle();
 if(error)throw error;if(!review)throw new Error('Avis introuvable');
 const location=review.google_business_locations;
 if(!location?.mapped_establishment_id)throw new Error('Cette fiche Google n’est pas associée à un établissement KELYANI. Associez-la avant de générer ou publier une réponse.');
 let c:any=null;
 let connectionTable:'google_business_connections'|'google_business_accounts'='google_business_connections';
 if(location.connection_id){
  const {data,error:connectionError}=await db.from('google_business_connections').select('*').eq('id',location.connection_id).maybeSingle();
  if(connectionError)throw connectionError;
  c=data;
 }
 if(!c&&location.google_business_account_id){
  const {data,error:accountError}=await db.from('google_business_accounts').select('*').eq('id',location.google_business_account_id).eq('status','active').maybeSingle();
  if(accountError)throw accountError;
  c=data;
  if(c)connectionTable='google_business_accounts';
 }
 if(!c&&!location.connection_id&&location.google_account_id){
  const {data,error:accountError}=await db.from('google_business_accounts').select('*').eq('google_account_id',location.google_account_id).eq('status','active').maybeSingle();
  if(accountError)throw accountError;
  c=data;
  if(c)connectionTable='google_business_accounts';
 }
 if(!c)throw new Error('Connexion Google introuvable. Vérifiez que le compte Google est toujours actif.');
 const {data:s,error:settingError}=await db.from('google_business_settings').select('*').eq('establishment_id',location.mapped_establishment_id).maybeSingle();
 if(settingError)throw settingError;
 return {review,c,s,connectionTable};
}
async function getToken(c:any,connectionTable:'google_business_connections'|'google_business_accounts'='google_business_connections'){
 let token=c.access_token;
 if(!token||!c.token_expires_at||new Date(c.token_expires_at).getTime()<Date.now()+120000){
  const t=await refresh(c.refresh_token);token=t.access_token;
  const {error}=await db.from(connectionTable).update({access_token:token,token_expires_at:new Date(Date.now()+Number(t.expires_in??3600)*1000).toISOString(),updated_at:new Date().toISOString()}).eq('id',c.id);
  if(error)throw error;
 }
 return token;
}
async function generateDraft(reviewId:string){
 const {review,s}=await getReview(reviewId);
 if(!review.comment)return {success:false,error:'Cet avis ne contient pas de commentaire.'};
 const ctx=await loadReplyContext(db,review.google_business_locations?.mapped_establishment_id,review.reviewer_display_name,review.reviewer_is_anonymous);
 const reply=await generateReviewReply(db,{comment:review.comment,rating:review.star_rating,language:s?.auto_reply_language??'auto',tone:s?.auto_reply_tone??'professional_warm',context:ctx});
 const status=s?.require_approval===false ? 'ready_to_publish' : 'pending_approval';
 const {error}=await db.from('google_business_reviews').update({reply_draft:reply,reply_status:status,reply_error:null,reply_generated_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',reviewId);
 if(error)throw error;
 return {success:true,reply,status};
}
async function publishDraft(reviewId:string, replyOverride?:string){
 const {review,c,connectionTable}=await getReview(reviewId);
 const reply=String(replyOverride??review.reply_draft??'').trim();
 if(!reply)throw new Error('Aucun brouillon à publier. Générez une réponse ou enregistrez un brouillon.');
 if(replyOverride!==undefined){const {error:draftError}=await db.from('google_business_reviews').update({reply_draft:reply,reply_status:'ready_to_publish',reply_error:null,updated_at:new Date().toISOString()}).eq('id',reviewId);if(draftError)throw draftError;}
 const aid=String(review.google_business_locations.google_account_id||c.google_account_id||'');
 const gid=String(review.google_business_locations.google_location_id||'');
 const rid=String(review.google_review_name).split('/').pop()||'';
 if(!aid||!gid||!rid)throw new Error('Mapping Google incomplet');
 const markFailed=async(message:string)=>{
  const {error}=await db.from('google_business_reviews').update({reply_status:'failed',reply_error:message,updated_at:new Date().toISOString()}).eq('id',reviewId);
  if(error)console.error('Unable to persist Google reply failure status',error);
 };
 let token:string;
 try{token=await getToken(c,connectionTable)}catch(error){
  const message=error instanceof Error?error.message:'Impossible de renouveler le jeton Google.';
  await markFailed(message);
  throw error;
 }
 const endpoint=`https://mybusiness.googleapis.com/v4/accounts/${aid}/locations/${gid}/reviews/${encodeURIComponent(rid)}/reply`;
 let response:Response;
 try{
  response=await fetch(endpoint,{method:'PUT',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({comment:reply})});
 }catch(error){
  const message='Résultat de publication Google indéterminé après une erreur réseau. Vérifiez l’avis Google avant de réessayer.';
  await markFailed(message);
  throw new Error(message);
 }
 const raw=await response.text();let data:any={};try{data=JSON.parse(raw)}catch{/* Keep raw response text for Google error reporting. */}
 if(!response.ok){const message=String(data?.error?.message||raw.slice(0,300)||'Google reply failed');await markFailed(message);throw new Error(message)}
 const now=new Date().toISOString();
 const {error}=await db.from('google_business_reviews').update({owner_reply:reply,owner_reply_updated_at:now,reply_published_at:now,reply_status:'published',reply_auto_published:false,reply_error:null,last_synced_at:now,raw_payload:data,updated_at:now}).eq('id',reviewId);
 if(error)throw error;
 return {success:true,reply,status:'published'};
}
export async function publishReply(reviewId:string){return publishDraft(reviewId)}
async function reviewEstablishmentId(reviewId:string):Promise<string|null>{
 const {data,error}=await db.from('google_business_reviews').select('google_business_locations!inner(mapped_establishment_id,connection_id)').eq('id',reviewId).maybeSingle();
 if(error)throw error;
 const loc:any=(data as any)?.google_business_locations;
 if(!loc)return null;
 if(loc.mapped_establishment_id)return String(loc.mapped_establishment_id);
 if(loc.connection_id){const {data:c,error:ce}=await db.from('google_business_connections').select('establishment_id').eq('id',loc.connection_id).maybeSingle();if(ce)throw ce;return c?.establishment_id?String(c.establishment_id):null}
 return null;
}
Deno.serve(async req=>{
 try{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
  if(req.method!=='POST')return json({success:false,error:'Méthode non autorisée'},405);
  const auth=req.headers.get('Authorization');if(!auth)return json({success:false,error:'Session manquante'},401);
  const bearer=auth.replace(/^Bearer\s+/i,'');const {data:{user}}=await db.auth.getUser(bearer);if(!user)return json({success:false,error:'Session invalide'},401);
  const {data:profile,error:profileError}=await db.from('profiles').select('role').eq('id',user.id).maybeSingle();
  if(profileError)throw profileError;
  const body=await req.json();const id=String(body?.review_id??'');const action=String(body?.action??'generate');
  if(!id)return json({success:false,error:'review_id requis'},400);
  // Admins manage every review; a responsible may only manage reviews of an
  // establishment they can see under their own session (RLS on establishments).
  if(profile?.role!=='admin'){
   if(profile?.role!=='responsible')return json({success:false,error:'Accès non autorisé'},403);
   const establishmentId=await reviewEstablishmentId(id);
   if(!establishmentId)return json({success:false,error:'Avis introuvable ou fiche non associée à un établissement'},403);
   const anon=Deno.env.get('SUPABASE_ANON_KEY')??'';
   const userDb=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${bearer}`}},auth:{autoRefreshToken:false,persistSession:false}});
   const {data:allowed,error:allowedError}=await userDb.from('establishments').select('id').eq('id',establishmentId).maybeSingle();
   if(allowedError||!allowed)return json({success:false,error:'Vous ne gérez pas cet établissement'},403);
  }
  if(action==='generate')return json(await generateDraft(id));
  if(action==='publish')return json(await publishDraft(id,body?.reply===undefined?undefined:String(body.reply)));
  if(action==='save'){
   await getReview(id);
   const reply=String(body?.reply??'').trim();if(!reply)return json({success:false,error:'Le brouillon ne peut pas être vide.'},400);
   const {error}=await db.from('google_business_reviews').update({reply_draft:reply,reply_status:'ready_to_publish',reply_error:null,updated_at:new Date().toISOString()}).eq('id',id);
   if(error)throw error;return json({success:true,status:'ready_to_publish'});
  }
  return json({success:false,error:'Action inconnue'},400);
 }catch(e){console.error(e);return json({success:false,error:e instanceof Error?e.message:'Erreur serveur'},500)}
});
