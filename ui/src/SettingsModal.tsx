/**
 * Impostazioni (⚙ dal menu principale): i DIALOGHI AI opzionali — chiave API
 * dell'utente (solo localStorage), toggle, scelta modello, prova collegamento.
 * Il gioco senza chiave è identico: il copione locale è sempre il titolare.
 */

import { useState } from 'react';
import { Ic } from './Ic';
import { testApiKey } from './ai/dialogue';
import { AI_MODELS, type AiSettings, loadAiSettings, saveAiSettings } from './ai/settings';
import { useEscape } from './bits';

export function SettingsModal({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  const [s, setS] = useState<AiSettings>(loadAiSettings());
  const [probe, setProbe] = useState<'idle' | 'busy' | 'ok' | 'ko'>('idle');
  const upd = (patch: Partial<AiSettings>) => {
    const next = { ...s, ...patch };
    setS(next);
    saveAiSettings(next);
    setProbe('idle');
  };
  return (
    <div
      className="backdrop-fade fixed inset-0 z-[1200] flex items-center justify-center bg-black/75 p-4"
      onClick={onClose}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
      role="presentation"
    >
      <div
        className="modal-pop card-su w-full max-w-md rounded-xl p-5 text-sm text-zinc-200"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        role="presentation"
      >
        <h3 className="mb-1 text-lg font-bold">
          <Ic name="settings" /> Impostazioni
        </h3>
        <div className="mb-3 text-xs text-zinc-500">
          Dialoghi AI nelle trattative: l'intelligenza artificiale riscrive le battute di presidenti
          e procuratori in character. <b>Non decide mai nulla</b>: cifre ed esiti restano del
          motore. Senza chiave il gioco usa il copione locale, identico in tutto.
        </div>

        <label className="mb-2 flex items-center justify-between gap-3">
          <span className="font-semibold">Dialoghi AI</span>
          <input
            type="checkbox"
            checked={s.enabled}
            onChange={(e) => upd({ enabled: e.target.checked })}
            className="h-4 w-4 accent-amber-400"
          />
        </label>

        <label className="mb-1 block text-xs text-zinc-400" htmlFor="ai-key">
          Chiave API Anthropic (resta solo su questo browser)
        </label>
        <div className="mb-2 flex gap-2">
          <input
            id="ai-key"
            type="password"
            value={s.apiKey}
            onChange={(e) => upd({ apiKey: e.target.value.trim() })}
            placeholder="sk-ant-…"
            className="flex-1 rounded border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-xs outline-none focus:border-zinc-400"
          />
          <button
            type="button"
            disabled={s.apiKey.length <= 10 || probe === 'busy'}
            onClick={async () => {
              setProbe('busy');
              setProbe((await testApiKey(s.apiKey)) ? 'ok' : 'ko');
            }}
            className="rounded border border-zinc-600 px-2.5 py-1.5 text-xs font-semibold hover:bg-zinc-800 disabled:opacity-40"
          >
            {probe === 'busy' ? 'Provo…' : 'Prova'}
          </button>
        </div>
        {probe === 'ok' && (
          <p className="mb-2 text-xs text-emerald-300">
            <Ic name="task_alt" /> Collegamento riuscito.
          </p>
        )}
        {probe === 'ko' && (
          <p className="mb-2 text-xs text-red-300">
            <Ic name="close" /> Chiave non valida o rete assente.
          </p>
        )}

        <div className="mb-1 text-xs text-zinc-400">Modello</div>
        <div className="mb-4 space-y-1.5">
          {AI_MODELS.map((m) => (
            <label key={m.id} className="flex cursor-pointer items-start gap-2">
              <input
                type="radio"
                name="ai-model"
                checked={s.model === m.id}
                onChange={() => upd({ model: m.id })}
                className="mt-0.5 accent-amber-400"
              />
              <span>
                <b>{m.label}</b> <span className="text-xs text-zinc-500">— {m.hint}</span>
              </span>
            </label>
          ))}
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded bg-zinc-800 px-4 py-1.5 text-sm hover:bg-zinc-700"
          >
            Chiudi
          </button>
        </div>
      </div>
    </div>
  );
}
