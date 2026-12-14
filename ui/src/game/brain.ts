/**
 * LA MENTE DI GIOCO (MODULE_UI §11-quater, dal prototipo utente "bench-lavagna"):
 * i dati del cervello 3D in testa alla scheda. Derivati PURI, mai memorizzati.
 * Luminosità = quanto un tratto è TIPICO di lui (forma degli attributi rispetto
 * alla sua media, come l'archetipo), MAI quanto è bravo. La nebbia è la conoscenza.
 */

import type { PlayerSeasonStats } from '../../../src/engine/player-stats';
import type { GameSession } from '../game';
import { worldPlayerStats } from '../game';
import { conoscenzaOf, findByName } from './scheda';
import { hashStr } from './shared';

export interface BrainRegion {
  id: 'visione' | 'tecnica' | 'tattica' | 'carattere' | 'istinto';
  label: string;
  color: string;
}

export const BRAIN_REGIONS: readonly BrainRegion[] = [
  { id: 'visione', label: 'Visione e decisioni', color: '#338ced' },
  { id: 'tecnica', label: 'Tecnica', color: '#e24d8b' },
  { id: 'tattica', label: 'Intelligenza tattica', color: '#9887ef' },
  { id: 'carattere', label: 'Carattere', color: '#00a888' },
  { id: 'istinto', label: 'Istinto e coordinazione', color: '#e76624' },
];

type StatKey = keyof PlayerSeasonStats;
type MindKey = 'leadership' | 'composure' | 'ambition' | 'temperament';

interface TraitDef {
  id: string;
  r: BrainRegion['id'];
  label: string;
  /** Attributi la cui FORMA dice quanto il tratto è tipico. */
  attrs?: string[];
  /** Personalità (area carattere). */
  mind?: MindKey;
  /** Conteggio stagionale per la didascalia. */
  stat?: StatKey;
  statLabel?: string;
}

const OUTFIELD_TECNICA: TraitDef[] = [
  {
    id: 'dribbling',
    r: 'tecnica',
    label: 'Dribbling stretto',
    attrs: ['dribbling'],
    stat: 'dribbles',
    statLabel: 'dribbling riusciti',
  },
  {
    id: 'controllo',
    r: 'tecnica',
    label: 'Primo controllo',
    attrs: ['dribbling', 'passing'],
    stat: 'passesOk',
    statLabel: 'passaggi riusciti',
  },
  {
    id: 'tiro',
    r: 'tecnica',
    label: 'Conclusione',
    attrs: ['finishing'],
    stat: 'shots',
    statLabel: 'tiri',
  },
  {
    id: 'cross',
    r: 'tecnica',
    label: 'Cross tagliato',
    attrs: ['passing', 'pace'],
    stat: 'keyPasses',
    statLabel: 'passaggi chiave',
  },
  {
    id: 'testa',
    r: 'tecnica',
    label: 'Colpo di testa',
    attrs: ['strength'],
    stat: 'aerialsWon',
    statLabel: 'duelli aerei vinti',
  },
];
const GK_TECNICA: TraitDef[] = [
  {
    id: 'riflessi',
    r: 'tecnica',
    label: 'Riflessi',
    attrs: ['reflexes'],
    stat: 'saves',
    statLabel: 'parate',
  },
  {
    id: 'presa',
    r: 'tecnica',
    label: 'Presa sicura',
    attrs: ['handling'],
    stat: 'saves',
    statLabel: 'parate',
  },
  { id: 'uscite', r: 'tecnica', label: 'Uscite alte', attrs: ['aerial'] },
  { id: 'unocontrouno', r: 'tecnica', label: 'Uno contro uno', attrs: ['oneOnOne'] },
  { id: 'calma', r: 'tecnica', label: 'Calma tra i pali', attrs: ['composure'] },
];
const COMMON: TraitDef[] = [
  {
    id: 'lettura',
    r: 'visione',
    label: 'Lettura del gioco',
    attrs: ['decisions', 'positioning'],
    stat: 'recoveries',
    statLabel: 'palloni recuperati',
  },
  {
    id: 'filtrante',
    r: 'visione',
    label: 'Ultimo passaggio',
    attrs: ['passing', 'decisions'],
    stat: 'keyPasses',
    statLabel: 'passaggi chiave',
  },
  {
    id: 'cambio',
    r: 'visione',
    label: 'Cambio di gioco',
    attrs: ['passing'],
    stat: 'progPasses',
    statLabel: 'passaggi in avanti',
  },
  {
    id: 'tempi',
    r: 'visione',
    label: 'Scelta dei tempi',
    attrs: ['decisions', 'composure'],
    stat: 'shotsOnTarget',
    statLabel: 'tiri nello specchio',
  },
  {
    id: 'pressing',
    r: 'tattica',
    label: 'Pressione coordinata',
    attrs: ['workRate', 'stamina'],
    stat: 'tacklesWon',
    statLabel: 'contrasti vinti',
  },
  {
    id: 'posizione',
    r: 'tattica',
    label: 'Posizionamento',
    attrs: ['positioning'],
    stat: 'interceptions',
    statLabel: 'intercetti',
  },
  {
    id: 'disciplina',
    r: 'tattica',
    label: 'Disciplina tattica',
    attrs: ['workRate', 'positioning'],
  },
  {
    id: 'copertura',
    r: 'tattica',
    label: 'Copertura preventiva',
    attrs: ['marking', 'positioning'],
    stat: 'clearances',
    statLabel: 'respinte',
  },
  { id: 'leader', r: 'carattere', label: 'Leadership', mind: 'leadership' },
  { id: 'freddezza', r: 'carattere', label: 'Freddezza', mind: 'composure' },
  { id: 'ambizione', r: 'carattere', label: 'Ambizione', mind: 'ambition' },
  { id: 'temperamento', r: 'carattere', label: 'Temperamento', mind: 'temperament' },
  {
    id: 'scatto',
    r: 'istinto',
    label: 'Scatto breve',
    attrs: ['pace'],
    stat: 'dribbles',
    statLabel: 'dribbling riusciti',
  },
  {
    id: 'profondita',
    r: 'istinto',
    label: 'Attacco della profondità',
    attrs: ['pace', 'finishing'],
    stat: 'shots',
    statLabel: 'tiri',
  },
  {
    id: 'anticipo',
    r: 'istinto',
    label: 'Anticipo',
    attrs: ['marking', 'decisions'],
    stat: 'interceptions',
    statLabel: 'intercetti',
  },
  {
    id: 'recupero',
    r: 'istinto',
    label: 'Recupero in corsa',
    attrs: ['pace', 'stamina', 'tackling'],
    stat: 'recoveries',
    statLabel: 'palloni recuperati',
  },
];

/** Coppie di tratti che usa insieme (le sinapsi). Ids assenti per ruolo vengono saltati. */
const SYNAPSES: [string, string][] = [
  ['dribbling', 'scatto'],
  ['dribbling', 'tiro'],
  ['tiro', 'freddezza'],
  ['profondita', 'tempi'],
  ['filtrante', 'lettura'],
  ['cambio', 'controllo'],
  ['pressing', 'recupero'],
  ['pressing', 'disciplina'],
  ['posizione', 'lettura'],
  ['copertura', 'posizione'],
  ['testa', 'anticipo'],
  ['leader', 'posizione'],
  ['temperamento', 'pressing'],
  ['ambizione', 'profondita'],
  ['cross', 'scatto'],
  ['anticipo', 'lettura'],
  ['controllo', 'tempi'],
  ['freddezza', 'tempi'],
  ['recupero', 'copertura'],
  ['leader', 'disciplina'],
  ['riflessi', 'calma'],
  ['uscite', 'posizione'],
  ['unocontrouno', 'freddezza'],
  ['presa', 'lettura'],
];

/** Frasi d'archivio sul carattere (alto/basso), scelta via hash. */
const MIND_LINES: Record<MindKey, { hi: string[]; lo: string[] }> = {
  leadership: {
    hi: [
      'Richiama i compagni dopo ogni gol subito.',
      'Nello spogliatoio parlano in tanti, ascoltano lui.',
    ],
    lo: ['Preferisce lasciare la parola agli altri.', 'Segue il gruppo più di quanto lo guidi.'],
  },
  composure: {
    hi: [
      'Nei minuti finali sbaglia meno degli altri.',
      'Quando la partita scotta, chiede lui il pallone.',
    ],
    lo: ['Sotto pressione la scelta gli si accorcia.', 'Nei finali tirati lo si vede contratto.'],
  },
  ambition: {
    hi: [
      'Si ferma a lavorare dopo ogni allenamento.',
      'Ha chiesto di parlare del suo ruolo e del suo futuro.',
    ],
    lo: ['Sta bene dove sta, senza strappi.', 'Non è il tipo che bussa alla porta del mister.'],
  },
  temperament: {
    hi: [
      'Proteste e cartellini: si accende facilmente.',
      'Va tenuto d’occhio quando l’arbitro fischia contro.',
    ],
    lo: ['Mai una parola fuori posto con l’arbitro.', 'Non perde la testa nemmeno nei derby.'],
  },
};

const h01 = (k: string) => (hashStr(k) % 10_000) / 10_000;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export interface BrainNode {
  id: string;
  r: BrainRegion['id'];
  label: string;
  /** Quanto è TIPICO di lui [0.05,1] — mai quanto è bravo. */
  sig: number;
  known: boolean;
  evidence: string;
}

export interface BrainView {
  playerId: string;
  name: string;
  shirt: number | null;
  mine: boolean;
  clubName: string;
  roleLine: string;
  knowledge: number;
  knowledgeLabel: string;
  obs: number;
  nodes: BrainNode[];
  links: { a: string; b: string; w: number }[];
  /** Testa del momento [0,1] dal morale; sotto 0.45 gli impulsi sono nervosi. */
  activity: number;
  nervous: boolean;
}

const POS_TEXT: Record<string, string> = {
  GK: 'Portiere',
  DF: 'Difensore',
  MF: 'Centrocampista',
  FW: 'Attaccante',
};

/** I dati della mente di gioco di un giocatore (per nome, come la scheda). */
export function brainView(s: GameSession, name: string): BrainView | null {
  const found = findByName(s, name);
  if (!found) return null;
  const { p, owner } = found;
  const mine = owner?.id === s.club.id;
  const c = conoscenzaOf(s, p);
  const knowledge = c.pct;
  const attrs = p.attributes as unknown as Record<string, number>;
  const vals = Object.values(attrs);
  const mean = vals.reduce((a, b) => a + b, 0) / Math.max(1, vals.length);
  const st = worldPlayerStats(s).get(p.id);
  const pid = p.id as string;
  const gk = p.position === 'GK';
  const defs = [...(gk ? GK_TECNICA : OUTFIELD_TECNICA), ...COMMON];

  const nodes: BrainNode[] = defs.map((t) => {
    let sig: number;
    if (t.mind) {
      sig = clamp(p.personality[t.mind], 0.05, 1);
    } else {
      const present = (t.attrs ?? []).filter((k) => attrs[k] !== undefined);
      const v = present.length
        ? present.reduce((a, k) => a + (attrs[k] ?? 0), 0) / present.length
        : mean;
      // La FORMA: lo scarto dalla SUA media, non il livello assoluto.
      sig = clamp(0.5 + (v - mean) / 28, 0.05, 1);
    }
    // Per chi non è tuo, la tipicità è una stima che si affina osservando.
    if (!mine) sig = clamp(sig + (h01(`${pid}|bn|${t.id}`) - 0.5) * 0.5 * (1 - knowledge), 0.05, 1);
    const visibility = sig * 0.6 + h01(`${pid}|bk|${t.id}`) * 0.4;
    const known = knowledge >= 0.95 || visibility > 1 - knowledge * 1.1;

    let evidence: string;
    if (!mine) {
      const seen = Math.max(1, c.obs);
      evidence = `Notato dagli osservatori in ${Math.max(1, Math.round(sig * seen))} delle ${seen} partite viste.`;
    } else if (t.mind) {
      const pool = sig >= 0.55 ? MIND_LINES[t.mind].hi : MIND_LINES[t.mind].lo;
      evidence = pool[Math.floor(h01(`${pid}|ml|${t.id}`) * pool.length)] ?? pool[0] ?? '';
    } else if (t.stat && st && st.minutes > 0) {
      const n = Math.round(Number(st[t.stat] ?? 0));
      evidence = `${n} ${t.statLabel} in stagione${sig > 0.7 ? ': è una delle cose che fa più spesso' : sig < 0.3 ? ': lo fa di rado' : ''}.`;
    } else {
      evidence =
        sig > 0.7
          ? 'È uno dei tratti che distinguono il suo gioco.'
          : sig < 0.3
            ? 'Non è il suo marchio: lo fa di rado.'
            : 'Fa parte del suo repertorio, senza spiccare.';
    }
    return { id: t.id, r: t.r, label: t.label, sig, known, evidence };
  });

  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links = SYNAPSES.flatMap(([a, b]) => {
    const na = byId.get(a);
    const nb = byId.get(b);
    if (!na || !nb || !na.known || !nb.known) return [];
    const w = na.sig * nb.sig;
    return w > 0.18 ? [{ a, b, w }] : [];
  });

  const morale = p.morale ?? 0.6;
  return {
    playerId: pid,
    name: p.name,
    shirt: null,
    mine,
    clubName: owner?.name ?? 'Svincolato',
    roleLine: `${POS_TEXT[p.position] ?? p.position}, ${p.age} anni`,
    knowledge,
    knowledgeLabel: knowledge >= 0.95 ? 'Molto bene' : knowledge >= 0.55 ? 'Abbastanza' : 'Poco',
    obs: c.obs,
    nodes,
    links,
    activity: morale,
    nervous: morale < 0.45,
  };
}
