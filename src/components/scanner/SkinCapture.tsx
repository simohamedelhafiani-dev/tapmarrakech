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
        let shown = -1;
        let since = 0;
        while (active && shots.current.length < 3) {
          if (shown !== shots.current.length) {
            shown = shots.current.length;
            since = performance.now();
          }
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
          held = good && performance.now() - since > 1500 ? held || performance.now() : 0;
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

  // Caméra plein écran. Avec la caméra avant, le tour clair de l'ovale éclaire le visage.
  const announce = [
    { text: 'Restez bien en face', arrow: '' },
    // L'aperçu avant est en miroir : la droite de la cliente est à droite de l'écran.
    { text: 'Tournez à droite', arrow: mirrored ? '→' : '←' },
    { text: 'Tournez à gauche', arrow: mirrored ? '←' : '→' },
  ][step];
  const shade = mirrored ? 'rgba(247,251,250,0.92)' : 'rgba(6,20,24,0.72)';
  const ink = mirrored ? 'text-[#123036]' : 'text-white';
  return createPortal(
    <div className={`fixed inset-0 z-[200] overflow-hidden bg-[#061418] text-center ${ink}`}>
      <video ref={video} playsInline muted autoPlay className={`absolute inset-0 h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''}`} />
      <canvas ref={overlay} aria-hidden className={`absolute inset-0 h-full w-full object-cover ${mirrored ? '-scale-x-100' : ''}`} />

      <div aria-hidden className="absolute left-1/2 top-1/2 aspect-[3/4] h-[min(60dvh,112vw)] -translate-x-1/2 -translate-y-1/2">
        <div className="absolute inset-0 overflow-hidden rounded-[50%]" style={{ boxShadow: `0 0 0 100vmax ${shade}` }}>
          <div className="skin-grid" />
          {holding > 0 && <div className="skin-sweep" />}
        </div>
        <svg viewBox="0 0 300 400" className="absolute -inset-3 h-[calc(100%+24px)] w-[calc(100%+24px)] overflow-visible" fill="none" strokeWidth="6" strokeLinecap="round">
          {[0, 1, 2].map((i) => (
            <g key={i}>
              <ellipse cx="150" cy="200" rx="147" ry="197" pathLength="300" stroke="#8AA6A8" strokeOpacity="0.45" strokeDasharray="90 210" strokeDashoffset={75 - i * 100} />
              <ellipse cx="150" cy="200" rx="147" ry="197" pathLength="300" stroke="#1FB5AC"
                strokeDasharray={`${90 * (i < step ? 1 : i === step ? holding : 0)} 300`} strokeDashoffset={75 - i * 100}
                opacity={i < step || (i === step && holding) ? 1 : 0} />
            </g>
          ))}
        </svg>
      </div>

      {/* Grande consigne au milieu à chaque étape, puis elle s'efface pour dégager le visage. */}
      {!error && announce && (
        <div key={`${step}-${ready}`} aria-hidden className="skin-announce pointer-events-none absolute inset-x-4 top-1/2">
          <div className="mx-auto w-fit rounded-3xl bg-[#061418]/80 px-7 py-5 text-white backdrop-blur">
            {announce.arrow && <p className="skin-arrow text-6xl leading-none text-[#5ED6CE]">{announce.arrow}</p>}
            <p className="font-display text-4xl sm:text-5xl"><Words text={announce.text} /></p>
          </div>
        </div>
      )}

      <p className="absolute inset-x-0 top-[max(18px,env(safe-area-inset-top))] text-sm font-semibold opacity-70">
        {step < 3 ? `Étape ${step + 1} sur 3` : 'Terminé'}
      </p>
      <div className="absolute inset-x-0 bottom-0 space-y-3 px-4 pb-[max(20px,env(safe-area-inset-bottom))]">
        <p className="font-display text-2xl sm:text-3xl" aria-live="polite"><Words key={error || hint} text={error || hint} /></p>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={switchCamera} className="rounded-full bg-[#123036] px-5 py-2.5 text-sm font-semibold text-white">{mirrored ? 'Caméra arrière' : 'Caméra avant'}</button>
          {ready && <button type="button" onClick={capture} className="rounded-full border border-current px-5 py-2.5 text-sm font-semibold">Prendre la photo</button>}
          <button type="button" onClick={onCancel} className="rounded-full px-5 py-2.5 text-sm font-semibold opacity-70">Annuler</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Texte qui apparaît mot après mot. */
function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <span key={`${word}-${i}`}><span className="skin-word" style={{ animationDelay: `${i * 90}ms` }}>{word}</span> </span>
      ))}
    </>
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
