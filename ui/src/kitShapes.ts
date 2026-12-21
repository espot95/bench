/**
 * Forme, etichette e font dell'atelier divise — condivisi tra il renderer SVG
 * (KitShirt) e il tavolo da lavoro react-konva (KitEditor), senza cicli.
 */

import type { KitDecalShape, KitFont } from '../../src/core/types';

/** Le forme GEOMETRICHE (path centrati sull'origine, raggio ~6 unità di viewBox). */
export type GeomShape = Exclude<KitDecalShape, 'testo' | 'logo'>;

export const DECAL_D: Record<GeomShape, string> = {
  stella:
    'M0,-6 L1.76,-1.85 L6,-1.85 L2.85,0.7 L3.7,5 L0,2.5 L-3.7,5 L-2.85,0.7 L-6,-1.85 L-1.76,-1.85 Z',
  cerchio: 'M0,-6 A6,6 0 1,0 0,6 A6,6 0 1,0 0,-6 Z',
  rombo: 'M0,-6 L6,0 L0,6 L-6,0 Z',
  triangolo: 'M0,-6 L6,5 L-6,5 Z',
  cuore: 'M0,5 C-7,-1 -5,-7 0,-3 C5,-7 7,-1 0,5 Z',
  fulmine: 'M1.5,-6 L-3.5,1 L-0.5,1 L-1.5,6 L3.5,-1 L0.5,-1 Z',
  croce:
    'M-1.8,-6 L1.8,-6 L1.8,-1.8 L6,-1.8 L6,1.8 L1.8,1.8 L1.8,6 L-1.8,6 L-1.8,1.8 L-6,1.8 L-6,-1.8 L-1.8,-1.8 Z',
  mezzaluna: 'M2,-5.5 A6,6 0 1,0 2,5.5 A4.6,4.6 0 1,1 2,-5.5 Z',
  strisciaCorta: 'M-8,-2 L8,-2 L8,2 L-8,2 Z',
};

export const DECAL_LABEL: Record<GeomShape, string> = {
  stella: 'Stella',
  cerchio: 'Cerchio',
  rombo: 'Rombo',
  triangolo: 'Triangolo',
  cuore: 'Cuore',
  fulmine: 'Fulmine',
  croce: 'Croce',
  mezzaluna: 'Mezzaluna',
  strisciaCorta: 'Striscia corta',
};

export const GEOM_SHAPES = Object.keys(DECAL_D) as GeomShape[];

/** Stack web-safe dei caratteri per le scritte (identici in SVG e Konva).
    I tre nuovi evocano gli sponsor veri: compagnie aeree/scommesse (impatto),
    tech (mono), food/retail (morbido) — corsivo è già la cola, serif il lusso. */
export const FONT_FAMILY: Record<KitFont, string> = {
  block: 'Verdana, sans-serif',
  corsivo: '"Brush Script MT", "Segoe Script", cursive',
  serif: 'Georgia, serif',
  impatto: 'Impact, "Arial Narrow", sans-serif',
  mono: '"Courier New", monospace',
  morbido: '"Comic Sans MS", "Trebuchet MS", sans-serif',
  poster: 'Anton, sans-serif',
  pennarello: '"Permanent Marker", cursive',
  classico: '"Barlow Condensed", sans-serif',
};

export const FONT_LABEL: Record<KitFont, string> = {
  block: 'Stampatello',
  corsivo: 'Corsivo',
  serif: 'Serif',
  impatto: 'Impatto',
  mono: 'Macchina',
  morbido: 'Morbido',
  poster: 'Poster',
  pennarello: 'Pennarello',
  classico: 'Classico',
};

/** Limiti dell'editor (anche per il peso dei salvataggi). */
export const MAX_DECALS = 8;
export const MAX_LOGOS = 3;
export const MAX_TEXT_LEN = 14;

/** Glifi del marchio tecnico (centrati in 0,0, ~4 unità): scelto via hash dal nome. */
const MAKER_GLYPHS = [
  'M-2.2,1.4 L0,-1.4 L2.2,1.4 L1.1,1.4 L0,0 L-1.1,1.4 Z', // chevron
  'M0,-1.8 L1.8,0 L0,1.8 L-1.8,0 Z', // rombo
  'M-0.4,-1.8 L1.2,-1.8 L0.2,-0.2 L1.4,-0.2 L-1.2,1.8 L-0.3,0.3 L-1.4,0.3 Z', // saetta
  'M0,-1.7 A1.7,1.7 0 1,0 0.001,-1.7 Z M0,-0.7 A0.7,0.7 0 1,1 0.001,-0.7 Z', // anello
  'M-2,0.6 Q-1,-1 0,0 Q1,1 2,-0.6 L2,0.4 Q1,1.8 0,0.9 Q-1,0 -2,1.6 Z', // onda
  'M0,-1.7 L1.9,1.3 L-1.9,1.3 Z', // triangolo
] as const;

export const makerGlyphOf = (name: string): string => {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return MAKER_GLYPHS[h % MAKER_GLYPHS.length] ?? MAKER_GLYPHS[0];
};

/** Il carattere del marchio tecnico è IDENTITÀ del brand: deterministico dal nome. */
const MAKER_FONTS: readonly KitFont[] = ['block', 'serif', 'impatto', 'mono', 'morbido'];
export const makerFontOf = (name: string): KitFont => {
  let h = 7;
  for (let i = 0; i < name.length; i++) h = (h * 37 + name.charCodeAt(i)) >>> 0;
  return MAKER_FONTS[h % MAKER_FONTS.length] ?? 'block';
};
