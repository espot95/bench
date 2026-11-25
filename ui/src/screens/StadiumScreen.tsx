/**
 * Lo STADIO: vista 3D giorno/notte, manto erboso e irrigazione. Estratto da App.tsx.
 */

import { useState } from 'react';
import type { CommercialId } from '../../../src/core/types';
import { Help } from '../Help';
import { Ic } from '../Ic';
import { SECTOR_ORDER, Stadium3D } from '../Stadium3D';
import { StadiumBuilder } from '../StadiumBuilder';
import { BackBar } from '../bits';
import {
  type GameSession,
  type ProjectRequest,
  buildStadiumProject,
  chooseGrass,
  chooseWatering,
  grassView,
  stadiumQuote,
  stadiumView,
} from '../game';
import type { ClubIdentity } from '../identity';

const CARD = 'anim-in card-su rounded-xl p-4';
const M = (n: number) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : `${Math.round(n / 1000)}k`;

export function StadiumScreen({
  session,
  id,
  dayMode,
  setDayMode,
  onBack,
  refresh,
  setBuildMsg,
  onStartPlacing,
}: {
  session: GameSession;
  id: ClubIdentity;
  dayMode: boolean;
  setDayMode: (v: boolean) => void;
  onBack: () => void;
  refresh: () => void;
  setBuildMsg: (m: string | null) => void;
  onStartPlacing: (pid: CommercialId, name: string) => void;
}) {
  const accent = id.accent;
  /** Annotazioni numerate (richiesta utente): il settore aperto nel 3D e nel builder. */
  const [selSector, setSelSector] = useState<string | null>(null);
  /** REGIA DAL CAMPO (richiesta utente, stile FC): camera a bordo erba + card lavori. */
  const [editorMode, setEditorMode] = useState(false);

  const sv = stadiumView(session);
  const sectorNames = Object.fromEntries(sv.sectors.map((s) => [s.id, s.name]));
  // Tutti i settori, anche i vuoti: si costruisce pure negli angoli (richiesta utente).
  const builtIds = sv.render ? SECTOR_ORDER.filter((sid) => sv.render?.[sid] !== undefined) : [];
  const selInfo = selSector ? sv.sectors.find((s) => s.id === selSector) : undefined;

  /** Bottone-lavori della regia: preventivo nel tooltip, esegue e rinfresca. */
  const EBtn = ({ req, label }: { req: ProjectRequest; label: string }) => {
    const q = stadiumQuote(session, req);
    return (
      <button
        type="button"
        disabled={!q.ok}
        title={q.ok ? `${M(q.cost)} · ${q.matchdays} giornate` : (q.reason ?? '')}
        onClick={() => {
          setBuildMsg(buildStadiumProject(session, req));
          refresh();
        }}
        className={`rounded-md border px-2 py-0.5 text-xs font-semibold transition-colors ${
          q.ok ? 'hover:bg-zinc-800' : 'cursor-not-allowed border-zinc-800 text-zinc-600'
        }`}
        style={q.ok ? { borderColor: accent, color: accent } : undefined}
      >
        {label}
      </button>
    );
  };

  return (
    <section className={CARD}>
      <BackBar
        title={`${sv.namingName ?? 'Stadio'} — ${sv.capacity.toLocaleString('it-IT')} posti`}
        onBack={onBack}
      />
      <div className="mb-5">
        <div className="relative">
          <Stadium3D
            id={id}
            capacity={sv.capacity}
            pitch={sv.pitch}
            site={sv.site}
            built={sv.commercial.filter((c) => c.built).map((c) => c.id)}
            sectors={sv.render}
            daylight={dayMode}
            fill={sv.fill}
            selectedSector={selSector}
            onPickSector={setSelSector}
            sectorNames={sectorNames}
            editor={editorMode}
          />
          {/* La card-lavori della regia: dati del settore inquadrato + cantieri. */}
          {editorMode && selInfo && (
            <div className="anim-in absolute right-3 top-3 w-64 rounded-xl border border-zinc-700/70 bg-zinc-950/85 p-3 backdrop-blur">
              <div className="text-sm font-bold" style={{ color: accent }}>
                {selInfo.name}
              </div>
              <div className="mt-0.5 text-xs text-zinc-400">
                {selInfo.seats === 0
                  ? 'non costruito — espandi per crearlo'
                  : `${selInfo.seats.toLocaleString('it-IT')} posti · ${selInfo.tiers} ${
                      selInfo.tiers === 1 ? 'anello' : 'anelli'
                    } · ${selInfo.covered ? 'coperto' : 'scoperto'}`}
              </div>
              {sv.project && (
                <div className="mt-2 rounded-md border border-amber-700/50 bg-amber-950/30 px-2 py-1 text-[11px] text-amber-200">
                  🏗 {sv.project}
                </div>
              )}
              <div className="mt-2 flex flex-wrap gap-1.5">
                <EBtn req={{ kind: 'espansione', target: selInfo.id, seats: 1000 }} label="+1k" />
                <EBtn req={{ kind: 'espansione', target: selInfo.id, seats: 2000 }} label="+2k" />
                <EBtn req={{ kind: 'espansione', target: selInfo.id, seats: 5000 }} label="+5k" />
                {selInfo.seats > 0 && !selInfo.covered && (
                  <EBtn req={{ kind: 'copertura', target: selInfo.id }} label="Copri" />
                )}
                {selInfo.seats > 0 && selInfo.tiers < 3 && (
                  <EBtn req={{ kind: 'anello', target: selInfo.id }} label="Anello" />
                )}
              </div>
              <p className="mt-1.5 text-[10px] text-zinc-600">
                costo e durata nel tooltip · ‹ › per cambiare settore
              </p>
            </div>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between">
          <p className="text-xs text-zinc-500">trascina per ruotare · rotella per lo zoom</p>
          <div className="flex gap-1">
            {sv.render && builtIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const next = !editorMode;
                  setEditorMode(next);
                  if (next && !selSector) setSelSector(builtIds[0] ?? null);
                }}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  editorMode ? 'bg-zinc-800' : 'border-zinc-800 hover:bg-zinc-800/60'
                }`}
                style={editorMode ? { borderColor: accent, color: accent } : undefined}
                title="camera a bordo campo: inquadra i settori e costruisci"
              >
                <Ic name="videocam" fill={editorMode} /> Regia
              </button>
            )}
            {(
              [
                [false, 'dark_mode', 'Notte'],
                [true, 'light_mode', 'Giorno'],
              ] as const
            ).map(([day, icon, label]) => (
              <button
                key={label}
                type="button"
                onClick={() => setDayMode(day)}
                className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  dayMode === day ? 'bg-zinc-800' : 'border-zinc-800 hover:bg-zinc-800/60'
                }`}
                style={dayMode === day ? { borderColor: accent, color: accent } : undefined}
              >
                <Ic name={icon} fill={dayMode === day} /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      {/* Manto erboso (richiesta utente): si sceglie solo prima della 1ª giornata */}
      {(() => {
        const gv = grassView(session);
        return (
          <div className="mb-5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4">
            <div className="flex items-center text-sm font-bold">
              Manto erboso
              <Help
                text={`L'altezza dell'erba di CASA tocca entrambe le squadre che giocano qui, ciascuna per il suo stile: 🌱 bassa fa correre il pallone (esalta il palla a terra, il catenaccio morde meno), 🌾 alta lo frena (palleggio penalizzato, catenaccio esaltato). Si sceglie SOLO prima della 1ª giornata e vale tutta la stagione. L'erba bassa costa ${(gv.upkeep / 1000).toFixed(0)}k di tagli continui.`}
              />
              {gv.locked && (
                <span className="ml-2 text-xs font-normal text-zinc-500">
                  <Ic name="lock" fill /> si ritocca la prossima estate
                </span>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ['bassa', 'grass', 'Bassa — il pallone corre'],
                  ['media', 'balance', 'Media — campo neutro'],
                  ['alta', 'forest', 'Alta — il pallone frena'],
                ] as const
              ).map(([len, icon, label]) => (
                <button
                  key={len}
                  type="button"
                  disabled={gv.locked}
                  onClick={() => {
                    setBuildMsg(chooseGrass(session, len));
                    refresh();
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 ${
                    gv.length === len ? 'bg-zinc-800' : 'border-zinc-800 hover:bg-zinc-800/60'
                  }`}
                  style={gv.length === len ? { borderColor: accent, color: accent } : undefined}
                >
                  <Ic name={icon} fill={gv.length === len} /> {label}
                  {len === 'bassa' ? ` (${(gv.upkeep / 1000).toFixed(0)}k)` : ''}
                </button>
              ))}
            </div>
            {/* Irrigazione (richiesta utente): si cambia tra una giornata e l'altra */}
            <div className="mt-3 flex items-center border-t border-zinc-800 pt-3 text-sm font-bold">
              Irrigazione
              <Help
                text={`L'acqua prima del fischio: 💧 campo bagnato = palla rapida (bonus a chi palleggia, catenaccio spuntato) con ${(gv.wetCost / 1000).toFixed(0)}k di bolletta per OGNI gara in casa; ☀ asciutto = palla che frena (palleggio penalizzato, catenaccio esaltato), gratis. Si cambia quando vuoi tra una giornata e l'altra, e si SOMMA all'effetto dell'erba: bassa+bagnato = biliardo, alta+asciutto = pantano.`}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ['bagnato', 'water_drop', 'Bagnato — palla rapida'],
                  ['normale', 'balance', 'Normale — campo neutro'],
                  ['asciutto', 'sunny', 'Asciutto — palla che frena'],
                ] as const
              ).map(([lvl, icon, label]) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => {
                    setBuildMsg(chooseWatering(session, lvl));
                    refresh();
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    gv.watering === lvl ? 'bg-zinc-800' : 'border-zinc-800 hover:bg-zinc-800/60'
                  }`}
                  style={gv.watering === lvl ? { borderColor: accent, color: accent } : undefined}
                >
                  <Ic name={icon} fill={gv.watering === lvl} /> {label}
                  {lvl === 'bagnato' ? ` (${(gv.wetCost / 1000).toFixed(0)}k/gara)` : ''}
                </button>
              ))}
            </div>
          </div>
        );
      })()}
      <StadiumBuilder
        session={session}
        accent={accent}
        onChanged={refresh}
        onPlaceRequest={(pid, name) => onStartPlacing(pid as CommercialId, name)}
        selectedSector={selSector}
        onSelectSector={setSelSector}
      />
    </section>
  );
}
