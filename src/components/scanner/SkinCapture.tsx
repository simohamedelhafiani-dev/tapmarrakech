import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const STEPS = [
  { text: 'Regardez l’écran, bien en face', ok: (yaw: number) => Math.abs(yaw - 0.5) < 0.07 },
  // yaw = position du nez entre les bords du visage, sur l'image non retournée.
  { text: 'Tournez doucement la tête vers votre droite', ok: (yaw: number) => yaw < 0.36 },
  { text: 'Maintenant vers votre gauche', ok: (yaw: number) => yaw > 0.64 },
];

export default function SkinCapture({ onDone, onCancel }: { onDone: (images: string[], mirrored: boolean) => void; onCancel: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const [holding, setHolding] = useState(0);
  const shots = useRef<string[]>([]);
  const done = useRef(onDone);
  done.current = onDone;
  // « environment » = caméra arrière, mémorisée pour la tablette.
  const [facing, setFacing] = useState<'user' | 'environment'>(() => {
    try { return window.localStorage.getItem('kelyani:scanner-camera') === 'environment' ? 'environment' : 'user'; } catch { return 'user'; }
  });
  const mirrored = facing === 'user';
  const switchCamera = () => {
    const next = mirrored ? 'environment' : 'user';
    try { window.localStorage.setItem('kelyani:scanner-camera', next); } catch { /* stockage bloqué */ }
    setFacing(next);
  };
  const [step, setStep] = useState(0);
  const [hint, setHint] = useState('Préparation…');
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  const capture = useCallback(() => {
    const source = video.current;
    if (!source?.videoWidth || shots.current.length >= 3) return;
    const scale = Math.min(1, 1280 / Math.max(source.videoWidth, source.videoHeight));
    const canvas = document.createElement('canvas');
    canvas.width = source.videoWidth * scale;
    canvas.height = source.videoHeight * scale;
    canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
    let image = canvas.toDataURL('image/jpeg', 0.85);
    // La fonction d'analyse refuse les images trop lourdes.
    if (image.length >= 780_000) image = canvas.toDataURL('image/jpeg', 0.65);
    shots.current.push(image);
    navigator.vibrate?.(80);
    setStep(shots.current.length);
    if (shots.current.length === 3) done.current(shots.current, mirrored);
  }, [mirrored]);

  useEffect(() => {
    let active = true;
    let stream: MediaStream | null = null;
    shots.current = [];
    setStep(0);
    setHolding(0);
    setReady(false);
    setError('');
    setHint('Préparation…');
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } } });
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
          drawMesh(overlay.current, video.current!, found?.landmarks.positions);
          if (!found) setHint(shots.current.length ? `${current.text} (restez visible)` : 'Placez votre visage dans l’ovale');
          else if (found.detection.box.width < video.current!.videoWidth * 0.22) setHint('Approchez-vous un peu');
          else {
            const p = found.landmarks.positions;
            good = current.ok((p[30].x - p[0].x) / (p[16].x - p[0].x));
            setHint(good ? 'Ne bougez plus…' : current.text);
          }
          held = good ? held || performance.now() : 0;
          setHolding(held ? Math.min(1, (performance.now() - held) / 700) : 0);
          if (held && performance.now() - held > 700) {
            held = 0;
            setHolding(0);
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
  }, [capture, facing]);

  // Plein écran clair : la tablette sert aussi de lumière pour le visage.
  return createPortal(
    <div className="fixed inset-0 z-[200] flex flex-col items-center justify-between overflow-y-auto bg-[#F7FBFA] px-5 py-[max(20px,env(safe-area-inset-top))] text-center text-[#123036]">
      <p className="text-sm font-semibold text-[#123036]/60">{step < 3 ? `Acquisition ${step + 1} sur 3` : 'Acquisition terminée'}</p>
      <p className="flex min-h-[72px] items-center font-display text-2xl sm:text-3xl" aria-live="polite">{error || hint}</p>
      {(
        <div className="relative aspect-[3/4] h-[min(62dvh,115vw)] shrink-0">
          <div className="absolute inset-[14px] overflow-hidden rounded-[50%] bg-[#123036]">
            <video ref={video} playsInline muted autoPlay className={`h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''}`} />
            <canvas ref={overlay} aria-hidden className={`absolute inset-0 h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''}`} />
            <div aria-hidden className="skin-grid" />
            {holding > 0 && <div aria-hidden className="skin-sweep" />}
          </div>
          <svg aria-hidden viewBox="0 0 300 400" className="absolute inset-0 h-full w-full overflow-visible" fill="none" strokeWidth="7" strokeLinecap="round">
            {[0, 1, 2].map((i) => (
              <g key={i}>
                <ellipse cx="150" cy="200" rx="145" ry="195" pathLength="300" stroke="#D5DEDC" strokeDasharray="90 210" strokeDashoffset={75 - i * 100} />
                <ellipse cx="150" cy="200" rx="145" ry="195" pathLength="300" stroke="#1F7A80"
                  strokeDasharray={`${90 * (i < step ? 1 : i === step ? holding : 0)} 300`} strokeDashoffset={75 - i * 100}
                  opacity={i < step || (i === step && holding) ? 1 : 0} />
              </g>
            ))}
          </svg>
        </div>
      )}
      <ol className="flex gap-6 text-sm font-semibold">
        {['De face', 'À droite', 'À gauche'].map((label, i) => (
          <li key={label} className={i === step ? 'text-[#123036]' : i < step ? 'text-[#1F7A80]' : 'text-[#123036]/35'}>{label}{i < step ? ' ✓' : ''}</li>
        ))}
      </ol>
      <div className="flex flex-wrap justify-center gap-3">
        <button type="button" onClick={switchCamera} className="rounded-full bg-[#123036] px-5 py-2.5 text-sm font-semibold text-white">{mirrored ? 'Caméra arrière' : 'Caméra avant'}</button>
        {ready && <button type="button" onClick={capture} className="rounded-full border border-[#123036]/30 px-5 py-2.5 text-sm font-semibold">Prendre la photo</button>}
        <button type="button" onClick={onCancel} className="rounded-full px-5 py-2.5 text-sm font-semibold text-[#123036]/70">Annuler</button>
      </div>
    </div>,
    document.body,
  );
}

/** Points réellement détectés sur le visage, dessinés par-dessus la vidéo. */
function drawMesh(canvas: HTMLCanvasElement | null, video: HTMLVideoElement, points?: { x: number; y: number }[]) {
  if (!canvas) return;
  if (canvas.width !== video.videoWidth) {
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
  }
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (!points) return;
  const unit = canvas.width / 640;
  g.strokeStyle = 'rgba(216,255,250,0.55)';
  g.fillStyle = '#D8FFFA';
  g.lineWidth = unit;
  // Contour, sourcils, nez, yeux, bouche.
  for (const [from, to, closed] of [[0, 16, 0], [17, 21, 0], [22, 26, 0], [27, 35, 0], [36, 41, 1], [42, 47, 1], [48, 59, 1]]) {
    g.beginPath();
    for (let i = from; i <= to; i++) g.lineTo(points[i].x, points[i].y);
    if (closed) g.closePath();
    g.stroke();
  }
  for (const p of points) {
    g.beginPath();
    g.arc(p.x, p.y, 2.2 * unit, 0, Math.PI * 2);
    g.fill();
  }
}
