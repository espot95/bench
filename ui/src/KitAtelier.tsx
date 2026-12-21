/**
 * IL MAGAZZINO DIVISE (MODULE_STADIUM §3.4 E/E-bis/E-ter/E-quater, MODULE_UI §14):
 * il prototipo «bench-divise» portato 1:1 nel gioco. Le quattro divise (casa,
 * trasferta, terza, portiere) in alto; il palco scuro con la divisa che gira su
 * se stessa; l'editor a schede; il parere della curva coi controlli; il magazzino
 * col prezzo della replica; la presentazione a tutto schermo. In più le cose
 * del gioco: rosa vera sul retro, sponsor e marchio tecnico dei contratti, forme
 * libere e trama, stile, bozzetti dello sponsor tecnico e archivio da rievocare.
 */

import fAnton from '@fontsource/anton/files/anton-latin-400-normal.woff2?url';
import fBarlowC from '@fontsource/barlow-condensed/files/barlow-condensed-latin-800-normal.woff2?url';
import fStencil from '@fontsource/big-shoulders-stencil-display/files/big-shoulders-stencil-display-latin-800-normal.woff2?url';
import fCaveat from '@fontsource/caveat/files/caveat-latin-600-normal.woff2?url';
import fMarker from '@fontsource/permanent-marker/files/permanent-marker-latin-400-normal.woff2?url';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  KitCollarCut,
  KitCrestShape,
  KitDecal,
  KitDesign,
  KitFont,
  KitNumberFont,
  KitPattern,
  KitSlot,
  KitStyle,
} from '../../src/core/types';
import { KIT_SLOTS, type KitCheck, resolveKit } from '../../src/finances/kit-checks';
import { ColorField } from './ColorField';
import { KitArt } from './KitArt';
import { KitEditor } from './KitEditor';
import {
  type GameSession,
  KIT_PALETTE,
  KIT_SLOT_LABEL,
  inspireKit,
  kitAtelierView,
  kitSetView,
  presentKit,
  resetKitDesign,
  saveKitDesign,
  setKitPrice,
} from './game';
import {
  DECAL_LABEL,
  FONT_LABEL,
  GEOM_SHAPES,
  type GeomShape,
  MAX_DECALS,
  MAX_LOGOS,
  MAX_TEXT_LEN,
} from './kitShapes';
import { kitSuggestions } from './palette';
import { Splat, curvaLine } from './pop';

const PATTERN_LABEL: Record<KitPattern, string> = {
  tinta: 'Tinta unita',
  palato: 'Strisce',
  palatoSottile: 'Strisce sottili',
  gessato: 'Gessato',
  fasciato: 'Cerchi',
  cerchiato: 'Cerchi sottili',
  fasciaUnica: 'Fascia sul petto',
  sash: 'Banda diagonale',
  bandaSottile: 'Banda sottile',
  mezzo: 'Metà e metà',
  quarti: 'Quarti',
  croce: 'Croce',
  scacchi: 'Scacchi',
  rombi: 'Rombi',
  vstorica: 'V sul petto',
  doppiaV: 'Doppia V',
  sfumato: 'Sfumato',
  spray: 'Spray',
  spallato: 'Spallato ’98',
  palaCentrale: 'Striscia centrale',
  diagonaleDoppia: 'Doppia diagonale',
  metaOrizzontale: 'Metà orizzontale',
  geometrico90: 'Geometrico ’90',
  saetta: 'Saetta ’91',
  onda: 'Onda',
};
const PATTERNS = Object.keys(PATTERN_LABEL) as KitPattern[];

const STYLE_LABEL: Record<KitStyle, string> = {
  moderno: 'Moderno',
  storico: 'Storico',
  creativo: 'Creativo',
};
const COLLARS: [KitCollarCut, string][] = [
  ['girocollo', 'Girocollo'],
  ['v', 'Scollo a V'],
  ['polo', 'Polo'],
  ['retro', 'Collo alto retrò'],
];
const CRESTS: [KitCrestShape, string][] = [
  ['scudo', 'Scudo'],
  ['tondo', 'Tondo'],
  ['rombo', 'Rombo'],
  ['stendardo', 'Stendardo'],
];
const NUMBER_FONTS: [KitNumberFont, string][] = [
  ['stencil', 'Stencil'],
  ['classico', 'Classico'],
  ['poster', 'Poster'],
];
const SPONSOR_FONTS: KitFont[] = [
  'poster',
  'pennarello',
  'classico',
  'block',
  'corsivo',
  'serif',
  'impatto',
  'mono',
  'morbido',
];

type Tab = 'colori' | 'forma' | 'stemma' | 'retro' | 'sotto' | 'forme';
const TABS: { id: Tab; label: string; view: 'front' | 'back' }[] = [
  { id: 'colori', label: 'Colori e motivo', view: 'front' },
  { id: 'forma', label: 'Colletto e maniche', view: 'front' },
  { id: 'stemma', label: 'Stemma e sponsor', view: 'front' },
  { id: 'retro', label: 'Nome e numero', view: 'back' },
  { id: 'sotto', label: 'Pantaloncini e calzettoni', view: 'front' },
  { id: 'forme', label: 'Forme e stile', view: 'front' },
];

/** Le parole della curva per ogni controllo (il motore dà solo i codici). */
function checkWords(c: KitCheck, slot: KitSlot): { title: string; text: string } {
  const other = c.other ? KIT_SLOT_LABEL[c.other].toLowerCase() : '';
  switch (c.code) {
    case 'coloriOk':
      return {
        title: 'Colori sociali rispettati',
        text: 'I colori del club si riconoscono da lontano.',
      };
    case 'coloriSecondario':
      return {
        title: 'Il colore principale non è quello sociale',
        text: 'I colori sociali ci sono, ma solo come secondario. Una parte della curva non gradirà.',
      };
    case 'coloriNo':
      return {
        title: 'La curva non la riconosce',
        text: 'Una maglia di casa senza i colori sociali: aspettati striscioni di protesta.',
      };
    case 'numeroOk':
      return { title: 'Numero leggibile', text: 'Si legge anche dall’ultimo anello e in TV.' };
    case 'numeroFatica':
      return {
        title: 'Numero leggibile a fatica',
        text: 'Da lontano si confonde con la maglia. Prova un bordo più scuro o un riquadro.',
      };
    case 'numeroNoMotivo':
      return {
        title: 'Numero illeggibile',
        text: 'Con questo motivo il numero sparisce: attiva il riquadro dietro il numero.',
      };
    case 'numeroNo':
      return {
        title: 'Numero illeggibile',
        text: 'Numero e maglia sono troppo simili: arbitro e telecronisti non lo leggeranno.',
      };
    case 'sponsorPoco':
      return {
        title: 'Lo sponsor si vede poco',
        text: 'Lo sponsor paga per farsi vedere: chiederà un colore più deciso.',
      };
    case 'simile':
      return {
        title: `Troppo simile alla ${other}`,
        text:
          slot === 'portiere'
            ? 'Il portiere deve distinguersi da tutti: l’arbitro non te la farà usare.'
            : 'Da lontano sono la stessa maglia: non serve a evitare i colori degli avversari.',
      };
    case 'vicina':
      return {
        title: `Vicina alla ${other}`,
        text: 'Si distinguono, ma non molto: contro certe squadre non basterà.',
      };
    case 'distinta':
      return {
        title: 'Ben distinta dalle altre',
        text: 'Hai sempre un’alternativa se l’avversario veste colori simili.',
      };
    case 'uguale':
      return {
        title: 'Uguale all’anno scorso',
        text: 'Stesso motivo della stagione passata: chi ha già la maglia non la ricompra.',
      };
    case 'novita':
      return {
        title: 'Effetto novità',
        text: 'Motivo nuovo rispetto all’anno scorso: il primo mese le vendite volano.',
      };
    case 'spaiato':
      return {
        title: 'Pantaloncini o calzettoni fuori tono',
        text: 'Usano colori che la maglia non ha: il completo sembra spaiato.',
      };
  }
}

const euro = (n: number) => `${Math.round(n).toLocaleString('it-IT')} €`;
const colName = (h: string) =>
  KIT_PALETTE.find((p) => p[0] === h.toLowerCase())?.[1] ?? h.toUpperCase();

// ---- «Scarica immagine»: PNG fronte+retro coi font del gioco incorporati (offline) ----
let fontCss: string | null = null;
async function embeddedFonts(): Promise<string> {
  if (fontCss !== null) return fontCss;
  const faces: [string, string, number][] = [
    ['Anton', fAnton, 400],
    ['Barlow Condensed', fBarlowC, 800],
    ['Big Shoulders Stencil Display', fStencil, 800],
    ['Caveat', fCaveat, 600],
    ['Permanent Marker', fMarker, 400],
  ];
  try {
    const parts = await Promise.all(
      faces.map(async ([fam, url, w]) => {
        const blob = await (await fetch(url)).blob();
        const data = await new Promise<string>((res) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result));
          fr.readAsDataURL(blob);
        });
        return `@font-face{font-family:"${fam}";font-weight:${w};src:url(${data}) format("woff2")}`;
      }),
    );
    fontCss = parts.join('');
  } catch {
    fontCss = '';
  }
  return fontCss;
}
const escX = (t: string) =>
  t.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

async function downloadKit(opts: {
  design: KitDesign;
  title: string;
  quote: string;
  file: string;
  art: { sponsor: string | null; maker: string | null; crestText: string };
  player: { name: string; no: number };
}): Promise<void> {
  const css = await embeddedFonts();
  const inner = (s: string) => s.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');
  const front = renderToStaticMarkup(
    <KitArt design={opts.design} view="front" {...opts.art} player={opts.player} />,
  );
  const back = renderToStaticMarkup(
    <KitArt design={opts.design} view="back" {...opts.art} player={opts.player} />,
  );
  const W = 1200;
  const H = 1000;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><style>${css}</style>
    <rect width="${W}" height="${H}" fill="#1a1b1f"/><circle cx="330" cy="470" r="330" fill="#1f4fd8" opacity=".35"/><circle cx="880" cy="500" r="300" fill="#f5c518" opacity=".12"/>
    <text x="60" y="96" font-family="Anton" font-size="64" fill="#f2ede1">${escX(opts.title)}</text>
    <svg x="80" y="130" width="500" height="790" viewBox="-6 10 512 806">${inner(front)}</svg>
    <svg x="640" y="130" width="500" height="790" viewBox="-6 10 512 806">${inner(back)}</svg>
    <text x="60" y="${H - 34}" font-family="Caveat" font-weight="600" font-size="40" fill="#f5c518">“${escX(opts.quote)}”</text></svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      c.getContext('2d')?.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      c.toBlob((b) => {
        if (b) {
          const a = document.createElement('a');
          a.href = URL.createObjectURL(b);
          a.download = opts.file;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
        resolve();
      }, 'image/png');
    };
    img.onerror = () => resolve();
    img.src = url;
  });
}

export function KitAtelier({ session, accent }: { session: GameSession; accent: string }) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const v = kitAtelierView(session);
  const sv = kitSetView(session);

  const [slot, setSlot] = useState<KitSlot>('casa');
  const [tab, setTab] = useState<Tab>('colori');
  const [view, setView] = useState<'front' | 'back'>('front');
  const [anim, setAnim] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  const [selDecal, setSelDecal] = useState<number | null>(null);
  const [inspireN, setInspireN] = useState(0);
  const [playerIdx, setPlayerIdx] = useState<Partial<Record<KitSlot, number>>>({});
  const [show, setShow] = useState<{
    slot: KitSlot;
    design: KitDesign;
    quote: string;
    sold: number;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const logoRef = useRef<HTMLInputElement>(null);
  const bigRef = useRef<HTMLDivElement>(null);
  const [bigW, setBigW] = useState(0);

  useEffect(() => {
    const el = bigRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBigW(el.clientWidth));
    ro.observe(el);
    setBigW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!show) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setShow(null);
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [show]);

  const design = sv.set[slot];
  const rk = resolveKit(design, sv.crestText);
  const per = sv.per[slot];
  const season = `${session.year}/${String(session.year + 1).slice(2)}`;
  const art = { sponsor: v.sponsorName, maker: v.makerName, crestText: sv.crestText };

  // Il giocatore sul retro: il portiere per la divisa del portiere, il numero più "da maglia" per le altre.
  const pool = sv.squad.filter((p) => (slot === 'portiere' ? p.gk : !p.gk));
  const list = pool.length > 0 ? pool : sv.squad;
  const defIdx = Math.max(
    0,
    list.findIndex((p) => p.no === (slot === 'portiere' ? 1 : 10)),
  );
  const pIdx = Math.min(playerIdx[slot] ?? defIdx, Math.max(0, list.length - 1));
  const player = list[pIdx] ?? { name: 'Bench', no: 10 };

  const flip = () => setAnim((a) => a + 1);
  const save = (d: KitDesign) => {
    saveKitDesign(session, slot, d);
    refresh();
  };
  const patch = (p: Partial<KitDesign>) =>
    save({ ...design, ...p, origin: 'utente', sourceYear: undefined });

  const chooseSlot = (s: KitSlot) => {
    if (s === slot) return;
    setSlot(s);
    setSelDecal(null);
    setMsg(null);
    flip();
  };
  const chooseTab = (t: Tab) => {
    setTab(t);
    const nv = TABS.find((x) => x.id === t)?.view ?? 'front';
    if (nv !== view) {
      setView(nv);
      flip();
    }
  };
  const turn = () => {
    setView((x) => (x === 'front' ? 'back' : 'front'));
    flip();
  };

  // ---- forme libere (react-konva) ----
  const decals = design.decals ?? [];
  const updDecal = (i: number, p: Partial<KitDecal>) =>
    patch({ decals: decals.map((dc, j) => (j === i ? { ...dc, ...p } : dc)) });
  const delDecal = (i: number) => {
    setSelDecal(null);
    patch({ decals: decals.filter((_, j) => j !== i) });
  };
  const pushDecal = (dc: KitDecal) => {
    if (decals.length >= MAX_DECALS) return;
    patch({ decals: [...decals, dc] });
    setSelDecal(decals.length);
  };
  const moveDecal = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= decals.length) return;
    const next = [...decals];
    const a = next[i];
    const b = next[j];
    if (!a || !b) return;
    next[i] = b;
    next[j] = a;
    patch({ decals: next });
    setSelDecal(j);
  };
  const readImage = (file: File, maxMb: number, onImg: (img: HTMLImageElement) => void) => {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setMsg('Formato non supportato: usa PNG, JPEG o WebP.');
      return;
    }
    if (file.size > maxMb * 1024 * 1024) {
      setMsg(`File troppo grande: massimo ${maxMb} MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setMsg('Impossibile leggere il file.');
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => setMsg('L’immagine non si riesce a decodificare.');
      img.onload = () => onImg(img);
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };
  const onLogo = (file: File) => {
    if (decals.filter((dc) => dc.shape === 'logo').length >= MAX_LOGOS) {
      setMsg(`Massimo ${MAX_LOGOS} loghi per maglia.`);
      return;
    }
    readImage(file, 2, (img) => {
      const ratio = Math.min(1, 128 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * ratio));
      c.height = Math.max(1, Math.round(img.height * ratio));
      c.getContext('2d')?.drawImage(img, 0, 0, c.width, c.height);
      pushDecal({
        shape: 'logo',
        image: c.toDataURL('image/png'),
        x: 50,
        y: 50,
        scale: 1,
        rot: 0,
        color: design.collar,
      });
    });
  };
  const onTexture = (file: File) =>
    readImage(file, 5, (img) => {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      const side = Math.min(img.width, img.height);
      c.getContext('2d')?.drawImage(
        img,
        (img.width - side) / 2,
        (img.height - side) / 2,
        side,
        side,
        0,
        0,
        96,
        96,
      );
      patch({ texture: c.toDataURL('image/jpeg', 0.72) });
    });
  const curDecal = selDecal !== null ? decals[selDecal] : undefined;
  const suggestions = kitSuggestions(design.primary, v.identity);

  // ---- i pezzi dell'editor (funzioni di render, NON componenti: niente rimontaggi) ----
  const colorFld = (label: string, value: string, set: (c: string) => void, hint?: string) => {
    const val = value.toLowerCase();
    return (
      <fieldset className="pop-fld m-0 min-w-0 border-0 p-0" key={label}>
        <legend className="l w-full">
          <span>{label}</span>
          <small>
            {hint ? `${hint} · ` : ''}
            {colName(val)}
          </small>
        </legend>
        <div className="pop-sw">
          {KIT_PALETTE.map(([h, n]) => (
            <button
              key={h}
              type="button"
              style={{ background: h }}
              aria-pressed={val === h}
              aria-label={n}
              title={n}
              onClick={() => set(h)}
            />
          ))}
          <ColorField value={val} onChange={set} suggestions={suggestions} pop />
        </div>
      </fieldset>
    );
  };
  const chipsFld = <T extends string>(
    label: string,
    opts: readonly (readonly [T, string])[],
    value: T,
    set: (x: T) => void,
  ) => (
    <fieldset className="pop-fld m-0 min-w-0 border-0 p-0" key={label}>
      <legend className="l w-full">
        <span>{label}</span>
      </legend>
      <div className="pop-chips">
        {opts.map(([id, l]) => (
          <button key={id} type="button" aria-pressed={value === id} onClick={() => set(id)}>
            {l}
          </button>
        ))}
      </div>
    </fieldset>
  );
  const toggleFld = (label: string, on: boolean, set: (b: boolean) => void, hint?: string) => (
    <div className="pop-fld" key={label}>
      <label className="pop-tog">
        <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} />
        {label}
      </label>
      {hint && <small className="pop-faint ml-8 block">{hint}</small>}
    </div>
  );

  // colori "per riferimento" (base/secondario/accento) delle chips di colletto e maniche
  const refOpts = (withBody: boolean, withNone: boolean) => {
    const o: [string, string][] = [];
    if (withBody) o.push(['corpo', 'Come il corpo']);
    if (withNone) o.push(['none', 'Nessuno']);
    o.push(['c1', 'Base'], ['c2', 'Secondario'], ['c3', 'Accento']);
    return o;
  };
  const refOf = (hex: string): string =>
    hex === design.primary ? 'c1' : hex === design.secondary ? 'c2' : hex === rk.accent ? 'c3' : '';
  const hexOf = (ref: string): string =>
    ref === 'c2' ? design.secondary : ref === 'c3' ? rk.accent : design.primary;

  const panel: Record<Tab, ReactNode> = {
    colori: (
      <>
        {colorFld('Colore base', design.primary, (c) =>
          patch({
            primary: c,
            sleeves: design.sleeves === design.primary ? c : design.sleeves,
          }),
        )}
        {colorFld(
          'Colore secondario',
          design.secondary,
          (c) => patch({ secondary: c }),
          'Usato dal motivo',
        )}
        {colorFld(
          'Colore accento',
          rk.accent,
          (c) => patch({ accent: c }),
          'Colletto, polsini, dettagli',
        )}
        <fieldset className="pop-fld m-0 min-w-0 border-0 p-0">
          <legend className="l w-full">
            <span>Motivo</span>
            <small>Si vede con il colore secondario</small>
          </legend>
          <div className="pop-pats">
            {PATTERNS.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={design.pattern === p}
                onClick={() => patch({ pattern: p })}
              >
                <KitArt design={{ ...design, pattern: p, decals: [] }} view="shirt" />
                <span>{PATTERN_LABEL[p]}</span>
              </button>
            ))}
          </div>
        </fieldset>
      </>
    ),
    forma: (
      <>
        {chipsFld('Colletto', COLLARS, rk.collarCut, (c) => patch({ collarCut: c }))}
        {chipsFld('Colore del colletto', refOpts(false, false), refOf(design.collar), (r) =>
          patch({ collar: hexOf(r) }),
        )}
        {chipsFld(
          'Maniche',
          [
            ['corte', 'Corte'],
            ['lunghe', 'Lunghe'],
          ] as const,
          rk.longSleeves ? 'lunghe' : 'corte',
          (x) => patch({ longSleeves: x === 'lunghe' }),
        )}
        {chipsFld(
          'Colore delle maniche',
          refOpts(true, false),
          rk.sleevesBody ? 'corpo' : refOf(design.sleeves),
          (r) =>
            r === 'corpo'
              ? patch({ sleevesBody: true })
              : patch({ sleevesBody: false, sleeves: hexOf(r) }),
        )}
        {chipsFld(
          'Polsini',
          refOpts(false, true),
          rk.cuffs === '' ? 'none' : refOf(rk.cuffs),
          (r) => patch({ cuffs: r === 'none' ? '' : hexOf(r) }),
        )}
      </>
    ),
    stemma: (
      <>
        {chipsFld('Forma dello stemma', CRESTS, rk.crest.shape, (x) =>
          patch({ crest: { ...rk.crest, shape: x } }),
        )}
        <div className="pop-fld">
          <label className="l" htmlFor="kit-crest-text">
            Lettere dello stemma
          </label>
          <input
            id="kit-crest-text"
            className="pop-txt"
            maxLength={4}
            value={rk.crest.text}
            onChange={(e) => patch({ crest: { ...rk.crest, text: e.target.value } })}
          />
        </div>
        {colorFld('Fondo dello stemma', rk.crest.bg, (c) =>
          patch({ crest: { ...rk.crest, bg: c } }),
        )}
        {colorFld('Bordo e lettere', rk.crest.fg, (c) => patch({ crest: { ...rk.crest, fg: c } }))}
        {toggleFld('Una stella sopra lo stemma', !!rk.crest.star, (b) =>
          patch({ crest: { ...rk.crest, star: b } }),
        )}
        <div className="pop-fld">
          <div className="l">
            <span>Sponsor</span>
            <small>dal contratto in vigore</small>
          </div>
          <p className="pop-txt flex items-center font-semibold">
            {v.sponsorName ?? 'Nessuno sponsor di maglia: la maglia esce pulita.'}
          </p>
        </div>
        {chipsFld(
          'Carattere dello sponsor',
          SPONSOR_FONTS.map((f) => [f, FONT_LABEL[f]] as const),
          design.sponsorFont ?? 'block',
          (f) => patch({ sponsorFont: f }),
        )}
        {colorFld('Colore dello sponsor', rk.sponsorColor, (c) => patch({ sponsorColor: c }))}
      </>
    ),
    retro: (
      <>
        <div className="pop-fld">
          <label className="l" htmlFor="kit-player">
            Giocatore da mostrare
          </label>
          <select
            id="kit-player"
            className="pop-txt"
            value={pIdx}
            onChange={(e) => setPlayerIdx((p) => ({ ...p, [slot]: Number(e.target.value) }))}
          >
            {list.map((p, j) => (
              <option key={`${p.no}-${p.name}`} value={j}>
                {p.no} · {p.name}
              </option>
            ))}
          </select>
        </div>
        {chipsFld('Carattere del numero', NUMBER_FONTS, rk.back.font, (f) =>
          patch({ back: { ...rk.back, font: f } }),
        )}
        {colorFld('Colore del numero', rk.back.color, (c) =>
          patch({ back: { ...rk.back, color: c } }),
        )}
        {colorFld('Bordo del numero', rk.back.outline, (c) =>
          patch({ back: { ...rk.back, outline: c } }),
        )}
        {toggleFld(
          'Riquadro dietro il numero',
          !!rk.back.panel,
          (b) => patch({ back: { ...rk.back, panel: b ? design.primary : undefined } }),
          'Utile con strisce, cerchi e scacchi',
        )}
        {rk.back.panel &&
          colorFld('Colore del riquadro', rk.back.panel, (c) =>
            patch({ back: { ...rk.back, panel: c } }),
          )}
      </>
    ),
    sotto: (
      <>
        {colorFld('Pantaloncini', rk.shorts.color, (c) =>
          patch({ shorts: { ...rk.shorts, color: c } }),
        )}
        {colorFld('Bande laterali', rk.shorts.trim, (c) =>
          patch({ shorts: { ...rk.shorts, trim: c } }),
        )}
        {colorFld('Calzettoni', rk.socks.color, (c) => patch({ socks: { ...rk.socks, color: c } }))}
        {toggleFld('Righe sui calzettoni', !!rk.socks.hoops, (b) =>
          patch({ socks: { ...rk.socks, hoops: b ? design.secondary : undefined } }),
        )}
        {rk.socks.hoops &&
          colorFld('Colore delle righe', rk.socks.hoops, (c) =>
            patch({ socks: { ...rk.socks, hoops: c } }),
          )}
      </>
    ),
    forme: (
      <>
        {chipsFld(
          'Stile della maglia',
          (Object.keys(STYLE_LABEL) as KitStyle[]).map((s) => [s, STYLE_LABEL[s]] as const),
          design.style,
          (s) => patch({ style: s }),
        )}
        <p className="pop-note -mt-3 mb-4">
          Lo storico parla alla curva e premia i colori sociali, il moderno vende di più all’estero,
          il creativo è una scommessa: capolavoro o fischi.
        </p>
        <div className="pop-fld">
          <div className="l">
            <span>Trama</span>
            <small>un’immagine tua, ripetuta sul tessuto</small>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="pop-btn" onClick={() => fileRef.current?.click()}>
              Carica una trama
            </button>
            {design.texture && (
              <button
                type="button"
                className="pop-btn"
                onClick={() => patch({ texture: undefined })}
              >
                Togli la trama
              </button>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onTexture(f);
              e.target.value = '';
            }}
          />
        </div>
        <div className="pop-fld">
          <div className="l">
            <span>Forme libere</span>
            <small>
              {decals.length}/{MAX_DECALS} · trascinale sulla maglia, Canc per toglierle
            </small>
          </div>
          <div className="pop-chips">
            {GEOM_SHAPES.map((sh: GeomShape) => (
              <button
                key={sh}
                type="button"
                disabled={decals.length >= MAX_DECALS}
                onClick={() =>
                  pushDecal({ shape: sh, x: 50, y: 40, scale: 1, rot: 0, color: rk.accent })
                }
              >
                {DECAL_LABEL[sh]}
              </button>
            ))}
            <button
              type="button"
              disabled={decals.length >= MAX_DECALS}
              onClick={() =>
                pushDecal({
                  shape: 'testo',
                  text: 'FORZA',
                  font: 'poster',
                  x: 50,
                  y: 30,
                  scale: 1,
                  rot: 0,
                  color: rk.accent,
                })
              }
            >
              Scritta
            </button>
            <button
              type="button"
              disabled={decals.length >= MAX_DECALS}
              onClick={() => logoRef.current?.click()}
            >
              Logo
            </button>
          </div>
          <input
            ref={logoRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onLogo(f);
              e.target.value = '';
            }}
          />
        </div>
        {curDecal && selDecal !== null && (
          <div className="pop-card no-tape mb-2 bg-white">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <b className="pop-d text-lg">
                {curDecal.shape === 'testo'
                  ? 'Scritta'
                  : curDecal.shape === 'logo'
                    ? 'Logo'
                    : DECAL_LABEL[curDecal.shape]}
              </b>
              <button
                type="button"
                className="pop-chip ml-auto"
                onClick={() => moveDecal(selDecal, 1)}
              >
                Avanti
              </button>
              <button type="button" className="pop-chip" onClick={() => moveDecal(selDecal, -1)}>
                Indietro
              </button>
              <button type="button" className="pop-chip" onClick={() => delDecal(selDecal)}>
                Elimina
              </button>
            </div>
            {curDecal.shape === 'testo' && (
              <>
                <div className="pop-fld">
                  <label className="l" htmlFor="kit-decal-text">
                    Testo
                  </label>
                  <input
                    id="kit-decal-text"
                    className="pop-txt"
                    maxLength={MAX_TEXT_LEN}
                    value={curDecal.text ?? ''}
                    onChange={(e) => updDecal(selDecal, { text: e.target.value })}
                  />
                </div>
                {chipsFld(
                  'Carattere',
                  SPONSOR_FONTS.map((f) => [f, FONT_LABEL[f]] as const),
                  curDecal.font ?? 'block',
                  (f) => updDecal(selDecal, { font: f }),
                )}
              </>
            )}
            {curDecal.shape !== 'logo' &&
              colorFld('Colore', curDecal.color, (c) => updDecal(selDecal, { color: c }))}
          </div>
        )}
      </>
    ),
  };

  // ---- testata: le quattro divise ----
  const status = (s: KitSlot) => {
    const p = sv.per[s];
    if (p.launched) return 'Presentata';
    const bad = p.checks.filter((c) => c.tone === 'bad').length;
    const warn = p.checks.filter((c) => c.tone === 'warn').length;
    if (bad) return `${bad} ${bad > 1 ? 'problemi' : 'problema'}`;
    if (warn) return `${warn} da rivedere`;
    return 'Pronta';
  };
  const total = KIT_SLOTS.reduce((a, s) => a + sv.per[s].est.income, 0);
  const quote = curvaLine(per.est.verdictPct);
  const title = (s: KitSlot) =>
    s === 'casa'
      ? 'La nuova casa'
      : s === 'portiere'
        ? 'Il nuovo guardiano'
        : `La nuova ${KIT_SLOT_LABEL[s].toLowerCase()}`;
  const doDownload = (d: KitDesign, s: KitSlot) =>
    void downloadKit({
      design: d,
      title: `${session.club.name.toUpperCase()} · ${KIT_SLOT_LABEL[s].toUpperCase()} ${season}`,
      quote: curvaLine(sv.per[s].est.verdictPct),
      file: `bench-${s}-${season.replace('/', '-')}.png`,
      art,
      player,
    });

  const doPresent = () => {
    const res = presentKit(session, slot);
    refresh();
    if (!res.ok) {
      setMsg(res.text);
      return;
    }
    setMsg(null);
    setShow({ slot, design, quote: curvaLine(res.verdictPct), sold: res.sold });
  };

  return (
    <div className="pop pop-pad">
      {/* ---- Testata ---- */}
      <div className="mb-[18px] flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="pop-h1">Le divise {season}</h1>
          <p className="pop-mute mt-1.5 max-w-[60ch]">
            Disegna le quattro maglie del club. La curva ti dice cosa ne pensa, lo staff controlla
            che numeri e colori funzionino in campo, il magazzino stima quante ne venderai.
          </p>
        </div>
        <fieldset className="pop-kits m-0 border-0 p-0">
          <legend className="sr-only">Quale divisa stai disegnando</legend>
          {KIT_SLOTS.map((s) => (
            <button
              key={s}
              type="button"
              className="pop-kt"
              aria-pressed={s === slot}
              onClick={() => chooseSlot(s)}
            >
              <KitArt design={sv.set[s]} view="shirt" maker={v.makerName} />
              <span>
                <b>{KIT_SLOT_LABEL[s]}</b>
                <small>{status(s)}</small>
              </span>
            </button>
          ))}
        </fieldset>
      </div>

      {/* ---- Palco ed editor ---- */}
      <div className="grid items-start gap-[26px] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <section className="pop-stage lg:sticky lg:top-4" aria-label="Anteprima della divisa">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <span className="pop-d text-xl tracking-[0.03em]">
              {KIT_SLOT_LABEL[slot]} <span className="text-[#f5c518]">{season}</span> ·{' '}
              {view === 'front' ? 'davanti' : 'dietro'}
            </span>
            <button type="button" className="pop-btn" onClick={turn}>
              Gira la maglia
            </button>
          </div>
          <div className="pop-view">
            <div ref={bigRef} className={`pop-big ${anim > 0 ? 'flip' : ''}`}>
              <div className="spot" />
              <KitArt
                key={anim}
                design={design}
                view={view}
                {...art}
                player={player}
                hideDecals={tab === 'forme' && view === 'front'}
              />
              {tab === 'forme' && view === 'front' && bigW > 0 && (
                <div className="absolute inset-0 z-[2]">
                  <KitEditor
                    decals={decals}
                    selected={selDecal}
                    onSelect={setSelDecal}
                    onChange={updDecal}
                    onDelete={delDecal}
                    width={bigW}
                    accent={accent}
                  />
                </div>
              )}
            </div>
            <button
              type="button"
              className="pop-mini"
              onClick={turn}
              aria-label="Mostra l’altro lato"
            >
              <KitArt
                design={design}
                view={view === 'front' ? 'back' : 'front'}
                {...art}
                player={player}
              />
              <span>{view === 'front' ? 'Dietro' : 'Davanti'}</span>
            </button>
          </div>
          {design.origin === 'rievocazione' && design.sourceYear !== undefined && (
            <p className="pop-tag mt-2 text-[#f5c518]">Rievocazione della {design.sourceYear}</p>
          )}
          <div className="mt-3.5 flex flex-wrap gap-2.5">
            <button type="button" className="pop-btn y" onClick={doPresent} disabled={per.launched}>
              {per.launched ? 'Già presentata' : 'Presenta la divisa'}
            </button>
            <button
              type="button"
              className="pop-btn"
              onClick={() => {
                save(inspireKit(session, slot, inspireN));
                setInspireN((n) => n + 1);
                setSelDecal(null);
                flip();
              }}
            >
              Ispirami
            </button>
            <button type="button" className="pop-btn" onClick={() => doDownload(design, slot)}>
              Scarica immagine
            </button>
            <button
              type="button"
              className="pop-btn"
              onClick={() => {
                resetKitDesign(session, slot);
                setSelDecal(null);
                refresh();
                flip();
              }}
            >
              Ripristina
            </button>
          </div>
          {msg && <p className="pop-tag mt-3 text-[#f5c518]">{msg}</p>}
        </section>

        <section className="pop-card" aria-label="Editor">
          <div className="pop-tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                className="pop-tab"
                aria-selected={t.id === tab}
                onClick={() => chooseTab(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div role="tabpanel">{panel[tab]}</div>
        </section>
      </div>

      {/* ---- Il parere della curva e il magazzino ---- */}
      <div className="mt-[30px] grid gap-[26px] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="pop-card">
          <h2 className="pop-h2">Il parere della curva</h2>
          <p className="pop-quote">“{quote}”</p>
          <small className="pop-faint">Un abbonato della curva, appena vista la maglia</small>
          <ul className="pop-checks" aria-live="polite">
            {per.checks.map((c) => {
              const w = checkWords(c, slot);
              return (
                <li key={c.code} className={c.tone}>
                  <em className="ic">{c.tone === 'good' ? '✓' : c.tone === 'warn' ? '!' : '✕'}</em>
                  <div>
                    <b>{w.title}</b>
                    <span>{w.text}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
        <div className="pop-card pop-money">
          <h2 className="pop-h2 justify-self-start">Il magazzino</h2>
          <div>
            <label htmlFor="kit-price" className="font-semibold">
              Prezzo della maglia replica: <b>{euro(per.price)}</b>
            </label>
            <input
              id="kit-price"
              type="range"
              min={39}
              max={129}
              step={1}
              value={per.price}
              disabled={per.launched}
              onChange={(e) => {
                setKitPrice(session, slot, Number(e.target.value));
                refresh();
              }}
            />
            <p className="pop-note">
              Più alto il prezzo, meno maglie vendi. Il costo di produzione è di 16 € a maglia.
            </p>
          </div>
          <div className="row">
            <span>Maglie vendute in stagione (stima)</span>
            <b>{per.est.sold.toLocaleString('it-IT')}</b>
          </div>
          <div className="row">
            <span>Incasso netto (stima)</span>
            <b>{euro(per.est.income)}</b>
          </div>
          <div className="row">
            <span>Tutte e quattro le divise</span>
            <b>{euro(total)}</b>
          </div>
          <p className="pop-note">
            Le stime dipendono dal parere della curva: una maglia che piace vende di più, una che
            non rispetta i colori sociali resta in magazzino.
          </p>
        </div>
      </div>

      {/* ---- Bozzetti dello sponsor tecnico e archivio ---- */}
      {(v.proposals || v.archive.length > 0) && (
        <div className="mt-[30px] grid gap-[26px] lg:grid-cols-2">
          {v.proposals && (
            <div className="pop-card">
              <h2 className="pop-h2">I bozzetti di {v.proposals.brandName}</h2>
              <p className="pop-note mt-2">
                Lo sponsor tecnico propone: tocca un bozzetto per usarlo sulla{' '}
                {KIT_SLOT_LABEL[slot].toLowerCase()}.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {v.proposals.designs.map((d) => (
                  <button
                    key={`${d.pattern}-${d.style}`}
                    type="button"
                    className="pop-fig w-[104px]"
                    onClick={() => {
                      save({
                        ...design,
                        pattern: d.pattern,
                        primary: d.primary,
                        secondary: d.secondary,
                        sleeves: d.sleeves,
                        collar: d.collar,
                        style: d.style,
                        origin: 'sponsor',
                        sourceYear: undefined,
                      });
                      flip();
                    }}
                  >
                    <KitArt
                      design={{ ...design, ...d, decals: [] }}
                      view="shirt"
                      maker={v.makerName}
                      className="h-[72px] w-[72px]"
                    />
                    <span className="pop-tag text-sm">{STYLE_LABEL[d.style]}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {v.archive.length > 0 && (
            <div className="pop-card">
              <h2 className="pop-h2">L’archivio delle annate</h2>
              <p className="pop-note mt-2">
                Rievoca una maglia del passato sulla {KIT_SLOT_LABEL[slot].toLowerCase()}: un’annata
                d’oro fa impazzire i nostalgici.
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                {v.archive.map((e) => (
                  <button
                    key={`${e.year}-${e.slot}`}
                    type="button"
                    className="pop-fig w-[104px]"
                    onClick={() => {
                      save({ ...e.design, origin: 'rievocazione', sourceYear: e.year });
                      setSelDecal(null);
                      flip();
                    }}
                  >
                    <KitArt
                      design={e.design}
                      view="shirt"
                      maker={v.makerName}
                      crestText={sv.crestText}
                      className="h-[72px] w-[72px]"
                    />
                    <b className="pop-d text-sm">
                      {KIT_SLOT_LABEL[e.slot]} {e.year}
                    </b>
                    <span className="pop-faint text-xs">{e.annata?.label ?? 'annata'}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ---- La presentazione a tutto schermo ---- */}
      {show &&
        createPortal(
          <dialog open className="pop-launch" aria-modal="true" aria-labelledby="kit-launch-title">
            {(
              [
                ['#f5c518', 8, 12, 140],
                ['#1f4fd8', 82, 8, 190],
                ['#f5c518', 88, 70, 110],
                ['#1f4fd8', 4, 76, 160],
                ['#f2ede1', 46, 88, 60],
              ] as const
            ).map(([c, x, y, sz], i) => (
              <span
                key={`${x}-${y}`}
                className="pop-splat"
                style={{
                  left: `${x}%`,
                  top: `${y}%`,
                  width: sz * 1.5,
                  animationDelay: `${0.2 + i * 0.12}s`,
                  transformOrigin: '50% 40%',
                }}
              >
                <Splat color={c} seed={i + 3} size={sz * 1.5} />
              </span>
            ))}
            <div className="in">
              <div className="kitwrap">
                <KitArt design={show.design} view="front" {...art} player={player} />
              </div>
              <div>
                <span className="kick">
                  {session.club.name.toUpperCase()} · STAGIONE {season}
                </span>
                <h1 id="kit-launch-title">{title(show.slot)}</h1>
                <p className="q">“{show.quote}”</p>
                <span className="st">
                  Il magazzino prevede {show.sold.toLocaleString('it-IT')} maglie vendute
                </span>
                <div className="mt-[22px] flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    className="pop-btn y"
                    onClick={() => doDownload(show.design, show.slot)}
                  >
                    Scarica immagine
                  </button>
                  {/* biome-ignore lint/a11y/noAutofocus: la presentazione è modale, il focus va sul Chiudi */}
                  <button type="button" className="pop-btn" autoFocus onClick={() => setShow(null)}>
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
