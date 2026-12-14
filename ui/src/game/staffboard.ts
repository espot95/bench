/**
 * LAVAGNA PRE-PARTITA — Fase 3 (MODULE_UI §11-sexies): intesa (SOLO informativa),
 * minacce dell'avversario, voci dello staff VERO del club e i dati della plancia
 * di luce 3D. Derivati PURI, mai memorizzati; la bravura non si mostra.
 */

import { playerArchetype } from '../../../src/core/archetypes';
import type { PlayerId } from '../../../src/core/ids';
import { runningStyle } from '../../../src/core/physique';
import { playerOverall, selectStartingXI } from '../../../src/core/ratings';
import type { ClubStaffMember, Player } from '../../../src/core/types';
import { DUEL, duelThreat } from '../../../src/engine/duels';
import type { GameSession } from '../game';
import {
  type DiagnosisLine,
  type Readiness,
  candidatesFor,
  formationDiagnosis,
  nextMatchInfo,
  readyMean,
  xiReadiness,
  xiReadyMean,
} from './readiness';
import { shirtOf } from './scheda';
import { hashStr } from './shared';
import { type BoardPhase, boardSwap, boardView } from './tactics';

const h01 = (k: string) => (hashStr(k) % 10_000) / 10_000;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const A = (p: Player) => p.attributes as unknown as Record<string, number>;

// ------------------------------------------------------------------ intesa

/** Intesa tra due compagni [0,1]: SOLO informativa (nessun effetto sul motore). */
export function intesaOf(s: GameSession, a: Player, b: Player): number {
  const tenure = Math.min(a.clubSeasons ?? 0, b.clubSeasons ?? 0);
  const rounds = new Set(
    s.season.fixtures
      .filter((m) => m.played && (m.homeClubId === s.club.id || m.awayClubId === s.club.id))
      .sort((x, y) => x.round - y.round)
      .slice(-6)
      .map((m) => m.round),
  );
  const played = (p: Player) =>
    new Set(
      s.runner
        .recentForm(p.id)
        .filter((e) => e.m >= 30 && rounds.has(e.r))
        .map((e) => e.r),
    );
  const pa = played(a);
  const together = [...played(b)].filter((r) => pa.has(r)).length / Math.max(1, rounds.size);
  const same = a.nationality === b.nationality ? 0.1 : 0;
  const settling =
    (a.transferStatus?.rampRemaining ?? 0) > 0 || (b.transferStatus?.rampRemaining ?? 0) > 0
      ? 0.6
      : 1;
  return clamp((0.15 + 0.35 * Math.min(1, tenure / 3) + 0.4 * together + same) * settling, 0.05, 1);
}

export interface IntesaLink {
  a: string;
  b: string;
  c: number;
}

/** Le coppie di titolari VICINI sulla lavagna (2 vicini per giocatore), con l'intesa. */
export function intesaLinks(s: GameSession, phase: BoardPhase): IntesaLink[] {
  const fv = boardView(s);
  const pairs = new Map<string, IntesaLink>();
  for (const x of fv.xi) {
    const cx = x.coord[phase];
    const near = fv.xi
      .filter((y) => y.id !== x.id)
      .map((y) => ({ y, d: Math.hypot(y.coord[phase].x - cx.x, y.coord[phase].y - cx.y) }))
      .sort((u, v) => u.d - v.d)
      .slice(0, 2);
    for (const { y } of near) {
      const key = [x.id, y.id].sort().join('|');
      if (pairs.has(key)) continue;
      const pa = s.world.players.get(x.id as PlayerId);
      const pb = s.world.players.get(y.id as PlayerId);
      if (!pa || !pb) continue;
      pairs.set(key, { a: x.id, b: y.id, c: intesaOf(s, pa, pb) });
    }
  }
  return [...pairs.values()];
}

// ------------------------------------------------------------------ minacce

export interface Threat {
  name: string;
  trait: string;
  /** Il TUO titolare che la marca. */
  facesId: string;
  facesName: string;
  duel: 'good' | 'mid' | 'bad';
}

function nextOpponent(s: GameSession) {
  if (s.runner.isFinished()) return null;
  const round = s.runner.nextRound();
  const m = s.season.fixtures.find(
    (x) => x.round === round && (x.homeClubId === s.club.id || x.awayClubId === s.club.id),
  );
  if (!m) return null;
  const opp = s.world.clubs.get(m.homeClubId === s.club.id ? m.awayClubId : m.homeClubId);
  return opp ?? null;
}

/** Quanto un tuo uomo soffre un attaccante (più basso = meglio), come il duello di giornata. */
function markScore(atk: Player, def: Player): number {
  const atkPace = A(atk).pace ?? 60;
  const atkStyle = runningStyle(atk).id;
  const raw = clamp((atkPace - (A(def).pace ?? 60)) / DUEL.PACE_GAP_SPAN, 0, 1);
  const dStyle = runningStyle(def).id;
  let gap = raw;
  if (atkStyle === 'esplosivo') gap += DUEL.BURST_EDGE;
  if (atkStyle === 'falcata' && raw >= DUEL.OPEN_GAP) gap += DUEL.STRIDE_EDGE;
  if (dStyle === 'esplosivo' || dStyle === 'frequenza') gap -= DUEL.BURST_COVER;
  if (dStyle === 'falcata' && raw >= DUEL.OPEN_GAP) gap -= DUEL.STRIDE_COVER;
  return clamp(gap, 0, 1) * 0.7 + (1 - (A(def).marking ?? 50) / 100) * 0.3;
}

/** Le 3 minacce più pericolose del prossimo avversario, ognuna col suo marcatore. */
export function threatsView(s: GameSession): Threat[] {
  const opp = nextOpponent(s);
  if (!opp) return [];
  const attackers = selectStartingXI(opp, s.world)
    .filter((p) => (p.position === 'FW' || p.position === 'MF') && duelThreat(p) >= 0.3)
    .sort((a, b) => duelThreat(b) - duelThreat(a))
    .slice(0, 3);
  const mine = boardView(s)
    .xi.map((x) => s.world.players.get(x.id as PlayerId))
    .filter((p): p is Player => p !== undefined && (p.position === 'DF' || p.position === 'MF'));
  const used = new Set<string>();
  const out: Threat[] = [];
  for (const atk of attackers) {
    let best: { p: Player; score: number } | null = null;
    for (const d of mine) {
      if (used.has(d.id as string)) continue;
      const sc = markScore(atk, d);
      if (!best || sc < best.score) best = { p: d, score: sc };
    }
    if (!best) continue;
    used.add(best.p.id as string);
    out.push({
      name: atk.name,
      trait: `${playerArchetype(atk).label}, corsa ${runningStyle(atk).label.toLowerCase()}`,
      facesId: best.p.id as string,
      facesName: best.p.name,
      duel: best.score < 0.35 ? 'good' : best.score < 0.5 ? 'mid' : 'bad',
    });
  }
  return out;
}

// ------------------------------------------------------------------ staff

export interface StaffVoice {
  name: string;
  role: string;
  reliability: string;
  initials: string;
}

const ROLE_TEXT: Record<ClubStaffMember['role'], string> = {
  vice: 'Vice allenatore',
  preparatore: 'Preparatore atletico',
  medico: 'Medico sociale',
};

function voiceOf(s: GameSession, role: ClubStaffMember['role']): StaffVoice & { quality: number } {
  const m = s.club.staff?.find((x) => x.role === role);
  const name = m?.name ?? ROLE_TEXT[role];
  const q = m?.quality ?? 55;
  return {
    name,
    role: ROLE_TEXT[role],
    quality: q,
    reliability: q >= 70 ? 'Affidabile' : q >= 45 ? 'Discontinuo' : 'Da prendere con le pinze',
    initials: name
      .split(' ')
      .map((w) => w[0] ?? '')
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  };
}

export interface ViceChange {
  outId: string;
  outName: string;
  inId: string;
  inName: string;
  reason: string;
}

/** Il giudizio del vice su un giocatore: prontezza + livello STIMATO (col suo errore). */
function viceScore(p: Player, r: Readiness, noiseAmp: number): number {
  const est = playerOverall(p) + (h01(`vice|${p.id}`) - 0.5) * 2 * noiseAmp;
  return (readyMean(r) / 4) * 0.45 + (est / 100) * 0.55;
}

/** Lo staff della settimana: proposta del vice, preparatore, analisi dei duelli. */
export function staffReport(s: GameSession) {
  const vice = voiceOf(s, 'vice');
  const prep = voiceOf(s, 'preparatore');
  const fv = boardView(s);
  const ready = xiReadiness(s);
  const noise = ((100 - vice.quality) / 100) * 8;

  // La proposta del vice: al massimo 3 cambi, senza ripetere i giocatori.
  const taken = new Set<string>();
  const ideas: (ViceChange & { gain: number })[] = [];
  for (const x of fv.xi) {
    const inc = s.world.players.get(x.id as PlayerId);
    const rInc = ready[x.id];
    if (!inc || !rInc) continue;
    const base = rInc.unavailable ? -1 : viceScore(inc, rInc, noise);
    let best: { c: ReturnType<typeof candidatesFor>[number]; gain: number } | null = null;
    for (const c of candidatesFor(s, x.id)) {
      if (c.inSlot || c.inXi || c.ready.unavailable || (c.ready.tattica ?? 0) < 2) continue;
      const p = s.world.players.get(c.id as PlayerId);
      if (!p) continue;
      const gain = viceScore(p, c.ready, noise) - base;
      if (gain > 0.03 && (!best || gain > best.gain)) best = { c, gain };
    }
    if (!best) continue;
    const r = best.c.ready;
    const reason = rInc.unavailable
      ? `${inc.name} non è disponibile.`
      : rInc.fisico <= 2
        ? `${inc.name} è stanco, lui è più fresco.`
        : r.fisico >= 4 && r.testa >= 3
          ? 'È fresco e motivato.'
          : r.tattica === 4
            ? 'È il suo ruolo.'
            : 'Il più pronto tra quelli disponibili.';
    ideas.push({
      outId: x.id,
      outName: inc.name,
      inId: best.c.id,
      inName: best.c.name,
      reason,
      gain: best.gain,
    });
  }
  const changes: ViceChange[] = [];
  for (const i of ideas.sort((a, b) => b.gain - a.gain)) {
    if (changes.length >= 3 || taken.has(i.inId)) continue;
    taken.add(i.inId);
    changes.push({
      outId: i.outId,
      outName: i.outName,
      inId: i.inId,
      inName: i.inName,
      reason: i.reason,
    });
  }

  // Il preparatore: fisico e ritmo dei titolari.
  const prepLines: DiagnosisLine[] = [];
  for (const x of fv.xi) {
    const r = ready[x.id];
    if (!r || r.unavailable) continue;
    if (r.risk === 'high')
      prepLines.push({
        lvl: 'bad',
        text: `${x.name} è al limite: se gioca 90 minuti rischia di fermarsi. Al massimo un tempo.`,
      });
    else if (r.fisico <= 2)
      prepLines.push({
        lvl: 'warn',
        text: `${x.name} è stanco: un cambio a metà ripresa sarebbe prudente.`,
      });
    else if (r.risk === 'mid')
      prepLines.push({ lvl: 'warn', text: `${x.name} va gestito: tieni pronto il cambio.` });
    if (r.ritmo <= 1)
      prepLines.push({
        lvl: 'warn',
        text: `${x.name} non gioca da tempo: gli serviranno 20-30 minuti per entrare in partita.`,
      });
  }
  if (prepLines.length === 0)
    prepLines.push({ lvl: 'good', text: 'Nessun problema fisico tra i titolari.' });

  // L'analisi dei duelli (firmata dal vice).
  const duels: DiagnosisLine[] = threatsView(s).map((t) =>
    t.duel === 'bad'
      ? {
          lvl: 'bad',
          text: `${t.name} (${t.trait}) contro ${t.facesName}: duello a rischio, valuta un uomo più adatto.`,
        }
      : t.duel === 'mid'
        ? { lvl: 'warn', text: `${t.name} contro ${t.facesName}: da seguire, può fare male.` }
        : { lvl: 'good', text: `${t.facesName} su ${t.name}: un duello che possiamo reggere.` },
  );

  return { vice, prep, changes, prepLines, duels };
}

/** Applica la proposta del vice: gli scambi uno alla volta (si ferma al primo errore). */
export function applyViceProposal(s: GameSession): string {
  const { changes } = staffReport(s);
  let done = 0;
  for (const c of changes) {
    const err = boardSwap(s, c.outId, c.inId);
    if (err) return done ? `${done} cambi applicati, poi: ${err}` : err;
    done++;
  }
  return done ? `Proposta del vice applicata: ${done} ${done === 1 ? 'cambio' : 'cambi'}.` : '';
}

// ------------------------------------------------------------------ diagnosi e barra

/** Il settore di una pedina sulla lavagna (360 di larghezza). */
function sideOf(x: number): 'sinistro' | 'centrale' | 'destro' {
  return x < 120 ? 'sinistro' : x > 240 ? 'destro' : 'centrale';
}

/** «Come sta la formazione»: disponibilità, ruolo, testa + i settori poco affiatati. */
export function issuesView(s: GameSession): DiagnosisLine[] {
  const out = formationDiagnosis(s);
  const fv = boardView(s);
  const xOf = new Map(fv.xi.map((x) => [x.id, x.coord.difesa.x]));
  const weak = intesaLinks(s, 'difesa').filter((l) => l.c < 0.35);
  const bySide = new Map<string, number>();
  for (const l of weak) {
    const sa = sideOf(xOf.get(l.a) ?? 180);
    const sb = sideOf(xOf.get(l.b) ?? 180);
    const side = sa === sb ? sa : 'centrale';
    bySide.set(side, (bySide.get(side) ?? 0) + 1);
  }
  for (const [side, n] of bySide)
    if (n >= 2)
      out.push({
        lvl: 'warn',
        text: `Settore ${side} poco affiatato: diverse coppie hanno giocato poco insieme.`,
      });
  if (!out.some((l) => l.lvl !== 'good'))
    out.unshift({ lvl: 'good', text: 'Formazione equilibrata: nessun punto debole evidente.' });
  return out;
}

/** La barra della partita: avversario, classifica, stile, stato e punti deboli TOTALI. */
export function matchBarView(s: GameSession) {
  const info = nextMatchInfo(s);
  if (!info) return null;
  const mean = xiReadyMean(s);
  const rep = staffReport(s);
  const links = intesaLinks(s, 'difesa');
  const chem = links.reduce((a, l) => a + l.c, 0) / Math.max(1, links.length);
  const fragile = links.filter((l) => l.c < 0.35).length;
  const issues = [...issuesView(s), ...rep.prepLines, ...rep.duels].filter(
    (l) => l.lvl !== 'good',
  ).length;
  const risky = rep.duels.filter((l) => l.lvl === 'bad').length;
  return {
    ...info,
    teamState:
      mean >= 3.3 ? 'Squadra pronta' : mean >= 2.7 ? 'Quasi tutti pronti' : 'Squadra da gestire',
    teamColor: mean >= 3.3 ? '#53c556' : mean >= 2.7 ? '#a6d96a' : '#fbb315',
    intesa: `${chem >= 0.6 ? 'Si conoscono bene' : chem >= 0.45 ? 'Intesa discreta' : 'Intesa da costruire'}${
      fragile ? ` · ${fragile} ${fragile === 1 ? 'coppia fragile' : 'coppie fragili'}` : ''
    }`,
    intesaColor: fragile ? '#fbb315' : '#bfe3ff',
    duels: risky
      ? `${risky === 1 ? 'Un duello' : `${risky} duelli`} a rischio`
      : 'Nessun duello a rischio',
    duelsColor: risky ? '#ff4d5e' : '#53c556',
    issues,
  };
}

// ------------------------------------------------------------------ dati della plancia 3D

export interface PlanciaSlot {
  id: string;
  /** In % del campo, y piccolo = attacco (come il prototipo). */
  x: number;
  y: number;
  name: string;
  no: number | null;
  ready: { fisico: number; ritmo: number; testa: number; tattica: number | null };
  risk: Readiness['risk'];
  fr: boolean;
  duel: 'good' | 'bad' | null;
}

export function planciaView(s: GameSession, phase: BoardPhase) {
  const fv = boardView(s);
  const ready = xiReadiness(s);
  const threats = threatsView(s);
  const slots: PlanciaSlot[] = fv.xi.flatMap((x) => {
    const r = ready[x.id];
    const p = s.world.players.get(x.id as PlayerId);
    if (!r || !p) return [];
    const t = threats.find((th) => th.facesId === x.id);
    return [
      {
        id: x.id,
        x: (x.coord[phase].x / 360) * 100,
        y: (x.coord[phase].y / 520) * 100,
        name: x.name,
        no: shirtOf(s, p, s.club),
        ready: { fisico: r.fisico, ritmo: r.ritmo, testa: r.testa, tattica: r.tattica },
        risk: r.risk,
        fr: (r.tattica ?? 4) <= 1,
        duel: t ? (t.duel === 'bad' ? 'bad' : t.duel === 'good' ? 'good' : null) : null,
      },
    ];
  });
  return { slots, links: intesaLinks(s, phase), threats };
}
