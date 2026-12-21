/**
 * CONTROLLI DELLA CURVA sulle quattro divise (MODULE_STADIUM §3.4 E-quater).
 * Puro e deterministico, zero RNG: restituisce CODICI, le parole le mette la UI.
 * Contiene anche i DEFAULT delle divise (`resolveKit`): le maglie vecchie, senza
 * i campi nuovi, si disegnano e si giudicano come prima.
 */

import type {
  KitBack,
  KitCollarCut,
  KitCrest,
  KitDesign,
  KitPattern,
  KitSlot,
} from '../core/types.js';

export const KIT_SLOTS: readonly KitSlot[] = ['casa', 'trasferta', 'terza', 'portiere'];

/** Quanta parte della maglia prende il colore del dettaglio (per i controlli). */
export const PATTERN_COVERAGE: Record<KitPattern, number> = {
  tinta: 0,
  palato: 0.5,
  palatoSottile: 0.3,
  fasciato: 0.5,
  fasciaUnica: 0.15,
  sash: 0.2,
  bandaSottile: 0.12,
  mezzo: 0.5,
  quarti: 0.5,
  croce: 0.3,
  scacchi: 0.5,
  rombi: 0.4,
  vstorica: 0.18,
  sfumato: 0.3,
  spallato: 0.2,
  palaCentrale: 0.2,
  gessato: 0.12,
  cerchiato: 0.2,
  diagonaleDoppia: 0.15,
  metaOrizzontale: 0.5,
  geometrico90: 0.2,
  saetta: 0.15,
  onda: 0.15,
  doppiaV: 0.25,
  spray: 0.16,
};

/** Una divisa con TUTTI i campi risolti (i default riproducono le maglie di prima). */
export interface ResolvedKit {
  design: KitDesign;
  accent: string;
  collarCut: KitCollarCut;
  longSleeves: boolean;
  sleevesBody: boolean;
  cuffs: string;
  crest: KitCrest;
  back: KitBack;
  shorts: { color: string; trim: string };
  socks: { color: string; hoops?: string };
  sponsorColor: string;
}

export function resolveKit(d: KitDesign, crestText = ''): ResolvedKit {
  return {
    design: d,
    accent: d.accent ?? d.collar,
    collarCut: d.collarCut ?? 'girocollo',
    longSleeves: d.longSleeves ?? false,
    sleevesBody: d.sleevesBody ?? false,
    cuffs: d.cuffs ?? d.collar,
    crest: d.crest ?? { shape: 'scudo', bg: d.secondary, fg: d.collar, text: crestText },
    back: d.back ?? { font: 'classico', color: d.collar, outline: d.primary },
    shorts: d.shorts ?? { color: d.secondary, trim: d.collar },
    socks: d.socks ?? { color: d.primary, hoops: d.secondary },
    sponsorColor: d.sponsorColor ?? d.collar,
  };
}

// ---- colore: luminanza WCAG e OKLab (ΔE ×100) ----

function hexRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  const n = Number.parseInt(v.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const lin = (c: number): number => {
  const x = c / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
export function luminance(hex: string): number {
  const [r, g, b] = hexRgb(hex).map(lin) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
type Lab = [number, number, number];
export function oklab(hex: string): Lab {
  const [r, g, b] = hexRgb(hex).map(lin) as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
export function deltaE(a: string | Lab, b: string | Lab): number {
  const p = typeof a === 'string' ? oklab(a) : a;
  const q = typeof b === 'string' ? oklab(b) : b;
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
}
/** Il colore "medio" di una maglia vista dalla tribuna. */
function dominant(d: KitDesign): Lab {
  const cov = PATTERN_COVERAGE[d.pattern] ?? 0;
  const a = oklab(d.primary);
  const b = oklab(d.secondary);
  return [0, 1, 2].map((i) => (a[i] ?? 0) * (1 - cov) + (b[i] ?? 0) * cov) as Lab;
}

// ---- i controlli ----

export type KitCheckTone = 'good' | 'warn' | 'bad';
export type KitCheckCode =
  | 'coloriOk'
  | 'coloriSecondario'
  | 'coloriNo'
  | 'numeroOk'
  | 'numeroFatica'
  | 'numeroNo'
  | 'numeroNoMotivo'
  | 'sponsorPoco'
  | 'distinta'
  | 'vicina'
  | 'simile'
  | 'novita'
  | 'uguale'
  | 'spaiato';

export interface KitCheck {
  code: KitCheckCode;
  tone: KitCheckTone;
  /** Per vicina/simile: la divisa con cui si confonde. */
  other?: KitSlot;
}

export interface KitCheckCtx {
  /** I colori sociali del club. */
  clubColors: readonly string[];
  /** C'è uno sponsor di maglia sotto contratto? */
  hasSponsor: boolean;
  /** Motivo dell'ultima divisa dello stesso slot in archivio (effetto novità). */
  lastPattern?: KitPattern;
}

export function kitChecks(
  set: Partial<Record<KitSlot, KitDesign>>,
  slot: KitSlot,
  ctx: KitCheckCtx,
): KitCheck[] {
  const d = set[slot];
  if (!d) return [];
  const k = resolveKit(d);
  const out: KitCheck[] = [];
  const cov = PATTERN_COVERAGE[d.pattern] ?? 0;
  const near = (c: string) => Math.min(...ctx.clubColors.map((x) => deltaE(x, c)));

  if (slot === 'casa' && ctx.clubColors.length > 0) {
    if (near(d.primary) < 12) out.push({ code: 'coloriOk', tone: 'good' });
    else if (near(d.secondary) < 12) out.push({ code: 'coloriSecondario', tone: 'warn' });
    else out.push({ code: 'coloriNo', tone: 'bad' });
  }

  // Numero leggibile: contro il riquadro, oppure contro corpo (+dettaglio se copre metà).
  const bgs = k.back.panel ? [k.back.panel] : cov >= 0.5 ? [d.primary, d.secondary] : [d.primary];
  const leg = Math.min(
    ...bgs.map((bg) => Math.max(contrast(k.back.color, bg), contrast(k.back.outline, bg) * 0.85)),
  );
  if (leg >= 4.5) out.push({ code: 'numeroOk', tone: 'good' });
  else if (leg >= 3) out.push({ code: 'numeroFatica', tone: 'warn' });
  else if (cov >= 0.5 && !k.back.panel) out.push({ code: 'numeroNoMotivo', tone: 'bad' });
  else out.push({ code: 'numeroNo', tone: 'bad' });

  if (ctx.hasSponsor) {
    const s = Math.min(
      ...(cov >= 0.5 ? [d.primary, d.secondary] : [d.primary]).map((bg) =>
        contrast(k.sponsorColor, bg),
      ),
    );
    if (s < 2.2) out.push({ code: 'sponsorPoco', tone: 'warn' });
  }

  // Distinzione dalle altre divise (il portiere contro tutte).
  const field: KitSlot[] = ['casa', 'trasferta', 'terza'];
  const others = (slot === 'portiere' ? field : field.filter((x) => x !== slot)).filter(
    (o) => set[o] !== undefined,
  );
  const lim = slot === 'portiere' ? [22, 32] : [16, 26];
  let worst: { o: KitSlot; d: number } | null = null;
  for (const o of others) {
    const od = set[o];
    if (!od) continue;
    const dist = deltaE(dominant(d), dominant(od));
    if (!worst || dist < worst.d) worst = { o, d: dist };
  }
  if (worst) {
    if (worst.d < (lim[0] ?? 16)) out.push({ code: 'simile', tone: 'bad', other: worst.o });
    else if (worst.d < (lim[1] ?? 26)) out.push({ code: 'vicina', tone: 'warn', other: worst.o });
    else out.push({ code: 'distinta', tone: 'good' });
  }

  if (ctx.lastPattern !== undefined) {
    if (ctx.lastPattern === d.pattern) out.push({ code: 'uguale', tone: 'warn' });
    else out.push({ code: 'novita', tone: 'good' });
  }

  const fam = [d.primary, d.secondary, k.accent, '#ffffff', '#f2ede1', '#141414'];
  const far = (c: string) => Math.min(...fam.map((x) => deltaE(x, c))) > 14;
  if (far(k.shorts.color) || far(k.socks.color)) out.push({ code: 'spaiato', tone: 'warn' });
  return out;
}

export function checkCounts(checks: readonly KitCheck[]): {
  good: number;
  warn: number;
  bad: number;
} {
  return {
    good: checks.filter((c) => c.tone === 'good').length,
    warn: checks.filter((c) => c.tone === 'warn').length,
    bad: checks.filter((c) => c.tone === 'bad').length,
  };
}
