/**
 * ATELIER DELLE DIVISE (MODULE_STADIUM §3.4, punto E — richiesta utente): editor
 * della maglia con anteprima SVG viva, trama caricata da file locale (ridotta e
 * compressa nel salvataggio), proposte dello sponsor tecnico, lancio col verdetto
 * della piazza e archivio delle annate da rievocare.
 */

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { KitDecal, KitDesign, KitFont, KitPattern, KitStyle } from '../../src/core/types';
import { ColorField } from './ColorField';
import { Help } from './Help';
import { Ic } from './Ic';
import { KitEditor } from './KitEditor';
import { type GameSession, kitAtelierView, kitFidelity, launchKit } from './game';
import {
  DECAL_D,
  DECAL_LABEL,
  FONT_FAMILY,
  FONT_LABEL,
  GEOM_SHAPES,
  type GeomShape,
  MAX_DECALS,
  MAX_LOGOS,
  MAX_TEXT_LEN,
} from './kitShapes';
import { contrastRatio, kitSuggestions } from './palette';
import { Bottoms, KitSticker, Splat, curvaLine } from './pop';

const PATTERN_LABEL: Record<KitPattern, string> = {
  tinta: 'Tinta unita',
  palato: 'Strisce larghe',
  palatoSottile: 'Strisce sottili',
  fasciato: 'Fasciato',
  fasciaUnica: 'Fascia unica',
  sash: 'Sash',
  bandaSottile: 'Banda sottile',
  mezzo: 'Mezzo',
  quarti: 'Quarti',
  croce: 'Croce',
  scacchi: 'Scacchi',
  rombi: 'Rombi',
  vstorica: 'V storica',
  sfumato: 'Sfumato',
  spallato: 'Spallato ’98',
  palaCentrale: 'Striscia centrale',
  gessato: 'Gessato',
  cerchiato: 'Cerchiato',
  diagonaleDoppia: 'Doppia diagonale',
  metaOrizzontale: 'Metà orizzontale',
  geometrico90: 'Geometrico ’90',
  saetta: 'Saetta ’91',
  onda: 'Onda',
  doppiaV: 'Doppia V',
};

const STYLE_LABEL: Record<KitStyle, string> = {
  storico: 'Storico',
  creativo: 'Creativo',
  moderno: 'Moderno',
};

/** Etichetta per il pannello della forma selezionata (geometrie + testo/logo). */
const decalName = (dc: KitDecal): string =>
  dc.shape === 'testo' ? 'Scritta' : dc.shape === 'logo' ? 'Logo' : DECAL_LABEL[dc.shape];

/**
 * La maglia 2D "da album" (richiesta utente: come le maglie di fantacalcio.it):
 * vista frontale piatta, sagoma classica con maniche a 45°, colori netti, collo
 * tondo col bordino, polsini, contorno pulito e un velo di lucido verticale.
 */
/** Glifi del marchio tecnico (centrati in 0,0, ~4 unità): scelto via hash dal nome. */
const MAKER_GLYPHS = [
  'M-2.2,1.4 L0,-1.4 L2.2,1.4 L1.1,1.4 L0,0 L-1.1,1.4 Z', // chevron
  'M0,-1.8 L1.8,0 L0,1.8 L-1.8,0 Z', // rombo
  'M-0.4,-1.8 L1.2,-1.8 L0.2,-0.2 L1.4,-0.2 L-1.2,1.8 L-0.3,0.3 L-1.4,0.3 Z', // saetta
  'M0,-1.7 A1.7,1.7 0 1,0 0.001,-1.7 Z M0,-0.7 A0.7,0.7 0 1,1 0.001,-0.7 Z', // anello
  'M-2,0.6 Q-1,-1 0,0 Q1,1 2,-0.6 L2,0.4 Q1,1.8 0,0.9 Q-1,0 -2,1.6 Z', // onda
  'M0,-1.7 L1.9,1.3 L-1.9,1.3 Z', // triangolo
] as const;

const makerGlyphOf = (name: string): string => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return MAKER_GLYPHS[h % MAKER_GLYPHS.length] ?? MAKER_GLYPHS[0];
};

/** Il carattere del marchio tecnico è IDENTITÀ del brand: deterministico dal nome. */
const MAKER_FONTS: readonly KitFont[] = ['block', 'serif', 'impatto', 'mono', 'morbido'];
const makerFontOf = (name: string): KitFont => {
  let h = 7;
  for (let i = 0; i < name.length; i++) h = (h * 37 + name.charCodeAt(i)) >>> 0;
  return MAKER_FONTS[h % MAKER_FONTS.length] ?? 'block';
};

export function KitShirt({
  design,
  size = 96,
  sponsor,
  maker,
  selectedDecal = null,
}: {
  design: KitDesign;
  size?: number;
  sponsor?: string | null;
  /** Sponsor tecnico (kit maker): marchio piccolo sul petto destro. */
  maker?: string | null;
  /** Editor: indice della forma selezionata (anello tratteggiato attorno). */
  selectedDecal?: number | null;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (k: string) => `kit-${k}-${uid}`;
  const d = design;

  // Sagoma classica (viewBox 100×92): spalle, maniche corte in giù, corpo, orlo.
  const shirt =
    'M34,5 C38,12 62,12 66,5 L79,10 L97,30 C98,31.5 98,33 97,34.5 L89,44 ' +
    'C88,45.2 86.5,45.4 85.2,44.6 L75,38 L75,81 C75,85 72,87 68,87 L32,87 ' +
    'C28,87 25,85 25,81 L25,38 L14.8,44.6 C13.5,45.4 12,45.2 11,44 L3,34.5 ' +
    'C2,33 2,31.5 3,30 L21,10 Z';
  // Corpo (senza maniche): dove vivono pattern, trama e sponsor.
  const body = 'M25,10 L75,10 L75,81 C75,85 72,87 68,87 L32,87 C28,87 25,85 25,81 Z';
  const sleeveL = 'M25,9 L25,40 L13,47 L1,32.5 L21,9 Z';
  const sleeveR = 'M75,9 L75,40 L87,47 L99,32.5 L79,9 Z';

  return (
    <svg
      width={size}
      height={(size * 92) / 100}
      viewBox="0 0 100 92"
      role="img"
      aria-label="anteprima divisa"
    >
      <defs>
        <clipPath id={id('shirt')}>
          <path d={shirt} />
        </clipPath>
        <clipPath id={id('body')}>
          <path d={body} />
        </clipPath>
        {/* Velo di lucido: appena percettibile, come le figurine stampate. */}
        <linearGradient id={id('gloss')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.16" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.02" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.10" />
        </linearGradient>
        {/* Sfumato moderno: dal colore-corpo al dettaglio, dall'alto in giù. */}
        <linearGradient id={id('fade')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0.15" stopColor={d.primary} />
          <stop offset="0.95" stopColor={d.secondary} />
        </linearGradient>
        {d.texture && (
          <pattern id={id('tex')} patternUnits="userSpaceOnUse" width="20" height="20">
            <image href={d.texture} width="20" height="20" preserveAspectRatio="xMidYMid slice" />
          </pattern>
        )}
      </defs>

      <g clipPath={`url(#${id('shirt')})`}>
        {/* Maniche */}
        <path d={sleeveL} fill={d.sleeves} />
        <path d={sleeveR} fill={d.sleeves} />
        {/* Polsini */}
        <path d="M13.5,47.5 L1,32 L-1,34.5 L11,49.5 Z" fill={d.collar} />
        <path d="M86.5,47.5 L99,32 L101,34.5 L89,49.5 Z" fill={d.collar} />
        <path d="M14,46.5 L2,31.7" stroke="#00000033" strokeWidth="0.8" fill="none" />
        <path d="M86,46.5 L98,31.7" stroke="#00000033" strokeWidth="0.8" fill="none" />

        {/* Corpo + pattern */}
        <path d={body} fill={d.primary} />
        <g clipPath={`url(#${id('body')})`}>
          {d.pattern === 'palato' &&
            [30, 50, 70].map((x) => (
              <rect key={x} x={x - 5} y={5} width={10} height={85} fill={d.secondary} />
            ))}
          {d.pattern === 'palatoSottile' &&
            [27.5, 36.5, 45.5, 54.5, 63.5, 72.5].map((x) => (
              <rect key={x} x={x - 2.25} y={5} width={4.5} height={85} fill={d.secondary} />
            ))}
          {d.pattern === 'fasciato' &&
            [16, 36, 56, 76].map((y) => (
              <rect key={y} x={20} y={y} width={60} height={10} fill={d.secondary} />
            ))}
          {d.pattern === 'fasciaUnica' && (
            <>
              <rect x={20} y={33} width={60} height={14} fill={d.secondary} />
              <rect x={20} y={31} width={60} height={1.4} fill={d.collar} />
              <rect x={20} y={47.6} width={60} height={1.4} fill={d.collar} />
            </>
          )}
          {d.pattern === 'sash' && (
            <path d="M25,8 L41,8 L75,64 L75,80 L59,80 L25,24 Z" fill={d.secondary} />
          )}
          {d.pattern === 'bandaSottile' && (
            <path d="M25,14 L34,9 L75,66 L75,78 L66,78 L25,24 Z" fill={d.secondary} />
          )}
          {d.pattern === 'mezzo' && <rect x={50} y={5} width={30} height={85} fill={d.secondary} />}
          {d.pattern === 'quarti' && (
            <>
              <rect x={50} y={5} width={30} height={43} fill={d.secondary} />
              <rect x={20} y={48} width={30} height={42} fill={d.secondary} />
            </>
          )}
          {d.pattern === 'croce' && (
            <>
              <rect x={45} y={5} width={10} height={85} fill={d.secondary} />
              <rect x={20} y={34} width={60} height={10} fill={d.secondary} />
            </>
          )}
          {d.pattern === 'rombi' &&
            [0, 1, 2, 3, 4, 5].flatMap((r) =>
              [0, 1, 2, 3].map((c) => {
                const cx = 25 + c * 16.7 + (r % 2 === 0 ? 0 : 8.35);
                const cy = 12 + r * 14;
                return (
                  <path
                    key={`${r}-${c}`}
                    d={`M${cx},${cy - 8} L${cx + 8.35}, ${cy} L${cx},${cy + 8} L${cx - 8.35},${cy} Z`}
                    fill={d.secondary}
                  />
                );
              }),
            )}
          {d.pattern === 'sfumato' && (
            <rect x={20} y={5} width={60} height={85} fill={`url(#${id('fade')})`} />
          )}
          {d.pattern === 'spallato' && (
            /* il carré alla Lazio-Umbro '98: spalle e alto petto, orlo curvo */
            <path d="M20,5 L80,5 L80,19 C62,26.5 38,26.5 20,19 Z" fill={d.secondary} />
          )}
          {d.pattern === 'palaCentrale' && (
            <>
              <rect x={41} y={5} width={18} height={85} fill={d.secondary} />
              <rect x={49} y={5} width={2} height={85} fill={d.collar} />
            </>
          )}
          {d.pattern === 'gessato' &&
            [28, 34, 40, 46, 52, 58, 64, 70].map((x) => (
              <rect key={x} x={x} y={5} width={1.3} height={85} fill={d.secondary} />
            ))}
          {d.pattern === 'cerchiato' &&
            [13, 21, 29, 37, 45, 53, 61, 69, 77, 85].map((y) => (
              <rect key={y} x={20} y={y} width={60} height={3} fill={d.secondary} />
            ))}
          {d.pattern === 'diagonaleDoppia' && (
            /* stessa pendenza per entrambe: parallele vere */
            <>
              <path d="M25,8 L75,70 L75,77 L25,15 Z" fill={d.secondary} />
              <path d="M25,24 L75,86 L75,93 L25,31 Z" fill={d.secondary} />
            </>
          )}
          {d.pattern === 'metaOrizzontale' && (
            <rect x={20} y={48} width={60} height={42} fill={d.secondary} />
          )}
          {d.pattern === 'geometrico90' && (
            /* i tre nastri obliqui sul petto, alla Germania '90 */
            <>
              <path d="M20,38 L80,20 L80,27 L20,45 Z" fill={d.secondary} />
              <path d="M20,50 L80,32 L80,39 L20,57 Z" fill={d.collar} />
              <path d="M20,62 L80,44 L80,51 L20,69 Z" fill={d.secondary} />
            </>
          )}
          {d.pattern === 'saetta' && (
            <path
              d="M20,40 L34,31 L46,41 L61,29 L71,38 L80,32 L80,42 L71,48 L61,39 L46,51 L34,41 L20,50 Z"
              fill={d.secondary}
            />
          )}
          {d.pattern === 'onda' && (
            <path
              d="M20,36 C34,27 44,45 58,37 C67,32 74,35 80,30 L80,43 C74,48 67,45 58,50 C44,58 34,40 20,49 Z"
              fill={d.secondary}
            />
          )}
          {d.pattern === 'doppiaV' && (
            <>
              <path d="M25,13 L50,30 L75,13 L75,21 L50,38 L25,21 Z" fill={d.secondary} />
              <path d="M25,31 L50,48 L75,31 L75,39 L50,56 L25,39 Z" fill={d.secondary} />
            </>
          )}
          {d.pattern === 'scacchi' &&
            [0, 1, 2, 3, 4, 5, 6].flatMap((r) =>
              [0, 1, 2, 3, 4].map((c) =>
                (r + c) % 2 === 0 ? (
                  <rect
                    key={`${r}-${c}`}
                    x={25 + c * 10}
                    y={10 + r * 11}
                    width={10}
                    height={11}
                    fill={d.secondary}
                  />
                ) : null,
              ),
            )}
          {d.pattern === 'vstorica' && (
            <path d="M25,16 L50,34 L75,16 L75,28 L50,46 L25,28 Z" fill={d.secondary} />
          )}
          {d.texture && (
            <rect x={20} y={5} width={60} height={85} fill={`url(#${id('tex')})`} opacity={0.82} />
          )}
          {/* Forme, scritte e loghi piazzati dall'utente (sopra pattern e trama) */}
          {(d.decals ?? []).map((dc, i) => (
            <g
              // biome-ignore lint/suspicious/noArrayIndexKey: l'indice È l'identità della forma
              key={i}
              transform={`translate(${dc.x},${dc.y}) rotate(${dc.rot ?? 0}) scale(${dc.scale})`}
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
              {selectedDecal === i && (
                <circle
                  r={8.5}
                  fill="none"
                  stroke="#ffffff"
                  strokeWidth={0.9 / dc.scale}
                  strokeDasharray="2 1.6"
                  opacity={0.95}
                />
              )}
            </g>
          ))}
          {/* cuciture laterali del corpo */}
          <path d="M25.7,12 L25.7,86 M74.3,12 L74.3,86" stroke="#00000022" strokeWidth="0.8" />
        </g>

        {/* Sponsor sul petto (colore suo, MODULE_STADIUM E-ter; default il colletto).
            AUTO-FIT: i nomi lunghi stringono il carattere e si comprimono alla
            larghezza del petto (textLength) invece di venire tagliati. */}
        {sponsor && (
          <text
            x={50}
            y={44}
            textAnchor="middle"
            fontSize={Math.min(8, Math.max(3.2, 70 / sponsor.slice(0, 20).length))}
            fontWeight="800"
            fill={d.sponsorColor ?? d.collar}
            stroke="#00000040"
            strokeWidth="0.35"
            textLength={sponsor.length >= 9 ? 46 : undefined}
            lengthAdjust="spacingAndGlyphs"
            style={{
              fontFamily: FONT_FAMILY[d.sponsorFont ?? 'block'],
              letterSpacing: '0.3px',
            }}
          >
            {sponsor.slice(0, 20)}
          </text>
        )}

        {/* Marchio dello sponsor tecnico: petto destro, glifo+sigla (E-ter) */}
        {maker && (
          <g transform="translate(64,18.5)" opacity={0.92}>
            <path
              d={makerGlyphOf(maker)}
              fill={d.sponsorColor ?? d.collar}
              fillRule="evenodd"
              stroke="#00000033"
              strokeWidth="0.2"
            />
            <text
              y={4.6}
              textAnchor="middle"
              fontSize={Math.min(2.6, Math.max(1.4, 24 / maker.slice(0, 14).length))}
              fontWeight="700"
              fill={d.sponsorColor ?? d.collar}
              stroke="#00000030"
              strokeWidth="0.12"
              textLength={maker.length >= 10 ? 16.5 : undefined}
              lengthAdjust="spacingAndGlyphs"
              style={{ fontFamily: FONT_FAMILY[makerFontOf(maker)], letterSpacing: '0.15px' }}
            >
              {maker.slice(0, 14)}
            </text>
          </g>
        )}

        {/* Lucido su tutta la maglia */}
        <path d={shirt} fill={`url(#${id('gloss')})`} />
      </g>

      {/* Collo tondo col bordino */}
      <path d="M34,5 C38,12 62,12 66,5 L62.5,3.2 C58,8.6 42,8.6 37.5,3.2 Z" fill={d.collar} />
      <path
        d="M35.8,4.5 C40,10.4 60,10.4 64.2,4.5"
        fill="none"
        stroke="#00000040"
        strokeWidth="0.8"
      />

      {/* Contorno netto, da figurina */}
      <path
        d={shirt}
        fill="none"
        stroke="#1c1917"
        strokeWidth="1.6"
        strokeLinejoin="round"
        opacity="0.85"
      />
    </svg>
  );
}

export function KitAtelier({ session, accent }: { session: GameSession; accent: string }) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const v = kitAtelierView(session);

  const [design, setDesign] = useState<KitDesign>(() => ({
    pattern: 'palato',
    primary: v.identity.primary,
    secondary: v.identity.secondary,
    sleeves: v.identity.primary,
    collar: v.identity.secondary,
    style: 'moderno',
    origin: 'utente',
  }));
  const patch = (p: Partial<KitDesign>) =>
    setDesign((d) => ({ ...d, ...p, origin: 'utente', sourceYear: undefined }));

  // ---- L'editor libero (react-konva): selezione, livelli, aggiunte ----
  const [selDecal, setSelDecal] = useState<number | null>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const updDecal = (i: number, p: Partial<KitDecal>) =>
    setDesign((d) => ({
      ...d,
      origin: 'utente',
      sourceYear: undefined,
      decals: (d.decals ?? []).map((dc, j) => (j === i ? { ...dc, ...p } : dc)),
    }));
  const delDecal = (i: number) => {
    setSelDecal(null);
    setDesign((d) => ({
      ...d,
      origin: 'utente',
      sourceYear: undefined,
      decals: (d.decals ?? []).filter((_, j) => j !== i),
    }));
  };
  const pushDecal = (dc: KitDecal) => {
    if ((design.decals ?? []).length >= MAX_DECALS) return;
    setDesign((d) => ({
      ...d,
      origin: 'utente',
      sourceYear: undefined,
      decals: [...(d.decals ?? []), dc],
    }));
    setSelDecal((design.decals ?? []).length);
  };
  const addDecal = (shape: GeomShape) =>
    pushDecal({ shape, x: 50, y: 40, scale: 1, rot: 0, color: design.collar });
  const addText = () =>
    pushDecal({
      shape: 'testo',
      text: 'FORZA',
      font: 'block',
      x: 50,
      y: 30,
      scale: 1,
      rot: 0,
      color: design.collar,
    });
  /** L'indice È lo z-order: ↑/↓ scambiano i livelli. */
  const moveDecal = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    const decals = design.decals ?? [];
    if (j < 0 || j >= decals.length) return;
    setDesign((d) => {
      const next = [...(d.decals ?? [])];
      const a = next[i];
      const b = next[j];
      if (!a || !b) return d;
      next[i] = b;
      next[j] = a;
      return { ...d, origin: 'utente', sourceYear: undefined, decals: next };
    });
    setSelDecal(j);
  };
  /** Logo da file: validato, ridotto a ≤128px conservando l'alpha (PNG nel save). */
  const onLogo = (file: File) => {
    const logos = (design.decals ?? []).filter((dc) => dc.shape === 'logo').length;
    if (logos >= MAX_LOGOS) {
      setMsg(`Massimo ${MAX_LOGOS} loghi per maglia.`);
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setMsg('Formato non supportato: usa PNG, JPEG o WebP.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMsg('File troppo grande: massimo 2 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setMsg('Impossibile leggere il file.');
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => setMsg("L'immagine non si riesce a decodificare.");
      img.onload = () => {
        const max = 128;
        const ratio = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const g = canvas.getContext('2d');
        if (!g) return;
        g.drawImage(img, 0, 0, canvas.width, canvas.height);
        pushDecal({
          shape: 'logo',
          image: canvas.toDataURL('image/png'),
          x: 62,
          y: 24,
          scale: 1,
          rot: 0,
          color: design.collar,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };
  const curDecal = selDecal !== null ? (design.decals ?? [])[selDecal] : undefined;

  const fidelity = kitFidelity(session, design);
  const fidelityLabel =
    fidelity >= 0.75
      ? 'fedele ai colori sociali'
      : fidelity >= 0.35
        ? 'interpretazione libera'
        : 'rottura totale';

  /** Trama da file locale: validata, CROP centrale a 96px, compressa (va nel save). */
  const onTexture = (file: File) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setMsg('Formato non supportato: usa PNG, JPEG o WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setMsg('File troppo grande: massimo 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setMsg('Impossibile leggere il file.');
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => setMsg("L'immagine non si riesce a decodificare.");
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 96;
        canvas.height = 96;
        const g = canvas.getContext('2d');
        if (!g) return;
        // Crop centrale quadrato: niente deformazioni sulle immagini larghe/alte.
        const side = Math.min(img.width, img.height);
        g.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 96, 96);
        // Una trama nuova non è più una "rievocazione": torna una maglia dell'utente.
        setDesign((d) => ({
          ...d,
          texture: canvas.toDataURL('image/jpeg', 0.72),
          origin: 'utente',
          sourceYear: undefined,
        }));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  // Funzione di render, NON componente (lezione storica: un componente definito nel
  // render cambia identità a ogni colore e il picker si smonta). Suggerimenti:
  // colori sociali + armonie del CORPO attuale (palette.ts).
  const suggestions = kitSuggestions(design.primary, v.identity);
  const colorInput = (
    label: string,
    k: 'primary' | 'secondary' | 'sleeves' | 'collar' | 'sponsorColor',
  ) => (
    <ColorField
      label={label}
      value={design[k] ?? design.collar}
      onChange={(c) => patch({ [k]: c })}
      suggestions={suggestions}
      pop
    />
  );
  const lowContrast =
    design.pattern !== 'tinta' && contrastRatio(design.primary, design.secondary) < 1.35;
  const sponsorLowContrast =
    (v.sponsorName !== null || v.makerName !== null) &&
    contrastRatio(design.sponsorColor ?? design.collar, design.primary) < 1.35;

  // ---- Fase A, stile «curva pop» (MODULE_UI §14): schede e presentazione ----
  const [tab, setTab] = useState<'colori' | 'sponsor' | 'trama'>('colori');
  const [show, setShow] = useState<{ design: KitDesign; text: string; pct: number } | null>(null);
  const season = `${session.year}/${String(session.year + 1).slice(2)}`;
  const doLaunch = () => {
    const launched = design;
    const text = launchKit(session, launched);
    setMsg(text);
    refresh();
    const after = kitAtelierView(session);
    if (after.launched && after.current)
      setShow({ design: launched, text, pct: after.current.verdictPct });
  };
  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setShow(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [show]);

  const warn = (text: string) => (
    <p className="flex items-start gap-2 rounded-lg border-2 border-[#141414] bg-white px-2.5 py-1.5 text-sm">
      <i
        className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-[13px] font-black not-italic text-white"
        style={{ background: '#b88400' }}
      >
        !
      </i>
      {text}
    </p>
  );
  const TABS = [
    ['colori', 'Colori e motivo'],
    ['sponsor', 'Sponsor e stile'],
    ['trama', 'Trama e forme'],
  ] as const;

  return (
    <div className="pop space-y-7">
      {/* ---- Testata: il magazzino e la figurina della maglia dell'anno ---- */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="pop-h text-[40px]">Il magazzino divise</h2>
          <p className="mt-2 max-w-[62ch] text-[15px] font-semibold text-[#3f3b33]">
            Disegna la maglia {season}. Lo sponsor tecnico porta i suoi bozzetti, l’archivio ti
            ricorda le annate: quando la lanci, la curva dice la sua e il merchandising incassa.
          </p>
        </div>
        <div className="pop-fig" style={{ cursor: 'default' }}>
          <KitShirt
            design={v.current && v.launched ? v.current.design : design}
            size={54}
            maker={v.makerName}
          />
          <b className="font-[Anton] text-base tracking-wide">Maglia {season}</b>
          <small className="text-xs text-[#4a463e]">
            {v.launched ? 'In vendita' : 'In lavorazione'}
          </small>
        </div>
      </div>

      {v.launched && v.current ? (
        /* ---- Già lanciata: la maglia sul seggiolino e il parere della curva ---- */
        <div className="grid items-start gap-7 lg:grid-cols-2">
          <section className="pop-seat flex flex-col items-center gap-3 pb-12 pt-6">
            <span className="pop-label" style={{ color: '#f1e9d6' }}>
              La maglia {season} è in vendita
            </span>
            <KitSticker
              design={v.current.design}
              size={250}
              sponsor={v.sponsorName}
              maker={v.makerName}
            />
          </section>
          <section className="pop-card">
            <h3 className="pop-h text-[26px]">Il parere della curva</h3>
            <p className="pop-quote mt-4 text-[32px]">“{curvaLine(v.current.verdictPct)}”</p>
            <small className="text-sm text-[#4a463e]">
              Un abbonato della curva, appena vista la maglia
            </small>
            <p className="mt-4 text-[15px]">
              Stile {STYLE_LABEL[v.current.design.style].toLowerCase()} · verdetto della piazza{' '}
              <b>{v.current.verdictPct}/100</b>. La prossima maglia si disegna in estate.
            </p>
          </section>
        </div>
      ) : (
        /* ---- In lavorazione: il seggiolino col banco di lavoro + l'editor ---- */
        <div className="grid items-start gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.08fr)]">
          <section className="pop-seat flex flex-col items-center gap-2 pb-14 pt-5">
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <span className="font-[Anton] text-xl tracking-wide" style={{ color: '#f1e9d6' }}>
                Maglia <span style={{ color: '#f2c230' }}>{season}</span>
              </span>
              <span
                className="pop-tag rounded-md px-2 py-0.5 text-sm"
                style={{
                  background:
                    fidelity >= 0.75 ? '#f2c230' : fidelity >= 0.35 ? '#f1e9d6' : '#c9301f',
                  color: fidelity < 0.35 ? '#fff' : '#141414',
                  transform: 'rotate(-2deg)',
                }}
              >
                {fidelityLabel}
              </span>
            </div>
            {/* Tavolo da lavoro: maglia SVG sotto, editor konva sopra (stesse unità) */}
            <div
              className="relative mt-1 inline-block"
              style={{ width: 250, height: 230, touchAction: 'none' }}
            >
              <div className="pop-sticker">
                <KitShirt
                  design={{ ...design, decals: [] }}
                  size={250}
                  sponsor={v.sponsorName}
                  maker={v.makerName}
                />
              </div>
              <div className="absolute inset-0">
                <KitEditor
                  decals={design.decals ?? []}
                  selected={selDecal}
                  onSelect={setSelDecal}
                  onChange={updDecal}
                  onDelete={delDecal}
                  size={250}
                  accent={accent}
                />
              </div>
            </div>
            <div className="pop-sticker" style={{ marginTop: -10 }}>
              <Bottoms design={design} width={150} />
            </div>
            {design.origin === 'rievocazione' && design.sourceYear !== undefined && (
              <span className="pop-tag text-sm" style={{ color: '#f2c230' }}>
                rievocazione {design.sourceYear}
              </span>
            )}
            <button type="button" onClick={doLaunch} className="pop-btn y mt-3">
              <Ic name="rocket_launch" /> Lancia la maglia {season}
            </button>
          </section>

          <section className="pop-card">
            <div className="mb-4 flex flex-wrap gap-1.5" role="tablist">
              {TABS.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className="pop-tab"
                >
                  {label}
                </button>
              ))}
            </div>

            {tab === 'colori' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-x-5 gap-y-2">
                  {colorInput('Corpo', 'primary')}
                  {colorInput('Dettaglio', 'secondary')}
                  {colorInput('Maniche', 'sleeves')}
                  {colorInput('Colletto', 'collar')}
                </div>
                {lowContrast &&
                  warn('Corpo e dettaglio sono quasi uguali: il motivo si vedrà poco.')}
                <div>
                  <div className="pop-label mb-2">Motivo</div>
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(82px,1fr))] gap-2">
                    {(Object.keys(PATTERN_LABEL) as KitPattern[]).map((p) => (
                      <button
                        key={p}
                        type="button"
                        aria-pressed={design.pattern === p}
                        onClick={() => patch({ pattern: p })}
                        className="grid justify-items-center gap-0.5 rounded-[10px] border-[3px] border-[#141414] px-1 pb-1 pt-1.5 text-[12px] font-bold leading-tight"
                        style={{
                          background: design.pattern === p ? '#f2c230' : '#fff',
                          boxShadow: design.pattern === p ? '3px 3px 0 #141414' : undefined,
                        }}
                      >
                        <KitShirt
                          design={{ ...design, pattern: p, decals: [], texture: undefined }}
                          size={52}
                        />
                        {PATTERN_LABEL[p]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'sponsor' && (
              <div className="space-y-4">
                {(v.sponsorName || v.makerName) && (
                  <div className="grid grid-cols-2 gap-x-5">
                    {colorInput('Colore dello sponsor', 'sponsorColor')}
                  </div>
                )}
                {sponsorLowContrast &&
                  warn('La scritta dello sponsor si confonde col corpo: si leggerà poco.')}
                {v.sponsorName ? (
                  <div>
                    <div className="pop-label mb-2">
                      Carattere dello sponsor
                      <Help text="Il carattere della scritta sul petto: scegli quello che somiglia al marchio vero dello sponsor — il corsivo della cola, il serif del lusso, l'impatto delle compagnie aeree." />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(Object.keys(FONT_LABEL) as KitFont[]).map((f) => (
                        <button
                          key={f}
                          type="button"
                          aria-pressed={(design.sponsorFont ?? 'block') === f}
                          onClick={() => patch({ sponsorFont: f })}
                          className="pop-chip"
                          style={{ fontFamily: FONT_FAMILY[f] }}
                        >
                          {FONT_LABEL[f]}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-[15px] text-[#3f3b33]">
                    Nessuno sponsor di maglia per ora: il petto resta libero.
                  </p>
                )}
                <div>
                  <div className="pop-label mb-2">
                    Stile
                    <Help text="Lo stile guida il marketing: STORICO parla alla curva (premia la fedeltà ai colori, commuove dopo un'annata felice), MODERNO viaggia (vende di più sui mercati esteri), CREATIVO è una scommessa — capolavoro o fischi." />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(Object.keys(STYLE_LABEL) as KitStyle[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        aria-pressed={design.style === st}
                        onClick={() => patch({ style: st })}
                        className="pop-chip"
                      >
                        {STYLE_LABEL[st]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'trama' && (
              <div className="space-y-4">
                <div>
                  <div className="pop-label mb-2">
                    Trama del corpo
                    <Help text="Scegli un'immagine dal tuo computer: viene ridotta a 96px e compressa (resta piccola nel salvataggio) e diventa la trama del corpo maglia." />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onTexture(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => fileRef.current?.click()}
                      className="pop-btn"
                    >
                      <Ic name="texture" /> Carica trama da file
                    </button>
                    {design.texture && (
                      <button
                        type="button"
                        onClick={() => setDesign((d) => ({ ...d, texture: undefined }))}
                        className="pop-chip"
                      >
                        Togli la trama
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <div className="pop-label mb-2">
                    Forme, scritte e loghi
                    <Help text="Clicca per aggiungere una forma, una SCRITTA o un LOGO da file, poi lavorali sulla maglia: trascina per spostare, MANIGLIE agli angoli per scalare, maniglia in alto per ruotare, Canc per eliminare, Esc per deselezionare. La riga x=50 è la guida di centratura. L'ordine dei livelli si cambia con ↑/↓ dal pannello. Massimo 8 elementi (3 loghi) — e restano identici in archivio e rievocazioni." />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {GEOM_SHAPES.map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        disabled={(design.decals ?? []).length >= MAX_DECALS}
                        onClick={() => addDecal(shape)}
                        title={DECAL_LABEL[shape]}
                        className="pop-chip grid place-items-center disabled:opacity-40"
                        style={{ padding: 5 }}
                      >
                        <svg
                          width="20"
                          height="20"
                          viewBox="-8 -8 16 16"
                          role="img"
                          aria-label={DECAL_LABEL[shape]}
                        >
                          <path d={DECAL_D[shape]} fill="#141414" transform="scale(1.05)" />
                        </svg>
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={(design.decals ?? []).length >= MAX_DECALS}
                      onClick={addText}
                      className="pop-chip disabled:opacity-40"
                    >
                      <Ic name="text_fields" /> Scritta
                    </button>
                    <input
                      ref={logoRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) onLogo(f);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={(design.decals ?? []).length >= MAX_DECALS}
                      onClick={() => logoRef.current?.click()}
                      className="pop-chip disabled:opacity-40"
                    >
                      <Ic name="add_photo_alternate" /> Logo
                    </button>
                    {(design.decals ?? []).length >= MAX_DECALS && (
                      <span className="text-sm text-[#4a463e]">massimo raggiunto</span>
                    )}
                  </div>
                </div>
                {curDecal && selDecal !== null && (
                  <div className="note-in flex flex-wrap items-center gap-2 rounded-xl border-[3px] border-[#141414] bg-white px-3 py-2 text-sm">
                    <b className="font-[Anton] tracking-wide">{decalName(curDecal)}</b>
                    {curDecal.shape === 'testo' && (
                      <>
                        <input
                          type="text"
                          value={curDecal.text ?? ''}
                          maxLength={MAX_TEXT_LEN}
                          onChange={(e) => updDecal(selDecal, { text: e.target.value })}
                          className="w-28 rounded-md border-2 border-[#141414] bg-white px-1.5 py-0.5"
                          placeholder="la scritta…"
                        />
                        {(Object.keys(FONT_LABEL) as KitFont[]).map((f) => (
                          <button
                            key={f}
                            type="button"
                            aria-pressed={(curDecal.font ?? 'block') === f}
                            onClick={() => updDecal(selDecal, { font: f })}
                            className="pop-chip"
                            style={{ fontFamily: FONT_FAMILY[f], minHeight: 28 }}
                          >
                            {FONT_LABEL[f]}
                          </button>
                        ))}
                      </>
                    )}
                    {curDecal.shape !== 'logo' && (
                      <ColorField
                        value={curDecal.color}
                        onChange={(c) => updDecal(selDecal, { color: c })}
                        suggestions={suggestions}
                        pop
                      />
                    )}
                    <span className="flex items-center gap-1" title="livello (sopra/sotto)">
                      <button
                        type="button"
                        className="pop-chip disabled:opacity-40"
                        style={{ minHeight: 28, padding: '0 6px' }}
                        disabled={selDecal === 0}
                        onClick={() => moveDecal(selDecal, -1)}
                      >
                        <Ic name="arrow_downward" />
                      </button>
                      <button
                        type="button"
                        className="pop-chip disabled:opacity-40"
                        style={{ minHeight: 28, padding: '0 6px' }}
                        disabled={selDecal === (design.decals ?? []).length - 1}
                        onClick={() => moveDecal(selDecal, 1)}
                      >
                        <Ic name="arrow_upward" />
                      </button>
                    </span>
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        className="pop-chip"
                        style={{ minHeight: 28, padding: '0 8px' }}
                        onClick={() =>
                          updDecal(selDecal, { scale: Math.max(0.5, curDecal.scale - 0.2) })
                        }
                      >
                        −
                      </button>
                      <span className="w-10 text-center">{Math.round(curDecal.scale * 100)}%</span>
                      <button
                        type="button"
                        className="pop-chip"
                        style={{ minHeight: 28, padding: '0 8px' }}
                        onClick={() =>
                          updDecal(selDecal, { scale: Math.min(2.8, curDecal.scale + 0.2) })
                        }
                      >
                        +
                      </button>
                    </span>
                    <button
                      type="button"
                      className="pop-chip"
                      style={{ minHeight: 28, padding: '0 6px' }}
                      title="ruota"
                      onClick={() => updDecal(selDecal, { rot: ((curDecal.rot ?? 0) + 30) % 360 })}
                    >
                      <Ic name="rotate_right" />
                    </button>
                    <button
                      type="button"
                      className="pop-chip"
                      style={{ minHeight: 28, background: '#c9301f', color: '#fff' }}
                      onClick={() => delDecal(selDecal)}
                    >
                      <Ic name="delete" /> Elimina
                    </button>
                    <button
                      type="button"
                      className="pop-chip"
                      style={{ minHeight: 28 }}
                      onClick={() => setSelDecal(null)}
                    >
                      Fatto
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ---- Le proposte dello sponsor tecnico, come figurine ---- */}
      {!v.launched && v.proposals && (
        <section className="pop-card">
          <h3 className="pop-h text-[24px]">I bozzetti di {v.proposals.brandName}</h3>
          <Help text="Lo sponsor tecnico presenta i suoi bozzetti dell'anno: cliccane uno per portarlo nell'editor (puoi ancora ritoccarlo), oppure ignorali e fai da te." />
          <div className="mt-4 flex flex-wrap gap-4">
            {v.proposals.designs.map((d, i) => (
              <button
                key={`${d.pattern}-${i}`}
                type="button"
                onClick={() => {
                  setDesign({ ...d, origin: 'sponsor' });
                  setSelDecal(null);
                  refresh();
                }}
                className="pop-fig"
                title={`${PATTERN_LABEL[d.pattern]} · ${STYLE_LABEL[d.style]}`}
              >
                <KitShirt design={d} size={70} maker={v.makerName} />
                <b className="font-[Anton] text-sm tracking-wide">{STYLE_LABEL[d.style]}</b>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ---- L'archivio delle annate, da rievocare ---- */}
      {v.archive.length > 0 && (
        <section className="pop-card">
          <h3 className="pop-h text-[24px]">L’archivio delle annate</h3>
          <Help text="Le maglie lanciate nelle stagioni passate, con l'annata: rievocarne una da un anno d'ORO (titolo, coppa, promozione) fa impazzire i nostalgici; rievocare un'annata anonima strappa alzate di spalle. La rievocazione si lancia come una maglia nuova, in stile storico." />
          <div className="mt-4 flex flex-wrap gap-4">
            {v.archive.map((e) => (
              <div key={e.year} className="pop-fig" style={{ cursor: 'default' }}>
                <KitShirt design={e.design} size={58} maker={v.makerName} />
                <b className="font-[Anton] text-sm tracking-wide">
                  {e.year}/{String(e.year + 1).slice(2)}
                </b>
                <small className="text-xs text-[#4a463e]">curva {e.verdictPct}/100</small>
                {e.annata && (
                  <span
                    className="pop-tag text-[13px]"
                    style={{ color: e.annata.golden ? '#b88400' : '#4a463e' }}
                  >
                    {e.annata.label}
                  </span>
                )}
                {!v.launched && e.year < session.year && (
                  <button
                    type="button"
                    onClick={() => {
                      setDesign({
                        ...e.design,
                        style: 'storico',
                        origin: 'rievocazione',
                        sourceYear: e.year,
                      });
                      setSelDecal(null);
                      refresh();
                    }}
                    className="pop-chip mt-1"
                    style={{ minHeight: 26 }}
                  >
                    Rievoca
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      {msg && (
        <p
          className="note-in pop-tag inline-block rounded-md px-3 py-1 text-[15px]"
          style={{ background: '#f1e9d6', transform: 'rotate(-1deg)' }}
        >
          {msg}
        </p>
      )}

      {/* ---- La PRESENTAZIONE al lancio: la maglia cade sul cemento tra gli spray ---- */}
      {show &&
        createPortal(
          <dialog open className="pop-launch" aria-modal="true" aria-labelledby="kit-launch-title">
            {(
              [
                ['#f2c230', 8, 12, 150, 0],
                ['#1f4fd8', 80, 8, 200, 1],
                ['#f2c230', 86, 68, 120, 2],
                ['#1f4fd8', 4, 72, 170, 3],
                ['#f1e9d6', 46, 86, 70, 4],
              ] as const
            ).map(([c, x, y, s, i]) => (
              <span
                key={i}
                className="pop-splat"
                style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${0.2 + i * 0.12}s` }}
              >
                <Splat color={c} seed={i + 3} size={s} />
              </span>
            ))}
            <div className="relative grid max-w-[980px] items-center gap-10 p-8 md:grid-cols-[minmax(0,400px)_minmax(0,460px)]">
              <div className="pop-drop justify-self-center">
                <KitSticker
                  design={show.design}
                  size={300}
                  sponsor={v.sponsorName}
                  maker={v.makerName}
                />
              </div>
              <div>
                <span className="text-sm tracking-[0.2em]" style={{ color: '#f2c230' }}>
                  {session.club.name.toUpperCase()} · STAGIONE {season}
                </span>
                <h1
                  id="kit-launch-title"
                  className="my-2 font-[Anton] text-[clamp(46px,6vw,84px)] leading-[0.92] text-white"
                  style={{ textShadow: '5px 5px 0 #1f4fd8' }}
                >
                  La nuova maglia
                </h1>
                <p className="pop-quote my-4 text-[34px]" style={{ color: '#f2c230' }}>
                  “{curvaLine(show.pct)}”
                </p>
                <span
                  className="inline-block rounded-lg px-3.5 py-2 font-semibold"
                  style={{ background: '#f2c230', color: '#3d2e00', transform: 'rotate(-1.5deg)' }}
                >
                  {show.text}
                </span>
                <div className="mt-6">
                  <button
                    type="button"
                    className="pop-btn"
                    style={{ borderColor: '#fff' }}
                    onClick={() => setShow(null)}
                    // biome-ignore lint/a11y/noAutofocus: il dialogo di presentazione porta il focus sul suo unico comando
                    autoFocus
                  >
                    Chiudi
                  </button>
                </div>
              </div>
            </div>
          </dialog>,
          document.body,
        )}
    </div>
  );
}
