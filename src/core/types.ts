/** Core domain entities. Pure data — no behaviour, no I/O. See SPEC.md §1. */

import type { Attributes } from './attributes.js';
import type {
  AgencyId,
  ClubId,
  ContractId,
  LeagueId,
  ManagerId,
  MatchId,
  NationId,
  PlayerId,
  PresidentId,
  SeasonId,
  StaffId,
} from './ids.js';

export type Position = 'GK' | 'DF' | 'MF' | 'FW';
export const POSITIONS: readonly Position[] = ['GK', 'DF', 'MF', 'FW'];

export type PreferredFoot = 'L' | 'R' | 'both';

/**
 * Hidden personality traits in [0,1] (SPEC §11.6). Every trait must have a mechanical
 * effect. Tier A is active now; Tier B is stored but wired to future systems (except
 * `temperament`, active on cards). Tier C (sportsmanship) is not generated yet.
 */
export interface Personality {
  // Tier A — active
  professionalism: number; // aging (primary)
  determination: number; // aging (secondary)
  consistency: number; // match-to-match performance variance
  leadership: number; // captain bonus to team ratings
  temperament: number; // card propensity (§6.4)
  // Tier B — stored, effect wired later (market/contracts/high-stakes)
  ambition: number;
  loyalty: number;
  adaptability: number;
  composure: number;
  // Social axis (SPEC §11.10) — generated now, inert until a morale system exists.
  /** 0 = introvert … 1 = extrovert. A modulator of morale/leadership propagation. */
  socialita: number;
  /** Rare (~4%) flag, orthogonal to `socialita`: unpredictable social dynamics. */
  divergente: boolean;
}

/** Settling-in state after a move (MODULE_MARKET §4). Transient but persisted. */
export interface TransferStatus {
  /** Matchdays of the full ramp (3-17, from adaptability). */
  rampTotal: number;
  /** Matchdays still to serve; the status is deleted at 0. */
  rampRemaining: number;
  /** Extra personal pressure from the fee, decaying each matchday ([0, 0.5]). */
  pricePressure: number;
}

/**
 * Prestito in corso (MODULE_MARKET §8.1-ter): il giocatore STA nella rosa di
 * chi lo schiera (playerIds — formazione, minuti e ingaggio lo seguono da sé),
 * il cartellino resta di `ownerClubId`. Rientra nell'estate di `untilYear`.
 */
export interface PlayerLoan {
  ownerClubId: ClubId;
  untilYear: number;
  /** Diritto di riscatto a favore del club che lo ha in prestito. */
  optionFee?: number;
}

export interface Player {
  id: PlayerId;
  name: string;
  age: number;
  nationality: string;
  position: Position;
  preferredFoot: PreferredFoot;
  attributes: Attributes;
  // NOTE: deliberately NO `overall` field — it is DERIVED via `playerOverall()` in
  // ratings.ts (GAME_DESIGN §1.2), never stored, never persisted.
  /** Hidden ceiling the player can develop toward (1-100). Used by career progression. */
  potential: number;
  /** Hidden personality traits; drive development/decline (SPEC §11). */
  personality: Personality;
  /** Hidden injury proneness [0,1]; drives injury frequency/severity (SPEC §12). */
  injuryProneness: number;
  /**
   * Altezza in cm, SOLO se autorata (RosterPack). Per i generati è DERIVATA:
   * `playerHeight()` in `core/physique.ts` (SPEC §19) — stessa regola dell'overall.
   */
  height?: number;
  /** Individual morale [0,1], neutral 0.5; event-driven state (SPEC §13). */
  morale: number;
  /**
   * Player's agency (GAME_DESIGN §3.3). `null` = self-represented (professionalism ≥ 0.8).
   * Optional: legacy worlds omit it.
   */
  agencyId?: AgencyId | null;
  /**
   * Club that developed the player (SPEC §14.2). `null` = trained abroad (foreigner).
   * Optional: legacy/minimal worlds omit it; real generation always sets it.
   * A player is *club-trained* for club X if `trainedClubId === X`; *nation-trained* if
   * `trainedClubId` belongs to a club of that nation.
   */
  trainedClubId?: ClubId | null;
  /**
   * Storia col club ATTUALE (MODULE_STADIUM §3.3, "bandiera"): stagioni consecutive,
   * titoli vinti e annate da protagonista. Azzerati a ogni trasferimento;
   * aggiornati in advanceOffseason. Optional: legacy worlds omit them.
   */
  clubSeasons?: number;
  titlesWithClub?: number;
  bigSeasons?: number;
  /** Post-transfer settling-in (MODULE_MARKET §4); present only while adapting. */
  transferStatus?: TransferStatus;
  /** Prestito in corso (MODULE_MARKET §8.1-ter); assente = giocatore di proprietà. */
  loan?: PlayerLoan;
  contractId: ContractId | null;
}

/** Performance bonuses paid at season end per unit/event (SPEC §15). All optional. */
export interface ContractBonuses {
  /** Paid per league appearance. */
  perAppearance?: number;
  /** Paid per goal scored. */
  perGoal?: number;
  /** Paid per assist. */
  perAssist?: number;
  /** Lump paid if the club wins its league. */
  trophy?: number;
  /** Lump paid if the club avoids relegation. */
  survival?: number;
  /** Lump paid if the club finishes in the top four (MODULE_CONTRACTS §3). */
  topFinish?: number;
}

export interface Contract {
  id: ContractId;
  playerId: PlayerId;
  clubId: ClubId;
  /** Gross weekly wage (abstract unit). Net ≈ 50% (see `domain/finance.ts`). */
  wage: number;
  startYear: number;
  endYear: number;
  // --- Extended economics (SPEC §15). Optional: legacy/plain contracts omit them. ---
  /** One-off signing bonus to the player (rare). */
  signingBonus?: number;
  /** Objective-based bonuses, paid at season end. */
  bonuses?: ContractBonuses;
  /** The agency brokering this deal (null = self-represented). */
  agencyId?: AgencyId | null;
  /** One-off commission paid to the agency at signing. */
  agencyCommission?: number;
  /** Agency's recurring cut as a fraction of the wage [0,1]. */
  agencyWagePct?: number;
  /** Star merchandising clause: fraction of merch revenue owed to the player (payout suspended). */
  merchandisingPct?: number;
  /**
   * Cartellino pagato per questo contratto (MODULE_FINANCES §6, F2b): si ammortizza
   * linearmente sulla durata; al rinnovo il RESIDUO si ri-spalma sulla nuova durata.
   * Assente per vivaio/parametri zero (valore contabile 0 → cessione = plusvalenza pura).
   */
  transferFee?: number;
  /**
   * Clausola di RECOMPRA (MODULE_MARKET §8-ter, v3): il club indicato può riprendersi
   * il giocatore pagando `fee` entro `untilYear`. Additivo: assente nei save vecchi.
   */
  buyback?: { clubId: ClubId; fee: number; untilYear: number };
}

/** One income/expense ledger entry (GAME_DESIGN §6.2). Data only in Fase 0 — no logic. */
export interface FinanceEntry {
  type: FinanceEntryType;
  /** Positive amount in the abstract money unit (the entry's list decides its sign). */
  amount: number;
  /** Season year the entry belongs to. */
  year: number;
  note?: string;
}

export type FinanceEntryType =
  // incomes
  | 'gate' // biglietteria
  | 'sponsor'
  | 'tv' // diritti TV
  | 'prize' // premi/competizioni
  | 'coppa' // competizioni di coppa (F3 — riga pronta, zero finché la coppa non esiste)
  | 'merch' // merchandising (clausole sponsor, MODULE_SPONSORS §4)
  | 'transfer_out' // cessioni (recupero del valore contabile residuo — F2b)
  | 'plusvalenza' // fee − valore contabile residuo alla cessione (MODULE_FINANCES §6)
  | 'commerciale' // attività dello stadio (MODULE_STADIUM §3)
  | 'eventi' // tour estivi e concerti (MODULE_EVENTS; in uscita: pubblicità/tour in perdita)
  | 'abbonamenti' // campagna abbonamenti (MODULE_STADIUM §3.4 — incasso unico d'agosto)
  | 'pubblicita' // inventario pubblicitario: bordocampo e naming rights (§3.4)
  // expenses
  | 'wages' // monte ingaggi
  | 'facilities' // costi struttura
  | 'matchday' // costi della giornata in casa (steward/sicurezza — MODULE_FINANCES §5.2)
  | 'interessi' // interessi passivi sul fido (MODULE_FINANCES §5.1)
  | 'ritiro' // il ritiro estivo (MODULE_EVENTS §1)
  | 'transfer_in' // acquisti
  | 'agency_fees'
  | 'stadio' // cantieri (MODULE_STADIUM §2)
  | 'marketing' // campagne dell'ufficio marketing (MODULE_STADIUM §3.4)
  | 'giovanile' // settore giovanile: investimenti e retta annua (F4b)
  | 'other';

/**
 * A club's financial state (GAME_DESIGN §6.2). Structure only in Fase 0: the ledgers stay
 * empty until the president/finances modules write them.
 */
export interface FinancialState {
  /** Budget for buying players (distinct from wages, GAME_DESIGN §6.2). */
  transferBudget: number;
  /** Weekly wage cap: the squad's total wages must stay under it. */
  wageBudget: number;
  /** Liquid cash for one-off payments (signing bonuses, agency commissions). */
  cash: number;
  /** Income ledger (empty in Fase 0). */
  incomes: FinanceEntry[];
  /** Expense ledger (empty in Fase 0). */
  expenses: FinanceEntry[];
}

/** Technical staff member of a club (MODULE_MANAGER §7). Data + small dev effect. */
export interface ClubStaffMember {
  name: string;
  role: 'preparatore' | 'medico' | 'vice';
  /** 1-100. */
  quality: number;
}

/** ---- Stadio componibile (GAME_DESIGN §6.7, docs/MODULE_STADIUM.md) ---- */

export type PitchType = 'terra' | 'erba';

export type SectorId =
  | 'principale'
  | 'distinti'
  | 'curvaNord'
  | 'curvaSud'
  | 'angoloNE'
  | 'angoloNO'
  | 'angoloSE'
  | 'angoloSO';

export type CommercialId =
  | 'bar'
  | 'ristorante'
  | 'hotel'
  | 'centroCommerciale'
  | 'teatro'
  | 'opera'
  | 'concerti'
  // strutture in città (MODULE_STADIUM §3): posizionate dall'utente sulla mappa
  | 'negozio'
  | 'museo'
  | 'ufficioMarketing';

/** Politica di prezzo di una struttura in città (MODULE_STADIUM §3.1). */
export type PriceLevel = 'popolare' | 'standard' | 'premium';

/** Struttura del club in città: posizione = offset in gradi dal centro città (dato UI persistito). */
export interface CityStructure {
  id: CommercialId;
  dx: number;
  dy: number;
  /** Default 'standard'; il premium rende solo nelle zone dense di tifo. */
  price?: PriceLevel;
}

/** ---- Ufficio marketing (MODULE_STADIUM §3.4) — SOLO DATI; la logica è in finances/marketing.ts ---- */

/** Classe di gara ai fini del listino: campionato normale, partita di cartello, coppa. */
export type MatchClass = 'campionato' | 'cartello' | 'coppa';

export type CampaignId = 'portaAmico' | 'curvaPopolare' | 'hospitality' | 'spintaCommerciale';

/** Servizi dell'ufficio marketing sbloccabili a pagamento (la biglietteria è inclusa). */
export type MarketingFeature = 'abbonamenti' | 'campagne' | 'estero' | 'pubblicita' | 'divise';

/** ---- Atelier delle divise (MODULE_STADIUM §3.4, punto E) — SOLO DATI ---- */

export type KitStyle = 'storico' | 'creativo' | 'moderno';
export type KitPattern =
  | 'tinta'
  | 'palato'
  | 'palatoSottile'
  | 'fasciato'
  | 'fasciaUnica'
  | 'sash'
  | 'bandaSottile'
  | 'mezzo'
  | 'quarti'
  | 'croce'
  | 'scacchi'
  | 'rombi'
  | 'vstorica'
  | 'sfumato'
  // Ispirate a maglie vere (richiesta utente, es. Lazio '98-99):
  | 'spallato' // carré sulle spalle stile Lazio-Umbro '98
  | 'palaCentrale' // pala unica centrale stile Ajax/PSG
  | 'gessato' // righe finissime stile Inter '98
  | 'cerchiato' // cerchi sottili stile QPR
  | 'diagonaleDoppia' // doppia diagonale sottile
  | 'metaOrizzontale' // metà alta/bassa a contrasto
  | 'geometrico90' // i nastri obliqui sul petto stile Germania '90
  | 'saetta' // banda a zig-zag stile Arsenal '91
  | 'onda' // banda sinuosa anni '90
  | 'doppiaV' // due V impilate stile Admiral '70s
  | 'spray'; // schizzi di vernice con colature (curva pop, MODULE_STADIUM E-quater)

/** Forme piazzabili LIBERAMENTE sulla maglia (richiesta utente). */
export type KitDecalShape =
  | 'stella'
  | 'cerchio'
  | 'rombo'
  | 'triangolo'
  | 'cuore'
  | 'fulmine'
  | 'croce'
  | 'mezzaluna'
  | 'strisciaCorta'
  // Editor libero (MODULE_STADIUM §3.4 E-bis): scritte e loghi caricati.
  | 'testo'
  | 'logo';

/** Carattere delle scritte sulla maglia (stack web-safe, scelti in UI). */
export type KitFont =
  | 'block'
  | 'corsivo'
  | 'serif'
  | 'impatto'
  | 'mono'
  | 'morbido'
  // Caratteri «curva pop» inclusi nel gioco (E-quater): Anton, Permanent Marker, Barlow Condensed.
  | 'poster'
  | 'pennarello'
  | 'classico';

/** Le quattro divise del club (MODULE_STADIUM E-quater). */
export type KitSlot = 'casa' | 'trasferta' | 'terza' | 'portiere';
export type KitCollarCut = 'girocollo' | 'v' | 'polo' | 'retro';
export type KitCrestShape = 'scudo' | 'tondo' | 'rombo' | 'stendardo';
export type KitNumberFont = 'stencil' | 'classico' | 'poster';

/** Lo stemma sul petto (e piccolo sui pantaloncini). */
export interface KitCrest {
  shape: KitCrestShape;
  bg: string;
  fg: string;
  /** Max 4 lettere. */
  text: string;
  star?: boolean;
}

/** Nome e numero sul retro. */
export interface KitBack {
  font: KitNumberFont;
  color: string;
  outline: string;
  /** Colore del riquadro dietro il numero; assente = nessun riquadro. */
  panel?: string;
}

/** Una forma sulla maglia: 4 numeri e un colore (leggera nei salvataggi). */
export interface KitDecal {
  shape: KitDecalShape;
  /** Centro nel viewBox della maglia (100×92). */
  x: number;
  y: number;
  /** Scala relativa (1 ≈ 12 unità di viewBox). */
  scale: number;
  /** Rotazione in gradi. */
  rot?: number;
  color: string;
  /** Solo shape 'testo': la scritta (max 14 char in UI) e il carattere. */
  text?: string;
  font?: KitFont;
  /** Solo shape 'logo': immagine caricata (dataURL PNG ≤128px, max 3 in UI). */
  image?: string;
}

/** Una divisa disegnata (dall'utente, dallo sponsor, o rievocata dall'archivio). */
export interface KitDesign {
  pattern: KitPattern;
  /** Colori hex: corpo, dettaglio del pattern, maniche, colletto. */
  primary: string;
  secondary: string;
  sleeves: string;
  collar: string;
  /** Colore della scritta sponsor sul petto (opzionale: default il colletto). */
  sponsorColor?: string;
  /** Carattere della scritta sponsor (opzionale: default 'block', com'era). */
  sponsorFont?: KitFont;
  style: KitStyle;
  /** Trama caricata dall'utente (dataURL PICCOLA, tile sul corpo maglia). */
  texture?: string;
  /** Forme piazzate liberamente (max 8 in UI; additivo, save vecchi senza). */
  decals?: KitDecal[];
  origin: 'utente' | 'sponsor' | 'rievocazione';
  /** Rievocazione: l'annata d'archivio che si sta richiamando. */
  sourceYear?: number;
  // ---- E-quater (tutti opzionali: le maglie vecchie si disegnano come prima) ----
  /** Terzo colore (accento: dettagli). */
  accent?: string;
  collarCut?: KitCollarCut;
  longSleeves?: boolean;
  /** Le maniche continuano il motivo del corpo (assente = tinta unita `sleeves`). */
  sleevesBody?: boolean;
  /** Colore dei polsini: '' = nessuno, assente = il colletto. */
  cuffs?: string;
  crest?: KitCrest;
  back?: KitBack;
  shorts?: { color: string; trim: string };
  /** Calzettoni: `hoops` = colore delle righe, assente = niente righe. */
  socks?: { color: string; hoops?: string };
}

/** Una divisa lanciata: anno, disegno e come l'ha presa la piazza [0..100]. */
export interface KitArchiveEntry {
  year: number;
  design: KitDesign;
  verdictPct: number;
  /** Quale delle quattro (assente = casa, i save vecchi). */
  slot?: KitSlot;
}

/** Promo di una SINGOLA gara in casa (leva tattica: riempire sacrificando incasso). */
export type PromoKind = 'famiglie' | 'omaggio' | 'scuole';

/** Un cartellone venduto a bordocampo (inventario pubblicitario, contratto annuale). */
export interface BoardDeal {
  brandId: string;
  brandName: string;
  annualValue: number;
  /** Ultima stagione pagata (inclusa). */
  endYear: number;
}

/** Le scelte dell'utente nell'ufficio marketing (tutto opzionale = default di oggi). */
export interface TicketPlan {
  /**
   * Prezzo base in € del biglietto (richiesta utente): assente = il DEFAULT della
   * lega (Premier > Serie A, Championship > Serie B). Il pubblico reagisce allo
   * scostamento dal default (elasticità in finances/marketing.ts).
   */
  basePrice?: number;
  /** Fascia prezzo per classe di gara (assente = 'standard'). */
  prices?: Partial<Record<MatchClass, PriceLevel>>;
  /** Fascia per settore LEGACY (solo fallback di lettura: la UI scrive sectorEuro). */
  sectorPrices?: Partial<Record<SectorId, PriceLevel>>;
  /** Prezzo in € PER SETTORE (MODULE_STADIUM §3.4): vince sulla fascia legacy. */
  sectorEuro?: Partial<Record<SectorId, number>>;
  /** Abbonamenti: fascia prezzo + tetto come QUOTA di capienza [0..0.85]. */
  abbPrice?: PriceLevel;
  abbCapShare?: number;
  /** Campagna marketing dell'anno (una a stagione, si paga alla scelta). */
  campaign?: CampaignId;
}

/** Stato marketing del club (solo club utente; additivo, i save vecchi non lo hanno). */
export interface ClubMarketing {
  plan: TicketPlan;
  /** Servizi comprati una tantum (l'ufficio esiste già; la biglietteria è gratis). */
  features?: MarketingFeature[];
  /** Campagna abbonamenti CHIUSA in agosto: sottoscrittori e fascia pagata. */
  abbonati?: number;
  abbPricePaid?: PriceLevel;
  /** Memoria dei rinnovi (idea a): fascia e soddisfazione [0..1] della stagione scorsa. */
  lastAbbPrice?: PriceLevel;
  lastSatisfaction?: number;
  /** Striscia di sold-out in corso (idea b: hype sui paganti). */
  soldOutStreak?: number;
  /** Anno in cui la campagna dell'anno è già stata pagata (niente doppi addebiti). */
  campaignPaidYear?: number;
  /** Campagna INTERNAZIONALE dell'anno: nazione-mercato bersaglio (una a stagione). */
  abroadNation?: string;
  abroadPaidYear?: number;
  /** Cartellonistica bordocampo venduta (feature 'pubblicita'). */
  boards?: BoardDeal[];
  /** Naming rights dello stadio: il brand ne compra il NOME (la curva mugugna). */
  naming?: { brandName: string; annualValue: number; endYear: number };
  /** Promo della PROSSIMA gara in casa indicata (one-shot, si consuma al fischio). */
  promo?: { round: number; kind: PromoKind };
  /** Testimonial dell'anno: un giocatore presta la faccia alle campagne (fee pagata). */
  testimonial?: { playerId: string; fee: number };
  /** Atelier delle divise (E): la maglia dell'anno + l'archivio delle stagioni. */
  kits?: {
    current?: KitArchiveEntry;
    archive: KitArchiveEntry[];
    /** E-quater: le quattro divise in lavorazione. */
    set?: Partial<Record<KitSlot, KitDesign>>;
    /** Slot → ultimo anno in cui è stata presentata. */
    launched?: Partial<Record<KitSlot, number>>;
    /** Slot → prezzo della replica in € (default 69). */
    prices?: Partial<Record<KitSlot, number>>;
  };
}

export interface StadiumSector {
  /** 0 = settore non costruito. */
  seats: number;
  tiers: 1 | 2 | 3;
  covered: boolean;
}

export type StadiumProjectKind =
  | 'espansione'
  | 'copertura'
  | 'anello'
  | 'terreno'
  | 'commerciale'
  | 'struttura';

/** Al più UN cantiere alla volta; il costo è già uscito dalla cassa all'avvio. */
export interface StadiumProject {
  kind: StadiumProjectKind;
  target?: SectorId;
  commercial?: CommercialId;
  addedSeats?: number;
  /** Solo kind 'struttura': cosa e dove (offset dal centro città). */
  structure?: CommercialId;
  dx?: number;
  dy?: number;
  /** Scala a ogni giornata simulata; a 0 il progetto si applica. */
  matchdaysLeft: number;
  cost: number;
}

export interface Stadium {
  pitch: PitchType;
  sectors: Record<SectorId, StadiumSector>;
  commercial: CommercialId[];
  /** Prezzo dei biglietti (MODULE_STADIUM §3.2): muove incasso E riempimento. */
  ticketPrice?: PriceLevel;
  /** Prezzi delle attività dello stadio; il premium paga solo a stadio pieno. */
  commercialPrices?: Partial<Record<CommercialId, PriceLevel>>;
  /** Nomi custom dei settori (MODULE_STADIUM §3.3): vincono sui default in UI. */
  sectorNames?: Partial<Record<SectorId, string>>;
  /**
   * Vernice dello stadio (MODULE_STADIUM Fase B.1): colori di seggiolini e
   * arredi se ridipinti; assente = colori sociali del club.
   */
  style?: { primary: string; secondary: string };
  project?: StadiumProject;
}

export interface Club {
  id: ClubId;
  name: string;
  shortName: string;
  /** 1-100, drives squad strength during generation. */
  reputation: number;
  /** Struttura componibile: la capienza totale è DERIVATA (core/stadium.ts). */
  stadium: Stadium;
  /** Strutture del club in città (MODULE_STADIUM §3), posizionate dall'utente. */
  structures?: CityStructure[];
  /** Contratti sponsor (MODULE_SPONSORS, solo club utente; owner finances/sponsors.ts). */
  sponsors?: SponsorContract[];
  /**
   * Fanbase nei mercati esteri (MODULE_SPONSORS §7): nazione → {tifosi, stirpe}.
   * La fama accende il mercato, i club competono per gli stessi tifosi, la stirpe
   * vende i diritti TV locali. Solo club utente; owner finances/sponsors.ts.
   */
  foreignFans?: Record<string, ForeignMarket>;
  /** Ufficio marketing (MODULE_STADIUM §3.4, solo club utente; owner finances/marketing.ts). */
  marketing?: ClubMarketing;
  /** Finances (GAME_DESIGN §6.2): budgets + ledgers. */
  finances: FinancialState;
  /** Technical staff (MODULE_MANAGER §7). Optional: legacy worlds omit it. */
  staff?: ClubStaffMember[];
  /** Dynamic Elo rating; initialised from squad strength. */
  elo: number;
  playerIds: PlayerId[];
}

export interface League {
  id: LeagueId;
  name: string;
  tier: number;
  clubIds: ClubId[];
  /**
   * Nation this division belongs to (SPEC §14). Optional: legacy/minimal worlds omit it
   * and behave as a single anonymous nation. Real generation always sets it.
   */
  nationId?: NationId;
}

/**
 * Registration quotas for a nation's over-21 squad list (SPEC §14.4). Faithful to
 * Serie A-style rules; `enabled = false` disables all quotas (min-age only).
 */
export interface RosterRules {
  /** Whether list quotas are enforced at all. */
  enabled: boolean;
  /** Max players on the over-21 list. */
  listSize: number;
  /** Minimum goalkeepers on the list. */
  minGoalkeepers: number;
  /** Min nation-trained players required on the list (Serie A: 8). */
  minNationTrained: number;
  /** Of which, min club-trained (Serie A: 4). */
  minClubTrained: number;
  /** Players strictly under this age are exempt from the list (U22 unlimited). */
  under22Age: number;
  /**
   * Cap on non-EU players registrable. For a non-EU nation (England) this counts *every*
   * foreigner; for an EU nation (Italy) only extra-comunitari. `null` = uncapped.
   */
  nonEuCap: number | null;
  /** Minimum age to be eligible to play at all. */
  minPlayAge: number;
}

/** A person employed by an agency: a sub-agent or a scout/observer (GAME_DESIGN §3.3). */
export interface AgencyStaff {
  id: StaffId;
  name: string;
  role: 'agent' | 'scout';
  /** 1-100. */
  reputation: number;
}

/**
 * A players' agency (GAME_DESIGN §3.3, §6.3). Big agencies are rigid and deal in packages;
 * small ones are flexible and float youths on free trials. Data only in Fase 0.
 */
export interface Agency {
  id: AgencyId;
  name: string;
  /** 1-100; drives leverage in negotiation and which clients it can attract. */
  reputation: number;
  /** Agency size: 'big' = rigid/packages, 'small' = elastic/free-trial youths. */
  size: 'big' | 'small';
  /** Players currently represented. */
  clientIds: PlayerId[];
  /** Hired sub-agents and scouts (GAME_DESIGN §3.3 punto 4). Empty until Fase 3. */
  staff: AgencyStaff[];
}

/**
 * A club's head coach (GAME_DESIGN §3.1). Shares the player personality system (§5).
 * Data only in Fase 0 — no AI behaviour.
 */
/** Tactical identity of a coach (MODULE_MANAGER §5). */
export type CoachStyle =
  | 'wings'
  | 'pressing'
  | 'catenaccio'
  | 'possession'
  | 'counter'
  | 'motivator'
  | 'youth';

export interface Manager {
  id: ManagerId;
  name: string;
  age: number;
  nationality: string;
  /** Same hidden trait system as players (GAME_DESIGN §5). */
  personality: Personality;
  /** Individual morale [0,1], neutral 0.5 (GAME_DESIGN §3.1). */
  morale: number;
  /** 1-100; results + history. Drives which benches he can aim for. */
  reputation: number;
  /** Ex-player flag (GAME_DESIGN §3.1): inherits character/history from a playing past. */
  exPlayer: boolean;
  /** Tactical identity (MODULE_MANAGER §5): shapes matches AND player development. */
  style: CoachStyle;
  /** Club currently coached; null = free. */
  clubId: ClubId | null;
}

/**
 * A club's owner/chairman (GAME_DESIGN §3.2). Shares the player personality system (§5).
 * Data only in Fase 0 — no AI behaviour.
 */
export interface President {
  id: PresidentId;
  name: string;
  age: number;
  nationality: string;
  /** Same hidden trait system as players (GAME_DESIGN §5): impulsivo vs stratega, ecc. */
  personality: Personality;
  /** 1-100. */
  reputation: number;
  /** Ex-player flag (rarer than for managers). */
  exPlayer: boolean;
  /** Club owned/chaired; null = none. */
  clubId: ClubId | null;
}

/** A footballing nation: owns leagues (a pyramid), EU status and its roster rules (SPEC §14.1). */
export interface Nation {
  id: NationId;
  /** Short code, e.g. ITA / ENG. */
  code: string;
  name: string;
  /** Whether the nation is an EU member (drives foreigner classification). */
  euMember: boolean;
  /** Nationality code of home-grown players (e.g. ITA for Italy). */
  homeNationality: string;
  rosterRules: RosterRules;
}

export type SeasonStatus = 'scheduled' | 'in_progress' | 'finished';

export type MatchEventType = 'goal' | 'yellow' | 'red' | 'sub' | 'injury';

/** A single in-match event (goal/card/substitution). See SPEC.md §6.4-§6.6. */
export interface MatchEvent {
  minute: number;
  type: MatchEventType;
  clubId: ClubId;
  /** Goal: scorer. Card: booked player. Sub: player coming ON. */
  playerId: PlayerId;
  /** Assisting player for a goal, if any; null for cards and unassisted goals. */
  assistId: PlayerId | null;
  /** For a substitution: the player going OFF. Null otherwise. */
  subOutId: PlayerId | null;
}

export interface Match {
  id: MatchId;
  seasonId: SeasonId;
  round: number;
  homeClubId: ClubId;
  awayClubId: ClubId;
  played: boolean;
  homeGoals: number | null;
  awayGoals: number | null;
  /** Narrative events over the scoreline (scorers, assists, cards). See SPEC.md §6.4. */
  events: MatchEvent[];
}

export interface Season {
  id: SeasonId;
  leagueId: LeagueId;
  year: number;
  rngSeed: number;
  status: SeasonStatus;
  fixtures: Match[];
}

export interface StandingRow {
  clubId: ClubId;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

// ---------------------------------------------------------------------------
// Future-system containers (GAME_DESIGN §8) — TYPES ONLY in Fase 0, no logic.
// ---------------------------------------------------------------------------

/**
 * Locker-room relationships, layer 2 (GAME_DESIGN §8): SPARSE by design. Only pairs that
 * deviate from neutral are stored; an absent pair IS neutral. Key = `relationKey(a, b)`.
 * Value in [-1, +1] (negative = friction, positive = bond). Empty until the morale module.
 */
export type RelationshipStore = Map<string, number>;

/** Canonical (order-independent) key for a player pair in a RelationshipStore. */
export function relationKey(a: PlayerId, b: PlayerId): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

/**
 * Cultural/linguistic affinity group (GAME_DESIGN §8): a cluster of nationalities with a
 * tunable social-cohesion coefficient. Overlapping groups are intended; the effective bonus
 * between two players is the MAX of shared coefficients, never the sum. Data only in Fase 0.
 */
export interface AffinityGroup {
  id: string;
  name: string;
  /** Nationality codes belonging to the cluster (overlaps with other groups allowed). */
  nationalities: string[];
  /** Social cohesion coefficient [0,1] — "some groups bond more than others". */
  cohesion: number;
}

/** A fully materialised world: everything needed to simulate. */
export interface World {
  /**
   * All divisions across all nations, kept flat and ordered (nation-major, then tier).
   * `index 0` = the first nation's top flight. Group by `League.nationId` for a pyramid.
   */
  leagues: League[];
  /** Nations present in the world (SPEC §14). Optional: legacy single-nation worlds omit it. */
  nations?: Nation[];
  /** Player agencies (GAME_DESIGN §3.3). Optional: minimal worlds omit it. */
  agencies?: Agency[];
  /** Head coaches, one per club + free ones (GAME_DESIGN §3.1). Optional. */
  managers?: Map<ManagerId, Manager>;
  /** Club presidents (GAME_DESIGN §3.2). Optional. */
  presidents?: Map<PresidentId, President>;
  clubs: Map<ClubId, Club>;
  players: Map<PlayerId, Player>;
  contracts: Map<ContractId, Contract>;
  /**
   * Locker-room relationships per club (GAME_DESIGN §8 layer 2). Sparse; empty maps (or the
   * absence of a club key) mean "all neutral". No system writes this in Fase 0.
   */
  relationships?: Map<ClubId, RelationshipStore>;
  /**
   * Storicità dei rapporti TRA CLUB (MODULE_MARKET §9.1): affari conclusi → trattative più
   * facili. Sparse (coppia assente = neutra), chiave `clubRelationKey(a,b)`, owner
   * `market/relations.ts`. Decade a ogni offseason.
   */
  clubRelations?: Map<string, number>;
  /** Affinity-group config (GAME_DESIGN §8). Empty in Fase 0; tuned when morale layer 2 lands. */
  affinityGroups?: AffinityGroup[];
}

/** Un mercato estero del club (MODULE_SPONSORS §7): tifosi conquistati + stirpe. */
export interface ForeignMarket {
  fans: number;
  /** Stagioni CONSECUTIVE con ≥1 giocatore della nazione in rosa. */
  streak: number;
  /** Negozi del club nel territorio (impero v2): merchandising ×(1+0.15×negozi). */
  shops?: number;
  /** Fan club con sede (auto alla fidelizzazione o fondati): crescita e retention. */
  fanClubs?: number;
}

/** Slot sponsor del club utente (MODULE_SPONSORS §1). */
export type SponsorSlot = 'maglia' | 'tecnico' | 'stadio' | 'allenamento';

/** Clausole/speciali dei contratti sponsor (MODULE_SPONSORS §4). */
export type SponsorClause =
  | { kind: 'nazionalita'; nation: string; bonusPct: number }
  /** Mercato-obiettivo (§7): l'azienda investe in una nazione emergente — porta lì
   *  un giocatore e la fanbase estera cresce negli anni (merchandising composto). */
  | { kind: 'mercato'; nation: string; bonusPct: number }
  /** Tour nel paese dell'azienda (MODULE_EVENTS §2): bonus se il tour estivo va lì. */
  | { kind: 'tour'; nation: string; bonusPct: number }
  | { kind: 'vetrina'; target: number; bonusPct: number }
  | { kind: 'scommesse' }
  | { kind: 'benefico' };

/** Contratto sponsor del club utente (owner: finances/sponsors.ts). Dato puro. */
export interface SponsorContract {
  slot: SponsorSlot;
  brandId: string;
  brandName: string;
  /** Valore annuo (0 per il benefico). */
  annualValue: number;
  startYear: number;
  endYear: number;
  /** Posizione-obiettivo dichiarata dal brand (99 = nessuna pretesa). */
  expectation: number;
  /** Soddisfazione del brand [0,1]; sotto 0.35 a scadenza non rinnova. */
  satisfaction: number;
  clause?: SponsorClause;
}

/** The league (division) a club currently plays in. */
export function leagueOfClub(world: World, clubId: ClubId): League {
  const league = world.leagues.find((l) => l.clubIds.includes(clubId));
  if (!league) throw new Error(`Club ${clubId} is not in any league`);
  return league;
}

/** Find a league by id. */
export function leagueById(world: World, leagueId: LeagueId): League {
  const league = world.leagues.find((l) => l.id === leagueId);
  if (!league) throw new Error(`No league ${leagueId}`);
  return league;
}

/** The leagues of one nation, ordered by tier (its pyramid). */
export function leaguesOfNation(world: World, nationId: NationId): League[] {
  return world.leagues.filter((l) => l.nationId === nationId).sort((a, b) => a.tier - b.tier);
}

/** Look up a nation by id, or undefined for legacy worlds / unknown ids. */
export function nationById(world: World, nationId: NationId | undefined): Nation | undefined {
  if (nationId === undefined) return undefined;
  return world.nations?.find((n) => n.id === nationId);
}

/** The nation a club plays in, if the world is nation-aware. */
export function nationOfClub(world: World, clubId: ClubId): Nation | undefined {
  return nationById(world, leagueOfClub(world, clubId).nationId);
}

/**
 * Group leagues into pyramids keyed by nation. Legacy worlds (no nationId) collapse into a
 * single group under an empty key so callers can treat them uniformly.
 */
export function leaguesByNation(world: World): Map<string, League[]> {
  const groups = new Map<string, League[]>();
  for (const league of world.leagues) {
    const key = (league.nationId as string | undefined) ?? '';
    const bucket = groups.get(key);
    if (bucket) bucket.push(league);
    else groups.set(key, [league]);
  }
  for (const bucket of groups.values()) bucket.sort((a, b) => a.tier - b.tier);
  return groups;
}
