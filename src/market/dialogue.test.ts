import { describe, expect, it } from 'vitest';
import type { President } from '../core/types.js';
import { createRng } from '../rng/rng.js';
import {
  AGENT,
  COACH_RENEWAL,
  PRES,
  PRES_PLAIN,
  RENEWAL_AGENT,
  RENEWAL_PLAIN,
  agentVoiceOf,
  presVoiceOf,
  speak,
  speakHash,
} from './dialogue.js';

const fakePres = (ambition: number, composure: number, temperament: number): President =>
  ({
    id: 'pr-x',
    name: 'Test',
    clubId: 'c-1',
    personality: { ambition, composure, temperament },
  }) as unknown as President;

describe('il copione dei tavoli (MODULE_MARKET §8-quater)', () => {
  it('voices derive from personality, deterministically, with a hash fallback', () => {
    expect(presVoiceOf(fakePres(0.5, 0.5, 0.9), 'c')).toBe('vulcanico');
    expect(presVoiceOf(fakePres(0.2, 0.5, 0.1), 'c')).toBe('vecchioStampo');
    expect(presVoiceOf(fakePres(0.9, 0.5, 0.1), 'c')).toBe('squalo');
    expect(presVoiceOf(fakePres(0.5, 0.5, 0.1), 'c')).toBe('diplomatico');
    // Fallback senza presidente: stabile per lo stesso club.
    expect(presVoiceOf(undefined, 'club-77')).toBe(presVoiceOf(undefined, 'club-77'));
    expect(agentVoiceOf(null)).toBe('selfmade');
    expect(agentVoiceOf('ag-1')).toBe(agentVoiceOf('ag-1'));
  });

  it('every scene has every voice, with at least 2 variants each', () => {
    for (const pool of Object.values(PRES)) {
      for (const voice of ['vulcanico', 'vecchioStampo', 'squalo', 'diplomatico'] as const) {
        expect(pool[voice].length).toBeGreaterThanOrEqual(2);
      }
    }
    for (const pool of Object.values(AGENT)) {
      for (const voice of ['squalo', 'paterno', 'ragioniere', 'selfmade'] as const) {
        expect(pool[voice].length).toBeGreaterThanOrEqual(1);
      }
    }
    for (const pool of Object.values(RENEWAL_AGENT)) {
      for (const voice of ['squalo', 'paterno', 'ragioniere', 'selfmade'] as const) {
        expect(pool[voice].length).toBeGreaterThanOrEqual(1);
      }
    }
    for (const pool of Object.values(PRES_PLAIN)) expect(pool.length).toBeGreaterThanOrEqual(2);
    for (const pool of Object.values(RENEWAL_PLAIN)) expect(pool.length).toBeGreaterThanOrEqual(2);
    for (const pool of Object.values(COACH_RENEWAL)) expect(pool.length).toBeGreaterThanOrEqual(3);
  });

  it('speak draws exactly once from the rng and fills the placeholders', () => {
    let draws = 0;
    const rng = createRng(7);
    const counting = {
      ...rng,
      pick: <T>(arr: T[]): T => {
        draws++;
        return rng.pick(arr);
      },
    };
    const line = speak(counting as never, PRES.insulto.squalo, { m: '12.0M', p: 'Rossi' });
    expect(draws).toBe(1);
    expect(line).not.toContain('{m}');
    expect(line).not.toContain('{p}');
  });

  it('speakHash is pure: same key, same line — and fills every known placeholder', () => {
    const a = speakHash('k-1', PRES_PLAIN.rivaleArriva, {
      rival: 'Milano Rossoneri',
      m: '10.0M',
      p: 'Verdi',
      ask: '11.0M',
    });
    expect(a).toBe(
      speakHash('k-1', PRES_PLAIN.rivaleArriva, {
        rival: 'Milano Rossoneri',
        m: '10.0M',
        p: 'Verdi',
        ask: '11.0M',
      }),
    );
    expect(a).not.toMatch(/\{\w+\}/);
  });

  it('no template asks for a placeholder outside the documented set', () => {
    const known = new Set(['p', 'm', 'v', 'club', 'rival', 'gg', 'n', 'ask', 'sw', 'anni', 'opt']);
    const scan = (pool: readonly string[]) => {
      for (const tpl of pool) {
        for (const m of tpl.matchAll(/\{(\w+)\}/g)) {
          expect(known.has(m[1] ?? '')).toBe(true);
        }
      }
    };
    for (const pool of Object.values(PRES)) for (const v of Object.values(pool)) scan(v);
    for (const pool of Object.values(AGENT)) for (const v of Object.values(pool)) scan(v);
    for (const pool of Object.values(RENEWAL_AGENT)) for (const v of Object.values(pool)) scan(v);
    for (const pool of Object.values(PRES_PLAIN)) scan(pool);
    for (const pool of Object.values(RENEWAL_PLAIN)) scan(pool);
    for (const pool of Object.values(COACH_RENEWAL)) scan(pool);
  });
});
