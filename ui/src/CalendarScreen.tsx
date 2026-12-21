/**
 * CALENDARIO (richiesta utente): l'agenda di lavoro del presidente — tutti gli
 * impegni e le scadenze giorno per giorno, col teletrasporto per saltare i giorni
 * vuoti. Il salto si ferma sempre al prossimo impegno obbligatorio (partita o call).
 */

import { useState } from 'react';
import { Help } from './Help';
import { Ic } from './Ic';
import { BackBar } from './bits';
import { type AgendaItem, type GameSession, agendaView, cancelCall, goToDay } from './game';

export function CalendarScreen({
  session,
  accent,
  onBack,
}: {
  session: GameSession;
  accent: string;
  onBack: () => void;
}) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [msg, setMsg] = useState<string | null>(null);
  const ag = agendaView(session);

  // Un rigo per GIORNO: gli impegni dello stesso giorno stanno insieme.
  const days = new Map<number, AgendaItem[]>();
  for (const it of ag.items) {
    days.set(it.day, [...(days.get(it.day) ?? []), it]);
  }
  const rows = [...days.entries()].sort((a, b) => a[0] - b[0]);

  return (
    <section className="anim-in card-su rounded-xl p-4">
      <BackBar
        title="Agenda"
        onBack={onBack}
        right={
          <>
            <Help text="La tua agenda di lavoro: partite, coppe, finestre di mercato, scadenze e call fissate. Clicca «Salta qui» per teletrasportarti a un giorno futuro e bruciare i giorni vuoti — ma il tempo si ferma sempre al prossimo impegno OBBLIGATORIO: la partita va giocata e gli appuntamenti fissati vanno onorati (o annullati)." />
            <span className="pop-tag text-base">
              oggi è <b className="text-[#1f4fd8]">{ag.todayLabel}</b>
            </span>
          </>
        }
      />

      {msg && (
        <button
          type="button"
          onClick={() => setMsg(null)}
          className="toast-in pop-note mb-4 w-full text-left text-sm"
        >
          {msg} ✕
        </button>
      )}

      <ol className="cal-list">
        {rows.map(([day, items]) => {
          const isToday = day === ag.today;
          const jumpable = day > ag.today && day <= ag.jumpLimit;
          const locked = day > ag.jumpLimit;
          const hasMatch = items.some((it) => it.kind === 'match-next' || it.kind === 'match');
          return (
            <li
              key={day}
              className={`cal-day ${isToday ? 'today' : ''} ${locked ? 'locked' : ''} ${hasMatch ? 'match' : ''}`}
            >
              <div className="cal-date">
                <span>{items[0]!.date}</span>
                {isToday && <em className="pop-tag">oggi</em>}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                {items.map((it) => (
                  <div
                    key={`${it.kind}-${it.text}`}
                    className="flex items-center gap-2 text-[15px]"
                  >
                    <Ic
                      name={it.icon}
                      fill={it.kind === 'match-next' || it.kind === 'call'}
                      className="text-zinc-400"
                    />
                    <span
                      className={
                        it.kind === 'match-next' || it.kind === 'deadline'
                          ? 'font-semibold text-zinc-100'
                          : 'text-zinc-300'
                      }
                    >
                      {it.text}
                    </span>
                    {it.kind === 'call' && it.callId && (
                      <button
                        type="button"
                        title="annulla l'appuntamento"
                        onClick={() => {
                          setMsg(cancelCall(session, it.callId!));
                          refresh();
                        }}
                        className="pop-chip !min-h-0 !px-2 !py-0.5 !text-[11px]"
                      >
                        annulla
                      </button>
                    )}
                  </div>
                ))}
              </div>
              {jumpable && (
                <button
                  type="button"
                  onClick={() => {
                    setMsg(goToDay(session, day));
                    refresh();
                  }}
                  className="pop-btn !min-h-[34px] shrink-0 !px-3 !text-[14px]"
                >
                  <Ic name="fast_forward" fill /> Salta qui
                </button>
              )}
              {locked && (
                <span
                  className="shrink-0 pt-1 text-zinc-500"
                  title="prima c'è un impegno obbligatorio: partita o appuntamento"
                >
                  <Ic name="lock" fill />
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {rows.length === 0 && (
        <p className="pop-quote">Agenda vuota: la stagione è agli sgoccioli.</p>
      )}
    </section>
  );
}
