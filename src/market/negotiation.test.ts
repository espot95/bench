import { describe, expect, it } from 'vitest';
import { playerOverall } from '../core/ratings.js';
import type { Club, Player, World } from '../core/types.js';
import { generateWorld } from '../generation/generate-world.js';
import { createRng } from '../rng/rng.js';
import { ROLE_TARGET } from './ai.js';
import {
  NEGOTIATION,
  type NegotiationState,
  bookTrip,
  dealFromState,
  dsSuggestions,
  executeDeal,
  loseToRival,
  offerBuyback,
  offerFee,
  offerLoanBack,
  offerWage,
  openNegotiation,
  playerMarketStatus,
  proposeSwap,
  resolveThink,
  respondBundle,
  respondCounterAsk,
  setInstallments,
} from './negotiation.js';

const YEAR = 2026;

function setup(seed = 21) {
  const world = generateWorld(createRng(seed));
  const clubs = [...world.clubs.values()];
  const buyer = clubs[0]!;
  const seller = clubs.find((c) => c.id !== buyer.id)!;
  return { world, buyer, seller };
}

function squadOf(world: ReturnType<typeof setup>['world'], club: Club): Player[] {
  return club.playerIds
    .map((id) => world.players.get(id))
    .filter((p): p is Player => p !== undefined);
}

describe('viaggi di mercato (MODULE_MARKET §8)', () => {
  it('lo status è derivato: top-2 incedibile, surplus/cassa in vetrina', () => {
    const { world, seller } = setup();
    const squad = squadOf(world, seller).sort((a, b) => playerOverall(b) - playerOverall(a));
    const star = squad[0]!;
    const starStatus = playerMarketStatus(world, seller, star, YEAR);
    // La stella è incedibile (o al più in vetrina se il club è messo male).
    expect(['incedibile', 'vetrina']).toContain(starStatus);

    // Cassa in sofferenza → TUTTI in vetrina, anche la stella.
    const cash = seller.finances.cash;
    seller.finances.cash = 0;
    expect(playerMarketStatus(world, seller, star, YEAR)).toBe('vetrina');
    seller.finances.cash = cash;

    // Un gregario di un reparto in surplus finisce in vetrina.
    const mids = squad.filter((p) => p.position === 'MF');
    if (mids.length > (ROLE_TARGET.MF ?? 9) + 1) {
      const grunt = mids[mids.length - 1]!;
      expect(playerMarketStatus(world, seller, grunt, YEAR)).toBe('vetrina');
    }
  });

  it('la trattativa dinamica: insulto → mood giù; offerta piena → stretta di mano e stage ingaggio', () => {
    const { world, buyer, seller } = setup();
    const squad = squadOf(world, seller).sort((a, b) => playerOverall(a) - playerOverall(b));
    const target = squad.find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile')!;
    buyer.finances.cash = 500_000_000;
    buyer.finances.transferBudget = 300_000_000;

    const open = openNegotiation(
      world,
      buyer,
      seller,
      target,
      YEAR,
      { inPerson: true, deadline: false },
      createRng(7),
    );
    expect(open.ok).toBe(true);
    if (!open.ok) return;
    const st = open.state;
    expect(st.floor).toBeLessThanOrEqual(st.ask);
    const moodBefore = st.mood;
    const askBefore = st.ask;

    // Offerta insultante: mood giù e richiesta su.
    offerFee(world, st, buyer, Math.round(askBefore * 0.3), YEAR, createRng(11));
    if (st.stage === 'fee') {
      expect(st.mood).toBeLessThan(moodBefore);
      expect(st.ask).toBeGreaterThanOrEqual(askBefore);
      // Offerta piena: si chiude il cartellino e si passa all'ingaggio (o il
      // giocatore rifiuta la piazza — comunque si esce dallo stage fee).
      offerFee(world, st, buyer, st.ask, YEAR, createRng(13));
      const after: string = st.stage;
      expect(['wage', 'failed']).toContain(after);
      if (after === 'wage') {
        expect(st.agreedFee).toBeGreaterThan(0);
        expect(st.wageAsk).toBeGreaterThan(0);
        // Ingaggio pieno → done con termini completi.
        offerWage(world, st, st.wageAsk!, createRng(17));
        expect(st.stage).toBe('done');
        const deal = dealFromState(st);
        expect(deal).not.toBeNull();
        expect(deal!.fee).toBeGreaterThan(0);
        expect(deal!.wage).toBeGreaterThan(0);
      }
    }
    expect(st.log.length).toBeGreaterThan(3);
  });

  it("l'affare chiuso muove giocatore e soldi; i vincoli bloccano (cassa, rosa piena)", () => {
    const { world, buyer, seller } = setup(33);
    const target = squadOf(world, seller)
      .sort((a, b) => playerOverall(a) - playerOverall(b))
      .find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile')!;
    buyer.finances.cash = 500_000_000;
    buyer.finances.transferBudget = 300_000_000;

    const deal = {
      playerId: target.id,
      playerName: target.name,
      sellerClubId: seller.id,
      sellerName: seller.name,
      fee: 5_000_000,
      wage: 20_000,
      commission: 1_000_000,
    };
    // Oltre il FIDO → blocco (MODULE_FINANCES §5.4: in rosso si compra, ma nel limite).
    const cash = buyer.finances.cash;
    buyer.finances.cash = -1_000_000_000;
    expect(executeDeal(world, buyer, deal, YEAR).ok).toBe(false);
    buyer.finances.cash = cash;

    const sellerCash = seller.finances.cash;
    const res = executeDeal(world, buyer, deal, YEAR);
    expect(res.ok).toBe(true);
    expect(buyer.playerIds).toContain(target.id);
    expect(seller.playerIds).not.toContain(target.id);
    expect(seller.finances.cash).toBe(sellerCash + deal.fee);
    // Ri-eseguire lo stesso pre-accordo fallisce con garbo (giocatore già partito).
    expect(executeDeal(world, buyer, deal, YEAR).ok).toBe(false);
  });

  it('la trasferta costa e finisce a ledger; il DS suggerisce obiettivi raggiungibili', () => {
    const { world, buyer } = setup();
    buyer.finances.cash = 10_000_000;
    const before = buyer.finances.cash;
    expect(bookTrip(buyer, 'Verona', YEAR).ok).toBe(true);
    expect(buyer.finances.cash).toBe(before - NEGOTIATION.TRIP_COST);
    expect(buyer.finances.expenses.at(-1)?.note).toContain('Verona');
    buyer.finances.cash = 0;
    expect(bookTrip(buyer, 'Verona', YEAR).ok).toBe(false);

    const targets = dsSuggestions(world, buyer, YEAR, 5);
    for (const t of targets) {
      expect(t.ask).toBeLessThanOrEqual(buyer.finances.transferBudget);
      expect(t.status).not.toBe('incedibile');
      expect(t.clubId).not.toBe(buyer.id);
    }
    // Determinismo: stessa chiamata, stessi consigli.
    expect(dsSuggestions(world, buyer, YEAR, 5)).toEqual(targets);
  });

  it('stesso seed → stessa trattativa, riga per riga (determinismo pieno)', () => {
    const run = () => {
      const { world, buyer, seller } = setup(5);
      const target = squadOf(world, seller)
        .sort((a, b) => playerOverall(a) - playerOverall(b))
        .find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile')!;
      buyer.finances.cash = 500_000_000;
      buyer.finances.transferBudget = 300_000_000;
      const open = openNegotiation(
        world,
        buyer,
        seller,
        target,
        YEAR,
        { inPerson: false, deadline: true },
        createRng(42),
      );
      if (!open.ok) return [open.reason];
      const st = open.state;
      offerFee(world, st, buyer, Math.round(st.ask * 0.7), YEAR, createRng(43));
      if (st.stage === 'fee')
        offerFee(world, st, buyer, Math.round(st.ask * 0.9), YEAR, createRng(44));
      return st.log.map((e) => `${e.who}: ${e.text}`);
    };
    expect(run()).toEqual(run());
  });
});

describe('agente venditore v2 (AI di gioco a utilità)', () => {
  function openTable(seed = 21) {
    const world = generateWorld(createRng(seed));
    const clubs = [...world.clubs.values()];
    const buyer = clubs[0]!;
    const seller = clubs.find((c) => c.id !== buyer.id)!;
    buyer.finances.cash = 500_000_000;
    buyer.finances.transferBudget = 300_000_000;
    const squad = seller.playerIds
      .map((id) => world.players.get(id))
      .filter((p): p is Player => p !== undefined)
      .sort((a, b) => playerOverall(a) - playerOverall(b));
    const target = squad.find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile')!;
    const open = openNegotiation(
      world,
      buyer,
      seller,
      target,
      YEAR,
      { inPerson: true, deadline: false },
      createRng(7),
    );
    if (!open.ok) throw new Error(open.reason);
    return { world, buyer, seller, target, st: open.state };
  }

  it('fuori zona NON concede: la richiesta resta ferma, il mood scende', () => {
    const { world, buyer, st } = openTable();
    // Sopra la soglia insulto ma sotto la zona (floor × ZONE_EDGE).
    const lowball = Math.max(Math.round(st.ask * 0.56), Math.round(st.floor * 0.7));
    if (lowball >= st.floor * NEGOTIATION.ZONE_EDGE) return; // mondo raro: niente da testare
    const askBefore = st.ask;
    const moodBefore = st.mood;
    offerFee(world, st, buyer, lowball, YEAR, createRng(101));
    if (st.stage !== 'fee') return; // fumantino/pazienza: esiti legittimi
    expect(st.ask).toBe(askBefore);
    expect(st.mood).toBeLessThan(moodBefore);
    expect(st.valuation).toBe(askBefore);
  });

  it('in zona concede a passi, mai sotto il floor, e la valutazione resta stabile', () => {
    const { world, buyer, st } = openTable();
    const valuation = st.valuation;
    const floor = st.floor;
    let prevAsk = st.ask;
    for (let i = 0; i < 8 && (st.stage === 'fee' || st.stage === 'pending'); i++) {
      if (st.stage === 'pending') {
        resolveThink(world, st, buyer, YEAR, createRng(300 + i));
        continue;
      }
      offerFee(world, st, buyer, Math.round(floor * 0.95), YEAR, createRng(200 + i));
      expect(st.ask).toBeLessThanOrEqual(
        Math.max(prevAsk, st.rivalBid !== undefined ? st.ask : prevAsk),
      );
      expect(st.ask).toBeGreaterThanOrEqual(Math.min(floor, st.floor));
      prevAsk = st.ask;
    }
    expect(st.valuation).toBe(valuation);
  });

  it('"ci penso" esiste e resolveThink è deterministico (stesso input → stessa risposta)', () => {
    let thoughtSeen = false;
    for (let seed = 21; seed < 29 && !thoughtSeen; seed++) {
      const { world, buyer, st } = openTable(seed);
      for (let k = 0; k < 12 && st.stage === 'fee'; k++) {
        const offer = Math.round((st.floor * (0.92 + 0.01 * k)) / 100_000) * 100_000;
        offerFee(world, st, buyer, offer, YEAR, createRng(400 + k));
      }
      if (st.stage !== 'pending') continue;
      thoughtSeen = true;
      expect(st.thinkDays).toBeGreaterThanOrEqual(1);
      const a = structuredClone(st);
      const b = structuredClone(st);
      resolveThink(world, a, buyer, YEAR, createRng(9));
      resolveThink(world, b, buyer, YEAR, createRng(9));
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(a.stage === 'fee' || a.stage === 'wage' || a.stage === 'failed').toBe(true);
    }
    expect(thoughtSeen).toBe(true);
  });

  it('il rivale chiude DAVVERO: abbandono con concorrente = trasferimento eseguito', () => {
    const { world, buyer, seller, target, st } = openTable();
    const rival = [...world.clubs.values()].find(
      (c) => c.id !== buyer.id && c.id !== seller.id && c.playerIds.length < NEGOTIATION.SQUAD_CAP,
    )!;
    rival.finances.cash = 500_000_000;
    st.rivalClubId = rival.id;
    st.rivalName = rival.name;
    st.rivalBid = st.floor;
    const sellerCash = seller.finances.cash;
    const headline = loseToRival(world, st, YEAR);
    expect(headline).not.toBeNull();
    expect(rival.playerIds).toContain(target.id);
    expect(seller.playerIds).not.toContain(target.id);
    expect(seller.finances.cash).toBe(sellerCash + st.floor);
  });
});

describe("struttura dell'affare v3 (scambi, recompra, prestito-ritorno, rate)", () => {
  function freshTable(seed = 21) {
    const world = generateWorld(createRng(seed));
    const clubs = [...world.clubs.values()];
    const buyer = clubs[0]!;
    const seller = clubs.find((c) => c.id !== buyer.id)!;
    buyer.finances.cash = 500_000_000;
    buyer.finances.transferBudget = 300_000_000;
    const squad = seller.playerIds
      .map((id) => world.players.get(id))
      .filter((p): p is Player => p !== undefined)
      .sort((a, b) => playerOverall(a) - playerOverall(b));
    const target = squad.find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile')!;
    const open = openNegotiation(
      world,
      buyer,
      seller,
      target,
      YEAR,
      { inPerson: true, deadline: false },
      createRng(7),
    );
    if (!open.ok) throw new Error(open.reason);
    return { world, buyer, seller, target, st: open.state };
  }

  function agreeAndSign(world: World, st: NegotiationState, buyer: Club) {
    // Contanti = ask − contropartita: totale = ask → stretta di mano immediata.
    offerFee(world, st, buyer, st.ask - (st.swapValue ?? 0), YEAR, createRng(31));
    if (st.stage !== 'wage') return null; // piazza rifiutata: esito legittimo altrove
    offerWage(world, st, st.wageAsk!, createRng(33));
    return dealFromState(st);
  }

  it('la contropartita accettata vale dentro il pacchetto e alla firma si muovono ENTRAMBI', () => {
    const { world, buyer, seller, target, st } = freshTable();
    // Propone i migliori finché il venditore non ne accetta uno (deterministico).
    const mine = buyer.playerIds
      .map((id) => world.players.get(id))
      .filter((p): p is Player => p !== undefined)
      .sort((a, b) => playerOverall(b) - playerOverall(a));
    let accepted: Player | null = null;
    for (const cand of mine) {
      proposeSwap(world, st, buyer, cand.id, YEAR);
      if (st.swapPlayerId === cand.id) {
        accepted = cand;
        break;
      }
    }
    expect(accepted).not.toBeNull();
    expect(st.swapValue!).toBeGreaterThan(0);
    const deal = agreeAndSign(world, st, buyer);
    if (!deal) return;
    expect(deal.swapPlayerId).toBe(accepted!.id);
    const cashBefore = buyer.finances.cash;
    const out = executeDeal(world, buyer, deal, YEAR);
    expect(out.ok).toBe(true);
    expect(buyer.playerIds).toContain(target.id);
    expect(seller.playerIds).toContain(accepted!.id);
    expect(buyer.playerIds).not.toContain(accepted!.id);
    // Contanti usciti = pacchetto − contropartita + commissione.
    expect(cashBefore - buyer.finances.cash).toBe(deal.fee - deal.swapValue! + deal.commission);
  });

  it('offrire la recompra ammorbidisce il prezzo e la clausola vive sul contratto', () => {
    const { world, buyer, target, st } = freshTable();
    const askBefore = st.ask;
    const floorBefore = st.floor;
    offerBuyback(st);
    expect(st.buybackFee).toBeGreaterThan(0);
    expect(st.ask).toBeLessThanOrEqual(askBefore);
    expect(st.floor).toBeLessThan(floorBefore);
    const deal = agreeAndSign(world, st, buyer);
    if (!deal) return;
    expect(deal.buybackFee).toBe(st.buybackFee);
    const out = executeDeal(world, buyer, deal, YEAR);
    expect(out.ok).toBe(true);
    const contract = world.contracts.get(world.players.get(target.id)!.contractId!)!;
    expect(contract.buyback?.clubId).toBe(st.sellerClubId);
    expect(contract.buyback?.untilYear).toBe(YEAR + NEGOTIATION.BUYBACK_YEARS);
  });

  it('prestito-ritorno e rate: il minimo cede, le rate salgono di prezzo e scadenzano i contanti', () => {
    const { world, buyer, seller, st } = freshTable();
    const floorBefore = st.floor;
    offerLoanBack(st);
    expect(st.loanBack).toBe(true);
    expect(st.floor).toBeLessThan(floorBefore);
    seller.finances.cash = 500_000_000; // cassa sana: le rate si possono discutere
    const askBefore = st.ask;
    setInstallments(world, st, 3);
    expect(st.installments).toBe(3);
    expect(st.ask).toBeGreaterThan(askBefore);
    const deal = agreeAndSign(world, st, buyer);
    if (!deal) return;
    expect(deal.loanBack).toBe(true);
    deal.loanBack = undefined; // qui testiamo solo le RATE (il differimento è del guscio)
    const cashBefore = buyer.finances.cash;
    const out = executeDeal(world, buyer, deal, YEAR);
    expect(out.ok).toBe(true);
    expect(out.schedule?.length).toBe(2);
    const scheduled = out.schedule!.reduce((s, x) => s + x.amount, 0);
    expect(cashBefore - buyer.finances.cash).toBe(deal.fee - scheduled + deal.commission);
    expect(out.schedule![0]!.year).toBe(YEAR + 1);
  });

  it("l'entourage fuori zona non si muove di un euro (agente anche sull'ingaggio)", () => {
    const { world, buyer, st } = freshTable();
    offerFee(world, st, buyer, st.ask, YEAR, createRng(41));
    if (st.stage !== 'wage') return;
    const askBefore = st.wageAsk!;
    offerWage(world, st, Math.round(st.wageFloor! * 0.5), createRng(43));
    if (st.stage === 'wage') expect(st.wageAsk).toBe(askBefore);
  });
});

describe('v4 — galateo, spinta e contromosse (MODULE_MARKET)', () => {
  const openWith = (
    world: World,
    buyer: Club,
    seller: Club,
    target: Player,
    etiquette: 'freddo' | 'annunciato',
    seed = 7,
  ) =>
    openNegotiation(
      world,
      buyer,
      seller,
      target,
      YEAR,
      { inPerson: false, deadline: false, etiquette },
      createRng(seed),
    );

  function sellable(world: World, seller: Club): Player {
    return squadOf(world, seller)
      .sort((a, b) => playerOverall(a) - playerOverall(b))
      .find((p) => playerMarketStatus(world, seller, p, YEAR) !== 'incedibile') as Player;
  }

  it('annunciato = numeri IDENTICI a prima (il default non cambia il motore)', () => {
    const a = setup(33);
    const b = setup(33);
    const ta = sellable(a.world, a.seller);
    const tb = sellable(b.world, b.seller);
    const ra = openNegotiation(
      a.world,
      a.buyer,
      a.seller,
      ta,
      YEAR,
      { inPerson: false, deadline: false },
      createRng(7),
    );
    const rb = openWith(b.world, b.buyer, b.seller, tb, 'annunciato');
    if (ra.ok && rb.ok) {
      expect(rb.state.ask).toBe(ra.state.ask);
      expect(rb.state.floor).toBe(ra.state.floor);
      expect(rb.state.mood).toBe(ra.state.mood);
    } else {
      expect(ra.ok).toBe(rb.ok);
    }
  });

  it('a freddo il floor non si ammorbidisce mai rispetto agli annunciati', () => {
    for (const seed of [21, 33, 55, 77, 91]) {
      const a = setup(seed);
      const b = setup(seed);
      const ta = sellable(a.world, a.seller);
      const tb = sellable(b.world, b.seller);
      const warm = openWith(a.world, a.buyer, a.seller, ta, 'annunciato');
      const cold = openWith(b.world, b.buyer, b.seller, tb, 'freddo');
      if (!warm.ok || !cold.ok) continue; // il vecchio stampo a freddo non risponde: ok
      expect(cold.state.floor).toBeGreaterThanOrEqual(warm.state.floor);
      expect(cold.state.mood).toBeLessThanOrEqual(warm.state.mood);
    }
  });

  it('il vecchio stampo a freddo lascia qualcuno al centralino', () => {
    let refusals = 0;
    for (const seed of [3, 9, 15, 21, 27, 33, 39, 45, 51, 57, 63, 69]) {
      const s = setup(seed);
      for (const seller of [...s.world.clubs.values()].slice(0, 12)) {
        if (seller.id === s.buyer.id) continue;
        const target = sellable(s.world, seller);
        if (!target) continue;
        const res = openWith(s.world, s.buyer, seller, target, 'freddo', seed);
        if (!res.ok && res.reason.length > 0 && !res.reason.includes('in vendita')) refusals++;
        break;
      }
    }
    expect(refusals).toBeGreaterThan(0); // da qualche parte un vecchio stampo non risponde
  });

  it('la spinta del giocatore muove il floor e parla nel log', () => {
    let seen = 0;
    for (const seed of [21, 33, 55, 77]) {
      const s = setup(seed);
      const target = sellable(s.world, s.seller);
      const res = openWith(s.world, s.buyer, s.seller, target, 'annunciato', seed);
      if (res.ok && res.state.push !== undefined) {
        seen++;
        expect(res.state.log.some((e) => e.who === 'agente')).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('contromossa accettata: la sua richiesta diventa contropartita e il deal la porta', () => {
    const s = setup(21);
    const target = sellable(s.world, s.seller);
    s.buyer.finances.cash = 500_000_000;
    s.buyer.finances.transferBudget = 300_000_000;
    const res = openWith(s.world, s.buyer, s.seller, target, 'annunciato');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const st = res.state;
    // Innesco manuale della contromossa (il trigger naturale dipende dagli hash):
    const mine = squadOf(s.world, s.buyer).find((p) => p.age <= 29) as Player;
    st.wantsPlayerId = mine.id;
    st.wantsPlayerName = mine.name;
    st.wantsValue = 2_000_000;
    const floorBefore = st.floor;
    respondCounterAsk(s.world, st, s.buyer, true, YEAR);
    expect(st.swapPlayerId).toBe(mine.id);
    expect(st.swapValue).toBe(2_000_000);
    expect(st.floor).toBeLessThanOrEqual(floorBefore);
    expect(st.wantsPlayerId).toBeUndefined();
  });

  it('il pacchetto col suo esubero: accettato sconta il tavolo e arriva col colpo principale', () => {
    const s = setup(21);
    const target = sellable(s.world, s.seller);
    s.buyer.finances.cash = 500_000_000;
    s.buyer.finances.transferBudget = 300_000_000;
    const res = openWith(s.world, s.buyer, s.seller, target, 'annunciato');
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const st = res.state;
    const extra = squadOf(s.world, s.seller).find((p) => p.id !== target.id) as Player;
    st.bundlePlayerId = extra.id;
    st.bundlePlayerName = extra.name;
    st.bundleFee = 1_500_000;
    const askBefore = st.ask;
    respondBundle(s.world, st, true);
    expect(st.bundleAccepted).toBe(true);
    expect(st.ask).toBeLessThanOrEqual(askBefore);
    // Chiusura col pacchetto: entrambi arrivano, il venditore perde entrambi.
    st.stage = 'done';
    st.agreedFee = st.ask;
    st.agreedWage = 20_000;
    st.commission = 0;
    const deal = dealFromState(st);
    expect(deal?.bundlePlayerId).toBe(extra.id);
    if (!deal) return;
    const out = executeDeal(s.world, s.buyer, deal, YEAR);
    expect(out.ok).toBe(true);
    expect(s.buyer.playerIds).toContain(target.id);
    expect(s.buyer.playerIds).toContain(extra.id);
    expect(s.seller.playerIds).not.toContain(extra.id);
  });
});
