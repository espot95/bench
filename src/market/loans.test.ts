import { describe, expect, it } from 'vitest';
import { playerOverall } from '../core/ratings.js';
import type { Club, Player } from '../core/types.js';
import { generateWorld } from '../generation/generate-world.js';
import { createRng } from '../rng/rng.js';
import { LOANS, executeLoan, loanTerms, processLoanReturns, redeemLoan } from './loans.js';
import { askForLoan, openNegotiation, playerMarketStatus, respondLoanAsk } from './negotiation.js';

const YEAR = 2026;

function setup(seed = 21) {
  const world = generateWorld(createRng(seed));
  const clubs = [...world.clubs.values()];
  const buyer = clubs[0]!;
  const seller = clubs.find((c) => c.id !== buyer.id)!;
  buyer.finances.cash = 300_000_000;
  buyer.finances.transferBudget = 200_000_000;
  return { world, buyer, seller };
}

function squadOf(world: ReturnType<typeof setup>['world'], club: Club): Player[] {
  return club.playerIds
    .map((id) => world.players.get(id))
    .filter((p): p is Player => p !== undefined);
}

describe('prestiti (MODULE_MARKET §8.1-ter)', () => {
  it('executeLoan sposta la rosa, scrive il record e muove il canone sui ledger', () => {
    const { world, buyer, seller } = setup();
    const young = squadOf(world, seller).find((p) => p.age <= LOANS.MAX_AGE) as Player;
    const ownerCash = seller.finances.cash;
    const terms = loanTerms(world, young, YEAR);
    executeLoan(
      world,
      seller,
      buyer,
      young,
      { fee: terms.fee, optionFee: terms.optionFee, untilYear: YEAR + 1 },
      YEAR,
    );
    expect(buyer.playerIds).toContain(young.id);
    expect(seller.playerIds).not.toContain(young.id);
    expect(young.loan?.ownerClubId).toBe(seller.id);
    expect(young.loan?.optionFee).toBe(terms.optionFee);
    expect(seller.finances.cash).toBe(ownerCash + terms.fee);
    expect(buyer.finances.expenses.at(-1)?.note).toContain('canone prestito');
  });

  it('a fine prestito il giocatore RIENTRA dal proprietario (senza diritto)', () => {
    const { world, buyer, seller } = setup();
    const young = squadOf(world, seller).find((p) => p.age <= LOANS.MAX_AGE) as Player;
    executeLoan(world, seller, buyer, young, { fee: 500_000, untilYear: YEAR + 1 }, YEAR);
    const events = processLoanReturns(world, YEAR + 1);
    expect(seller.playerIds).toContain(young.id);
    expect(buyer.playerIds).not.toContain(young.id);
    expect(young.loan).toBeUndefined();
    expect(events.some((e) => e.includes(young.name))).toBe(true);
  });

  it('il club UTENTE non riscatta mai in automatico; redeemLoan manuale funziona', () => {
    const { world, buyer, seller } = setup();
    const young = squadOf(world, seller).find((p) => p.age <= LOANS.MAX_AGE) as Player;
    executeLoan(
      world,
      seller,
      buyer,
      young,
      { fee: 500_000, optionFee: 3_000_000, untilYear: YEAR + 1 },
      YEAR,
    );
    // Manuale, prima della scadenza: il cartellino passa, il contratto cambia bandiera.
    const cash = buyer.finances.cash;
    const res = redeemLoan(world, buyer, young, YEAR);
    expect(res.ok).toBe(true);
    expect(buyer.finances.cash).toBe(cash - 3_000_000);
    expect(young.loan).toBeUndefined();
    const contract = young.contractId ? world.contracts.get(young.contractId) : undefined;
    if (contract) expect(contract.clubId).toBe(buyer.id);
  });

  it('userClubId blocca il riscatto AI: alla scadenza il prestito del club utente rientra', () => {
    const { world, buyer, seller } = setup();
    const young = squadOf(world, seller)
      .sort((a, b) => playerOverall(b) - playerOverall(a))
      .find((p) => p.age <= LOANS.MAX_AGE) as Player;
    executeLoan(
      world,
      seller,
      buyer,
      young,
      { fee: 500_000, optionFee: 1_000_000, untilYear: YEAR + 1 },
      YEAR,
    );
    processLoanReturns(world, YEAR + 1, buyer.id);
    expect(seller.playerIds).toContain(young.id);
    expect(young.loan).toBeUndefined();
  });

  it('askForLoan: il giovane con reparto coperto arriva in prestito, il top viene negato', () => {
    const { world, buyer, seller } = setup();
    // Cerco in TUTTO il mondo un giovane prestabile (reparto coperto, non incedibile).
    let done = 0;
    let refused = 0;
    outer: for (const club of world.clubs.values()) {
      if (club.id === buyer.id) continue;
      for (const p of squadOf(world, club)) {
        if (p.age > LOANS.MAX_AGE) continue;
        const open = openNegotiation(
          world,
          buyer,
          club,
          p,
          YEAR,
          { inPerson: false, deadline: false },
          createRng(7),
        );
        if (!open.ok) continue;
        askForLoan(world, open.state, false, YEAR);
        if (open.state.stage === 'done' && open.state.loan) {
          done++;
          expect(open.state.loan.fee).toBeGreaterThan(0);
          expect(open.state.loan.optionFee).toBeUndefined();
        } else if (open.state.loanRefused) {
          refused++;
        }
        if (done > 0 && refused > 0) break outer;
      }
    }
    expect(done).toBeGreaterThan(0);
    expect(refused).toBeGreaterThan(0);
  });

  it('il patto sul giovane: respondLoanAsk ammorbidisce il tavolo e registra la cessione in prestito', () => {
    const { world, buyer, seller } = setup();
    const target = squadOf(world, seller)
      .sort((a, b) => playerOverall(a) - playerOverall(b))
      .find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile') as Player;
    const open = openNegotiation(
      world,
      buyer,
      seller,
      target,
      YEAR,
      { inPerson: false, deadline: false },
      createRng(7),
    );
    expect(open.ok).toBe(true);
    if (!open.ok) return;
    const st = open.state;
    const young = squadOf(world, buyer).find((p) => p.age <= 21) as Player;
    st.wantsLoanPlayerId = young.id;
    st.wantsLoanPlayerName = young.name;
    const floorBefore = st.floor;
    respondLoanAsk(world, st, buyer, true);
    expect(st.loanOutPlayerId).toBe(young.id);
    expect(st.floor).toBeLessThan(floorBefore);
  });
});
