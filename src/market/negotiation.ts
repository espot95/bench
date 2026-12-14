/**
 * Trattativa in USCITA dell'utente (MODULE_MARKET §8): viaggi di mercato.
 * Macchina a stati con mood del venditore, controproposte dinamiche, rotture,
 * poi l'ingaggio con l'entourage del giocatore. Puro e deterministico: RNG
 * iniettato, nessun I/O — la UI è solo guscio. Riusa la filiera esistente
 * (askingPrice → playerAcceptsMove → executeTransfer).
 */

import { clubWageBill } from '../core/finance.js';
import type { ClubId, PlayerId } from '../core/ids.js';
import { playerOverall } from '../core/ratings.js';
import type { Club, Player, President, World } from '../core/types.js';
import { spendingRoom } from '../finances/treasury.js';
import type { Rng } from '../rng/rng.js';
import { ROLE_TARGET, SQUAD_CAP, squadNeeds } from './ai.js';
import {
  AGENT,
  PRES,
  PRES_PLAIN,
  agentVoiceOf,
  presVoiceOf,
  speak,
  speakHash,
} from './dialogue.js';
import { LOANS, executeLoan, loanTerms } from './loans.js';
import { RELATIONS, relationBetween } from './relations.js';
import { askingPrice, contractYearsLeft, executeTransfer, playerAcceptsMove } from './transfers.js';
import { agencyCommissionFor, baseMarketValue, expectedWage, offeredYears } from './value.js';

export const NEGOTIATION = {
  /** Giri massimi di offerte sul cartellino. */
  MAX_ROUNDS: 4,
  /** Sotto ask×INSULT l'offerta è un insulto: mood a picco. */
  INSULT: 0.55,
  /** Sotto questo mood il venditore si alza dal tavolo (definitivo). */
  WALKOUT_MOOD: 0.2,
  /** Trattare in persona ammorbidisce le soglie del venditore. */
  IN_PERSON_DISCOUNT: 0.07,
  /** Al deadline day i venditori mollano prima. */
  DEADLINE_SOFT: 0.06,
  /** Costo della trasferta (ledger `other`). */
  TRIP_COST: 150_000,
  /** Giri massimi sull'ingaggio con l'entourage. */
  WAGE_ROUNDS: 2,
  /** Moltiplicatore dell'ask per status. */
  STATUS_ASK: { incedibile: 1.5, cedibile: 1.0, vetrina: 0.85 } as const,
  /** Tetto rosa: come il mercato AI. */
  SQUAD_CAP, // fonte unica: market/ai.ts
  // ---- v2: l'agente venditore (AI di gioco a utilità) ----
  /** Sotto floor×ZONE_EDGE sei FUORI ZONA: il venditore non concede nulla. */
  ZONE_EDGE: 0.9,
  /** Giorni di riflessione del presidente ("ci penso"): 1..THINK_MAX. */
  THINK_MAX: 3,
  /** Un rivale sul giocatore irrigidisce la richiesta a bid×RIVAL_TOP. */
  RIVAL_TOP: 1.05,
  // ---- v3: la STRUTTURA dell'affare (scambi, recompra, prestito-ritorno, rate) ----
  /** Al tavolo il tuo giocatore vale l'85% del valore base (le contropartite si svalutano). */
  SWAP_VALUE: 0.85,
  /** Offrire la recompra ammorbidisce il floor del venditore. */
  BUYBACK_EASE: 0.9,
  /** Clausola di recompra = valutazione ×1.5 (o fee×1.6 se la pretende lui). */
  BUYBACK_FEE: 1.5,
  BUYBACK_YEARS: 2,
  /** Lasciarglielo un anno in prestito addolcisce il minimo. */
  LOANBACK_EASE: 0.93,
  /** Premio sul prezzo per ogni rata oltre la prima. */
  INSTALLMENT_PREMIUM: 0.04,
  MAX_INSTALLMENTS: 3,
  /** Giri sull'ingaggio (agente v2 anche qui). */
  WAGE_PATIENCE: 3,
  // ---- v4: GALATEO, SPINTA e CONTROMOSSE (richiesta utente) ----
  /** A freddo (senza annunciarsi) il floor si irrigidisce, per-voce. */
  GALATEO_FLOOR: { vulcanico: 0.03, vecchioStampo: 0.05, squalo: 0, diplomatico: 0.02 } as const,
  /** …e il mood d'apertura cala, per-voce. */
  GALATEO_MOOD: { vulcanico: -0.1, vecchioStampo: -0.12, squalo: 0, diplomatico: -0.05 } as const,
  /** Il vecchio stampo a freddo può proprio non rispondere. */
  FREDDO_NO_P: 0.6,
  /** La spinta del giocatore: il floor cede se vuole venire, si irrigidisce se no. */
  PUSH_EASE: 0.97,
  PUSH_BLOCK: 1.04,
  /** Contromosse del presidente: probabilità che le tenti (a gap largo, dal 2° giro). */
  COUNTER_P: 0.6,
  /** Valutazione del giocatore che TI CHIEDE (più generosa dello swap offerto da te). */
  COUNTER_ASK_VALUE: 0.9,
  /** Prezzo dell'esubero che ti OFFRE nel pacchetto (sconto da svuota-spogliatoio). */
  BUNDLE_VALUE: 0.8,
} as const;

/** Hash deterministico in [0,1): le decisioni dell'agente non toccano il flusso RNG. */
function hash01(s: string): number {
  let h = 0x811c9dc5;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

const R100 = (v: number) => Math.round(v / 100_000) * 100_000;

// ------------------------------------------------------------------ status di mercato

export type MarketStatus = 'incedibile' | 'cedibile' | 'vetrina';

/** Status DERIVATO (mai memorizzato) da rosa e finanze del venditore (§8.2). */
export function playerMarketStatus(
  world: World,
  seller: Club,
  player: Player,
  year: number,
): MarketStatus {
  const squad = seller.playerIds
    .map((id) => world.players.get(id))
    .filter((p): p is Player => p !== undefined);
  const sorted = [...squad].sort((a, b) => playerOverall(b) - playerOverall(a));
  const topTwo = sorted.slice(0, 2).some((p) => p.id === player.id);
  const group = squad.filter((p) => p.position === player.position).length;
  const surplus = group > (ROLE_TARGET[player.position] ?? 3) + 1;
  // Cassa in sofferenza: meno di ~sei mesi di monte ingaggi in banca.
  const cashTrouble = seller.finances.cash < clubWageBill(world, seller) * 26;
  const contract = player.contractId ? world.contracts.get(player.contractId) : undefined;
  const heavyVet =
    player.age >= 30 &&
    contract !== undefined &&
    contract.wage > expectedWage(playerOverall(player), player.age);
  const expiring = contractYearsLeft(world, player, year) <= 1;
  if (topTwo && !surplus && !cashTrouble && !expiring) return 'incedibile';
  if (surplus || heavyVet || cashTrouble || expiring) return 'vetrina';
  return 'cedibile';
}

// ------------------------------------------------------------------ stato trattativa

export interface NegotiationEvent {
  who: 'venditore' | 'agente' | 'tu' | 'sistema';
  text: string;
}

export interface NegotiationState {
  playerId: PlayerId;
  playerName: string;
  sellerClubId: ClubId;
  sellerName: string;
  stage: 'fee' | 'wage' | 'pending' | 'done' | 'failed';
  status: MarketStatus;
  inPerson: boolean;
  deadline: boolean;
  /** Giri consumati sul cartellino / sull'ingaggio. */
  round: number;
  wageRound: number;
  /** Richiesta corrente del venditore (scende trattando). */
  ask: number;
  /** Minimo privato del venditore (la UI non lo mostra). */
  floor: number;
  /** Umore del tavolo 0..1 (freddo → caldo). */
  mood: number;
  agreedFee?: number;
  wageAsk?: number;
  wageFloor?: number;
  agreedWage?: number;
  commission?: number;
  // ---- v2: l'agente venditore ----
  /** La SUA idea di prezzo, stabile per tutto il tavolo (non insegue le tue offerte). */
  valuation?: number;
  /** Giri totali che la sua pazienza concede (sostituisce MAX_ROUNDS fisso). */
  patience?: number;
  /** L'ultima parola è già stata data. */
  ultimatum?: boolean;
  lastOffer?: number;
  /** Stima del TUO DS della zona d'accordo (mostrata in UI). */
  dsLo?: number;
  dsHi?: number;
  /** "Ci penso": il presidente risponde tra thinkDays; il guscio fissa resumeDay. */
  thinkDays?: number;
  resumeDay?: number;
  thought?: boolean;
  /** Concorrente comparso durante la riflessione: batti il bid o lo perdi davvero. */
  rivalClubId?: ClubId;
  rivalName?: string;
  rivalBid?: number;
  // ---- v3: la struttura dell'affare ----
  /** Contropartita tecnica accettata dal venditore (vale swapValue dentro l'offerta). */
  swapPlayerId?: PlayerId;
  swapPlayerName?: string;
  swapValue?: number;
  /** Contropartite già rifiutate ("non ci serve"): niente spam. */
  swapRejected?: string[];
  /** Clausola di recompra a favore del venditore (fee futura). */
  buybackFee?: number;
  buybackAskedBySeller?: boolean;
  /** Il giocatore resta in prestito al venditore per la stagione in corso. */
  loanBack?: boolean;
  /** Rate annuali sul cartellino (1 = tutto subito). */
  installments?: number;
  /** Ultimatum unico anche sull'ingaggio. */
  wageUltimatum?: boolean;
  // ---- v4: galateo, spinta e contromosse ----
  /** Come ti sei presentato: a freddo o annunciato (default: annunciato). */
  etiquette?: 'freddo' | 'annunciato';
  /** Il giocatore spinge per venire ('si') o frena ('no'). */
  push?: 'si' | 'no';
  /** Il presidente CHIEDE un tuo giocatore nel pacchetto (bivio aperto). */
  wantsPlayerId?: PlayerId;
  wantsPlayerName?: string;
  wantsValue?: number;
  wantsRefused?: boolean;
  /** Il presidente OFFRE un suo esubero nel pacchetto (bivio aperto). */
  bundlePlayerId?: PlayerId;
  bundlePlayerName?: string;
  bundleFee?: number;
  bundleAccepted?: boolean;
  bundleRefused?: boolean;
  /** Indice del log da cui parte la chat del procuratore (stage ingaggio). */
  agentLogFrom?: number;
  // ---- Fase 2: i PRESTITI come leva ----
  /** Il tavolo si è chiuso come PRESTITO del target (canone + eventuale riscatto). */
  loan?: { fee: number; optionFee?: number };
  /** Il prestito è stato rifiutato: non si richiede. */
  loanRefused?: boolean;
  /** Il presidente CHIEDE un tuo giovane in prestito secco (bivio aperto). */
  wantsLoanPlayerId?: PlayerId;
  wantsLoanPlayerName?: string;
  loanOutRefused?: boolean;
  /** Il giovane concesso: parte col deal, prestito secco di un anno. */
  loanOutPlayerId?: PlayerId;
  loanOutPlayerName?: string;
  log: NegotiationEvent[];
}

const M = (v: number) => `${(v / 1e6).toFixed(1)}M`;
/** Ingaggi mostrati su base ANNUA (richiesta utente); il motore resta a settimana. */
const A = (weekly: number) => `${((weekly * 52) / 1e6).toFixed(1)}M l'anno`;

function presidentOf(world: World, clubId: ClubId): President | undefined {
  return [...(world.presidents?.values() ?? [])].find((p) => p.clubId === clubId);
}

/** Si apre il tavolo (§8.3). L'incedibile può non sedersi nemmeno. */
export function openNegotiation(
  world: World,
  buyer: Club,
  seller: Club,
  player: Player,
  year: number,
  opts: {
    inPerson: boolean;
    deadline: boolean;
    formFactor?: number;
    /** GALATEO (v4): 'freddo' = senza appuntamento; default 'annunciato' (invariato). */
    etiquette?: 'freddo' | 'annunciato';
  },
  rng: Rng,
): { ok: true; state: NegotiationState } | { ok: false; reason: string } {
  if (seller.id === buyer.id) return { ok: false, reason: 'È già un tuo giocatore.' };
  if (buyer.playerIds.length >= NEGOTIATION.SQUAD_CAP)
    return { ok: false, reason: `Rosa piena (${NEGOTIATION.SQUAD_CAP}): prima cedi.` };

  const status = playerMarketStatus(world, seller, player, year);
  const pres = presidentOf(world, seller.id);
  const composure = pres?.personality.composure ?? 0.5;
  const ambition = pres?.personality.ambition ?? 0.5;
  // Rapporti storici (§9.1): con chi conosci, il tavolo parte più morbido.
  const rel = relationBetween(world, buyer.id, seller.id);
  const voice = presVoiceOf(pres, seller.id as string);
  const etiquette = opts.etiquette ?? 'annunciato';

  // GALATEO (v4): a freddo, senza viaggio né appuntamento, il vecchio stampo
  // può proprio non risponderti. Presentarsi in sede è il gesto che apre tutto.
  if (
    etiquette === 'freddo' &&
    !opts.inPerson &&
    voice === 'vecchioStampo' &&
    !opts.deadline &&
    hash01(`${player.id}|freddo|${year}`) < NEGOTIATION.FREDDO_NO_P
  ) {
    return {
      ok: false,
      reason: speakHash(`${player.id}|freddono|${year}`, PRES_PLAIN.freddoNo, {
        club: seller.name,
        p: player.name,
      }),
    };
  }

  if (status === 'incedibile' && !opts.deadline && composure > 0.6 && rel < 1 && rng.chance(0.5)) {
    return {
      ok: false,
      reason: `Il presidente del ${seller.name} non si siede nemmeno: "${player.name} non è in vendita".`,
    };
  }

  // G3: il RENDIMENTO muove il prezzo (media pagelle per tutti + contributo di ruolo).
  const form = opts.formFactor ?? 1;
  const ask =
    Math.round(
      (askingPrice(world, seller, pres, player, year) * NEGOTIATION.STATUS_ASK[status] * form) /
        100_000,
    ) * 100_000;
  // Il floor privato: la fame di cassa (ambition) e le pressioni lo abbassano,
  // la compostezza lo tiene su.
  const floorFactor = Math.max(
    0.55,
    Math.min(
      0.97,
      0.8 -
        0.08 * ambition -
        (status === 'vetrina' ? 0.08 : 0) -
        (opts.deadline ? NEGOTIATION.DEADLINE_SOFT : 0) -
        (opts.inPerson ? NEGOTIATION.IN_PERSON_DISCOUNT : 0) -
        RELATIONS.FLOOR_EASE * rel +
        0.1 * composure +
        // GALATEO (v4): a freddo il floor si irrigidisce, per-voce (lo squalo se ne frega).
        (etiquette === 'freddo' ? NEGOTIATION.GALATEO_FLOOR[voice] : 0),
    ),
  );
  const mood = Math.max(
    0.05,
    (status === 'incedibile' ? 0.35 : status === 'vetrina' ? 0.7 : 0.55) +
      (opts.inPerson ? 0.05 : 0) +
      RELATIONS.MOOD_BOOST * rel +
      (etiquette === 'freddo' ? NEGOTIATION.GALATEO_MOOD[voice] : 0),
  );

  // IL COPIONE (§8-quater): l'apertura parla con la VOCE del presidente.
  const opening: Record<MarketStatus, readonly string[]> = {
    incedibile: PRES.aperturaIncedibile[voice],
    cedibile: PRES.aperturaCedibile[voice],
    vetrina: PRES.aperturaVetrina[voice],
  };
  const state: NegotiationState = {
    playerId: player.id,
    playerName: player.name,
    sellerClubId: seller.id,
    sellerName: seller.name,
    stage: 'fee',
    status,
    inPerson: opts.inPerson,
    deadline: opts.deadline,
    etiquette,
    round: 0,
    wageRound: 0,
    ask,
    floor: Math.round((ask * floorFactor) / 100_000) * 100_000,
    mood,
    // v2: l'agente ha una valutazione STABILE e una pazienza sua (3..6 giri);
    // a freddo (v4) ne concede uno in meno — tranne lo squalo, che bada al sodo.
    valuation: ask,
    patience: Math.max(
      3,
      Math.min(
        6,
        Math.round(
          3 +
            2.5 * composure +
            (status === 'incedibile' ? 1 : 0) -
            (opts.deadline ? 1 : 0) -
            (etiquette === 'freddo' && voice !== 'squalo' ? 1 : 0),
        ),
      ),
    ),
    log: [
      {
        who: 'sistema',
        text: opts.inPerson
          ? etiquette === 'freddo'
            ? `Ti presenti nella sede del ${seller.name} senza preavviso: il gesto conta.`
            : `Sei volato nella sede del ${seller.name}: il tavolo è apparecchiato.`
          : etiquette === 'freddo'
            ? `Chiamata a freddo al ${seller.name}: nessun appuntamento, si va diretti.`
            : `Trattativa a distanza col ${seller.name}.`,
      },
      ...(etiquette === 'freddo' && !opts.inPerson
        ? [
            {
              who: 'venditore' as const,
              text: speakHash(`${player.id}|afreddo|${year}`, PRES.aFreddo[voice], {
                p: player.name,
              }),
            },
          ]
        : []),
      {
        who: 'venditore',
        text: speak(rng, opening[status], { p: player.name, m: M(ask) }),
      },
    ],
  };
  // LA SPINTA del giocatore (v4, richiesta utente): si sa SUBITO da che parte sta —
  // vuole venire e il floor cede, resta volentieri lì e il tavolo si irrigidisce.
  const aVoice = agentVoiceOf(player.agencyId);
  const wants = playerAcceptsMove(world, player, seller, buyer, year);
  if (!wants) {
    state.push = 'no';
    state.floor = R100(state.floor * NEGOTIATION.PUSH_BLOCK);
    state.log.push({
      who: 'agente',
      text: speakHash(`${player.id}|push|${year}`, AGENT.spingeNo[aVoice], { p: player.name }),
    });
  } else if (player.personality.ambition >= 0.55 && buyer.reputation + 3 >= seller.reputation) {
    state.push = 'si';
    state.floor = R100(state.floor * NEGOTIATION.PUSH_EASE);
    state.mood = Math.min(1, state.mood + 0.05);
    state.log.push({
      who: 'agente',
      text: speakHash(`${player.id}|push|${year}`, AGENT.spingeSi[aVoice], { p: player.name }),
    });
  }
  // La stima del TUO DS (v2): conosce il mercato, non il floor esatto (rumore ±8%).
  const noise = 0.92 + 0.16 * hash01(`${player.id}|ds|${year}`);
  state.dsLo = R100(state.floor * noise);
  state.dsHi = Math.max(
    R100((state.floor + (ask - state.floor) * 0.6) * noise),
    (state.dsLo ?? 0) + 500_000,
  );
  if (form >= 1.12) {
    state.log.push({
      who: 'sistema',
      text: 'Il ragazzo è in stagione di grazia: la richiesta lo riflette.',
    });
  } else if (form <= 0.88) {
    state.log.push({
      who: 'sistema',
      text: 'Annata storta per lui: sul prezzo si può lavorare.',
    });
  }
  if (rel >= 1) {
    state.log.push({
      who: 'sistema',
      text: 'Tra i due club c’è fiducia dopo gli affari passati: il tavolo parte ben disposto.',
    });
  }
  return { ok: true, state };
}

/** Passa allo stage ingaggio dopo la stretta di mano sul cartellino. */
function feeAgreed(
  world: World,
  state: NegotiationState,
  buyer: Club,
  seller: Club,
  player: Player,
  fee: number,
  year: number,
  rng: Rng,
): void {
  state.agreedFee = fee;
  // v3: sui GIOVANI il venditore può pretendere la recompra come parte dell'accordo.
  if (
    state.buybackFee === undefined &&
    player.age <= 23 &&
    hash01(`${player.id}|bbask|${year}`) < 0.35
  ) {
    state.buybackFee = R100(fee * 1.6);
    state.buybackAskedBySeller = true;
    state.log.push({
      who: 'venditore',
      text: speakHash(`${player.id}|bbtxt|${year}`, PRES_PLAIN.recompraPretesa, {
        m: M(state.buybackFee),
        n: NEGOTIATION.BUYBACK_YEARS,
      }),
    });
  }
  const accordoVoice = presVoiceOf(presidentOf(world, seller.id), seller.id as string);
  state.log.push({
    who: 'venditore',
    text: speak(rng, PRES.accordo[accordoVoice], { m: M(fee), p: state.playerName }),
  });
  // Da qui parla il PROCURATORE: la seconda chat della UI parte da questo indice
  // (v4: le battute-spinta dell'agente a inizio tavolo non la anticipano più).
  state.agentLogFrom = state.log.length;
  if (!playerAcceptsMove(world, player, seller, buyer, year)) {
    state.stage = 'failed';
    state.log.push({
      who: 'agente',
      text: speakHash(
        `${player.id}|piazza|${year}`,
        AGENT.piazzaNo[agentVoiceOf(player.agencyId)],
        { p: state.playerName },
      ),
    });
    return;
  }
  state.stage = 'wage';
  const base = expectedWage(playerOverall(player), player.age);
  const repGap = Math.max(0, seller.reputation - buyer.reputation);
  const expiring = contractYearsLeft(world, player, year) <= 1;
  const premium = Math.max(
    0.8,
    1 + 0.25 * player.personality.ambition + 0.012 * repGap - (expiring ? 0.1 : 0),
  );
  state.wageAsk = Math.round((base * premium) / 500) * 500;
  state.wageFloor = Math.round((base * Math.max(0.85, premium - 0.2)) / 500) * 500;
  state.log.push({
    who: 'agente',
    text: speakHash(
      `${player.id}|wopen|${year}`,
      AGENT.ingaggioApertura[agentVoiceOf(player.agencyId)],
      { m: A(state.wageAsk) },
    ),
  });
}

/** Un'offerta sul cartellino (§8.3): accetta, controproone, si scalda o salta. */
export function offerFee(
  world: World,
  state: NegotiationState,
  buyer: Club,
  offer: number,
  year: number,
  rng: Rng,
): NegotiationState {
  if (state.stage !== 'fee') return state;
  const seller = world.clubs.get(state.sellerClubId);
  const player = world.players.get(state.playerId);
  if (!seller || !player) {
    state.stage = 'failed';
    state.log.push({ who: 'sistema', text: 'La controparte non è più al tavolo.' });
    return state;
  }
  state.round++;
  // v3: l'offerta EFFETTIVA include la contropartita tecnica accettata.
  const total = offer + (state.swapValue ?? 0);
  state.lastOffer = total;
  state.log.push({
    who: 'tu',
    text: `Offri ${M(offer)} per il cartellino${state.swapValue ? ` + ${state.swapPlayerName} (${M(state.swapValue)}): totale ${M(total)}` : ''}.`,
  });

  // Stretta di mano immediata (il venditore non chiede più di quanto chiedeva).
  if (total >= state.ask) {
    feeAgreed(world, state, buyer, seller, player, Math.min(total, state.ask), year, rng);
    return state;
  }

  // Offerta insultante: il mood crolla, la richiesta risale, il tavolo può saltare.
  const voice = presVoiceOf(presidentOf(world, seller.id), seller.id as string);
  if (total < state.ask * NEGOTIATION.INSULT) {
    state.mood = Math.max(0, state.mood - 0.35);
    state.ask = Math.round((state.ask * 1.03) / 100_000) * 100_000;
    if (state.mood < NEGOTIATION.WALKOUT_MOOD) {
      state.stage = 'failed';
      state.log.push({
        who: 'venditore',
        text: speak(rng, PRES.rotturaInsulto[voice], { p: state.playerName }),
      });
      return state;
    }
    state.log.push({
      who: 'venditore',
      text: speak(rng, PRES.insulto[voice], { m: M(state.ask), p: state.playerName }),
    });
    return state;
  }

  // Offerta trattabile: il tavolo si scalda…
  state.mood = Math.min(1, state.mood + 0.06 + (total / state.ask - NEGOTIATION.INSULT) * 0.12);
  const pres = presidentOf(world, seller.id);
  const composure = pres?.personality.composure ?? 0.5;
  // …ma il fumantino può ribaltarlo (più probabile a tavolo freddo).
  if (pres && rng.chance(0.12 * pres.personality.temperament * (1 - state.mood))) {
    state.stage = 'failed';
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|porta|${state.round}`, PRES.portaSbattuta[voice], {
        p: state.playerName,
      }),
    });
    loseToRival(world, state, year);
    return state;
  }

  const patience = state.patience ?? NEGOTIATION.MAX_ROUNDS;
  const valuation = state.valuation ?? state.ask;
  const inZone = total >= state.floor * NEGOTIATION.ZONE_EDGE;

  // FUORI ZONA: l'agente difende la sua valutazione — nessuna concessione.
  if (!inZone) {
    state.mood = Math.max(0, state.mood - 0.08);
    if (state.round >= patience) {
      state.stage = 'failed';
      state.log.push({
        who: 'venditore',
        text: speakHash(`${state.playerId}|rfz|${state.round}`, PRES.rotturaFuori[voice], {
          p: state.playerName,
        }),
      });
      loseToRival(world, state, year);
      return state;
    }
    state.log.push({
      who: 'venditore',
      text: speak(rng, PRES.fuoriZona[voice], {
        v: M(valuation),
        m: M(state.ask),
        p: state.playerName,
      }),
    });
    return state;
  }

  // Il rivale sul tavolo: sotto il suo bid il presidente te lo ricorda e basta.
  if (state.rivalBid !== undefined && total < state.rivalBid) {
    if (state.round >= patience) {
      state.stage = 'failed';
      state.log.push({
        who: 'venditore',
        text: speakHash(`${state.playerId}|rivrot|${state.round}`, PRES_PLAIN.rivaleRottura, {
          p: state.playerName,
          rival: state.rivalName ?? 'rivale',
        }),
      });
      loseToRival(world, state, year);
      return state;
    }
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|rivpr|${state.round}`, PRES_PLAIN.rivalePressa, {
        rival: state.rivalName ?? 'rivale',
        m: M(state.rivalBid),
      }),
    });
    return state;
  }

  // "CI PENSO" (una volta per tavolo): offerta seria ma non decisiva → il presidente
  // si prende 1-3 giorni per valutarla e SENTIRE il mercato (possono spuntare rivali).
  if (
    !state.thought &&
    state.rivalBid === undefined &&
    total < state.ask * 0.93 &&
    hash01(`${state.playerId}|think|${state.round}|${offer}`) < 0.3 + 0.35 * composure
  ) {
    state.thought = true;
    state.thinkDays =
      1 + Math.floor(hash01(`${state.playerId}|days|${offer}`) * NEGOTIATION.THINK_MAX);
    state.stage = 'pending';
    state.log.push({
      who: 'venditore',
      text: speak(rng, PRES.ciPenso[voice], {
        gg: `${state.thinkDays} giorn${state.thinkDays === 1 ? 'o' : 'i'}`,
      }),
    });
    return state;
  }

  // IN ZONA: concessione dalla SUA curva — passi verso un punto d'incontro che
  // dipende dalla resistenza (compostezza) e dal mood, MAI dalla rincorsa all'offerta.
  const remaining = Math.max(1, patience - state.round);
  const resist = Math.max(
    0.15,
    Math.min(
      0.75,
      0.3 + 0.4 * composure - 0.2 * state.mood - (state.deadline ? NEGOTIATION.DEADLINE_SOFT : 0),
    ),
  );
  const target = Math.max(state.floor, R100(total + (state.ask - total) * resist));
  const step = Math.max(100_000, R100((state.ask - target) / remaining));
  const newAsk = Math.max(target, state.ask - step);
  if (newAsk <= total * 1.02) {
    feeAgreed(world, state, buyer, seller, player, Math.max(total, newAsk), year, rng);
    return state;
  }
  if (state.round >= patience) {
    // Pazienza finita: se sei nella sua zona di chiusura firma a malincuore,
    // altrimenti UNA sola ultima parola, poi il tavolo salta.
    if (total >= state.floor * 0.98) {
      state.log.push({
        who: 'venditore',
        text: speakHash(`${state.playerId}|malinc|${state.round}`, PRES.malincuore[voice], {
          m: M(Math.max(total, state.floor)),
        }),
      });
      feeAgreed(world, state, buyer, seller, player, Math.max(total, state.floor), year, rng);
      return state;
    }
    if (!state.ultimatum) {
      state.ultimatum = true;
      state.ask = Math.max(state.floor, target);
      state.log.push({
        who: 'venditore',
        text: speakHash(`${state.playerId}|ulti|${state.round}`, PRES.ultimatum[voice], {
          m: M(state.ask),
        }),
      });
      return state;
    }
    state.stage = 'failed';
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|ultirot|${state.round}`, PRES.rotturaUltimatum[voice], {
        p: state.playerName,
      }),
    });
    loseToRival(world, state, year);
    return state;
  }
  state.ask = newAsk;
  const warm = state.mood > 0.7;
  state.log.push({
    who: 'venditore',
    text: speak(rng, warm ? PRES.concessioneCalda[voice] : PRES.concessioneFredda[voice], {
      m: M(newAsk),
      v: M(valuation),
    }),
  });
  // LE CONTROMOSSE (v4, richiesta utente): concede E prova a muovere le sue pedine.
  maybeCounterMove(world, state, buyer, seller, player, total, year);
  return state;
}

/**
 * Il presidente usa i TUOI strumenti (v4): a gap largo può CHIEDERTI un giocatore
 * preciso nel pacchetto, o OFFRIRTI un suo esubero. Puramente additivo: i numeri
 * del tavolo non si muovono finché non rispondi (respondCounterAsk/respondBundle).
 * Deterministico via hash: zero draw RNG.
 */
function maybeCounterMove(
  world: World,
  state: NegotiationState,
  buyer: Club,
  seller: Club,
  player: Player,
  total: number,
  year: number,
): void {
  if (state.stage !== 'fee') return;
  if (state.wantsPlayerId !== undefined || state.bundlePlayerId !== undefined) return;
  if (state.wantsLoanPlayerId !== undefined) return;
  if (state.wantsRefused === true || state.bundleRefused === true) return;
  if (state.swapPlayerId !== undefined) return; // una contropartita c'è già
  if (state.round < 2) return;
  const gap = (state.ask - total) / Math.max(1, state.ask);
  if (gap < 0.12) return;
  const key = `${state.playerId}|cm|${year}`;
  if (hash01(key) > NEGOTIATION.COUNTER_P) return;
  const voice = presVoiceOf(presidentOf(world, seller.id), seller.id as string);

  // (a) Ti CHIEDE un giocatore: il suo bisogno di reparto, coperto dalla tua rosa.
  const needs = squadNeeds(world, seller);
  const wantables = buyer.playerIds
    .map((id) => world.players.get(id))
    .filter((q): q is Player => q !== undefined)
    .filter(
      (q) =>
        q.age <= 29 &&
        playerOverall(q) < playerOverall(player) &&
        needs.some((n) => n.position === q.position),
    )
    .sort((a, b) => playerOverall(b) - playerOverall(a));
  const want = wantables[Math.floor(hash01(`${key}|pick`) * Math.min(3, wantables.length))];
  if (want && seller.playerIds.length < NEGOTIATION.SQUAD_CAP && hash01(`${key}|mode`) < 0.6) {
    const value = R100(
      baseMarketValue(
        playerOverall(want),
        want.age,
        want.potential,
        contractYearsLeft(world, want, year),
      ) * NEGOTIATION.COUNTER_ASK_VALUE,
    );
    state.wantsPlayerId = want.id;
    state.wantsPlayerName = want.name;
    state.wantsValue = value;
    state.log.push({
      who: 'venditore',
      text: speakHash(`${key}|ask`, PRES.chiedeContropartita[voice], {
        sw: want.name,
        m: M(value),
        p: state.playerName,
      }),
    });
    return;
  }

  // (c) Fase 2 — "fammi crescere il tuo giovane": un TUO under 21 in prestito
  // secco di un anno come condizione, e su {p} il prezzo si addolcisce.
  if (state.loanOutPlayerId === undefined && state.loanOutRefused !== true) {
    const youngsters = buyer.playerIds
      .map((id) => world.players.get(id))
      .filter((q): q is Player => q !== undefined)
      .filter((q) => q.age <= 21 && q.potential >= 68)
      .sort((a, b) => b.potential - a.potential);
    const young = youngsters[Math.floor(hash01(`${key}|pick3`) * Math.min(3, youngsters.length))];
    if (young && seller.playerIds.length < NEGOTIATION.SQUAD_CAP && hash01(`${key}|mode3`) < 0.45) {
      state.wantsLoanPlayerId = young.id;
      state.wantsLoanPlayerName = young.name;
      state.log.push({
        who: 'venditore',
        text: speakHash(`${key}|loanask`, PRES.chiedePrestitoGiovane[voice], {
          sw: young.name,
          p: state.playerName,
        }),
      });
      return;
    }
  }

  // (b) Ti OFFRE un suo esubero nel pacchetto (sconto da svuota-spogliatoio).
  const surplus = seller.playerIds
    .map((id) => world.players.get(id))
    .filter((q): q is Player => q !== undefined)
    .filter((q) => q.id !== player.id && playerMarketStatus(world, seller, q, year) === 'vetrina')
    .sort((a, b) => playerOverall(b) - playerOverall(a));
  const extra = surplus[Math.floor(hash01(`${key}|pick2`) * Math.min(3, surplus.length))];
  if (extra && buyer.playerIds.length + 1 < NEGOTIATION.SQUAD_CAP) {
    const fee = R100(
      baseMarketValue(
        playerOverall(extra),
        extra.age,
        extra.potential,
        contractYearsLeft(world, extra, year),
      ) * NEGOTIATION.BUNDLE_VALUE,
    );
    state.bundlePlayerId = extra.id;
    state.bundlePlayerName = extra.name;
    state.bundleFee = Math.max(100_000, fee);
    state.log.push({
      who: 'venditore',
      text: speakHash(`${key}|bundle`, PRES.bundleOffre[voice], {
        sw: extra.name,
        m: M(state.bundleFee),
        p: state.playerName,
      }),
    });
  }
}

/**
 * CHIEDI IL PRESTITO del target (Fase 2): solo giovani non incedibili con
 * reparto coperto. Se il presidente accetta fissa canone (e riscatto se
 * chiesto) e il tavolo si CHIUDE: niente trattativa ingaggio — il contratto
 * resta il suo, lo paghi tu. La firma passa da executeLoan, non da executeDeal.
 */
export function askForLoan(
  world: World,
  state: NegotiationState,
  withOption: boolean,
  year: number,
): NegotiationState {
  if (state.stage !== 'fee' || state.loan !== undefined || state.loanRefused === true) return state;
  const seller = world.clubs.get(state.sellerClubId);
  const player = world.players.get(state.playerId);
  if (!seller || !player) return state;
  const voice = presVoiceOf(presidentOf(world, seller.id), seller.id as string);
  state.log.push({
    who: 'tu',
    text: `Proponi il PRESTITO di ${state.playerName}${withOption ? ' con diritto di riscatto' : ' secco'}.`,
  });
  // Reparto coperto = può farne a meno un anno: a organico pieno (target) il
  // giovane si presta, sotto target serve lui e il prestito si nega.
  const depth = seller.playerIds
    .map((id) => world.players.get(id))
    .filter((q): q is Player => q !== undefined && q.position === player.position).length;
  const spare = depth >= (ROLE_TARGET[player.position] ?? 3);
  if (player.age > LOANS.MAX_AGE || state.status === 'incedibile' || !spare) {
    state.loanRefused = true;
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|loanno|${year}`, PRES.prestitoNo[voice], {
        p: state.playerName,
      }),
    });
    return state;
  }
  const terms = loanTerms(world, player, year);
  state.loan = withOption ? { fee: terms.fee, optionFee: terms.optionFee } : { fee: terms.fee };
  state.stage = 'done';
  state.agreedFee = terms.fee;
  const contract = player.contractId ? world.contracts.get(player.contractId) : undefined;
  state.agreedWage = contract?.wage ?? expectedWage(playerOverall(player), player.age);
  state.commission = 0;
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|loansi|${year}`, PRES.prestitoSi[voice], {
      m: M(terms.fee),
      opt: withOption ? ` + riscatto a ${M(terms.optionFee)}` : '',
      p: state.playerName,
    }),
  });
  return state;
}

/** La tua risposta al patto "fammi crescere il tuo giovane" (Fase 2). */
export function respondLoanAsk(
  world: World,
  state: NegotiationState,
  buyer: Club,
  accept: boolean,
): NegotiationState {
  if (state.stage !== 'fee' || state.wantsLoanPlayerId === undefined) return state;
  const name = state.wantsLoanPlayerName ?? '';
  if (!accept || !buyer.playerIds.includes(state.wantsLoanPlayerId)) {
    state.log.push({ who: 'tu', text: `${name} resta a casa: niente prestito.` });
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|loNo`, PRES_PLAIN.prestitoGiovaneNo, {
        sw: name,
        p: state.playerName,
      }),
    });
    state.mood = Math.max(0, state.mood - 0.04);
    state.loanOutRefused = true;
    state.wantsLoanPlayerId = undefined;
    state.wantsLoanPlayerName = undefined;
    return state;
  }
  state.loanOutPlayerId = state.wantsLoanPlayerId;
  state.loanOutPlayerName = name;
  state.floor = R100(state.floor * 0.93);
  state.ask = Math.max(state.floor, R100(state.ask * 0.97));
  state.log.push({ who: 'tu', text: `Patto fatto: ${name} va a giocare da loro un anno.` });
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|loOk`, PRES_PLAIN.prestitoGiovaneOk, {
      sw: name,
      p: state.playerName,
      ask: M(state.ask),
    }),
  });
  state.wantsLoanPlayerId = undefined;
  state.wantsLoanPlayerName = undefined;
  return state;
}

/** La tua risposta alla RICHIESTA di contropartita (v4): accetti o la respingi. */
export function respondCounterAsk(
  world: World,
  state: NegotiationState,
  buyer: Club,
  accept: boolean,
  year: number,
  formFactor = 1,
): NegotiationState {
  if (state.stage !== 'fee' || state.wantsPlayerId === undefined) return state;
  const seller = world.clubs.get(state.sellerClubId);
  const mine = world.players.get(state.wantsPlayerId);
  const name = state.wantsPlayerName ?? '';
  if (!accept || !seller || !mine || !buyer.playerIds.includes(state.wantsPlayerId)) {
    state.log.push({ who: 'tu', text: `${name} non si tocca: resta fuori dal tavolo.` });
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|cmno`, PRES_PLAIN.contropartitaRifiutata, { sw: name }),
    });
    state.mood = Math.max(0, state.mood - 0.06);
    state.wantsRefused = true;
    state.wantsPlayerId = undefined;
    state.wantsPlayerName = undefined;
    state.wantsValue = undefined;
    return state;
  }
  // Accettare la SUA richiesta vale più di uno swap offerto da te: valutazione
  // piena pattuita e il floor cede un filo (l'affare ora gli piace di più).
  state.swapPlayerId = state.wantsPlayerId;
  state.swapPlayerName = name;
  state.swapValue = R100((state.wantsValue ?? 0) * formFactor);
  state.floor = R100(state.floor * 0.98);
  const voice = presVoiceOf(presidentOf(world, seller.id), seller.id as string);
  state.log.push({ who: 'tu', text: `Va bene: ${name} entra nel pacchetto.` });
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|cmok`, PRES.contropartitaOk[voice], {
      sw: name,
      m: M(state.swapValue),
    }),
  });
  state.wantsPlayerId = undefined;
  state.wantsPlayerName = undefined;
  state.wantsValue = undefined;
  return state;
}

/** La tua risposta all'ESUBERO offerto nel pacchetto (v4): lo prendi o lo lasci. */
export function respondBundle(
  world: World,
  state: NegotiationState,
  accept: boolean,
): NegotiationState {
  if (state.stage !== 'fee' || state.bundlePlayerId === undefined || state.bundleAccepted === true)
    return state;
  const name = state.bundlePlayerName ?? '';
  if (!accept) {
    state.log.push({ who: 'tu', text: `${name} non ti serve: lo lasci dov'è.` });
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|bno`, PRES_PLAIN.bundleNo, {
        sw: name,
        p: state.playerName,
      }),
    });
    state.bundleRefused = true;
    state.bundlePlayerId = undefined;
    state.bundlePlayerName = undefined;
    state.bundleFee = undefined;
    return state;
  }
  state.bundleAccepted = true;
  state.floor = R100(state.floor * 0.96);
  state.ask = Math.max(state.floor, R100(state.ask * 0.98));
  state.log.push({ who: 'tu', text: `Affare nell'affare: prendi anche ${name}.` });
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|bok`, PRES_PLAIN.bundleOk, {
      sw: name,
      m: M(state.bundleFee ?? 0),
      p: state.playerName,
      ask: M(state.ask),
    }),
  });
  return state;
}

/**
 * La RISPOSTA dopo la riflessione (v2): il presidente torna al tavolo — convinto,
 * con un piccolo passo, o con un'offerta CONCORRENTE vera sul tavolo (hash
 * deterministico, zero draw RNG di simulazione). Chiamare quando `resumeDay` è maturo.
 */
export function resolveThink(
  world: World,
  state: NegotiationState,
  buyer: Club,
  year: number,
  rng: Rng,
): NegotiationState {
  if (state.stage !== 'pending') return state;
  const seller = world.clubs.get(state.sellerClubId);
  const player = world.players.get(state.playerId);
  state.stage = 'fee';
  state.thinkDays = undefined;
  state.resumeDay = undefined;
  if (!seller || !player) {
    state.stage = 'failed';
    state.log.push({ who: 'sistema', text: 'La controparte non è più al tavolo.' });
    return state;
  }
  const overall = playerOverall(player);
  const key = `${state.playerId}|rival|${year}|${state.round}`;
  const pRival = Math.min(
    0.75,
    0.2 +
      (state.status === 'vetrina' ? 0.2 : 0) +
      Math.max(0, overall - 60) / 100 +
      (state.deadline ? 0.15 : 0),
  );
  if (state.rivalBid === undefined && hash01(key) < pRival) {
    // Un CONCORRENTE vero: club con bisogno nel ruolo e budget, il più credibile.
    const rivals = [...world.clubs.values()]
      .filter(
        (c) =>
          c.id !== buyer.id &&
          c.id !== state.sellerClubId &&
          c.finances.transferBudget >= state.floor &&
          c.playerIds.length < NEGOTIATION.SQUAD_CAP &&
          squadNeeds(world, c).some((n) => n.position === player.position),
      )
      .sort((a, b) => b.reputation - a.reputation)
      .slice(0, 5);
    const rival = rivals[Math.floor(hash01(`${key}|pick`) * rivals.length)];
    if (rival) {
      const bid = R100(state.floor * (1 + 0.15 * hash01(`${key}|bid`)));
      state.rivalClubId = rival.id;
      state.rivalName = rival.name;
      state.rivalBid = bid;
      state.ask = Math.max(state.ask, R100(bid * NEGOTIATION.RIVAL_TOP));
      state.floor = Math.max(state.floor, bid);
      state.patience = (state.patience ?? NEGOTIATION.MAX_ROUNDS) + 1;
      state.log.push({
        who: 'venditore',
        text: speakHash(`${state.playerId}|rivarr|${year}`, PRES_PLAIN.rivaleArriva, {
          rival: rival.name,
          m: M(bid),
          p: state.playerName,
          ask: M(state.ask),
        }),
      });
      return state;
    }
  }
  const last = state.lastOffer ?? 0;
  if (last >= state.floor) {
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|rientok|${year}`, PRES_PLAIN.rientroAccordo, {
        m: M(Math.max(last, state.floor)),
        p: state.playerName,
      }),
    });
    feeAgreed(world, state, buyer, seller, player, Math.max(last, state.floor), year, rng);
    return state;
  }
  state.ask = Math.max(state.floor, R100(state.ask * 0.97));
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|rientsc|${year}`, PRES_PLAIN.rientroSconto, {
      m: M(state.ask),
    }),
  });
  return state;
}

/**
 * Il rivale CHIUDE davvero (v2): quando il tavolo salta con un concorrente sul
 * giocatore, il trasferimento si esegue (stessa filiera del mercato AI). Ritorna
 * il titolo di gazzetta, o null se non c'era nessun rivale.
 */
export function loseToRival(world: World, state: NegotiationState, year: number): string | null {
  if (state.rivalBid === undefined || state.rivalClubId === undefined) return null;
  const seller = world.clubs.get(state.sellerClubId);
  const rival = world.clubs.get(state.rivalClubId);
  const player = world.players.get(state.playerId);
  if (!seller || !rival || !player) return null;
  // Rivalidazione DURA: il giocatore dev'essere ancora del venditore (altrimenti
  // finiva in due rose e il venditore incassava una fee fantasma) e il rivale
  // deve potersi davvero permettere il rilancio (il bid sale oltre il controllo
  // fatto in resolveThink: senza guardia cassa e budget andavano in rosso).
  if (!seller.playerIds.includes(player.id)) return null;
  if (rival.playerIds.length >= NEGOTIATION.SQUAD_CAP) return null;
  if (state.rivalBid > rival.finances.transferBudget || state.rivalBid > rival.finances.cash)
    return null;
  const wage = Math.round(expectedWage(playerOverall(player), player.age) / 500) * 500;
  executeTransfer(
    world,
    seller,
    rival,
    player,
    state.rivalBid,
    wage,
    offeredYears(player.age),
    agencyCommissionFor(wage, player.agencyId !== undefined),
    year,
  );
  const headline = `BEFFA SUL MERCATO: ${player.name} va al ${rival.name} per ${M(state.rivalBid)} — l'avevate lasciato sul tavolo.`;
  state.log.push({ who: 'sistema', text: headline });
  state.rivalBid = undefined;
  return headline;
}

// ------------------------------------------- v3: la STRUTTURA dell'affare (§8-ter)

/**
 * Proponi una CONTROPARTITA TECNICA: se al venditore il tuo giocatore interessa
 * (bisogno nel ruolo o qualità sopra la sua media, età sensata) lo valuta
 * `SWAP_VALUE × valore base` DENTRO l'offerta; altrimenti lo rifiuta (una volta sola).
 * `playerId null` toglie lo scambio dal tavolo.
 */
export function proposeSwap(
  world: World,
  state: NegotiationState,
  buyer: Club,
  playerId: PlayerId | null,
  year: number,
  /** G3: forma della contropartita (default 1). */
  formFactor = 1,
): NegotiationState {
  if (state.stage !== 'fee') return state;
  if (playerId === null) {
    if (state.swapPlayerId !== undefined) {
      state.log.push({ who: 'tu', text: `Ritiri ${state.swapPlayerName} dal tavolo.` });
      state.swapPlayerId = undefined;
      state.swapPlayerName = undefined;
      state.swapValue = undefined;
    }
    return state;
  }
  const seller = world.clubs.get(state.sellerClubId);
  const mine = world.players.get(playerId);
  if (!seller || !mine || !buyer.playerIds.includes(playerId)) return state;
  if ((state.swapRejected ?? []).includes(playerId as string)) return state;
  if (seller.playerIds.length >= NEGOTIATION.SQUAD_CAP) {
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|rpiena`, PRES_PLAIN.rosaPiena, {}),
    });
    return state;
  }
  const squadAvg =
    seller.playerIds
      .map((id) => world.players.get(id))
      .filter((p): p is Player => p !== undefined)
      .reduce((s, p) => s + playerOverall(p), 0) / Math.max(1, seller.playerIds.length);
  const wanted =
    mine.age <= 31 &&
    (squadNeeds(world, seller).some((n) => n.position === mine.position) ||
      playerOverall(mine) >= squadAvg);
  if (!wanted) {
    state.swapRejected = [...(state.swapRejected ?? []), playerId as string];
    state.log.push({
      who: 'venditore',
      text: speakHash(`${playerId}|swapno`, PRES_PLAIN.swapNo, { sw: mine.name }),
    });
    return state;
  }
  const value = R100(
    formFactor *
      baseMarketValue(
        playerOverall(mine),
        mine.age,
        mine.potential,
        contractYearsLeft(world, mine, year),
      ) *
      NEGOTIATION.SWAP_VALUE,
  );
  state.swapPlayerId = playerId;
  state.swapPlayerName = mine.name;
  state.swapValue = value;
  state.log.push({
    who: 'venditore',
    text: speakHash(`${playerId}|swapsi`, PRES_PLAIN.swapSi, { sw: mine.name, m: M(value) }),
  });
  return state;
}

/** Offri TU la clausola di RECOMPRA: al venditore piace, il minimo si ammorbidisce. */
export function offerBuyback(state: NegotiationState): NegotiationState {
  if (state.stage !== 'fee' || state.buybackFee !== undefined) return state;
  const fee = R100((state.valuation ?? state.ask) * NEGOTIATION.BUYBACK_FEE);
  state.buybackFee = fee;
  state.floor = R100(state.floor * NEGOTIATION.BUYBACK_EASE);
  state.ask = Math.max(state.floor, R100(state.ask * 0.95));
  state.log.push({ who: 'tu', text: 'Metti sul tavolo una recompra a loro favore.' });
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|bbok`, PRES_PLAIN.recompraOk, {
      m: M(fee),
      n: NEGOTIATION.BUYBACK_YEARS,
      ask: M(state.ask),
    }),
  });
  return state;
}

/** Proponi il PRESTITO-RITORNO: lo paghi ora ma resta lì un anno — il minimo cede. */
export function offerLoanBack(state: NegotiationState): NegotiationState {
  if (state.stage !== 'fee' || state.loanBack === true) return state;
  state.loanBack = true;
  state.floor = R100(state.floor * NEGOTIATION.LOANBACK_EASE);
  state.ask = Math.max(state.floor, R100(state.ask * 0.97));
  state.log.push({ who: 'tu', text: 'Proponi di lasciarglielo in prestito per la stagione.' });
  state.log.push({
    who: 'venditore',
    text: speakHash(`${state.playerId}|loan`, PRES_PLAIN.prestitoOk, { m: M(state.ask) }),
  });
  return state;
}

/** Chiedi il pagamento a RATE (1-3 annuali): chi ha cassa accetta con un premio, chi è in sofferenza vuole contanti. */
export function setInstallments(
  world: World,
  state: NegotiationState,
  n: number,
): NegotiationState {
  if (state.stage !== 'fee') return state;
  const rate = Math.max(1, Math.min(NEGOTIATION.MAX_INSTALLMENTS, Math.round(n)));
  const cur = state.installments ?? 1;
  if (rate === cur) return state;
  const seller = world.clubs.get(state.sellerClubId);
  if (!seller) return state;
  if (rate > 1 && seller.finances.cash < clubWageBill(world, seller) * 26) {
    state.log.push({
      who: 'venditore',
      text: speakHash(`${state.playerId}|rateno`, PRES_PLAIN.rateNo, {}),
    });
    return state;
  }
  // Premio proporzionale alle rate extra, applicato in modo relativo (niente stack).
  const factor =
    (1 + NEGOTIATION.INSTALLMENT_PREMIUM * (rate - 1)) /
    (1 + NEGOTIATION.INSTALLMENT_PREMIUM * (cur - 1));
  state.ask = R100(state.ask * factor);
  state.floor = R100(state.floor * factor);
  state.installments = rate;
  state.log.push({
    who: 'venditore',
    text:
      rate === 1
        ? speakHash(`${state.playerId}|rate1`, PRES_PLAIN.rateReset, { m: M(state.ask) })
        : speakHash(`${state.playerId}|rate${rate}`, PRES_PLAIN.rateSi, {
            n: rate,
            m: M(state.ask),
          }),
  });
  return state;
}

/** Un'offerta d'ingaggio all'entourage (§8.4). */
export function offerWage(
  world: World,
  state: NegotiationState,
  weekly: number,
  rng: Rng,
): NegotiationState {
  if (state.stage !== 'wage' || state.wageAsk === undefined || state.wageFloor === undefined)
    return state;
  const player = world.players.get(state.playerId);
  if (!player) {
    state.stage = 'failed';
    return state;
  }
  state.wageRound++;
  state.log.push({ who: 'tu', text: `Proponi ${A(weekly)}.` });
  const aVoice = agentVoiceOf(player.agencyId);

  const settle = (wage: number): void => {
    state.agreedWage = wage;
    state.commission = agencyCommissionFor(wage, player.agencyId !== undefined);
    state.stage = 'done';
    state.log.push({
      who: 'agente',
      text: `${speakHash(`${player.id}|wdone`, AGENT.ingaggioAccordo[aVoice], { m: A(wage) })} ${
        state.commission > 0
          ? `L'agenzia incassa ${M(state.commission)} di commissione.`
          : 'Nessuna commissione: si rappresenta da solo.'
      }`,
    });
  };

  if (weekly >= state.wageAsk) {
    settle(Math.min(weekly, state.wageAsk));
    return state;
  }
  // Agente v2 anche qui: FUORI ZONA l'entourage non si muove di un euro.
  const wPatience = NEGOTIATION.WAGE_PATIENCE;
  if (weekly < state.wageFloor * 0.85) {
    if (state.wageRound >= wPatience) {
      state.stage = 'failed';
      state.log.push({
        who: 'agente',
        text: speakHash(`${player.id}|wrot|${state.wageRound}`, AGENT.ingaggioRottura[aVoice], {
          m: A(state.wageAsk),
        }),
      });
    } else {
      state.log.push({
        who: 'agente',
        text: speakHash(`${player.id}|wfz|${state.wageRound}`, AGENT.ingaggioFuori[aVoice], {
          m: A(state.wageAsk),
        }),
      });
    }
    return state;
  }
  // IN ZONA: concessione dalla SUA curva, a passi decrescenti verso il punto d'incontro.
  const wRemaining = Math.max(1, wPatience - state.wageRound);
  const wTarget = Math.max(
    state.wageFloor,
    Math.round((weekly + (state.wageAsk - weekly) * 0.45) / 500) * 500,
  );
  const wStep = Math.max(500, Math.round((state.wageAsk - wTarget) / wRemaining / 500) * 500);
  const newAsk = Math.max(wTarget, state.wageAsk - wStep);
  if (newAsk <= weekly * 1.04) {
    settle(newAsk);
    return state;
  }
  if (state.wageRound >= wPatience) {
    if (weekly >= state.wageFloor) {
      settle(Math.max(weekly, state.wageFloor));
      return state;
    }
    if (!state.wageUltimatum) {
      state.wageUltimatum = true;
      state.wageAsk = Math.max(state.wageFloor, wTarget);
      state.log.push({
        who: 'agente',
        text: speakHash(`${player.id}|wulti`, AGENT.ingaggioUltimatum[aVoice], {
          m: A(state.wageAsk),
        }),
      });
      return state;
    }
    state.stage = 'failed';
    state.log.push({
      who: 'agente',
      text: speakHash(`${player.id}|wrotfin`, AGENT.ingaggioRottura[aVoice], {
        m: A(state.wageAsk),
      }),
    });
    return state;
  }
  state.wageAsk = newAsk;
  state.log.push({
    who: 'agente',
    text: speak(rng, AGENT.ingaggioConcessione[aVoice], { m: A(newAsk) }),
  });
  return state;
}

// ------------------------------------------------------------------ chiusura e pre-accordi

export interface AgreedDeal {
  playerId: PlayerId;
  playerName: string;
  sellerClubId: ClubId;
  sellerName: string;
  /** Valore TOTALE del pacchetto (contanti + eventuale contropartita). */
  fee: number;
  wage: number;
  commission: number;
  // v3: struttura dell'affare (tutti opzionali → pre-accordi vecchi validi).
  swapPlayerId?: PlayerId;
  swapPlayerName?: string;
  swapValue?: number;
  buybackFee?: number;
  loanBack?: boolean;
  installments?: number;
  /** v4: l'esubero del venditore accettato nel pacchetto (secondo arrivo). */
  bundlePlayerId?: PlayerId;
  bundlePlayerName?: string;
  bundleFee?: number;
  /** Fase 2: il TUO giovane pattuito in prestito secco al venditore (un anno). */
  loanOutPlayerId?: PlayerId;
  loanOutPlayerName?: string;
  /** Prestito-ritorno: il guscio esegue l'affare solo da quest'anno in poi. */
  arrivalYear?: number;
}

/** Estrae i termini chiusi dallo stato (solo stage `done`). */
export function dealFromState(state: NegotiationState): AgreedDeal | null {
  if (state.stage !== 'done' || state.agreedFee === undefined || state.agreedWage === undefined)
    return null;
  return {
    playerId: state.playerId,
    playerName: state.playerName,
    sellerClubId: state.sellerClubId,
    sellerName: state.sellerName,
    fee: state.agreedFee,
    wage: state.agreedWage,
    commission: state.commission ?? 0,
    swapPlayerId: state.swapPlayerId,
    swapPlayerName: state.swapPlayerName,
    swapValue: state.swapValue,
    buybackFee: state.buybackFee,
    loanBack: state.loanBack,
    installments: state.installments,
    bundlePlayerId: state.bundleAccepted === true ? state.bundlePlayerId : undefined,
    bundlePlayerName: state.bundleAccepted === true ? state.bundlePlayerName : undefined,
    bundleFee: state.bundleAccepted === true ? state.bundleFee : undefined,
    loanOutPlayerId: state.loanOutPlayerId,
    loanOutPlayerName: state.loanOutPlayerName,
  };
}

/**
 * Esegue l'affare chiuso (§8.5): vincoli veri ri-verificati, poi executeTransfer.
 * A finestra chiusa NON muove nulla: la sessione custodisce il pre-accordo.
 */
export function executeDeal(
  world: World,
  buyer: Club,
  deal: AgreedDeal,
  year: number,
): { ok: boolean; reason?: string; schedule?: { year: number; amount: number }[] } {
  const seller = world.clubs.get(deal.sellerClubId);
  const player = world.players.get(deal.playerId);
  if (!seller || !player || !seller.playerIds.includes(player.id))
    return { ok: false, reason: 'il giocatore non è più lì' };
  if (buyer.playerIds.length >= NEGOTIATION.SQUAD_CAP)
    return { ok: false, reason: `rosa piena (${NEGOTIATION.SQUAD_CAP})` };
  // v3: la contropartita esce dalla rosa e vale il suo prezzo dentro il pacchetto.
  const swap = deal.swapPlayerId !== undefined ? world.players.get(deal.swapPlayerId) : undefined;
  if (deal.swapPlayerId !== undefined && (!swap || !buyer.playerIds.includes(deal.swapPlayerId)))
    return { ok: false, reason: 'la contropartita non è più in rosa' };
  if (swap && seller.playerIds.length >= NEGOTIATION.SQUAD_CAP)
    return { ok: false, reason: 'il venditore ha la rosa piena per la contropartita' };
  // NB: la contropartita PUÒ valere più della richiesta — il conguaglio a favore
  // del compratore è voluto (due trasferimenti veri, ledger coerenti sui due lati).
  // v4: il secondo arrivo del pacchetto (l'esubero accettato) — guardie dedicate.
  const bundle =
    deal.bundlePlayerId !== undefined ? world.players.get(deal.bundlePlayerId) : undefined;
  if (deal.bundlePlayerId !== undefined) {
    if (!bundle || !seller.playerIds.includes(deal.bundlePlayerId))
      return { ok: false, reason: 'il giocatore del pacchetto non è più lì' };
    if (buyer.playerIds.length + 1 >= NEGOTIATION.SQUAD_CAP)
      return { ok: false, reason: 'rosa piena per il doppio arrivo' };
  }
  const bundleFee = bundle ? (deal.bundleFee ?? 0) : 0;
  const swapValue = swap ? (deal.swapValue ?? 0) : 0;
  const cashDue = Math.max(0, deal.fee - swapValue);
  const rate = Math.max(1, Math.min(NEGOTIATION.MAX_INSTALLMENTS, deal.installments ?? 1));
  // Floor, non round: col round su importi piccoli perYear superava cashDue/rate
  // e la prima quota diventava NEGATIVA (cassa fantasma). Il resto va sulla prima.
  const perYear = Math.floor(cashDue / rate / 100_000) * 100_000;
  const firstShare = cashDue - perYear * (rate - 1);
  // Fido bancario (MODULE_FINANCES §5.4): serve coprire la PRIMA rata, non tutto.
  if (spendingRoom(world, buyer, year) + swapValue < firstShare + deal.commission + bundleFee)
    return { ok: false, reason: 'oltre il fido: la banca dice no' };
  if (buyer.finances.transferBudget + swapValue < firstShare + bundleFee)
    return { ok: false, reason: 'disponibilità insufficiente' };
  // 1) La contropartita passa al venditore al valore pattuito (ledger e plusvalenze veri).
  if (swap) {
    const swapWage = Math.round(expectedWage(playerOverall(swap), swap.age) / 500) * 500;
    executeTransfer(
      world,
      buyer,
      seller,
      swap,
      swapValue,
      swapWage,
      offeredYears(swap.age),
      0,
      year,
    );
  }
  // 2) Il trasferimento principale al valore PIENO del pacchetto (bilanci corretti).
  const contract = executeTransfer(
    world,
    seller,
    buyer,
    player,
    deal.fee,
    deal.wage,
    offeredYears(player.age),
    deal.commission,
    year,
  );
  // 2-bis) v4: l'esubero del pacchetto arriva con il colpo principale.
  if (bundle) {
    const bWage = Math.round(expectedWage(playerOverall(bundle), bundle.age) / 500) * 500;
    executeTransfer(
      world,
      seller,
      buyer,
      bundle,
      bundleFee,
      bWage,
      offeredYears(bundle.age),
      0,
      year,
    );
  }
  // 2-ter) Fase 2: il giovane pattuito parte in PRESTITO SECCO di un anno.
  if (deal.loanOutPlayerId !== undefined) {
    const young = world.players.get(deal.loanOutPlayerId);
    if (
      young &&
      buyer.playerIds.includes(deal.loanOutPlayerId) &&
      seller.playerIds.length < NEGOTIATION.SQUAD_CAP
    ) {
      executeLoan(world, buyer, seller, young, { fee: 0, untilYear: year + 1 }, year);
    }
  }
  // 3) Recompra: la clausola vive sul contratto nuovo (il venditore può riprenderselo).
  if (deal.buybackFee !== undefined) {
    contract.buyback = {
      clubId: seller.id,
      fee: deal.buybackFee,
      untilYear: year + NEGOTIATION.BUYBACK_YEARS,
    };
  }
  // 4) Rate: il venditore incassa tutto SUBITO (lo sconta la sua banca); tu paghi la
  //    prima quota ora e il resto negli anni — la cassa rientra della parte differita.
  const deferred = cashDue - firstShare;
  if (deferred > 0) {
    buyer.finances.cash += deferred;
    // Il LEDGER dell'anno della firma registra solo la prima quota: prima restava
    // la fee piena E le rate future si ri-registravano alla scadenza — il totale
    // a bilancio sovrastimava la spesa e la cassa divergeva dal ledger.
    for (let i = buyer.finances.expenses.length - 1; i >= 0; i--) {
      const e = buyer.finances.expenses[i]!;
      if (e.type === 'transfer_in' && e.year === year && e.amount === deal.fee) {
        e.amount = deal.fee - deferred;
        e.note = `${e.note ?? deal.playerName} (prima quota — ${(deferred / 1e6).toFixed(1)}M a rate)`;
        break;
      }
    }
    const schedule = Array.from({ length: rate - 1 }, (_, k) => ({
      year: year + k + 1,
      amount: perYear,
    }));
    return { ok: true, schedule };
  }
  return { ok: true };
}

// ------------------------------------------------------------------ trasferte e DS

/** Prenota la trasferta di mercato (§8.6): costo vero a ledger. */
export function bookTrip(
  club: Club,
  cityName: string,
  year: number,
  world?: World,
): { ok: boolean; reason?: string } {
  const room = world ? spendingRoom(world, club, year) : club.finances.cash;
  if (room < NEGOTIATION.TRIP_COST) return { ok: false, reason: 'oltre il fido' };
  club.finances.cash -= NEGOTIATION.TRIP_COST;
  club.finances.expenses.push({
    type: 'other',
    amount: NEGOTIATION.TRIP_COST,
    year,
    note: `Trasferta di mercato a ${cityName}`,
  });
  return { ok: true };
}

export interface DsTarget {
  playerId: PlayerId;
  name: string;
  position: string;
  age: number;
  overall: number;
  clubId: ClubId;
  clubName: string;
  ask: number;
  status: MarketStatus;
  why: string;
}

/** I consigli del DS (§8.6): dove la rosa soffre, chi è raggiungiabile. Deterministico. */
export function dsSuggestions(world: World, userClub: Club, year: number, count = 5): DsTarget[] {
  const needs = squadNeeds(world, userClub).slice(0, 2);
  const out: DsTarget[] = [];
  for (const need of needs) {
    const candidates: (DsTarget & { score: number })[] = [];
    for (const seller of world.clubs.values()) {
      if (seller.id === userClub.id) continue;
      const pres = presidentOf(world, seller.id);
      for (const pid of seller.playerIds) {
        const p = world.players.get(pid);
        if (!p || p.position !== need.position) continue;
        const status = playerMarketStatus(world, seller, p, year);
        if (status === 'incedibile') continue;
        const ask =
          Math.round(
            (askingPrice(world, seller, pres, p, year) * NEGOTIATION.STATUS_ASK[status]) / 100_000,
          ) * 100_000;
        if (ask > userClub.finances.transferBudget) continue;
        const overall = playerOverall(p);
        const score = overall - p.age * 0.4 + Math.max(0, p.potential - overall) * 0.15;
        candidates.push({
          playerId: p.id,
          name: p.name,
          position: p.position,
          age: p.age,
          overall: Math.round(overall),
          clubId: seller.id,
          clubName: seller.name,
          ask,
          status,
          why: `ci serve un ${roleLabel(need.position)}${status === 'vetrina' ? ', ed è in vetrina' : ''}`,
          score,
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    for (const c of candidates.slice(0, Math.ceil(count / needs.length))) {
      const { score: _score, ...target } = c;
      out.push(target);
    }
  }
  return out.slice(0, count);
}

/**
 * Rapporto del DS su una NAZIONE (Ufficio Commerciale, "promemoria al DS"):
 * i profili di quella nazionalità più interessanti E raggiungibili col budget,
 * senza vincolo di ruolo. Deterministico, zero RNG.
 */
export function dsNationReport(
  world: World,
  userClub: Club,
  nation: string,
  year: number,
  count = 3,
): DsTarget[] {
  const candidates: (DsTarget & { score: number })[] = [];
  for (const seller of world.clubs.values()) {
    if (seller.id === userClub.id) continue;
    const pres = presidentOf(world, seller.id);
    for (const pid of seller.playerIds) {
      const p = world.players.get(pid);
      if (!p || p.nationality !== nation) continue;
      const status = playerMarketStatus(world, seller, p, year);
      if (status === 'incedibile') continue;
      const ask =
        Math.round(
          (askingPrice(world, seller, pres, p, year) * NEGOTIATION.STATUS_ASK[status]) / 100_000,
        ) * 100_000;
      if (ask > userClub.finances.transferBudget) continue;
      const overall = playerOverall(p);
      const score = overall - p.age * 0.4 + Math.max(0, p.potential - overall) * 0.15;
      candidates.push({
        playerId: p.id,
        name: p.name,
        position: p.position,
        age: p.age,
        overall: Math.round(overall),
        clubId: seller.id,
        clubName: seller.name,
        ask,
        status,
        why: `${roleLabel(p.position)} ${nation} alla tua portata${status === 'vetrina' ? ', ed è in vetrina' : ''}`,
        score,
      });
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return candidates.slice(0, count).map(({ score: _score, ...t }) => t);
}

function roleLabel(position: string): string {
  return position === 'GK'
    ? 'portiere'
    : position === 'DF'
      ? 'difensore'
      : position === 'MF'
        ? 'centrocampista'
        : 'attaccante';
}
