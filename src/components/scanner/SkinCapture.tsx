import { useCallback, useEffect, useRef, useState } from 'react';

const STEPS = [
  { text: 'Regardez l’écran, bien en face', ok: (yaw: number) => Math.abs(yaw - 0.5) < 0.07 },
  // yaw = position du nez entre les bords du visage, sur l'image non retournée.
  { text: 'Tournez doucement la tête vers votre droite', ok: (yaw: number) => yaw < 0.36 },
  { text: 'Maintenant vers votre gauche', ok: (yaw: number) => yaw > 0.64 },
];

export default function SkinCapture({ onDone, onCancel }: { onDone: (images: string[]) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const shots = useRef<string[]>([]);
  const done = useRef(onDone);
  done.current = onDone;
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState('Préparation…');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const capture = useCallback(() => {
    const source = video.current;
    if (!source?.videoWidth || shots.current.length >= 3) return;
    const scale = Math.min(1, 900 / Math.max(source.videoWidth, source.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = source.videoWidth * scale;
    canvas.height = source.videoHeight * scale;
    canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
    shots.current.push(canvas.toDataURL('image/jpeg', 0.85));
    navigator.vibrate?.(80);
    setStep(shots.current.length);
    if (shots.current.length === 3) done.current(shots.current);
  }, []);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    shots.current = [];
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } } });
        if (!active) return stream.getTracks().forEach((t) => t.stop());
        video.current!.srcObject = stream;
        await video.current!.play();
        setReady(true);
      } catch {
        if (active) setError('Caméra indisponible. Autorisez la caméra dans le navigateur puis réessayez.');
        return;
      }
      try {
        const faceapi = await import('@vladmandic/face-api');
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri('/models/face'),
          faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models/face'),
        ]);
        const options = new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 });
        let held = 0;
        while (active && shots.current.length < 3) {
          const current = STEPS[shots.current.length];
          const found = await faceapi.detectSingleFace(video.current!, options).withFaceLandmarks(true);
          if (!active) return;
          let good = false;
          if (!found) setHint(shots.current.length ? `${current.text} (restez visible)` : 'Placez votre visage dans l’ovale');
          else if (found.detection.box.width < video.current!.videoWidth * 0.22) setHint('Approchez-vous un peu');
          else {
            const p = found.landmarks.positions;
            good = current.ok((p[30].x - p[0].x) / (p[16].x - p[0].x));
            setHint(good ? 'Ne bougez plus…' : current.text);
          }
          held = good ? held || performance.now() : 0;
          if (held && performance.now() - held > 700) {
            held = 0;
            capture();
          }
          await new Promise((resolve) => setTimeout(resolve, 80));
        }
      } catch {
        if (active) setHint('Détection automatique indisponible : utilisez le bouton « Prendre la photo ».');
      }
    })();
    return () => {
      active = false;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [capture]);

  return (
    <div className="mx-auto max-w-md text-center">
      <p className="min-h-[56px] font-display text-xl text-[#2B1A12]" aria-live="polite">{error || hint}</p>
      {!error && (
        <div className="mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-[50%] border-4 border-[#E6D9C4] bg-[#2B1A12]">
          <video ref={video} playsInline muted autoPlay className="h-full w-full -scale-x-100 object-cover" />
        </div>
      )}
      <div className="mt-3 flex justify-center gap-2 text-xs font-semibold">
        {['Face', 'Droite', 'Gauche'].map((label, i) => (
          <span key={label} className={`rounded-full px-3 py-1 ${i < step ? 'bg-[#4A2C1D] text-[#FBF7F0]' : 'bg-[#E6D9C4]'}`}>{label}</span>
        ))}
      </div>
      <div className="mt-4 flex justify-center gap-2">
        {ready && <button type="button" onClick={capture} className="rounded-full border border-[#4A2C1D] px-4 py-2 text-sm font-semibold">Prendre la photo</button>}
        <button type="button" onClick={onCancel} className="rounded-full px-4 py-2 text-sm font-semibold text-[#4A2C1D]">Annuler</button>
      </div>
    </div>
  );
}
