/**
 * CURVA POP (MODULE_UI §14): i pezzi grafici riusabili dello stile della
 * locandina — lo schizzo di vernice spray e la divisa come FIGURINA ADESIVA.
 */

import type { KitDesign } from '../../src/core/types';
import { KitShirt } from './KitAtelier';

/** RNG deterministico dal seme (niente Math.random: lo stesso schizzo ogni volta). */
function rng(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed) % 2147483647);
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Lo schizzo di vernice spray: macchia irregolare, colature e goccioline. */
export function Splat({ color, seed, size }: { color: string; seed: number; size: number }) {
  const R = rng(seed * 977 + 13);
  const blobs: { cx: number; cy: number; r: number }[] = [{ cx: 0, cy: 0, r: 0.3 }];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + R() * 0.5;
    const d = 0.22 + R() * 0.12;
    blobs.push({ cx: Math.cos(a) * d, cy: Math.sin(a) * d, r: 0.07 + R() * 0.1 });
  }
  const drips: { x: number; l: number; w: number }[] = [];
  for (let i = 0; i < 3; i++)
    drips.push({ x: -0.18 + R() * 0.36, l: 0.25 + R() * 0.45, w: 0.03 + R() * 0.035 });
  for (let i = 0; i < 14; i++) {
    const a = R() * Math.PI * 2;
    const d = 0.42 + R() * 0.2;
    blobs.push({ cx: Math.cos(a) * d, cy: Math.sin(a) * d, r: 0.008 + R() * 0.028 });
  }
  return (
    <svg width={size} height={size * 1.15} viewBox="-0.65 -0.65 1.3 1.5" aria-hidden="true">
      <g fill={color}>
        {blobs.map((b, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: geometria statica dal seme
          <circle key={i} cx={b.cx} cy={b.cy} r={b.r} />
        ))}
        {drips.map((d, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: geometria statica dal seme
          <g key={`d${i}`}>
            <rect x={d.x - d.w / 2} y={0} width={d.w} height={d.l} rx={d.w / 2} />
            <circle cx={d.x} cy={d.l} r={d.w * 0.85} />
          </g>
        ))}
      </g>
    </svg>
  );
}

const INK = '#141414';

/** Pantaloncini e calzettoni ricavati dalla maglia (i dettagli veri arrivano con la Fase B). */
export function Bottoms({ design, width }: { design: KitDesign; width: number }) {
  const shorts = design.secondary;
  const trim = design.collar;
  const socks = design.primary;
  const hoops = design.secondary;
  const sock = (x: number) => (
    <g transform={`translate(${x} 0)`}>
      <path d="M0 74 H18 V112 Q18 118 12 118 H6 Q0 118 0 112 Z" fill={socks} />
      <rect x={0} y={81} width={18} height={4.5} fill={hoops} />
      <rect x={0} y={88} width={18} height={4.5} fill={hoops} />
      <path
        d="M0 74 H18 V112 Q18 118 12 118 H6 Q0 118 0 112 Z"
        fill="none"
        stroke={INK}
        strokeWidth={1.7}
        strokeLinejoin="round"
      />
    </g>
  );
  return (
    <svg width={width} height={(width * 122) / 100} viewBox="0 0 100 122" aria-hidden="true">
      <path d="M20 4 L80 4 L86 54 L54 56 L50 34 L46 56 L14 54 Z" fill={shorts} />
      <path d="M20 4 L24 4 L18 54 L14 54 Z M80 4 L76 4 L82 54 L86 54 Z" fill={trim} />
      <rect x={20} y={4} width={60} height={4} fill="rgba(0,0,0,.22)" />
      <path
        d="M20 4 L80 4 L86 54 L54 56 L50 34 L46 56 L14 54 Z"
        fill="none"
        stroke={INK}
        strokeWidth={1.8}
        strokeLinejoin="round"
      />
      {sock(30)}
      {sock(52)}
    </svg>
  );
}

/** La divisa completa come FIGURINA ADESIVA: maglia, pantaloncini, calzettoni. */
export function KitSticker({
  design,
  size,
  sponsor,
  maker,
  withBottoms = true,
}: {
  design: KitDesign;
  size: number;
  sponsor?: string | null;
  maker?: string | null;
  withBottoms?: boolean;
}) {
  return (
    <div className="pop-sticker flex flex-col items-center" style={{ width: size }}>
      <KitShirt design={design} size={size} sponsor={sponsor} maker={maker} />
      {withBottoms && (
        <div style={{ marginTop: -size * 0.05 }}>
          <Bottoms design={design} width={size * 0.62} />
        </div>
      )}
    </div>
  );
}

/** La battuta della curva dal verdetto della piazza [0..100] (mai il numero da solo). */
export function curvaLine(verdictPct: number): string {
  if (verdictPct >= 80) return 'Questa la compro a occhi chiusi. Pure due.';
  if (verdictPct >= 65) return 'Bella. In curva la porteremo con orgoglio.';
  if (verdictPct >= 45) return 'Si può fare, ma non mi fa impazzire.';
  if (verdictPct >= 25) return 'Ma chi l’ha disegnata? Si vede che non viene allo stadio.';
  return 'Questa non la mettiamo neanche per lavare la macchina.';
}
