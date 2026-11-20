/**
 * Una battuta del copione che l'AI (se attiva) riscrive in character: il testo
 * originale appare SUBITO, la riscrittura lo sostituisce quando arriva, con un
 * velo di dissolvenza. Il log salvato resta quello del copione.
 */

import { useEffect, useState } from 'react';
import { type LineCtx, rewriteLine } from './dialogue';
import { aiActive } from './settings';

export function AiText({ cacheKey, text, ctx }: { cacheKey: string; text: string; ctx: LineCtx }) {
  const [shown, setShown] = useState(text);
  // biome-ignore lint/correctness/useExhaustiveDependencies: ctx è derivato e stabile per riga; la chiave identifica la battuta.
  useEffect(() => {
    setShown(text);
    if (!aiActive()) return;
    let alive = true;
    rewriteLine(cacheKey, text, ctx).then((out) => {
      if (alive && out) setShown(out);
    });
    return () => {
      alive = false;
    };
  }, [cacheKey, text]);
  return <span className={shown === text ? undefined : 'anim-in'}>{shown}</span>;
}
