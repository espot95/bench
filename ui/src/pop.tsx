/**
 * CURVA POP (MODULE_UI §14): i pezzi grafici riusabili dello stile della
 * locandina — lo schizzo di vernice spray e la battuta della curva.
 */

/** RNG deterministico dal seme (niente Math.random: lo stesso schizzo ogni volta). */
export function rng(seed: number): () => number {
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

/** La battuta della curva, dal verdetto della piazza [0..100]. */
export function curvaLine(verdictPct: number): string {
  if (verdictPct >= 80) return 'Questa la compro a occhi chiusi. Pure due.';
  if (verdictPct >= 65) return 'Bella. In curva la porteremo con orgoglio.';
  if (verdictPct >= 45) return 'Si può fare, ma non mi fa impazzire.';
  if (verdictPct >= 25) return 'Ma chi l’ha disegnata? Si vede che non viene allo stadio.';
  return 'Questa non la mettiamo neanche per lavare la macchina.';
}

/**
 * Il colore del club "leggibile su carta": nelle schermate chiare del tema curva pop
 * l'accento del club (spesso pallido, pensato per il fondo scuro) viene scurito in HSL
 * finché il contrasto WCAG col crema (#f2ede1) non arriva a 4.5 — la tinta resta quella.
 */
export function inkAccent(hex: string): string {
  // l'accento dell'identità è `hsl(h s% 64%)`: stessa tinta, luminosità da inchiostro
  const h = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*\)$/i.exec(hex.trim());
  if (h) return `hsl(${h[1]} ${Math.max(Number(h[2]), 45)}% ${Math.min(Number(h[3]), 32)}%)`;
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = Number.parseInt(m[1]!, 16);
  let [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const lum = () => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  const cream = 0.849; // luminanza relativa di #f2ede1
  for (let k = 0; k < 40 && (cream + 0.05) / (lum() + 0.05) < 4.5; k++) {
    r = Math.round(r * 0.92);
    g = Math.round(g * 0.92);
    b = Math.round(b * 0.92);
  }
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}
