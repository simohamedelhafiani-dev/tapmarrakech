import { useRef, useState, type PointerEvent } from 'react';
import { Move, Save, X } from 'lucide-react';
import { friendlyError } from '@/lib/userError';

type Props = {
  imageUrl: string;
  platform: 'google' | 'apple';
  establishmentId: string;
  onSaved: (url: string) => void;
  onClose?: () => void;
  /** Colour around a zoomed-out image whose own edges are transparent. */
  background?: string;
};

/** Colour of the image's top-left corner, so that the margins of a zoomed-out image blend in. */
function edgeColor(image: HTMLImageElement, fallback: string): string {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return a > 250 ? `rgb(${r}, ${g}, ${b})` : fallback;
  } catch {
    return fallback;
  }
}

export default function WalletImageCropEditor({ imageUrl, platform, establishmentId, onSaved, onClose, background = '#000000' }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{x:number;y:number;px:number;py:number}|null>(null);
  const [zoom,setZoom] = useState(1);
  const [x,setX] = useState(50);
  const [y,setY] = useState(50);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState('');
  const [size,setSize] = useState<{w:number;h:number}|null>(null);
  const ratio = platform === 'google' ? '1032 / 812' : '1125 / 270';

  // The preview uses the same geometry as the exported image.
  const [frameW,frameH] = platform === 'google' ? [1032,812] : [1125,270];
  const fit = size ? Math.max(frameW/size.w,frameH/size.h)*zoom : 0;
  const shownW = size ? size.w*fit/frameW : 1;
  const shownH = size ? size.h*fit/frameH : 1;
  // Zooming out goes past the point where the whole image is visible, to leave a margin.
  const minZoom = size ? 0.6*Math.min(frameW/size.w,frameH/size.h)/Math.max(frameW/size.w,frameH/size.h) : 1;
  const [fill,setFill] = useState(background);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    dragRef.current = {x,y,px:event.clientX,py:event.clientY};
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || !frameRef.current) return;
    const rect = frameRef.current.getBoundingClientRect();
    if (Math.abs(shownW-1) > 0.001) setX(Math.max(0,Math.min(100,dragRef.current.x-(event.clientX-dragRef.current.px)/(rect.width*(shownW-1))*100)));
    if (Math.abs(shownH-1) > 0.001) setY(Math.max(0,Math.min(100,dragRef.current.y-(event.clientY-dragRef.current.py)/(rect.height*(shownH-1))*100)));
  };
  const stopDrag = () => { dragRef.current = null; };

  const saveCrop = async () => {
    setSaving(true); setError('');
    try {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.src = imageUrl;
      await new Promise<void>((resolve,reject) => {
        image.onload = () => resolve();
        image.onerror = () => reject(new Error("Impossible de charger l'image pour le cadrage."));
      });
      const width = platform === 'google' ? 1032 : 1125;
      const height = platform === 'google' ? 812 : 270;
      const scale = Math.max(width/image.naturalWidth,height/image.naturalHeight)*zoom;
      const drawWidth = image.naturalWidth*scale;
      const drawHeight = image.naturalHeight*scale;
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas indisponible.');
      context.fillStyle = edgeColor(image, background);
      context.fillRect(0,0,width,height);
      context.imageSmoothingQuality = 'high';
      context.drawImage(image,(width-drawWidth)*x/100,(height-drawHeight)*y/100,drawWidth,drawHeight);
      const blob = await new Promise<Blob>((resolve,reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('Export image impossible.')),'image/jpeg',0.92));
      const { supabase } = await import('@/lib/supabase');
      const path = `loyalty-cards/${establishmentId}/wallet-${platform}-crop-${Date.now()}.jpg`;
      const { error: uploadError } = await supabase.storage.from('loyalty-assets').upload(path,blob,{upsert:true,contentType:'image/jpeg'});
      if (uploadError) throw uploadError;
      const { data } = supabase.storage.from('loyalty-assets').getPublicUrl(path);
      onSaved(data.publicUrl);
    } catch (cause) {
      setError(friendlyError(cause, 'Enregistrement du cadrage impossible.'));
    } finally { setSaving(false); }
  };

  return <div className="mt-4 rounded-2xl border border-[#2B1A12]/10 bg-[#F4EBDD] p-3">
    <div className="mb-3 flex items-center justify-between gap-2">
      <div><p className="text-xs font-semibold text-[#2B1A12]">Cadrage {platform === 'google' ? 'Google Wallet' : 'Apple Wallet'}</p><p className="mt-1 text-[10px] text-[#2B1A12]/70">Glissez l’image pour la déplacer, puis agrandissez ou réduisez-la avec le zoom.</p></div>
      <div className="flex items-center gap-2"><Move size={16} className="text-[#4A2C1D]" />{onClose && <button type="button" onClick={onClose} aria-label="Fermer le cadrage" className="rounded-lg p-1.5 text-[#2B1A12]/80 hover:bg-[#2B1A12]/10"><X size={15} /></button>}</div>
    </div>
    <div ref={frameRef} className="relative touch-none cursor-grab overflow-hidden rounded-xl active:cursor-grabbing" style={{aspectRatio:ratio,background:fill}} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} role="img" aria-label={`Zone de cadrage ${platform} Wallet`}><img crossOrigin="anonymous" src={imageUrl} alt="" draggable={false} onLoad={event=>{setSize({w:event.currentTarget.naturalWidth,h:event.currentTarget.naturalHeight});setFill(edgeColor(event.currentTarget,background));}} className="pointer-events-none absolute max-w-none select-none" style={{width:`${shownW*100}%`,height:`${shownH*100}%`,left:`${(1-shownW)*x}%`,top:`${(1-shownH)*y}%`,opacity:size?1:0}} /></div>
    <div className="mt-3 flex items-center gap-3"><label className="text-[10px] text-[#2B1A12]/80">Zoom</label><input aria-label="Zoom image" type="range" min={minZoom} max="3" step="0.01" value={zoom} onChange={event=>setZoom(Number(event.target.value))} className="min-w-0 flex-1 accent-[#4A2C1D]" /><span className="w-10 text-right text-[10px] tabular-nums text-[#2B1A12]/80">{zoom.toFixed(2)}×</span></div>
    <div className="mt-3 flex items-center justify-between gap-2"><button type="button" onClick={()=>{setZoom(1);setX(50);setY(50);}} className="rounded-lg px-3 py-2 text-[10px] text-[#2B1A12]/80 hover:bg-[#2B1A12]/5">Réinitialiser</button><button type="button" onClick={()=>void saveCrop()} disabled={saving} className="inline-flex items-center gap-2 rounded-xl bg-[#E6D9C4] px-3 py-2 text-[10px] font-semibold text-[#2B1A12] disabled:opacity-50"><Save size={13}/>{saving?'Enregistrement…':'Valider ce cadrage'}</button></div>
    {error && <p className="mt-2 text-[10px] text-[#7A6556]">{error}</p>}
  </div>;
}

