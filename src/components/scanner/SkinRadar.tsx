type Criterion = { nom: string; niveau: number };

/** « Carte de la peau » : plus la forme s'étend vers un critère, plus il est visible. */
export default function SkinRadar({ current, previous }: { current: Criterion[]; previous?: Criterion[] }) {
  const point = (i: number, level: number) => {
    const angle = (Math.PI * 2 * i) / current.length - Math.PI / 2;
    return [180 + Math.cos(angle) * level * 22, 150 + Math.sin(angle) * level * 22];
  };
  const shape = (levels: number[]) => levels.map((level, i) => point(i, level).join(',')).join(' ');
  return (
    <svg viewBox="0 0 360 300" role="img" className="mx-auto w-full max-w-md"
      aria-label={current.map((c) => `${c.nom} ${c.niveau} sur 5`).join(', ')}>
      {[1, 2, 3, 4, 5].map((level) => <polygon key={level} points={shape(current.map(() => level))} fill="none" stroke="#E6D9C4" />)}
      {previous && (
        <polygon fill="none" stroke="#2B1A12" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="5 4"
          points={shape(current.map((c) => previous.find((p) => p.nom === c.nom)?.niveau ?? 0))} />
      )}
      <polygon points={shape(current.map((c) => c.niveau))} fill="#B8733D" fillOpacity="0.25" stroke="#B8733D" strokeWidth="2.5" strokeLinejoin="round" />
      {current.map((c, i) => {
        const [x, y] = point(i, c.niveau);
        const [lx, ly] = point(i, 6.1);
        return (
          <g key={c.nom}>
            <circle cx={x} cy={y} r="4" fill="#B8733D" />
            <text x={lx} y={ly + 4} fontSize="13" fontWeight="600" fill="#2B1A12"
              textAnchor={Math.abs(lx - 180) < 10 ? 'middle' : lx > 180 ? 'start' : 'end'}>{c.nom}</text>
          </g>
        );
      })}
    </svg>
  );
}
