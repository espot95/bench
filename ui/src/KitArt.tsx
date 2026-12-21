/**
 * LA DIVISA «CURVA POP» (MODULE_STADIUM E-quater, prototipo bench-divise portato
 * 1:1): maglia, pantaloncini e calzettoni in stile figurina adesiva, davanti o
 * dietro. viewBox del prototipo: maglia 500×500, completo "-6 10 512 806".
 * Disegna i 25 motivi del gioco, colletti, maniche, polsini, stemma, sponsor,
 * marchio tecnico, nome e numero, trama e forme libere (coordinate storiche
 * 100×92 rimappate sul corpo nuovo). Le maglie vecchie passano da resolveKit.
 */

import { type ReactNode, useId } from 'react';
import type { KitCrest, KitDesign, KitNumberFont } from '../../src/core/types';
import { type ResolvedKit, resolveKit } from '../../src/finances/kit-checks';
import { DECAL_D, FONT_FAMILY, MAX_TEXT_LEN, makerFontOf, makerGlyphOf } from './kitShapes';
import { rng } from './pop';

const INK = '#141414';

/** Il busto (maniche escluse): dove vivono le forme libere. */
export const TORSO = 'M140 40 H360 V470 Q250 488 140 470 Z';

export const NUMBER_FONT_CSS: Record<KitNumberFont, string> = {
  stencil: '"Big Shoulders Stencil Display", Anton, sans-serif',
  classico: '"Barlow Condensed", sans-serif',
  poster: 'Anton, sans-serif',
};

/** Le forme libere sono salvate nel vecchio viewBox 100×92: posizione rimappata sul corpo. */
export const DECAL_MAP = {
  x: (x: number) => 142 + (x - 25) * 4.32,
  y: (y: number) => 40 + (y - 10) * 5.82,
  ix: (X: number) => 25 + (X - 142) / 4.32,
  iy: (Y: number) => 10 + (Y - 40) / 5.82,
  scale: 4.4,
};

export function shade(hex: string, f: number): string {
  const h = hex.replace('#', '');
  const n = Number.parseInt(h.length === 3 ? [...h].map((c) => c + c).join('') : h, 16) || 0;
  const m = (v: number) =>
    Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255]
    .map((v) => m(v).toString(16).padStart(2, '0'))
    .join('')}`;
}

function geom(k: ResolvedKit, back: boolean) {
  const long = k.longSleeves;
  const o = long ? [22, 332] : [40, 168];
  const i = long ? [74, 344] : [95, 215];
  const arm = long ? [142, 192] : [140, 180];
  const neck = back
    ? 'Q250 54 300 40'
    : k.collarCut === 'v'
      ? 'L250 102 L300 40'
      : k.collarCut === 'polo'
        ? 'Q250 66 300 40'
        : 'Q250 72 300 40';
  const R = (p: number[]) => `${500 - (p[0] ?? 0)} ${p[1]}`;
  const J = (p: number[]) => p.join(' ');
  const body = `M200 40 ${neck} L370 62 L${R(o)} L${R(i)} L${R(arm)} L358 470 Q250 488 142 470 L${J(arm)} L${J(i)} L${J(o)} L130 62 Z`;
  const sl = `M130 62 L${J(o)} L${J(i)} L${J(arm)} L147 72 Z`;
  const sr = `M370 62 L${R(o)} L${R(i)} L${R(arm)} L353 72 Z`;
  const cuff = (a: number[], b: number[], sh: number[]) => {
    const dx = (sh[0] ?? 0) - (a[0] ?? 0);
    const dy = (sh[1] ?? 0) - (a[1] ?? 0);
    const L = Math.hypot(dx, dy);
    const ux = (dx / L) * 13;
    const uy = (dy / L) * 13;
    const f = (v: number) => v.toFixed(1);
    return `M${a[0]} ${a[1]} L${b[0]} ${b[1]} L${f((b[0] ?? 0) + ux)} ${f((b[1] ?? 0) + uy)} L${f((a[0] ?? 0) + ux)} ${f((a[1] ?? 0) + uy)} Z`;
  };
  const cl = cuff(o, i, [130, 62]);
  const cr = cuff([500 - (o[0] ?? 0), o[1] ?? 0], [500 - (i[0] ?? 0), i[1] ?? 0], [370, 62]);
  return { body, sl, sr, cl, cr, armY: arm[1] ?? 180 };
}

/** I 25 motivi nello spazio 500×520 (il clip sul corpo fa il resto). */
function patternLayer(d: KitDesign, accent: string, fadeId: string): ReactNode {
  const c2 = d.secondary;
  const rects = (xs: number[], w: number) =>
    xs.map((x) => <rect key={x} x={x} y={0} width={w} height={520} fill={c2} />);
  const hoops = (ys: number[], h: number) =>
    ys.map((y) => <rect key={y} x={0} y={y} width={500} height={h} fill={c2} />);
  const range = (a: number, b: number, s: number) => {
    const out: number[] = [];
    for (let v = a; v < b; v += s) out.push(v);
    return out;
  };
  switch (d.pattern) {
    case 'tinta':
      return null;
    case 'palato':
      return rects(range(52, 500, 88), 44);
    case 'palatoSottile':
      return rects(range(30, 500, 48), 20);
    case 'gessato':
      return rects(range(30, 500, 24), 5);
    case 'fasciato':
      return hoops(range(86, 500, 72), 36);
    case 'cerchiato':
      return hoops(range(70, 500, 40), 12);
    case 'fasciaUnica':
      return (
        <>
          <rect x={0} y={168} width={500} height={58} fill={c2} />
          <rect x={0} y={160} width={500} height={6} fill={accent} />
          <rect x={0} y={228} width={500} height={6} fill={accent} />
        </>
      );
    case 'sash':
      return <polygon points="300,30 372,30 210,520 138,520" fill={c2} />;
    case 'bandaSottile':
      return <polygon points="318,30 350,30 188,520 156,520" fill={c2} />;
    case 'mezzo':
      return <rect x={250} y={0} width={250} height={520} fill={c2} />;
    case 'quarti':
      return (
        <>
          <rect x={250} y={0} width={250} height={250} fill={c2} />
          <rect x={0} y={250} width={250} height={270} fill={c2} />
        </>
      );
    case 'croce':
      return (
        <>
          <rect x={222} y={0} width={56} height={520} fill={c2} />
          <rect x={0} y={190} width={500} height={56} fill={c2} />
        </>
      );
    case 'scacchi': {
      const out: ReactNode[] = [];
      for (let y = 30, r = 0; y < 500; y += 40, r++)
        for (let x = 0, c = 0; x < 500; x += 40, c++)
          if ((r + c) % 2)
            out.push(<rect key={`${x}-${y}`} x={x} y={y} width={40} height={40} fill={c2} />);
      return out;
    }
    case 'rombi': {
      const out: ReactNode[] = [];
      for (let r = 0; r < 9; r++)
        for (let c = 0; c < 7; c++) {
          const cx = 100 + c * 60 + (r % 2 ? 30 : 0);
          const cy = 70 + r * 52;
          out.push(
            <path
              key={`${r}-${c}`}
              d={`M${cx} ${cy - 26} L${cx + 30} ${cy} L${cx} ${cy + 26} L${cx - 30} ${cy} Z`}
              fill={c2}
            />,
          );
        }
      return out;
    }
    case 'vstorica':
      return <polygon points="110,110 250,215 390,110 390,160 250,265 110,160" fill={c2} />;
    case 'doppiaV':
      return (
        <>
          <polygon points="110,96 250,190 390,96 390,128 250,222 110,128" fill={c2} />
          <polygon points="110,176 250,270 390,176 390,208 250,302 110,208" fill={c2} />
        </>
      );
    case 'sfumato':
      return <rect x={0} y={0} width={500} height={520} fill={`url(#${fadeId})`} />;
    case 'spallato':
      return <path d="M0 0 H500 V118 Q250 178 0 118 Z" fill={c2} />;
    case 'palaCentrale':
      return (
        <>
          <rect x={205} y={0} width={90} height={520} fill={c2} />
          <rect x={246} y={0} width={8} height={520} fill={accent} />
        </>
      );
    case 'diagonaleDoppia':
      return (
        <>
          <polygon points="100,60 400,330 400,364 100,94" fill={c2} />
          <polygon points="100,150 400,420 400,454 100,184" fill={c2} />
        </>
      );
    case 'metaOrizzontale':
      return <rect x={0} y={262} width={500} height={260} fill={c2} />;
    case 'geometrico90':
      return (
        <>
          <polygon points="100,236 400,140 400,176 100,272" fill={c2} />
          <polygon points="100,296 400,200 400,236 100,332" fill={accent} />
          <polygon points="100,356 400,260 400,296 100,392" fill={c2} />
        </>
      );
    case 'saetta':
      return (
        <polygon
          points="100,220 170,170 230,226 305,158 355,210 400,176 400,232 355,266 305,214 230,284 170,228 100,276"
          fill={c2}
        />
      );
    case 'onda':
      return (
        <path
          d="M100 200 C170 150 220 254 290 208 C335 180 370 196 400 172 L400 246 C370 274 335 256 290 284 C220 330 170 226 100 278 Z"
          fill={c2}
        />
      );
    case 'spray': {
      const R = rng(7 + (d.primary.charCodeAt(2) || 0) + (d.secondary.charCodeAt(3) || 0));
      const out: ReactNode[] = [];
      for (let n = 0; n < 70; n++) {
        const x = 60 + R() * 380;
        const y = 50 + R() * 420;
        const r = 2 + R() ** 2.2 * 20;
        out.push(<circle key={`c${n}`} cx={x} cy={y} r={r} fill={c2} />);
        if (r > 9 && R() > 0.35)
          out.push(
            <rect
              key={`d${n}`}
              x={x - 1.8}
              y={y}
              width={3.6}
              height={14 + R() * 46}
              rx={1.8}
              fill={c2}
            />,
          );
      }
      return out;
    }
    default:
      return null;
  }
}

export function Crest({ c, x, y, s = 1 }: { c: KitCrest; x: number; y: number; s?: number }) {
  const shapes = {
    scudo: <path d="M-27 -30 H27 V3 Q27 25 0 35 Q-27 25 -27 3 Z" />,
    tondo: <circle r={31} />,
    rombo: <path d="M0 -36 L32 0 L0 36 L-32 0 Z" />,
    stendardo: <path d="M-25 -32 H25 V33 L0 21 L-25 33 Z" />,
  } as const;
  const text = c.text.slice(0, 4).toUpperCase();
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <g fill={c.bg} stroke={c.fg} strokeWidth={3.5} strokeLinejoin="round">
        {shapes[c.shape]}
      </g>
      <text
        y={c.shape === 'stendardo' ? 2 : 6}
        textAnchor="middle"
        fontFamily="Anton, sans-serif"
        fontSize={text.length > 3 ? 13 : 17}
        fill={c.fg}
        letterSpacing=".5"
      >
        {text}
      </text>
      {c.star && (
        <path
          d="M0 -50 L3.5 -42 L12 -42 L5 -37 L8 -29 L0 -34 L-8 -29 L-5 -37 L-12 -42 L-3.5 -42 Z"
          fill={c.bg}
          stroke={c.fg}
          strokeWidth={2}
        />
      )}
    </g>
  );
}

export interface KitArtProps {
  design: KitDesign;
  view?: 'front' | 'back' | 'shirt';
  sponsor?: string | null;
  maker?: string | null;
  /** Nome e numero sul retro. */
  player?: { name: string; no: number };
  /** Lettere dello stemma se la divisa non ne ha (sigla del club). */
  crestText?: string;
  /** Nasconde le forme libere (le disegna il tavolo da lavoro konva sopra). */
  hideDecals?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

function ShirtLayer({
  k,
  back,
  uid,
  sponsor,
  maker,
  player,
  hideDecals,
}: {
  k: ResolvedKit;
  back: boolean;
  uid: string;
  sponsor?: string | null;
  maker?: string | null;
  player?: { name: string; no: number };
  hideDecals?: boolean;
}) {
  const d = k.design;
  const g = geom(k, back);
  const clip = `${uid}clip`;
  const fade = `${uid}fade`;
  const tex = `${uid}tex`;
  const cc = d.collar;
  let sponsorEl: ReactNode = null;
  if (!back && sponsor) {
    const font = d.sponsorFont ?? 'block';
    const t = sponsor.slice(0, 22);
    const w =
      font === 'poster' ? 0.47 : font === 'pennarello' ? 0.66 : font === 'classico' ? 0.5 : 0.6;
    const fs = Math.min(font === 'pennarello' ? 36 : 48, 196 / (t.length * w));
    sponsorEl = (
      <text
        x={250}
        y={262 + fs * 0.34}
        textAnchor="middle"
        fontFamily={FONT_FAMILY[font]}
        fontWeight={800}
        fontSize={fs.toFixed(1)}
        fill={k.sponsorColor}
        transform={font === 'pennarello' ? 'rotate(-4 250 262)' : undefined}
      >
        {font === 'poster' ? t.toUpperCase() : t}
      </text>
    );
  }
  let backEl: ReactNode = null;
  if (back && player) {
    const name = player.name.toUpperCase();
    const nf = NUMBER_FONT_CSS[k.back.font];
    const nfs = Math.min(40, 330 / (Math.max(3, name.length) * 0.62));
    backEl = (
      <>
        {k.back.panel && (
          <rect x={160} y={150} width={180} height={200} rx={14} fill={k.back.panel} />
        )}
        <text
          x={250}
          y={118 + nfs * 0.36}
          textAnchor="middle"
          fontFamily={nf}
          fontWeight={800}
          fontSize={nfs.toFixed(1)}
          letterSpacing={2}
          fill={k.back.color}
          stroke={k.back.outline}
          strokeWidth={3}
          paintOrder="stroke"
        >
          {name}
        </text>
        <text
          x={250}
          y={k.back.font === 'poster' ? 330 : 338}
          textAnchor="middle"
          fontFamily={nf}
          fontWeight={800}
          fontSize={k.back.font === 'poster' ? 180 : 200}
          fill={k.back.color}
          stroke={k.back.outline}
          strokeWidth={9}
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {player.no}
        </text>
      </>
    );
  }
  return (
    <>
      <defs>
        <clipPath id={`${uid}torso`}>
          <path d={TORSO} />
        </clipPath>
        <clipPath id={clip}>
          <path d={g.body} />
        </clipPath>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".25" stopColor={d.secondary} stopOpacity={0} />
          <stop offset="1" stopColor={d.secondary} />
        </linearGradient>
        {d.texture && (
          <pattern id={tex} patternUnits="userSpaceOnUse" width={88} height={88}>
            <image href={d.texture} width={88} height={88} preserveAspectRatio="xMidYMid slice" />
          </pattern>
        )}
      </defs>
      {/* interno del colletto */}
      <path
        d={`M200 40 Q250 26 300 40 ${back ? 'Q250 54 200 40' : 'Q250 76 200 40'} Z`}
        fill={shade(d.primary, -0.35)}
      />
      {/* bordo adesivo bianco */}
      <path d={g.body} fill="#fff" stroke="#fff" strokeWidth={18} strokeLinejoin="round" />
      <g clipPath={`url(#${clip})`}>
        <rect width={500} height={520} fill={d.primary} />
        {patternLayer(d, k.accent, fade)}
        {d.texture && <rect width={500} height={520} fill={`url(#${tex})`} opacity={0.82} />}
        {!k.sleevesBody && (
          <>
            <path d={g.sl} fill={d.sleeves} />
            <path d={g.sr} fill={d.sleeves} />
          </>
        )}
        {k.cuffs && (
          <>
            <path d={g.cl} fill={k.cuffs} />
            <path d={g.cr} fill={k.cuffs} />
          </>
        )}
        <path
          d={`M147 72 L140 ${g.armY} M353 72 L360 ${g.armY}`}
          stroke="rgba(0,0,0,.25)"
          strokeWidth={2.5}
          fill="none"
        />
        <path d="M178 150 Q190 310 172 470" stroke="rgba(0,0,0,.10)" strokeWidth={14} fill="none" />
        <path d="M325 160 Q312 320 330 470" stroke="rgba(0,0,0,.08)" strokeWidth={12} fill="none" />
        <path
          d="M215 90 Q206 200 222 300"
          stroke="rgba(255,255,255,.10)"
          strokeWidth={10}
          fill="none"
        />
        <g clipPath={`url(#${uid}torso)`}>
          {!back &&
            !hideDecals &&
            (d.decals ?? []).map((dc, i) => (
              <g
                // biome-ignore lint/suspicious/noArrayIndexKey: l'indice È l'identità della forma
                key={i}
                transform={`translate(${DECAL_MAP.x(dc.x)} ${DECAL_MAP.y(dc.y)}) rotate(${dc.rot ?? 0}) scale(${dc.scale * DECAL_MAP.scale})`}
              >
                {dc.shape === 'testo' ? (
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={7}
                    fontWeight={700}
                    fill={dc.color}
                    style={{ fontFamily: FONT_FAMILY[dc.font ?? 'block'] }}
                  >
                    {(dc.text ?? 'TESTO').slice(0, MAX_TEXT_LEN)}
                  </text>
                ) : dc.shape === 'logo' ? (
                  dc.image && (
                    <image
                      href={dc.image}
                      x={-8}
                      y={-8}
                      width={16}
                      height={16}
                      preserveAspectRatio="xMidYMid meet"
                    />
                  )
                ) : (
                  <path d={DECAL_D[dc.shape]} fill={dc.color} />
                )}
              </g>
            ))}
        </g>
        {sponsorEl}
        {!back && maker && (
          <g transform="translate(184 128)">
            <path
              d={makerGlyphOf(maker)}
              transform="scale(6)"
              fill={k.sponsorColor}
              fillRule="evenodd"
            />
            <text
              y={30}
              textAnchor="middle"
              fontSize={Math.min(13, Math.max(8, 120 / maker.slice(0, 14).length))}
              fontWeight={700}
              fill={k.sponsorColor}
              style={{ fontFamily: FONT_FAMILY[makerFontOf(maker)] }}
            >
              {maker.slice(0, 14)}
            </text>
          </g>
        )}
        {!back && <Crest c={k.crest} x={318} y={130} s={0.92} />}
        {backEl}
      </g>
      {/* colletto */}
      {back ? (
        <path
          d="M200 40 Q250 54 300 40"
          fill="none"
          stroke={cc}
          strokeWidth={12}
          strokeLinecap="round"
        />
      ) : k.collarCut === 'v' ? (
        <path
          d="M200 40 L250 102 L300 40"
          fill="none"
          stroke={cc}
          strokeWidth={13}
          strokeLinejoin="miter"
          strokeLinecap="round"
        />
      ) : k.collarCut === 'polo' ? (
        <>
          <path d="M250 66 L250 128" stroke={shade(d.primary, -0.3)} strokeWidth={4} />
          <circle cx={250} cy={90} r={4} fill={cc} />
          <circle cx={250} cy={112} r={4} fill={cc} />
          <path
            d="M196 34 L250 66 L222 104 Z"
            fill={cc}
            stroke={INK}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <path
            d="M304 34 L250 66 L278 104 Z"
            fill={cc}
            stroke={INK}
            strokeWidth={4}
            strokeLinejoin="round"
          />
        </>
      ) : k.collarCut === 'retro' ? (
        <path
          d="M196 30 Q250 60 304 30 L302 48 Q250 82 198 48 Z"
          fill={cc}
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M200 40 Q250 72 300 40"
          fill="none"
          stroke={cc}
          strokeWidth={13}
          strokeLinecap="round"
        />
      )}
      <path d={g.body} fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    </>
  );
}

const SHORTS = 'M150 500 L350 500 L368 640 L262 646 L250 590 L238 646 L132 640 Z';
const SOCK = 'M0 668 H56 V782 Q56 800 38 800 H18 Q0 800 0 782 Z';

export function KitArt({
  design,
  view = 'front',
  sponsor,
  maker,
  player,
  crestText = '',
  hideDecals,
  className,
  style,
}: KitArtProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = resolveKit(design, crestText);
  const back = view === 'back';
  if (view === 'shirt') {
    return (
      <svg viewBox="0 0 500 500" role="img" aria-label="Maglia" className={className} style={style}>
        <ShirtLayer k={k} back={false} uid={uid} maker={maker} />
      </svg>
    );
  }
  const s = k.shorts;
  const so = k.socks;
  const sock = (x: number) => (
    <g transform={`translate(${x} 0)`}>
      <path d={SOCK} fill="#fff" stroke="#fff" strokeWidth={16} strokeLinejoin="round" />
      <path d={SOCK} fill={so.color} />
      {so.hoops && (
        <>
          <rect x={0} y={690} width={56} height={13} fill={so.hoops} />
          <rect x={0} y={712} width={56} height={13} fill={so.hoops} />
        </>
      )}
      <rect x={0} y={668} width={56} height={12} fill={shade(so.color, -0.25)} />
      <path d={SOCK} fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
    </g>
  );
  return (
    <svg
      viewBox="-6 10 512 806"
      role="img"
      aria-label={`Divisa vista ${back ? 'da dietro' : 'di fronte'}`}
      className={className}
      style={style}
    >
      <ShirtLayer
        k={k}
        back={back}
        uid={uid}
        sponsor={sponsor}
        maker={maker}
        player={player}
        hideDecals={hideDecals}
      />
      <g transform="translate(0 -10)">
        <path d={SHORTS} fill="#fff" stroke="#fff" strokeWidth={18} strokeLinejoin="round" />
        <path d={SHORTS} fill={s.color} />
        <path
          d="M150 500 L163 500 L146 641 L132 640 Z M350 500 L337 500 L354 641 L368 640 Z"
          fill={s.trim}
        />
        <rect x={150} y={500} width={200} height={12} fill={shade(s.color, -0.25)} />
        {!back && <Crest c={{ ...k.crest, star: false }} x={188} y={610} s={0.42} />}
        <path d={SHORTS} fill="none" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
      </g>
      {sock(176)}
      {sock(268)}
    </svg>
  );
}
