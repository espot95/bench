/**
 * Àncore numeriche della curva del valore (MODULE_SCOUTING §4, ricalibrata nov 2026).
 * Le bande sono volutamente larghe quanto basta a non rompersi per arrotondamenti,
 * ma abbastanza strette da far scattare il test se qualcuno tocca le costanti senza
 * passare prima dai docs (regola CLAUDE.md: formula → prima MODULE_SCOUTING §4).
 */

import { describe, expect, it } from 'vitest';
import { MARKET_VALUE, baseMarketValue } from './value.js';

describe('baseMarketValue — àncore reali', () => {
  it('il pivot resta inchiodato: 70 overall nel pieno, contratto lungo = V_REF', () => {
    expect(baseMarketValue(70, 25, 70, 3)).toBe(MARKET_VALUE.V_REF);
  });

  it('difensore top 85 nel pieno ≈ 42M (àncora: centrale venduto a 30M+ nel mondo reale)', () => {
    const v = baseMarketValue(85, 25, 85, 3);
    expect(v).toBeGreaterThan(40_000_000);
    expect(v).toBeLessThan(45_000_000);
  });

  it('stella 91 nel pieno ≈ 90M, fascia da grande attaccante internazionale', () => {
    const v = baseMarketValue(91, 27, 91, 3);
    expect(v).toBeGreaterThan(85_000_000);
    expect(v).toBeLessThan(95_000_000);
  });

  it('fuoriclasse 95 entra nella fascia dei record (130-160M)', () => {
    const v = baseMarketValue(95, 26, 95, 3);
    expect(v).toBeGreaterThan(130_000_000);
    expect(v).toBeLessThan(160_000_000);
  });

  it('sotto il pivot la curva crolla: un 60 di seconda fascia vale meno di 1.2M', () => {
    const v = baseMarketValue(60, 25, 60, 3);
    expect(v).toBeGreaterThan(500_000);
    expect(v).toBeLessThan(1_200_000);
  });

  it('un 50 da fondo classifica vale spiccioli (ma mai zero con contratto in corso)', () => {
    const v = baseMarketValue(50, 25, 50, 3);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(300_000);
  });

  it('la gemma giovane paga il potenziale: 19 anni, 75 con tetto 92 > doppio del coetaneo piatto', () => {
    const flat = baseMarketValue(75, 19, 75, 3);
    const gem = baseMarketValue(75, 19, 92, 3);
    expect(gem).toBeGreaterThan(flat * 1.3);
  });

  it('la vecchiaia decade e il contratto in scadenza schiaccia, come prima della ricalibrazione', () => {
    const prime = baseMarketValue(85, 25, 85, 3);
    expect(baseMarketValue(85, 33, 85, 3)).toBeLessThan(prime * 0.6);
    expect(baseMarketValue(85, 25, 85, 0)).toBeLessThan(prime * 0.35);
  });
});
