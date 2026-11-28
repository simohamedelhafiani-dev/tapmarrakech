import { useEffect, useState } from 'react';
import { MapPin, ShieldCheck } from 'lucide-react';
import { supabase } from '@/lib/supabase';

export default function SmartNearbyGPS({ accessToken }: { accessToken: string }) {
 const [enabled,setEnabled]=useState(false);
 const [status,setStatus]=useState('');
 const [consentBusy,setConsentBusy]=useState(true);

 useEffect(()=>{
  let active=true;
  setEnabled(false);
  setConsentBusy(true);
  if(!accessToken){setConsentBusy(false);return ()=>{active=false;};}
  void (async()=>{
   try{
    const {data,error}=await supabase.rpc('get_public_loyalty_gps_consent',{p_access_token:accessToken});
    if(!active)return;
    if(error){setStatus('Impossible de vérifier le consentement GPS enregistré. Smart Nearby reste désactivé.');return;}
    setEnabled(data===true);
   }catch{
    if(active)setStatus('Impossible de vérifier le consentement GPS enregistré. Smart Nearby reste désactivé.');
   }finally{
    if(active)setConsentBusy(false);
   }
  })();
  return ()=>{active=false;};
 },[accessToken]);

 useEffect(()=>{
  if(!enabled||!accessToken)return;
  if(!('geolocation' in navigator)){setStatus('La géolocalisation n’est pas prise en charge.');return;}
  // Throttle every attempt, not only successful calls: a network/429 failure must
  // not cause every GPS callback to hammer the Edge Function.
  let lastAttemptAt=0,active=true,inFlight=false;
  const watch=navigator.geolocation.watchPosition(async position=>{
   if(!active||inFlight||Date.now()-lastAttemptAt<60000)return;
   inFlight=true;
   lastAttemptAt=Date.now();
   try{
    const {data,error}=await supabase.functions.invoke('smart-nearby-event',{body:{access_token:accessToken,latitude:position.coords.latitude,longitude:position.coords.longitude}});
    if(!active)return;
    if(error||data?.success===false){setStatus('Smart Nearby temporairement indisponible. Une nouvelle tentative sera effectuée après le délai de sécurité.');return;}
    if(data?.eligible===true){
     setStatus('Vous êtes dans la zone ! Une notification a été envoyée.');
    }else if(data?.reason==='already_notified_today'){
     setStatus('Zone détectée : vous avez déjà reçu la notification aujourd’hui.');
    }else if(data?.reason==='disabled'){
     setStatus('Smart Nearby n’est pas activé pour cet établissement.');
    }else if(data?.reason==='gps_consent_missing'){
     setEnabled(false);
     setStatus('Le consentement GPS doit être activé pour utiliser Smart Nearby.');
    }else if(data?.reason==='consent_missing'||data?.reason==='consent_revoked_or_missing'){
     setEnabled(false);
     setStatus('Un consentement requis a été désactivé. Smart Nearby est arrêté. Vérifiez vos préférences avant de le réactiver.');
    }else if(typeof data?.distance_m==='number'){
     setStatus('Vous êtes hors de la zone de proximité. Aucun historique GPS n’est conservé.');
    }else{
     setStatus('Smart Nearby vérifie ponctuellement la proximité, sans historique GPS.');
    }
   }catch{
    if(active)setStatus('Connexion Smart Nearby indisponible. Une nouvelle tentative sera effectuée après le délai de sécurité.');
   }finally{inFlight=false;}
  },err=>{if(active)setStatus(err.code===1?'Autorisation GPS refusée.':'GPS indisponible.');},{enableHighAccuracy:false,maximumAge:60000,timeout:15000});
  return ()=>{active=false;navigator.geolocation.clearWatch(watch);};
 },[enabled,accessToken]);

 async function toggle(){
  if(consentBusy)return;
  const next=!enabled;
  setConsentBusy(true);
  if(!next){
   // Stop location collection immediately; server revocation follows.
   setEnabled(false);
   try{
    const {data,error}=await supabase.rpc('set_public_loyalty_gps_consent',{p_access_token:accessToken,p_enabled:false});
    if(error||data!==true)throw error??new Error('Révocation non confirmée');
    setStatus('Consentement GPS révoqué. Smart Nearby est désactivé.');
   }catch{
    setStatus('GPS arrêté sur cet appareil, mais la révocation serveur n’a pas été confirmée. Réessayez.');
   }finally{setConsentBusy(false);}
   return;
  }
  try{
   const {data,error}=await supabase.rpc('set_public_loyalty_gps_consent',{p_access_token:accessToken,p_enabled:true});
   if(error||data!==true)throw error??new Error('Activation non confirmée');
   setEnabled(true);
   setStatus('Consentement GPS enregistré. Autorisez la localisation de votre navigateur si demandé.');
  }catch{
   setEnabled(false);
   setStatus('Impossible d’enregistrer votre consentement GPS. Smart Nearby reste désactivé.');
  }finally{setConsentBusy(false);}
 }

 // While the consent is being checked, show nothing (no flash on the full-screen card).
 if(consentBusy&&!enabled)return null;
 // Once the customer has accepted, the card stays clean: location checks keep running in
 // the background and only a discreet link remains to withdraw consent at any time.
 if(enabled)return <p className="text-center text-[10px] text-[#2B1A12]/60"><button type="button" onClick={toggle} disabled={consentBusy} className="underline-offset-2 hover:underline disabled:opacity-50">Désactiver la localisation (Smart Nearby)</button></p>;
 return <section className="mt-3 rounded-2xl border border-[#2B1A12]/10 bg-[#FBF7F0] p-4" aria-label="Smart Nearby">
  <div className="flex items-start gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#E6D9C4]/10 text-[#8A5226]"><MapPin size={16}/></div><div className="min-w-0 flex-1"><p className="text-sm font-semibold text-[#2B1A12]">Smart Nearby</p><p className="mt-1 text-xs leading-5 text-[#2B1A12]/75">Recevez une notification quand vous vous trouvez à proximité d’un établissement participant. Le consentement GPS est distinct des consentements marketing et notifications.</p></div></div>
  <button type="button" onClick={toggle} disabled={consentBusy||!accessToken} className="mt-3 w-full rounded-xl border border-[#8A5226]/30 bg-[#E6D9C4]/20 px-3 py-2 text-xs font-semibold text-[#8A5226] disabled:opacity-50">{consentBusy?'Vérification du consentement…':enabled?'Désactiver Smart Nearby':'Activer Smart Nearby'}</button>
  <p className="mt-2 flex items-start gap-1.5 text-[10px] leading-4 text-[#2B1A12]/65"><ShieldCheck size={12} className="mt-0.5 shrink-0"/>{status||'Votre position précise est utilisée ponctuellement pour le calcul de proximité et n’est pas conservée comme historique GPS. Vous pouvez révoquer votre consentement à tout moment.'}</p>
 </section>;
}
