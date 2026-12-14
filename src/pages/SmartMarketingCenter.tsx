import { useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { coordinatesFromMapsUrl } from '@/lib/mapsLink';
import { Bell, Gift, Heart, MapPin, Cake, Crown, Flame, Zap, Trophy, Users, Megaphone, Settings2, Sparkles, ArrowUpRight, X, Save } from 'lucide-react';
import { friendlyError } from '@/lib/userError';

type Smart = { id: string; name: string; tagline: string; description: string; trigger: string; icon: typeof Heart; color: string; defaults: Record<string,string>; };
const SMARTS: Smart[] = [
 {id:'winback',name:'Smart Winback',tagline:'Réactivez les clients qui s’éloignent',description:'Repère les clients inactifs et déclenche une relance adaptée.',trigger:'Après une période sans visite',icon:Heart,color:'#7A6556',defaults:{delay:'30 jours',offer:'Aucune offre',channel:'Notification in-app KELYANI',message:'Tu nous manques ! Reviens nous voir, une petite surprise t’attend.'}},
 {id:'nearby',name:'Smart Nearby',tagline:'Invitez les clients à proximité',description:'Propose une visite quand un client se trouve près de votre établissement.',trigger:'Entrée dans une zone de proximité',icon:MapPin,color:'#7A6556',defaults:{latitude:'',longitude:'',radius_m:'250',zone_key:'main',target:'Tous les clients éligibles',channel:'Notification in-app',message:'Tu es tout près de nous ! Passe nous voir aujourd’hui.'}},
 {id:'birthday',name:'Smart Birthday',tagline:'Célébrez automatiquement chaque anniversaire',description:'Envoie un message et un avantage facultatif le jour spécial du client.',trigger:'Date d’anniversaire',icon:Cake,color:'#7A6556',defaults:{offer:'Cadeau à définir',expiry:'7 jours',channel:'Notification in-app KELYANI',message:'Joyeux anniversaire 🎂 Un cadeau t’attend chez nous !'}},
 {id:'reward',name:'Smart Reward',tagline:'Annoncez les récompenses débloquées',description:'Annonce une récompense dès que le seuil de tampons est atteint.',trigger:'Seuil de tampons atteint',icon:Gift,color:'#7A6556',defaults:{reminder:'Dès que la récompense est débloquée',channel:'Notification in-app KELYANI',message:'Bravo ! Ta récompense est disponible. Passe la récupérer lors de ta prochaine visite.'}},
 {id:'vip',name:'Smart VIP',tagline:'Reconnaissez vos meilleurs clients',description:'Détecte les clients fidèles, leur attribue un segment VIP et propose des avantages.',trigger:'Seuil de visites ou dépenses atteint',icon:Crown,color:'#7A6556',defaults:{threshold:'10 visites',benefit:'Avantage VIP',channel:'Notification in-app KELYANI',message:'Bienvenue dans notre cercle VIP 👑 Profite de tes avantages exclusifs.'}},
 {id:'progress',name:'Smart Progress',tagline:'Encouragez les clients proches du cadeau',description:'Envoie un encouragement lorsque le client approche de sa récompense.',trigger:'80 % du parcours fidélité complété',icon:Flame,color:'#7A6556',defaults:{threshold:'80 %',channel:'Notification in-app KELYANI',message:'Tu es tout proche de ton cadeau 🔥 Encore un petit effort !'}},
 {id:'happyhour',name:'Smart Happy Hour',tagline:'Remplissez vos heures creuses',description:'Programmez une offre sur des créneaux précis et ciblez vos clients.',trigger:'Horaire défini par le commerçant',icon:Zap,color:'#7A6556',defaults:{schedule:'À définir',offer:'Offre à définir',channel:'Notification in-app KELYANI',message:'Happy Hour ! Profite de ton avantage pendant ce créneau.'}},
 {id:'challenge',name:'Smart Challenge',tagline:'Transformez les visites en jeu',description:'Annonce un palier lorsque le nombre total de visites configuré est atteint.',trigger:'Seuil total de visites atteint',icon:Trophy,color:'#7A6556',defaults:{goal:'3 visites cumulées',reward:'Récompense à définir',channel:'Notification in-app KELYANI',message:'Défi fidélité 🏆 Tu as atteint ton objectif de visites. Profite de ta récompense !'}},
 {id:'referral',name:'Smart Referral',tagline:'Développez votre clientèle par recommandation',description:'Informe le parrain lorsqu’un filleul a rejoint le programme et que le parrainage est en attente.',trigger:'Création d’un parrainage en attente',icon:Users,color:'#7A6556',defaults:{reward:'Récompense parrain + filleul',channel:'Lien de parrainage partageable',message:'Merci pour ton invitation ! Ton filleul vient de rejoindre le programme. Son parrainage est en attente.'}},
 {id:'comeback',name:'Smart Comeback',tagline:'Reconquête progressive des clients perdus',description:'Lance une séquence de relance et l’arrête dès que le client revient.',trigger:'Inactivité prolongée détectée',icon:Megaphone,color:'#7A6556',defaults:{steps:'J+30, J+37, J+45',channel:'Notification in-app KELYANI',message:'Cela fait longtemps ! Nous aimerions te revoir. Profite de ton avantage de retour.'}},
];
const SMART_IDS = SMARTS.map((smart) => smart.id);
const OPERATIONAL_SMART_IDS = new Set(['winback','nearby','birthday','vip','progress','reward','happyhour','challenge','referral','comeback']);
type SmartConfigRow = { establishment_id: string; smart_id: string; enabled: boolean; config: Record<string, unknown> };
export default function SmartMarketingCenter({ establishmentId }: { establishmentId: string }) {
 const [reloadKey,setReloadKey]=useState(0);
  const [enabled,setEnabled]=useState<Record<string,boolean>>({});
 const [configs,setConfigs]=useState<Record<string,Record<string,string>>>({});
 const [selected,setSelected]=useState<Smart|null>(null);
 const [draft,setDraft]=useState<Record<string,string>>({});
 const [saved,setSaved]=useState(false);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [geoBusy,setGeoBusy]=useState(false);
 const [geoError,setGeoError]=useState('');
 const [mapsLink,setMapsLink]=useState('');
 const [mapsBusy,setMapsBusy]=useState(false);
 const [mapsResult,setMapsResult]=useState<{ok:boolean;text:string}|null>(null);
 const [error,setError]=useState<string|null>(null);
 const [writeError,setWriteError]=useState<string|null>(null);
 const establishmentRef=useRef<string|null>(null);
 useEffect(()=>{
   let active=true;
   const load=async(id:string|null)=>{
     if(!active)return;
     establishmentRef.current=id;
     setLoading(true);setError(null);setWriteError(null);setSaved(false);setSelected(null);setEnabled({});setConfigs({});
     if(!id){setLoading(false);setError('Aucun établissement sélectionné. Sélectionnez un établissement puis réessayez.');return;}
     try{
       const {data,error:queryError}=await supabase.from('smart_marketing_configs').select('establishment_id,smart_id,enabled,config').eq('establishment_id',id);
       if(queryError)throw queryError;
       const nextEnabled:Record<string,boolean>={};const nextConfigs:Record<string,Record<string,string>>={};
       for(const smart of SMARTS){nextEnabled[smart.id]=false;nextConfigs[smart.id]={...smart.defaults};}
       for(const row of (data??[]) as SmartConfigRow[]){
         if(row.establishment_id!==id||!SMART_IDS.includes(row.smart_id))continue;
         nextEnabled[row.smart_id]=Boolean(row.enabled);
         const defaults=SMARTS.find(s=>s.id===row.smart_id)?.defaults??{};
         const safeConfig=row.config&&typeof row.config==='object'&&!Array.isArray(row.config)?row.config:{};
         nextConfigs[row.smart_id]={...defaults,...Object.fromEntries(Object.entries(safeConfig).filter((entry):entry is [string,string]=>typeof entry[1]==='string'))};
       }
       if(active){setEnabled(nextEnabled);setConfigs(nextConfigs);}
     }catch(err){if(active)setError(friendlyError(err, 'Erreur lors du chargement des Smart.'));}
     finally{if(active)setLoading(false);}
   };
   void load(establishmentId);
   return()=>{active=false;};
 },[establishmentId,reloadKey]);
 const activeCount=SMARTS.filter(s=>OPERATIONAL_SMART_IDS.has(s.id)&&enabled[s.id]).length;
 const openSettings=(smart:Smart)=>{setSelected(smart);setDraft(configs[smart.id]??smart.defaults);setSaved(false);setWriteError(null);setGeoError('');};
 const applyMapsPoint=(latitude:number,longitude:number,precision:string)=>{setDraft(previous=>({...previous,latitude:String(latitude),longitude:String(longitude),location_source:'manual'}));setGeoError('');setMapsResult({ok:true,text:`Point trouvé : ${latitude.toFixed(6)}, ${longitude.toFixed(6)}${precision==='view'?' (centre de la carte : vérifiez qu’il tombe bien sur l’établissement)':''}`});};
 const resolveMapsLink=async()=>{const link=mapsLink.trim();setMapsResult(null);if(!link){setMapsResult({ok:false,text:'Collez d’abord le lien Google Maps de l’établissement.'});return;}const local=coordinatesFromMapsUrl(link);if(local){applyMapsPoint(local.latitude,local.longitude,local.precision);return;}setMapsBusy(true);try{const {data,error}=await supabase.functions.invoke('resolve-maps-link',{body:{url:link}});if(!error&&data?.success&&Number.isFinite(data.latitude)&&Number.isFinite(data.longitude)){applyMapsPoint(Number(data.latitude),Number(data.longitude),String(data.precision??''));}else{setMapsResult({ok:false,text:String(data?.error??'Impossible de trouver le point. Collez le lien de la fiche Google Maps de l’établissement (bouton « Partager »).')});}}catch{setMapsResult({ok:false,text:'Lien momentanément illisible. Réessayez ou utilisez votre position actuelle.'});}finally{setMapsBusy(false);}};
 const captureEstablishmentGPS=()=>{
  if(!navigator.geolocation){setGeoError('La géolocalisation n’est pas disponible sur cet appareil.');return;}
  setGeoBusy(true);setGeoError('');
  navigator.geolocation.getCurrentPosition(position=>{setDraft(previous=>({...previous,latitude:String(position.coords.latitude),longitude:String(position.coords.longitude),location_source:'manual'}));setGeoBusy(false);},error=>{setGeoBusy(false);setGeoError(error.code===1?'Autorisation GPS refusée. Autorisez la localisation dans votre navigateur.':'Impossible de récupérer la position. Réessayez sur place.');},{enableHighAccuracy:true,timeout:15000,maximumAge:0});
 };
 const saveRow=async(id:string,enabledValue:boolean,configValue:Record<string,string>)=>{
   if(!establishmentId){setWriteError('Établissement manquant : impossible de sauvegarder.');return false;}
   const targetEstablishmentId=establishmentId;
   setSaving(true);setWriteError(null);setSaved(false);
   try{
     const {error:saveError}=await supabase.from('smart_marketing_configs').upsert({establishment_id:targetEstablishmentId,smart_id:id,enabled:enabledValue,config:configValue},{onConflict:'establishment_id,smart_id'});
     if(saveError)throw saveError;
     if(establishmentRef.current!==targetEstablishmentId)return false;
     setSaved(true);return true;
   }catch(err){if(establishmentRef.current===targetEstablishmentId)setWriteError(friendlyError(err, 'Impossible d’enregistrer. Réessayez.'));return false;}
   finally{setSaving(false);}
 };
 const toggle=async(id:string)=>{const nextValue=!enabled[id];const currentConfig=configs[id]??SMARTS.find(s=>s.id===id)?.defaults??{};if(id==='nearby'&&nextValue){const lat=Number(currentConfig.latitude),lng=Number(currentConfig.longitude),radius=Number(currentConfig.radius_m);if(currentConfig.latitude?.trim()===''||currentConfig.longitude?.trim()===''||!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180||!Number.isFinite(radius)||radius<50||radius>2000){{const nearbySmart=SMARTS.find(s=>s.id==='nearby');if(nearbySmart)openSettings(nearbySmart);setMapsResult({ok:false,text:'Pour activer Smart Nearby, collez d’abord le lien Google Maps de l’établissement puis cliquez sur « Trouver le point ».'});return;}}}const ok=await saveRow(id,nextValue,currentConfig);if(ok)setEnabled(previous=>({...previous,[id]:nextValue}));};
 const saveConfig=async()=>{if(!selected)return;if(selected.id==='nearby'){const lat=Number(draft.latitude),lng=Number(draft.longitude),radius=Number(draft.radius_m);if(draft.latitude.trim()===''||draft.longitude.trim()===''||!Number.isFinite(lat)||!Number.isFinite(lng)||lat < -90||lat>90||lng < -180||lng>180||!Number.isFinite(radius)||radius<50||radius>2000){setWriteError('Smart Nearby : emplacement requis (lien Google Maps ou position GPS) et rayon entre 50 et 2 000 mètres.');return;}}const ok=await saveRow(selected.id,enabled[selected.id]??false,draft);if(ok)setConfigs(previous=>({...previous,[selected.id]:draft}));};
 return <div className="space-y-6">
  {error&&<div role="alert" className="rounded-xl border border-red-500/30 bg-red-50/30 px-4 py-3 text-xs text-red-700">Chargement impossible : {error}<button type="button" className="ml-3 underline" onClick={()=>setReloadKey(value=>value+1)}>Réessayer</button></div>}
  {writeError&&<div role="alert" className="rounded-xl border border-red-500/30 bg-red-50/30 px-4 py-3 text-xs text-red-700">Sauvegarde impossible : {writeError}</div>}
  {loading&&<div className="rounded-xl border border-[#2B1A12]/10 bg-[#FBF7F0] px-4 py-3 text-xs text-[#2B1A12]/70">Chargement des automatisations…</div>}
  <section className="ky-fluid-hero ky-fluid-page-hero rounded-[28px] border border-[#2B1A12]/[.08] bg-[radial-gradient(ellipse_at_top_right,rgba(138,82,38,0.15),transparent_55%),linear-gradient(145deg,#FBF7F0,#F4EBDD)] p-5 sm:p-7">
   <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-[10px] font-bold uppercase tracking-[.2em] text-[#2B1A12]">KELYANI AUTOMATIONS</p><h1 className="mt-2 text-2xl font-semibold tracking-tight text-[#2B1A12] sm:text-3xl">Smart Marketing Center</h1><p className="mt-2 max-w-xl text-sm leading-6 text-[#2B1A12]/70">Vos automatisations fidélité. Activez les Smart dont vous avez besoin et KELYANI s’occupe des déclencheurs.</p></div><div className="rounded-2xl border border-[#8A5226]/20 bg-[#E6D9C4]/10 px-4 py-3"><p className="text-[10px] uppercase tracking-wider text-[#2B1A12]/65">Smart actives</p><p className="mt-1 text-2xl font-semibold text-[#8A5226]">{activeCount}<span className="text-sm text-[#2B1A12]/60"> / 10</span></p></div></div>
   <div className="mt-5 flex items-center gap-2 rounded-xl border border-[#2B1A12]/[.06] bg-white/70 px-3 py-2 text-[11px] text-[#2B1A12]/45"><Sparkles size={14} className="text-[#2B1A12]"/> Automatisez vos campagnes sans avoir à les gérer chaque jour.</div>
  </section>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
   {SMARTS.map(s=>{const Icon=s.icon;const isOn=!!enabled[s.id];const operational=OPERATIONAL_SMART_IDS.has(s.id);const displayOn=operational&&isOn;return <article key={s.id} className={`rounded-2xl border p-4 transition ${displayOn?'border-[#8A5226]/35 bg-[#FBF7F0]':'border-[#2B1A12]/[.07] bg-[#F4EBDD]'}`}>
    <div className="flex items-start justify-between gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-[#2B1A12]/[.04]" style={{color:s.color}}><Icon size={20}/></div><button type="button" role="switch" aria-checked={displayOn} aria-label={`Activer ${s.name}`} onClick={()=>void toggle(s.id)} disabled={!operational||loading||saving||!!error} className={`relative h-6 w-11 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 ${displayOn?'bg-[#E6D9C4]':'bg-[#EFE4D2]'}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white transition ${displayOn?'left-6':'left-1'}`}/></button></div>
    <h2 className="mt-4 text-sm font-semibold text-[#2B1A12]">{s.name}</h2><p className="mt-1 text-xs text-[#2B1A12]/70">{s.tagline}</p><p className="mt-3 min-h-10 text-[11px] leading-5 text-[#2B1A12]/60">{s.description}</p>
    <div className="mt-4 flex items-center gap-1.5 text-[10px] text-[#2B1A12]/60"><Bell size={12}/>{s.trigger}</div>
    <div className="mt-4 flex items-center justify-between border-t border-[#2B1A12]/[.06] pt-3"><span className={`text-[10px] font-medium ${displayOn?'text-[#2B1A12]':'text-[#2B1A12]/55'}`}>{operational?(isOn?'Active':'Inactive'):'Disponible prochainement'}</span><button type="button" onClick={()=>openSettings(s)} disabled={!operational||loading||saving||!!error} className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[#2B1A12] hover:text-[#2B1A12] disabled:cursor-not-allowed disabled:opacity-40"><Settings2 size={13}/> Configurer <ArrowUpRight size={12}/></button></div>
   </article>})}
  </div>
  <p className="text-[10px] leading-5 text-[#2B1A12]/55">Les paramètres sont enregistrés pour cet établissement. Les messages Smart s’affichent dans l’application KELYANI et, si le canal est activé (pack Enterprise), sur Google Wallet et Apple Wallet. Smart Nearby nécessite l’emplacement de l’établissement (lien Google Maps ou position GPS) : sur les cartes Wallet, c’est le téléphone qui détecte la proximité, vers 100 à 150 mètres. Les messages demandent l’accord notifications et marketing du client.</p>
  {selected&&<div className="fixed inset-0 z-[100] grid place-items-center bg-black/75 p-3 backdrop-blur-sm" onClick={()=>setSelected(null)}><div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-[#2B1A12]/[.1] bg-[#FBF7F0] p-5 shadow-2xl" onClick={e=>e.stopPropagation()}>
   <div className="flex items-start justify-between gap-3"><div><p className="text-[9px] font-bold uppercase tracking-[.18em] text-[#2B1A12]">Paramètres automation</p><h2 className="mt-1 text-lg font-semibold text-[#2B1A12]">{selected.name}</h2></div><button onClick={()=>setSelected(null)} className="grid h-9 w-9 place-items-center rounded-full border border-[#2B1A12]/10 text-[#2B1A12]/80"><X size={16}/></button></div>
   <p className="mt-2 text-xs leading-5 text-[#2B1A12]/70">{selected.description}</p>
   <div className="mt-5 space-y-4">{selected.id==='nearby'&&<section className="rounded-2xl border border-[#8A5226]/20 bg-[#E6D9C4]/10 p-4"><h3 className="text-sm font-semibold text-[#2B1A12]">📍 Point GPS de l’établissement</h3><p className="mt-1 text-xs leading-5 text-[#2B1A12]/70">Ce point sert à calculer la proximité des clients. Le plus simple : collez le lien Google Maps de l’établissement (Google Maps › fiche de l’établissement › Partager › Copier le lien).</p>{draft.location_source==='google_business'&&<p className="mt-2 text-xs font-semibold text-[#2B1A12]">✓ Point récupéré automatiquement depuis votre fiche Google Business. Vous pouvez le modifier ci-dessous.</p>}<label className="mt-3 block"><span className="mb-1 block text-[10px] font-semibold text-[#2B1A12]/70">Lien Google Maps de l’établissement</span><div className="flex gap-2"><input type="url" inputMode="url" value={mapsLink} onChange={e=>{setMapsLink(e.target.value);setMapsResult(null);}} placeholder="https://maps.app.goo.gl/…" className="min-w-0 flex-1 rounded-xl border border-[#2B1A12]/10 bg-white/70 px-3 py-2.5 text-sm text-[#2B1A12] outline-none focus:border-[#8A5226]/60"/><button type="button" onClick={()=>void resolveMapsLink()} disabled={mapsBusy} className="shrink-0 rounded-xl bg-[#4A2C1D] px-3 py-2.5 text-xs font-semibold text-[#FBF7F0] disabled:opacity-50">{mapsBusy?'Recherche…':'Trouver le point'}</button></div></label>{mapsResult&&<p className={`mt-2 text-xs ${mapsResult.ok?'text-[#1F6B4A]':'text-red-700'}`} role={mapsResult.ok?'status':'alert'}>{mapsResult.text}{mapsResult.ok&&draft.latitude&&draft.longitude&&<> · <a href={`https://www.google.com/maps?q=${encodeURIComponent(draft.latitude)},${encodeURIComponent(draft.longitude)}`} target="_blank" rel="noreferrer" className="font-semibold underline">Vérifier sur la carte</a></>}</p>}<p className="mt-3 text-[10px] text-[#2B1A12]/55">Vous êtes sur place ? Utilisez plutôt votre position :</p><button type="button" onClick={captureEstablishmentGPS} disabled={geoBusy} className="mt-3 w-full rounded-xl border border-[#8A5226]/30 bg-[#E6D9C4]/20 px-3 py-2.5 text-xs font-semibold text-[#8A5226] disabled:opacity-50">{geoBusy?'Localisation en cours…':'Utiliser ma position actuelle pour définir le point GPS'}</button>{geoError&&<p className="mt-2 text-xs text-red-700" role="alert">{geoError}</p>}<div className="mt-3 grid grid-cols-2 gap-2"><label className="block"><span className="mb-1 block text-[10px] text-[#2B1A12]/70">Latitude</span><input inputMode="decimal" value={draft.latitude??''} onChange={e=>setDraft({...draft,latitude:e.target.value})} className="w-full rounded-xl border border-[#2B1A12]/10 bg-white/70 px-3 py-2.5 text-sm text-[#2B1A12]"/></label><label className="block"><span className="mb-1 block text-[10px] text-[#2B1A12]/70">Longitude</span><input inputMode="decimal" value={draft.longitude??''} onChange={e=>setDraft({...draft,longitude:e.target.value})} className="w-full rounded-xl border border-[#2B1A12]/10 bg-white/70 px-3 py-2.5 text-sm text-[#2B1A12]"/></label></div></section>}{Object.entries(draft).filter(([key])=>selected.id!=='nearby'||!['latitude','longitude'].includes(key)).map(([key,value])=><label key={key} className="block"><span className="mb-1.5 block text-[10px] font-semibold capitalize text-[#2B1A12]/70">{key.replace(/([A-Z])/g,' $1')}</span>{key==='message'?<textarea rows={3} value={value} onChange={e=>setDraft({...draft,[key]:e.target.value})} className="w-full rounded-xl border border-[#2B1A12]/10 bg-white/70 p-3 text-sm text-[#2B1A12] outline-none focus:border-[#8A5226]/60"/>:<input value={value} onChange={e=>setDraft({...draft,[key]:e.target.value})} className="w-full rounded-xl border border-[#2B1A12]/10 bg-white/70 px-3 py-2.5 text-sm text-[#2B1A12] outline-none focus:border-[#8A5226]/60"/>}</label>)}</div>
   <div className="mt-5 flex gap-2"><button onClick={()=>{setSelected(null);setSaved(false)}} className="flex-1 rounded-xl border border-[#2B1A12]/10 px-4 py-3 text-xs font-semibold text-[#2B1A12]/75">Annuler</button><button type="button" onClick={()=>void saveConfig()} disabled={loading||saving||!!error} className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#E6D9C4] px-4 py-3 text-xs font-semibold text-[#8A5226] disabled:cursor-not-allowed disabled:opacity-50"><Save size={14}/> {saving?'Enregistrement…':'Enregistrer'}</button></div>{saved&&<p className="mt-3 text-center text-xs text-[#2B1A12]">Configuration enregistrée.</p>}
  </div></div>}
 </div>;
}
