/**
 * Impostazioni AI (ARCHITECTURE: l'LLM non entra mai nel core). La chiave API è
 * DELL'UTENTE e vive solo nel suo localStorage: non viaggia mai verso di noi,
 * solo verso l'API Anthropic quando lui attiva i dialoghi AI.
 */

export interface AiSettings {
  apiKey: string;
  enabled: boolean;
  model: 'claude-haiku-5-5' | 'claude-opus-5-5';
}

const KEY = 'bench.ai.settings';

export const AI_MODELS: { id: AiSettings['model']; label: string; hint: string }[] = [
  {
    id: 'claude-haiku-5-5',
    label: 'Claude Haiku 5.5',
    hint: 'veloce ed economico: centesimi per un’intera carriera',
  },
  {
    id: 'claude-opus-5-5',
    label: 'Claude Opus 5.5',
    hint: 'la penna migliore, costa di più (comunque poco a questi volumi)',
  },
];

export function loadAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<AiSettings>;
      return {
        apiKey: typeof p.apiKey === 'string' ? p.apiKey : '',
        enabled: p.enabled === true,
        model: p.model === 'claude-opus-5-5' ? 'claude-opus-5-5' : 'claude-haiku-5-5',
      };
    }
  } catch {
    // localStorage bloccato o corrotto: si gioca senza AI.
  }
  return { apiKey: '', enabled: false, model: 'claude-haiku-5-5' };
}

export function saveAiSettings(s: AiSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // niente persistenza: pazienza, vale per la sessione via aiActive().
  }
}

/** I dialoghi AI sono attivi? (chiave presente + toggle acceso) */
export function aiActive(): boolean {
  const s = loadAiSettings();
  return s.enabled && s.apiKey.length > 10;
}
