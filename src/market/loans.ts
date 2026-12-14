/**
 * PRESTITI (MODULE_MARKET §8.1-ter, Fase 2 — richiesta utente): il giocatore
 * gioca nella rosa di chi lo ha in prestito (playerIds: formazione, minuti e
 * ingaggio lo seguono da sé), il cartellino resta del proprietario. Puro e
 * deterministico: decisioni AI via hash, zero RNG.
 */

import type { ClubId } from '../core/ids.js';
import { playerOverall } from '../core/ratings.js';
import type { Club, Player, World } from '../core/types.js';
import { spendingRoom } from '../finances/treasury.js';
import { contractYearsLeft } from './transfers.js';
import { baseMarketValue } from './value.js';

export const LOANS = {
  /** Canone del prestito: quota della valutazione. */
  FEE_PCT: 0.08,
  /** Riscatto pattuito: valutazione × OPTION_MULT. */
  OPTION_MULT: 1.05,
  /** Si prestano solo giovani. */
  MAX_AGE: 23,
  /** AI al rientro: riscatta se il ragazzo è almeno a questo livello… */
  AI_REDEEM_MIN_OVERALL: 64,
  /** …con una probabilità base (hash deterministico). */
  AI_REDEEM_P: 0.55,
} as const;

const R100 = (v: number) => Math.round(v / 100_000) * 100_000;

function hash01(s: string): number {
  let h = 0x811c9dc5;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

/** La valutazione di riferimento del prestito (dal valore base vero). */
export function loanTerms(
  world: World,
  player: Player,
  year: number,
): { fee: number; optionFee: number } {
  const value = baseMarketValue(
    playerOverall(player),
    player.age,
    player.potential,
    contractYearsLeft(world, player, year),
  );
  return {
    fee: Math.max(100_000, R100(value * LOANS.FEE_PCT)),
    optionFee: Math.max(200_000, R100(value * LOANS.OPTION_MULT)),
  };
}

/**
 * Esegue il prestito: rosa di destinazione, record sul giocatore, canone a
 * ledger sui due lati (nota "prestito"). Il contratto NON si tocca: l'ingaggio
 * lo paga chi lo schiera (clubWageBill legge playerIds).
 */
export function executeLoan(
  world: World,
  owner: Club,
  borrower: Club,
  player: Player,
  terms: { fee: number; optionFee?: number; untilYear: number },
  year: number,
): void {
  owner.playerIds = owner.playerIds.filter((id) => id !== player.id);
  if (!borrower.playerIds.includes(player.id)) borrower.playerIds.push(player.id);
  player.loan = {
    ownerClubId: owner.id,
    untilYear: terms.untilYear,
    ...(terms.optionFee !== undefined ? { optionFee: terms.optionFee } : {}),
  };
  if (terms.fee > 0) {
    borrower.finances.cash -= terms.fee;
    borrower.finances.expenses.push({
      type: 'transfer_in',
      amount: terms.fee,
      year,
      note: `${player.name} (canone prestito)`,
    });
    owner.finances.cash += terms.fee;
    owner.finances.incomes.push({
      type: 'transfer_out',
      amount: terms.fee,
      year,
      note: `${player.name} (canone prestito)`,
    });
  }
}

/**
 * Esercita il DIRITTO di riscatto (fido-aware): paga l'optionFee, il cartellino
 * passa al club che lo aveva in prestito, il contratto cambia bandiera.
 */
export function redeemLoan(
  world: World,
  borrower: Club,
  player: Player,
  year: number,
): { ok: boolean; reason?: string; fee: number } {
  const loan = player.loan;
  if (!loan || loan.optionFee === undefined)
    return { ok: false, reason: 'nessun diritto di riscatto', fee: 0 };
  if (!borrower.playerIds.includes(player.id))
    return { ok: false, reason: 'non è nella tua rosa', fee: loan.optionFee };
  const owner = world.clubs.get(loan.ownerClubId);
  if (!owner) return { ok: false, reason: 'proprietario introvabile', fee: loan.optionFee };
  if (spendingRoom(world, borrower, year) < loan.optionFee)
    return { ok: false, reason: 'oltre il fido', fee: loan.optionFee };
  borrower.finances.cash -= loan.optionFee;
  borrower.finances.expenses.push({
    type: 'transfer_in',
    amount: loan.optionFee,
    year,
    note: `${player.name} (riscatto)`,
  });
  owner.finances.cash += loan.optionFee;
  owner.finances.incomes.push({
    type: 'transfer_out',
    amount: loan.optionFee,
    year,
    note: `${player.name} (riscatto)`,
  });
  const contract = player.contractId ? world.contracts.get(player.contractId) : undefined;
  if (contract) contract.clubId = borrower.id;
  const fee = loan.optionFee;
  player.loan = undefined;
  return { ok: true, fee };
}

/**
 * I RIENTRI d'estate (chiamata dall'offseason): i prestiti scaduti tornano al
 * proprietario; l'AI col diritto riscatta via hash se il ragazzo vale e il
 * budget copre — il club UTENTE non riscatta MAI in automatico (decide lui).
 * Ritorna le headline per le notizie d'estate.
 */
export function processLoanReturns(world: World, newYear: number, userClubId?: ClubId): string[] {
  const events: string[] = [];
  for (const player of world.players.values()) {
    const loan = player.loan;
    if (!loan || loan.untilYear > newYear) continue;
    const owner = world.clubs.get(loan.ownerClubId);
    const borrower = [...world.clubs.values()].find((c) => c.playerIds.includes(player.id));
    if (!owner || !borrower || owner.id === borrower.id) {
      player.loan = undefined;
      continue;
    }
    // Il riscatto dell'AI: mai per il club utente.
    if (
      loan.optionFee !== undefined &&
      borrower.id !== userClubId &&
      playerOverall(player) >= LOANS.AI_REDEEM_MIN_OVERALL &&
      borrower.finances.transferBudget >= loan.optionFee &&
      hash01(`${player.id}|redeem|${newYear}`) < LOANS.AI_REDEEM_P
    ) {
      const res = redeemLoan(world, borrower, player, newYear);
      if (res.ok) {
        events.push(
          `RISCATTATO: il ${borrower.name} versa ${(res.fee / 1e6).toFixed(1)}M al ${owner.name} e si tiene ${player.name}.`,
        );
        continue;
      }
    }
    // Il rientro: la rosa del proprietario lo riaccoglie comunque.
    borrower.playerIds = borrower.playerIds.filter((id) => id !== player.id);
    if (!owner.playerIds.includes(player.id)) owner.playerIds.push(player.id);
    player.loan = undefined;
    events.push(
      `RIENTRO DAL PRESTITO: ${player.name} torna al ${owner.name} dal ${borrower.name}.`,
    );
  }
  return events;
}
