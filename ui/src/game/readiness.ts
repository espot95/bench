/**
 * LAVAGNA PRE-PARTITA — Fase 2 (MODULE_UI §11-quinquies, dal prototipo utente
 * "bench-lavagna"): la PRONTEZZA del momento in quattro voci a parole, la forma
 * delle ultime 5, i candidati per una pedina, la diagnosi della formazione e la
 * barra della partita. Derivati PURI: la bravura non si mostra mai.
 */

import type { PlayerId } from '../../../src/core/ids';
import type { Player } from '../../../src/core/types';
import { COACH_STYLES } from '../../../src/engine/coach-styles';
import { seasonStandings } from '../../../src/engine/season';
import type { GameSession } from '../game';
import { boardView, fitAt, matchupView } from './tactics';

export const READY_KEYS = ['fisico', 'ritmo', 'testa', 'tattica'] as const;
export type ReadyKey = (typeof READY_KEYS)[number];

export const READY_LABEL: Record<ReadyKey, string> = {
  fisico: 'Fisico',
  ritmo: 'Ritmo',
  testa: 'Testa',
  tattica: 'Tattica',
};

/** Le parole dei livelli 0-4 (dal prototipo): mai un numero, mai sommati. */
export const LEVELS: Record<ReadyKey, readonly string[]> = {
  fisico: ['Esausto', 'Stanco', 'Discreto', 'Buono', 'Al top'],
  ritmo: ['Arrugginito', 'Fuori giro', 'In ripresa', 'In ritmo', 'Lanciato'],
  testa: ['Giù di morale', 'Insicuro', 'Tranquillo', 'Fiducioso', 'Carico'],
  tattica: ['Mai fatto', 'Adattato', 'Conosce il ruolo', 'A suo agio', 'Il suo ruolo'],
};

/** Colori dei livelli 0-4, dal rosso al verde. */
export const LEVEL_COLOR = ['#ef5f60', '#f18a59', '#fbb315', '#a6d96a', '#53c556'] as const;

export type FormMark = 'D' | '+' | '=' | '-' | 'X';

export interface Readiness {
  fisico: number;
  ritmo: number;
  testa: number;
  tattica: number | null;
  risk: 'low' | 'mid' | 'high';
  unavailable: boolean;
  form: { mark: FormMark; round: number; vs: string }[];
}

const lv = (v: number) => Math.max(0, Math.min(4, Math.round(v * 4)));

/** Le ultime N giornate di lega giocate dal club (dalla più vecchia). */
function clubRounds(s: GameSession, n: number): { round: number; vs: string }[] {
  return s.season.fixtures
    .filter((m) => m.played && (m.homeClubId === s.club.id || m.awayClubId === s.club.id))
    .sort((a, b) => a.round - b.round)
    .slice(-n)
    .map((m) => {
      const opp = m.homeClubId === s.club.id ? m.awayClubId : m.homeClubId;
      return { round: m.round, vs: s.world.clubs.get(opp)?.name ?? '—' };
    });
}

function markOf(v: number): FormMark {
  if (v >= 7.5) return 'D';
  if (v >= 6.5) return '+';
  if (v >= 5.5) return '=';
  return '-';
}

/** La prontezza di UN giocatore; `at` = il punto della lavagna per la tattica. */
export function readinessOf(
  s: GameSession,
  p: Player,
  at: { x: number; y: number } | null,
  unavailable: ReadonlySet<PlayerId>,
): Readiness {
  const recent = s.runner.recentForm(p.id);
  const last5 = clubRounds(s, 5);
  const byRound = new Map(recent.map((e) => [e.r, e]));
  const minsIn = (rounds: { round: number }[]) =>
    rounds.reduce((a, r) => a + (byRound.get(r.round)?.m ?? 0), 0);
  const last2 = last5.slice(-2);
  const last3 = last5.slice(-3);

  // Fisico: carico recente e affaticamento da coppa.
  const load = last2.length ? minsIn(last2) / (90 * last2.length) : 0;
  let fisico = 4;
  if (load > 0.9) fisico -= 1;
  if (load > 0.9 && p.age >= 32) fisico -= 1;
  const tired = s.runner.isFinished() ? false : s.runner.isFatigued(p.id);
  if (tired) fisico -= 2;
  fisico = Math.max(0, fisico);

  // Ritmo: minuti recenti (70%) + quota stagionale (30%).
  const recentShare = last3.length ? minsIn(last3) / (90 * last3.length) : 0;
  const played = clubRounds(s, 99).length;
  const st = s.runner.playerStats().get(p.id);
  const seasonShare = played > 0 ? (st?.minutes ?? 0) / (90 * played) : 0;
  const ritmo = played === 0 ? 3 : lv(recentShare * 0.7 + seasonShare * 0.3);

  const testa = lv(p.morale ?? 0.6);
  const fit = at ? fitAt(p, at.x, at.y) : null;
  const tattica = fit === null ? null : fit === 'verde' ? 4 : fit === 'ambra' ? 2 : 1;

  const prone = (p.injuryProneness ?? 0) >= 0.6;
  const risk: Readiness['risk'] =
    tired && load > 0.9 ? 'high' : (prone && load > 0.85) || tired ? 'mid' : 'low';

  return {
    fisico,
    ritmo,
    testa,
    tattica,
    risk,
    unavailable: unavailable.has(p.id),
    form: last5.map((r) => {
      const e = byRound.get(r.round);
      return { mark: e ? markOf(e.v) : 'X', round: r.round, vs: r.vs };
    }),
  };
}

function unavailableSet(s: GameSession): ReadonlySet<PlayerId> {
  return s.runner.isFinished() ? new Set<PlayerId>() : s.runner.unavailableNow(s.club.id);
}

/** La prontezza di tutto l'XI, per l'anello delle pedine (coord fase difensiva). */
export function xiReadiness(s: GameSession): Record<string, Readiness> {
  const fv = boardView(s);
  const un = unavailableSet(s);
  const out: Record<string, Readiness> = {};
  for (const x of fv.xi) {
    const p = s.world.players.get(x.id as PlayerId);
    if (p) out[x.id] = readinessOf(s, p, x.coord.difesa, un);
  }
  return out;
}

/** Media dei livelli noti (serve SOLO per ordinare e colorare, mai mostrata). */
export function readyMean(r: Readiness): number {
  const v = [r.fisico, r.ritmo, r.testa, r.tattica].filter((x): x is number => x !== null);
  return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
}

export interface Candidate {
  id: string;
  name: string;
  age: number;
  pos: string;
  inSlot: boolean;
  inXi: boolean;
  ready: Readiness;
}

/** I candidati per la pedina scelta: dal più abituato al ruolo al meno, poi i più pronti. */
export function candidatesFor(s: GameSession, xiPlayerId: string): Candidate[] {
  const fv = boardView(s);
  const slot = fv.xi.find((x) => x.id === xiPlayerId);
  if (!slot) return [];
  const at = slot.coord.difesa;
  const un = unavailableSet(s);
  const xiIds = new Set(fv.xi.map((x) => x.id));
  const out: Candidate[] = [];
  for (const id of s.club.playerIds) {
    const p = s.world.players.get(id);
    if (!p) continue;
    const r = readinessOf(s, p, at, un);
    const inSlot = (p.id as string) === xiPlayerId;
    // Fuori ruolo del tutto: si propone solo chi già ci gioca.
    if (!inSlot && (r.tattica ?? 0) <= 1) continue;
    out.push({
      id: p.id as string,
      name: p.name,
      age: p.age,
      pos: p.position,
      inSlot,
      inXi: xiIds.has(p.id as string),
      ready: r,
    });
  }
  return out.sort(
    (a, b) =>
      Number(b.inSlot) - Number(a.inSlot) ||
      (b.ready.tattica ?? 0) - (a.ready.tattica ?? 0) ||
      Number(a.ready.unavailable) - Number(b.ready.unavailable) ||
      readyMean(b.ready) - readyMean(a.ready),
  );
}

export interface DiagnosisLine {
  lvl: 'good' | 'warn' | 'bad';
  text: string;
}

/** «Come sta la formazione»: i punti deboli dell'XI schierato, a parole. */
export function formationDiagnosis(s: GameSession): DiagnosisLine[] {
  const fv = boardView(s);
  const ready = xiReadiness(s);
  const out: DiagnosisLine[] = [];
  let atRisk = 0;
  for (const x of fv.xi) {
    const r = ready[x.id];
    if (!r) continue;
    if (r.unavailable)
      out.push({ lvl: 'bad', text: `${x.name} non è disponibile: va sostituito.` });
    if (r.risk === 'high')
      out.push({
        lvl: 'bad',
        text: `${x.name} è al limite: se gioca 90 minuti rischia di fermarsi.`,
      });
    else if (r.fisico <= 2)
      out.push({
        lvl: 'warn',
        text: `${x.name} è ${LEVELS.fisico[r.fisico]?.toLowerCase()}: un cambio a metà ripresa sarebbe prudente.`,
      });
    if (r.risk !== 'low') atRisk++;
    if (r.ritmo <= 1)
      out.push({
        lvl: 'warn',
        text: `${x.name} non gioca da tempo: gli serviranno 20-30 minuti per entrare in partita.`,
      });
    if ((r.tattica ?? 4) <= 1)
      out.push({ lvl: 'warn', text: `${x.name} gioca fuori ruolo in quella posizione.` });
    if (r.testa <= 1)
      out.push({ lvl: 'warn', text: `${x.name} ha la testa altrove: il morale è basso.` });
  }
  if (atRisk >= 2)
    out.push({
      lvl: 'warn',
      text: `${atRisk} titolari da gestire fisicamente: tieni pronti i cambi.`,
    });
  const duel = matchupView(s);
  if (duel && !duel.marker.inXI)
    out.push({
      lvl: 'bad',
      text: `Contro ${duel.attacker.name} il marcatore giusto, ${duel.marker.name}, è in panchina.`,
    });
  else if (duel)
    out.push({
      lvl: 'good',
      text: `${duel.marker.name} su ${duel.attacker.name}: un duello che possiamo reggere.`,
    });
  if (!out.some((l) => l.lvl !== 'good'))
    out.unshift({ lvl: 'good', text: 'Formazione equilibrata: nessun punto debole evidente.' });
  return out;
}

/** La barra della partita: prossimo avversario, classifica, stile, stato squadra. */
export function matchBarView(s: GameSession) {
  if (s.runner.isFinished()) return null;
  const round = s.runner.nextRound();
  const m = s.season.fixtures.find(
    (x) => x.round === round && (x.homeClubId === s.club.id || x.awayClubId === s.club.id),
  );
  if (!m) return null;
  const home = m.homeClubId === s.club.id;
  const oppId = home ? m.awayClubId : m.homeClubId;
  const opp = s.world.clubs.get(oppId);
  const coach = [...(s.world.managers?.values() ?? [])].find((c) => c.clubId === oppId);
  const table = seasonStandings(s.world, s.season);
  const posOf = (id: string) => table.findIndex((r) => (r.clubId as string) === id) + 1;
  const ready = Object.values(xiReadiness(s));
  const mean = ready.reduce((a, r) => a + readyMean(r), 0) / Math.max(1, ready.length);
  const issues = formationDiagnosis(s).filter((l) => l.lvl !== 'good').length;
  return {
    round,
    home,
    opponent: opp?.name ?? '—',
    oppPos: posOf(oppId as string),
    myPos: posOf(s.club.id as string),
    oppStyle: coach ? COACH_STYLES[coach.style].label : null,
    teamState:
      mean >= 3.3 ? 'Squadra pronta' : mean >= 2.7 ? 'Quasi tutti pronti' : 'Squadra da gestire',
    teamColor: mean >= 3.3 ? '#53c556' : mean >= 2.7 ? '#a6d96a' : '#fbb315',
    issues,
  };
}
