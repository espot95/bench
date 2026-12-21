/**
 * Sparkline "LED" (richiesta utente: "linee accese come led"): linea al neon con
 * alone, punto finale che pulsa, animazione di tracciamento. SVG puro, zero
 * dipendenze; reduced-motion rispettato via CSS (.spark-draw/.spark-dot).
 */

export function Spark({
  values,
  color,
  width = 260,
  height = 60,
  invert = false,
  domain,
  refValue,
  unit = '',
  showLast = true,
}: {
  values: number[];
  color: string;
  width?: number;
  height?: number;
  /** true = valori BASSI in alto (classifica: 1° in cima). */
  invert?: boolean;
  /** [min,max] fisso (es. [1, squadre]); assente = min/max dei dati. */
  domain?: [number, number];
  /** Linea tratteggiata di riferimento (es. metà classifica). */
  refValue?: number;
  /** Suffisso dell'etichetta dell'ultimo valore ("°", "M"…). */
  unit?: string;
  /** false = niente etichetta numerica sull'ultimo punto. */
  showLast?: boolean;
}) {
  if (values.length < 2) return null;
  const lo = domain?.[0] ?? Math.min(...values);
  const hi = domain?.[1] ?? Math.max(...values);
  const span = Math.max(1e-9, hi - lo);
  const padX = 6;
  const padY = 8;
  const x = (i: number) => padX + (i / (values.length - 1)) * (width - padX * 2 - 26);
  const y = (v: number) => {
    const t = (v - lo) / span;
    const tt = invert ? t : 1 - t;
    return padY + tt * (height - padY * 2);
  };
  const pts = values.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const last = values[values.length - 1]!;
  const lx = x(values.length - 1);
  const ly = y(last);
  return (
    <svg width={width} height={height} role="img" aria-label={`andamento: ${values.join(', ')}`}>
      {refValue !== undefined && (
        <line
          x1={padX}
          x2={width - padX - 26}
          y1={y(refValue)}
          y2={y(refValue)}
          stroke="var(--color-zinc-700)"
          strokeWidth={1}
          strokeDasharray="3 4"
        />
      )}
      <polyline
        points={pts}
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
        className="spark-draw"
        style={{ color, filter: `drop-shadow(0 0 4px ${color})` }}
      />
      <circle
        cx={lx}
        cy={ly}
        r={3}
        fill={color}
        className="spark-dot"
        style={{ filter: `drop-shadow(0 0 5px ${color})` }}
      />
      {showLast && (
        <text
          x={lx + 7}
          y={ly + 3.5}
          fontSize={11}
          fontWeight={800}
          fill={color}
          style={{ filter: `drop-shadow(0 0 6px ${color})` }}
        >
          {Math.round(last)}
          {unit}
        </text>
      )}
    </svg>
  );
}

/** Striscia forma: pallini LED V/N/P (verde/zinco/rosso), il più recente a destra. */
export function FormStrip({ results }: { results: ('V' | 'N' | 'P')[] }) {
  const COL = {
    V: 'var(--color-emerald-400)',
    N: 'var(--color-zinc-500)',
    P: 'var(--color-red-400)',
  } as const;
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      {results.map((r, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: sequenza ordinata, solo display
          key={i}
          title={r === 'V' ? 'vittoria' : r === 'N' ? 'pareggio' : 'sconfitta'}
          className="inline-grid h-4 w-4 place-items-center rounded-full text-[9px] font-black text-zinc-950"
          style={{
            background: COL[r],
            boxShadow: i === results.length - 1 ? `0 0 7px ${COL[r]}` : `0 0 3px ${COL[r]}66`,
          }}
        >
          {r}
        </span>
      ))}
    </span>
  );
}

/** Arco-gauge al neon [0..1] con soglia d'allerta (monte ingaggi vs cap). */
export function GaugeArc({
  value,
  label,
  detail,
  color,
  warnAt = 0.85,
  size = 120,
}: {
  value: number;
  label: string;
  detail?: string;
  color: string;
  warnAt?: number;
  size?: number;
}) {
  const v = Math.max(0, Math.min(1, value));
  const col = v >= 1 ? 'var(--color-red-400)' : v >= warnAt ? 'var(--color-amber-400)' : color;
  const r = size / 2 - 10;
  const cx = size / 2;
  const cy = size / 2 + 6;
  const arc = (t: number) => {
    const a = Math.PI * (1 - t); // 180° → 0°
    return `${cx + Math.cos(a) * r},${cy - Math.sin(a) * r}`;
  };
  const path = (t0: number, t1: number) => `M ${arc(t0)} A ${r} ${r} 0 0 1 ${arc(t1)}`;
  return (
    <svg
      width={size}
      height={size / 2 + 26}
      role="img"
      aria-label={`${label}: ${Math.round(v * 100)}%`}
    >
      <path
        d={path(0, 1)}
        fill="none"
        stroke="var(--color-zinc-800)"
        strokeWidth={7}
        strokeLinecap="round"
      />
      <path
        d={path(0, Math.max(0.02, v))}
        fill="none"
        stroke={col}
        strokeWidth={7}
        strokeLinecap="round"
        className="gauge-fill"
        style={{ filter: `drop-shadow(0 0 5px ${col})` }}
      />
      <text x={cx} y={cy - 6} textAnchor="middle" fontSize={15} fontWeight={800} fill={col}>
        {Math.round(v * 100)}%
      </text>
      <text x={cx} y={cy + 9} textAnchor="middle" fontSize={8} fill="var(--color-zinc-500)">
        {label}
      </text>
      {detail && (
        <text x={cx} y={cy + 19} textAnchor="middle" fontSize={8} fill="var(--color-zinc-600)">
          {detail}
        </text>
      )}
    </svg>
  );
}

/** Anello minuti (scheda): quanto sta giocando rispetto al massimo possibile. */
export function MinutesRing({
  minutes,
  possible,
  size = 64,
}: {
  minutes: number;
  possible: number;
  size?: number;
}) {
  const frac = possible > 0 ? Math.max(0, Math.min(1, minutes / possible)) : 0;
  const col =
    frac >= 0.55
      ? 'var(--color-emerald-400)'
      : frac >= 0.25
        ? 'var(--color-amber-400)'
        : 'var(--color-red-400)';
  const r = size / 2 - 5;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} role="img" aria-label={`minuti: ${minutes}`}>
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke="var(--color-zinc-800)"
        strokeWidth={5}
      />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={col}
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={`${(c * frac).toFixed(1)} ${c.toFixed(1)}`}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ filter: `drop-shadow(0 0 4px ${col})` }}
      />
      <text
        x={size / 2}
        y={size / 2 - 1}
        textAnchor="middle"
        fontSize={12}
        fontWeight={800}
        fill={col}
      >
        {Math.round(frac * 100)}%
      </text>
      <text
        x={size / 2}
        y={size / 2 + 11}
        textAnchor="middle"
        fontSize={7}
        fill="var(--color-zinc-500)"
      >
        minuti
      </text>
    </svg>
  );
}
