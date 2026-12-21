/**
 * UI-side game session (SHELL: wires the pure engine, no game logic — MODULE_UI).
 * Mirrors the manage-loop essentials for the MANAGER career, in the browser.
 */

import { leagueOfClub, nationOfClub } from '../../../src/core/types';
import type { KitDesign, KitPattern, KitSlot, KitStyle } from '../../../src/core/types';
import {
  KIT_SLOTS,
  type KitCheck,
  checkCounts,
  deltaE,
  kitChecks,
  luminance,
} from '../../../src/finances/kit-checks';
import {
  hasFeature,
  kitLaunchEstimate,
  kitPrice,
  launchKitDeal,
  launchKitSlot,
} from '../../../src/finances/marketing';
import { clubIdentity } from '../identity';
import { rng } from '../pop';
import { shirtOf } from './scheda';
import { gazzetta, hashStr, refreshTreasury } from './shared';

import type { GameSession } from '../game';
import { ensureMarketing } from './marketing';

// ---- ATELIER DELLE DIVISE (E): editor, proposte sponsor, verdetto, archivio ----

/** I colori sociali del club (l'ancora della fedeltà). */
function identityColors(s: GameSession): { primary: string; secondary: string } {
  const league = leagueOfClub(s.world, s.club.id);
  const nation = nationOfClub(s.world, s.club.id)?.code ?? 'ITA';
  const id = clubIdentity(s.club.name, s.club.reputation, league.name, nation);
  return { primary: id.primary, secondary: id.secondary };
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [
    Number.parseInt(v.slice(0, 2), 16) || 0,
    Number.parseInt(v.slice(2, 4), 16) || 0,
    Number.parseInt(v.slice(4, 6), 16) || 0,
  ];
}

function colorDist(a: string, b: string): number {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return Math.sqrt((r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2) / 441.7;
}

/** Fedeltà [0..1] della divisa ai colori sociali (corpo+dettaglio, il migliore dei versi). */
export function kitFidelity(s: GameSession, design: KitDesign): number {
  const id = identityColors(s);
  const dritta =
    (colorDist(design.primary, id.primary) + colorDist(design.secondary, id.secondary)) / 2;
  const rovescia =
    (colorDist(design.primary, id.secondary) + colorDist(design.secondary, id.primary)) / 2;
  return Math.max(0, 1 - Math.min(dritta, rovescia) * 1.6);
}

/** Com'era quell'annata? Per la rievocazione: oro, buona o anonima. */
export function annataOf(s: GameSession, year: number): { label: string; golden: boolean } | null {
  const e = (s.annals ?? []).find((a) => a.year === year);
  if (!e) return null;
  if (e.cupWon && e.position === 1 && e.tier === 1) return { label: 'DOPPIETTA', golden: true };
  if (e.position === 1 && e.tier === 1) return { label: 'campioni', golden: true };
  if (e.cupWon) return { label: 'coppa vinta', golden: true };
  if (e.promoted) return { label: 'promozione', golden: true };
  if (e.relegated) return { label: 'retrocessione', golden: false };
  if (e.position <= 4) return { label: `${e.position}º posto`, golden: false };
  return { label: `${e.position}º posto`, golden: false };
}

const KIT_PATTERNS: KitPattern[] = [
  'tinta',
  'palato',
  'palatoSottile',
  'fasciato',
  'fasciaUnica',
  'sash',
  'bandaSottile',
  'mezzo',
  'quarti',
  'croce',
  'scacchi',
  'rombi',
  'vstorica',
  'sfumato',
  'spallato',
  'palaCentrale',
  'gessato',
  'cerchiato',
  'diagonaleDoppia',
  'metaOrizzontale',
  'geometrico90',
  'saetta',
  'onda',
  'doppiaV',
];

/** Le 3 proposte dello sponsor tecnico (deterministiche da brand+anno). */
function sponsorKitProposals(s: GameSession): { brandName: string; designs: KitDesign[] } | null {
  const tech =
    (s.club.sponsors ?? []).find((c) => c.slot === 'tecnico') ??
    (s.club.sponsors ?? []).find((c) => c.slot === 'maglia');
  if (!tech) return null;
  const id = identityColors(s);
  const shade = (hex: string, f: number) => {
    const [r, g, b] = hexToRgb(hex);
    const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f)));
    return `#${c(r).toString(16).padStart(2, '0')}${c(g).toString(16).padStart(2, '0')}${c(b).toString(16).padStart(2, '0')}`;
  };
  const designs: KitDesign[] = [0, 1, 2].map((i) => {
    const h = hashStr(`${tech.brandId}|kit|${s.year}|${i}`);
    const pattern = KIT_PATTERNS[h % KIT_PATTERNS.length] ?? 'palato';
    const flip = h % 2 === 0;
    return {
      pattern,
      primary: flip ? id.primary : id.secondary,
      secondary: flip ? id.secondary : id.primary,
      sleeves: i === 2 ? shade(id.primary, 0.55) : flip ? id.primary : id.secondary,
      collar: i === 1 ? '#f5f5f4' : shade(id.secondary, 0.7),
      style: (['moderno', 'storico', 'creativo'] as const)[i % 3] as KitStyle,
      origin: 'sponsor',
    };
  });
  return { brandName: tech.brandName, designs };
}

/** La vista dell'Atelier: maglia dell'anno, archivio con le annate, proposte sponsor. */
export function kitAtelierView(s: GameSession) {
  const m = ensureMarketing(s);
  const kits = m.kits ?? { archive: [] };
  return {
    owned: hasFeature(s.club, 'divise'),
    launched: kits.current?.year === s.year,
    current: kits.current ?? null,
    identity: identityColors(s),
    sponsorName: (s.club.sponsors ?? []).find((c) => c.slot === 'maglia')?.brandName ?? null,
    makerName: (s.club.sponsors ?? []).find((c) => c.slot === 'tecnico')?.brandName ?? null,
    proposals: sponsorKitProposals(s),
    archive: [...kits.archive]
      .reverse()
      .slice(0, 12)
      .map((e) => ({
        year: e.year,
        design: e.design,
        verdictPct: e.verdictPct,
        annata: annataOf(s, e.year),
        slot: e.slot ?? ('casa' as KitSlot),
      })),
  };
}

/** Lancia la divisa dell'anno: verdetto della piazza, incasso merch, archivio. */
export function launchKit(s: GameSession, design: KitDesign): string {
  if (!hasFeature(s.club, 'divise')) return "Prima serve l'Atelier delle divise.";
  ensureMarketing(s);
  const golden =
    design.origin === 'rievocazione' && design.sourceYear !== undefined
      ? (annataOf(s, design.sourceYear)?.golden ?? false)
      : false;
  const res = launchKitDeal(s.world, s.club, design, s.year, {
    fidelity: kitFidelity(s, design),
    golden,
  });
  if (!res) return 'La maglia di quest’anno è già stata lanciata: la prossima all’estate.';
  refreshTreasury(s);
  const rievoca =
    design.origin === 'rievocazione' && design.sourceYear !== undefined
      ? ` La rievocazione del ${design.sourceYear} ${golden ? 'fa impazzire i nostalgici' : 'lascia qualche alzata di spalle'}.`
      : '';
  gazzetta(
    s,
    0,
    res.verdict === 'amore'
      ? `NUOVA MAGLIA (${design.style}): la piazza la ama — ${(res.income / 1e6).toFixed(1)}M di merchandising al lancio.${rievoca}`
      : res.verdict === 'fischi'
        ? `Nuova maglia (${design.style}): fischi dalla curva. Vende comunque ${(res.income / 1e6).toFixed(1)}M.${rievoca}`
        : `Nuova maglia (${design.style}): accoglienza tiepida, ${(res.income / 1e6).toFixed(1)}M al lancio.${rievoca}`,
  );
  return res.verdict === 'amore'
    ? `La piazza la AMA (${res.verdictPct}/100): +${(res.income / 1e6).toFixed(1)}M di merch.`
    : res.verdict === 'fischi'
      ? `Fischi (${res.verdictPct}/100)... ma ${(res.income / 1e6).toFixed(1)}M entrano comunque.`
      : `Tiepida (${res.verdictPct}/100): ${(res.income / 1e6).toFixed(1)}M di merch.`;
}

/** Prezzo base del biglietto in € (richiesta utente); null = torna al default di lega. */

// ---- LE QUATTRO DIVISE (MODULE_STADIUM E-quater, prototipo bench-divise) ----

export const KIT_SLOT_LABEL: Record<KitSlot, string> = {
  casa: 'Casa',
  trasferta: 'Trasferta',
  terza: 'Terza',
  portiere: 'Portiere',
};

/** La palette della curva (nome parlante di ogni colore). */
export const KIT_PALETTE: readonly (readonly [string, string])[] = [
  ['#1f4fd8', 'Blu seggiolino'],
  ['#f5c518', 'Giallo spray'],
  ['#f2ede1', 'Bianco gesso'],
  ['#ffffff', 'Bianco'],
  ['#141414', 'Nero asfalto'],
  ['#8a8f98', 'Grigio cemento'],
  ['#c9301f', 'Rosso fumogeno'],
  ['#7a1f3d', 'Granata'],
  ['#1d8a3a', 'Verde prato'],
  ['#39d353', 'Verde acido'],
  ['#5ec8f2', 'Celeste'],
  ['#ff7a1a', 'Arancio'],
];

const INK = '#141414';
const CHALK = '#f2ede1';

/** Le lettere dello stemma: iniziali del nome del club (max 3). */
export function clubCrestText(s: GameSession): string {
  const words = s.club.name
    .replace(/[^\p{L}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 1) return (words[0] ?? 'FC').slice(0, 3).toUpperCase();
  return words
    .map((w) => w[0] ?? '')
    .join('')
    .slice(0, 3)
    .toUpperCase();
}

const inkOn = (bg: string) => (luminance(bg) > 0.4 ? INK : '#ffffff');

/** Le quattro divise di partenza, dai colori sociali del club. */
export function defaultKitSet(s: GameSession): Record<KitSlot, KitDesign> {
  const { primary: P, secondary: S } = identityColors(s);
  const text = clubCrestText(s);
  const gk =
    ['#39d353', '#ff7a1a', '#5ec8f2', '#f5c518'].find(
      (c) => deltaE(c, P) > 25 && deltaE(c, S) > 25,
    ) ?? '#39d353';
  const base = { style: 'moderno' as KitStyle, origin: 'utente' as const };
  return {
    casa: {
      ...base,
      pattern: 'palato',
      primary: P,
      secondary: S,
      accent: INK,
      sleeves: P,
      collar: INK,
      collarCut: 'girocollo',
      sleevesBody: true,
      cuffs: INK,
      crest: { shape: 'scudo', bg: S, fg: INK, text },
      sponsorColor: inkOn(P),
      sponsorFont: 'poster',
      back: { font: 'stencil', color: '#ffffff', outline: INK, panel: P },
      shorts: { color: INK, trim: S },
      socks: { color: P, hoops: S },
    },
    trasferta: {
      ...base,
      pattern: 'sash',
      primary: CHALK,
      secondary: P,
      accent: S,
      sleeves: CHALK,
      collar: P,
      collarCut: 'v',
      sleevesBody: false,
      cuffs: P,
      crest: { shape: 'scudo', bg: P, fg: S, text },
      sponsorColor: INK,
      sponsorFont: 'poster',
      back: { font: 'stencil', color: P, outline: CHALK },
      shorts: { color: CHALK, trim: P },
      socks: { color: CHALK },
    },
    terza: {
      ...base,
      style: 'creativo',
      pattern: 'spray',
      primary: INK,
      secondary: S,
      accent: CHALK,
      sleeves: INK,
      collar: S,
      collarCut: 'retro',
      sleevesBody: true,
      cuffs: S,
      crest: { shape: 'tondo', bg: S, fg: INK, text },
      sponsorColor: CHALK,
      sponsorFont: 'pennarello',
      back: { font: 'poster', color: S, outline: INK },
      shorts: { color: INK, trim: S },
      socks: { color: INK, hoops: S },
    },
    portiere: {
      ...base,
      pattern: 'vstorica',
      primary: gk,
      secondary: INK,
      accent: CHALK,
      sleeves: gk,
      collar: INK,
      collarCut: 'polo',
      longSleeves: true,
      sleevesBody: false,
      cuffs: INK,
      crest: { shape: 'scudo', bg: INK, fg: gk, text },
      sponsorColor: INK,
      sponsorFont: 'poster',
      back: { font: 'stencil', color: INK, outline: gk },
      shorts: { color: INK, trim: gk },
      socks: { color: gk, hoops: INK },
    },
  };
}

/** Le quattro divise in lavorazione (la casa di un save vecchio parte da quella presentata). */
export function kitSet(s: GameSession): Record<KitSlot, KitDesign> {
  const kits = s.club.marketing?.kits;
  const def = defaultKitSet(s);
  const casa = kits?.set?.casa ?? kits?.current?.design ?? def.casa;
  return {
    casa,
    trasferta: kits?.set?.trasferta ?? def.trasferta,
    terza: kits?.set?.terza ?? def.terza,
    portiere: kits?.set?.portiere ?? def.portiere,
  };
}

function lastPatternOf(s: GameSession, slot: KitSlot): KitDesign['pattern'] | undefined {
  const arch = s.club.marketing?.kits?.archive ?? [];
  for (let i = arch.length - 1; i >= 0; i--) {
    const e = arch[i];
    if (e && (e.slot ?? 'casa') === slot && e.year < s.year) return e.design.pattern;
  }
  return undefined;
}

function launchCtx(s: GameSession, slot: KitSlot, set: Record<KitSlot, KitDesign>) {
  const design = set[slot];
  const id = identityColors(s);
  const checks = kitChecks(set, slot, {
    clubColors: [id.primary, id.secondary],
    hasSponsor: (s.club.sponsors ?? []).some((c) => c.slot === 'maglia'),
    lastPattern: lastPatternOf(s, slot),
  });
  const golden =
    design.origin === 'rievocazione' && design.sourceYear !== undefined
      ? (annataOf(s, design.sourceYear)?.golden ?? false)
      : false;
  const fid = kitFidelity(s, design);
  return {
    checks,
    ctx: {
      fidelity: slot === 'casa' ? fid : Math.max(fid, 0.5),
      golden,
      checks: checkCounts(checks),
    },
  };
}

/** Tutto quello che serve al magazzino divise per disegnare la pagina. */
export function kitSetView(s: GameSession) {
  const set = kitSet(s);
  const kits = s.club.marketing?.kits;
  const per = {} as Record<
    KitSlot,
    {
      checks: KitCheck[];
      price: number;
      launched: boolean;
      est: { verdictPct: number; income: number; sold: number };
    }
  >;
  for (const slot of KIT_SLOTS) {
    const { checks, ctx } = launchCtx(s, slot, set);
    const launched =
      slot === 'casa'
        ? kits?.current?.year === s.year || kits?.launched?.casa === s.year
        : kits?.launched?.[slot] === s.year;
    per[slot] = {
      checks,
      price: kitPrice(s.club, slot),
      launched,
      est: kitLaunchEstimate(s.world, s.club, slot, set[slot], ctx),
    };
  }
  const squad = s.club.playerIds
    .map((id) => s.world.players.get(id))
    .filter((p): p is NonNullable<typeof p> => !!p)
    .map((p) => ({
      name: p.name.split(' ').slice(-1)[0] ?? p.name,
      no: shirtOf(s, p, s.club) ?? 0,
      gk: p.position === 'GK',
    }))
    .sort((a, b) => a.no - b.no);
  return { set, per, squad, crestText: clubCrestText(s) };
}

export function saveKitDesign(s: GameSession, slot: KitSlot, design: KitDesign): void {
  const m = ensureMarketing(s);
  const kits = m.kits ?? { archive: [] };
  m.kits = { ...kits, set: { ...kits.set, [slot]: design } };
}

export function setKitPrice(s: GameSession, slot: KitSlot, price: number): void {
  const m = ensureMarketing(s);
  const kits = m.kits ?? { archive: [] };
  m.kits = { ...kits, prices: { ...kits.prices, [slot]: Math.round(price) } };
}

/** Riporta lo slot alla divisa di partenza. */
export function resetKitDesign(s: GameSession, slot: KitSlot): KitDesign {
  const d = defaultKitSet(s)[slot];
  saveKitDesign(s, slot, d);
  return d;
}

/** «Ispirami»: una divisa sensata, seminata da anno+slot+contatore (niente Math.random). */
export function inspireKit(s: GameSession, slot: KitSlot, n: number): KitDesign {
  const R = rng(hashStr(`${s.club.id}|ispira|${s.year}|${slot}|${n}`));
  const pick = <T>(a: readonly T[]): T => a[Math.floor(R() * a.length)] as T;
  const id = identityColors(s);
  const club = [id.primary, id.secondary];
  const cols = KIT_PALETTE.map((p) => p[0]);
  const c1 = slot === 'casa' ? pick(club) : pick(cols);
  let c2 = pick(cols);
  for (let i = 0; i < 20 && deltaE(c1, c2) < 25; i++) c2 = pick(cols);
  const c3 =
    [INK, CHALK, '#ffffff', ...club].find(
      (c) => deltaE(c, c1) > 15 && deltaE(c, c2) > 15 && R() > 0.3,
    ) ?? INK;
  const ink = inkOn(c1);
  const pattern = pick(KIT_PATTERNS.concat(['spray']));
  return {
    pattern,
    primary: c1,
    secondary: c2,
    accent: c3,
    sleeves: c1,
    collar: pick([c2, c3]),
    collarCut: pick(['girocollo', 'v', 'polo', 'retro'] as const),
    longSleeves: slot === 'portiere',
    sleevesBody: R() > 0.4,
    cuffs: pick([c2, c3, '']),
    crest: {
      shape: pick(['scudo', 'tondo', 'rombo', 'stendardo'] as const),
      bg: c2,
      fg: c3,
      text: clubCrestText(s),
      star: R() > 0.7,
    },
    sponsorColor: ink,
    sponsorFont: pick(['poster', 'pennarello', 'classico'] as const),
    back: {
      font: pick(['stencil', 'classico', 'poster'] as const),
      color: ink,
      outline: c2,
      panel: R() > 0.5 ? c1 : undefined,
    },
    shorts: { color: pick([c1, c3, INK, CHALK]), trim: c2 },
    socks: { color: pick([c1, c3]), hoops: R() > 0.4 ? c2 : undefined },
    style: pick(['moderno', 'storico', 'creativo'] as const),
    origin: 'utente',
  };
}

/** Presenta una delle quattro divise: verdetto, incasso, gazzetta. */
export function presentKit(
  s: GameSession,
  slot: KitSlot,
): { ok: boolean; text: string; verdictPct: number; sold: number; income: number } {
  const none = { verdictPct: 0, sold: 0, income: 0 };
  if (!hasFeature(s.club, 'divise'))
    return { ok: false, text: "Prima serve l'Atelier delle divise.", ...none };
  ensureMarketing(s);
  const set = kitSet(s);
  const design = set[slot];
  const { ctx } = launchCtx(s, slot, set);
  const price = kitPrice(s.club, slot);
  const res = launchKitSlot(s.world, s.club, slot, design, s.year, ctx);
  if (!res)
    return {
      ok: false,
      text: `La divisa ${KIT_SLOT_LABEL[slot].toLowerCase()} di quest’anno è già stata presentata.`,
      ...none,
    };
  refreshTreasury(s);
  const sold = Math.round(res.income / Math.max(1, price - 16));
  const nome = KIT_SLOT_LABEL[slot].toUpperCase();
  gazzetta(
    s,
    0,
    res.verdict === 'amore'
      ? `NUOVA MAGLIA ${nome}: la piazza la ama — ${(res.income / 1e6).toFixed(1)}M di merchandising al lancio.`
      : res.verdict === 'fischi'
        ? `Nuova maglia ${nome}: fischi dalla curva. Vende comunque ${(res.income / 1e6).toFixed(1)}M.`
        : `Nuova maglia ${nome}: accoglienza tiepida, ${(res.income / 1e6).toFixed(1)}M al lancio.`,
  );
  return {
    ok: true,
    text: `${sold.toLocaleString('it-IT')} maglie vendute in stagione, ${(res.income / 1e6).toFixed(2)}M di incasso netto.`,
    verdictPct: res.verdictPct,
    sold,
    income: res.income,
  };
}
