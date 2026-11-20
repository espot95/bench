/**
 * Dialoghi AI OPZIONALI (MODULE_MARKET §8-quater, ARCHITECTURE "il confine"):
 * l'LLM riscrive in character la battuta GIÀ DECISA dal copione del motore.
 * Mai i numeri, mai le decisioni, mai il log salvato — presentazione pura.
 * Senza chiave, offline o in errore: resta la battuta del copione, in silenzio.
 */

import Anthropic from '@anthropic-ai/sdk';
import { loadAiSettings } from './settings';

export interface LineCtx {
  /** Chi parla: 'il presidente del {club}' / 'il procuratore di {player}' / … */
  speaker: string;
  /** La voce/persona del parlante (dal copione: squalo, vecchio stampo…). */
  persona: string;
  /** Contesto sintetico del tavolo (mood, cifre, stage) già formattato. */
  table: string;
  /** Le ultime battute del tavolo (contesto conversazionale). */
  history: string[];
}

let client: Anthropic | null = null;
let clientKey = '';

function getClient(apiKey: string): Anthropic {
  if (!client || clientKey !== apiKey) {
    client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 });
    clientKey = apiKey;
  }
  return client;
}

/** Cache per battuta (chiave stabile): una riscrittura sola per riga di log. */
const cache = new Map<string, string>();
const pending = new Map<string, Promise<string | null>>();

/**
 * Riscrive la battuta in character. Ritorna null se l'AI è spenta, fallisce o
 * cambia i numeri (guardia: le cifre della battuta originale devono restare).
 */
export function rewriteLine(cacheKey: string, text: string, ctx: LineCtx): Promise<string | null> {
  const s = loadAiSettings();
  if (!s.enabled || s.apiKey.length <= 10) return Promise.resolve(null);
  const hit = cache.get(cacheKey);
  if (hit !== undefined) return Promise.resolve(hit);
  const inFlight = pending.get(cacheKey);
  if (inFlight) return inFlight;

  const numbers = text.match(/\d+(?:[.,]\d+)?(?:M|k|€|%)?/g) ?? [];
  const job = (async (): Promise<string | null> => {
    try {
      const response = await getClient(s.apiKey).messages.create(
        {
          model: s.model,
          max_tokens: 300,
          system:
            'Sei il doppiatore di un gestionale di calcio italiano. Riscrivi la battuta di ' +
            'trattativa restando RIGOROSAMENTE fedele ai fatti e a TUTTE le cifre ' +
            '(non cambiarle, non ometterle, non aggiungerne). Parla in prima persona come ' +
            'il personaggio, in italiano, 1-2 frasi asciutte, niente virgolette esterne, ' +
            'niente premesse: solo la battuta.',
          messages: [
            {
              role: 'user',
              content: `PERSONAGGIO: ${ctx.speaker} — indole: ${ctx.persona}.\nTAVOLO: ${ctx.table}\n${ctx.history.length > 0 ? `ULTIME BATTUTE:\n${ctx.history.join('\n')}\n` : ''}BATTUTA DA RISCRIVERE (stessi fatti, stesse cifre):\n${text}`,
            },
          ],
        },
        { timeout: 10_000 },
      );
      const out = response.content
        .filter((b): b is Anthropic.TextBlock => b.type === 'text')
        .map((b) => b.text)
        .join(' ')
        .trim();
      if (!out) return null;
      // Guardia: ogni cifra dell'originale deve sopravvivere alla riscrittura.
      if (!numbers.every((n) => out.includes(n))) return null;
      cache.set(cacheKey, out);
      return out;
    } catch {
      return null; // offline, chiave errata, rate limit: si resta sul copione.
    } finally {
      pending.delete(cacheKey);
    }
  })();
  pending.set(cacheKey, job);
  return job;
}

/** Verifica della chiave (endpoint models: nessun token speso). */
export async function testApiKey(apiKey: string): Promise<boolean> {
  try {
    await new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 }).models.list();
    return true;
  } catch {
    return false;
  }
}
