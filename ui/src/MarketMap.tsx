/**
 * VIAGGI DI MERCATO (MODULE_MARKET §8, guscio UI): la mappa d'Europa scura tinta
 * col colore sociale. Italia e Inghilterra attive (le città reali dei club), le
 * altre nazioni "in costruzione". Ricerca con filtri, taccuino, consigli del DS,
 * e il TAVOLO di trattativa dinamico (chat con mood del venditore).
 */

import * as L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { HeatCard } from './Heatmap';
import { Help } from './Help';
import { Ic } from './Ic';
import { Radar } from './Radar';
import { AiText } from './ai/AiText';
import { starString } from './band';
import { addBasemap, clubTintFilter } from './basemap';
import { moodIcon } from './bits';
import {
  type GameSession,
  type MarketPlayerRow,
  type PlayerSearchFilters,
  abandonNegotiation,
  callInfo,
  closeNegotiation,
  dsAdvice,
  hearAnswer,
  huntMarket,
  marketClubSquad,
  marketClubs,
  marketLadder,
  marketLeagues,
  marketNationalities,
  marketWorldView,
  negotiationFee,
  negotiationHub,
  negotiationView,
  negotiationWage,
  percentilesFor,
  playerCareer,
  playerHeatView,
  playerSeasonLine,
  presidentStyle,
  shortlistRows,
  startNegotiation,
  swapCandidates,
  tableAskLoan,
  tableBundle,
  tableBuyback,
  tableCounterAsk,
  tableInstallments,
  tableLoanAsk,
  tableLoanBack,
  tableSwap,
  toggleShortlist,
} from './game';
import { type ClubIdentity, clubIdentity } from './identity';
import { parseMoney } from './num';

const fmtM = (v: number) => `${(v / 1e6).toFixed(1)}M`;
/** Sopra il milione niente migliaia a 4 cifre: si passa ai Milioni (richiesta utente). */
const fmtK = (v: number) => (v >= 1e6 ? fmtM(v) : `${Math.round(v / 1000)}k`);

/** Nazioni future: marker spenti, puro teaser (§8.1). */
const FUTURE_CITIES: { nation: string; name: string; lat: number; lon: number }[] = [
  { nation: 'Spagna', name: 'Madrid', lat: 40.4168, lon: -3.7038 },
  { nation: 'Spagna', name: 'Barcellona', lat: 41.3874, lon: 2.1686 },
  { nation: 'Spagna', name: 'Siviglia', lat: 37.3891, lon: -5.9845 },
  { nation: 'Francia', name: 'Parigi', lat: 48.8566, lon: 2.3522 },
  { nation: 'Francia', name: 'Marsiglia', lat: 43.2965, lon: 5.3698 },
  { nation: 'Francia', name: 'Lione', lat: 45.764, lon: 4.8357 },
  { nation: 'Germania', name: 'Berlino', lat: 52.52, lon: 13.405 },
  { nation: 'Germania', name: 'Monaco', lat: 48.1351, lon: 11.582 },
  { nation: 'Germania', name: 'Dortmund', lat: 51.5136, lon: 7.4653 },
  { nation: 'Portogallo', name: 'Lisbona', lat: 38.7223, lon: -9.1393 },
  { nation: 'Portogallo', name: 'Porto', lat: 41.1579, lon: -8.6291 },
  { nation: 'Paesi Bassi', name: 'Amsterdam', lat: 52.3676, lon: 4.9041 },
];

interface CityGroup {
  name: string;
  lat: number;
  lon: number;
  clubs: {
    id: string;
    name: string;
    league: string;
    reputation: number;
    avg: number;
    mine: boolean;
  }[];
}

const STATUS_STYLE: Record<string, string> = {
  incedibile: 'border-red-800 bg-red-950/60 text-red-400',
  cedibile: 'border-zinc-700 bg-zinc-800/60 text-zinc-300',
  vetrina: 'border-emerald-800 bg-emerald-950/60 text-emerald-400',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`rounded border px-1.5 py-0.5 text-[10px] uppercase ${STATUS_STYLE[status]}`}>
      {status}
    </span>
  );
}

export function MarketMap({
  session,
  id,
  onBack,
  initialNationality,
}: {
  session: GameSession;
  id: ClubIdentity;
  onBack: () => void;
  /** Arrivo dall'Ufficio Commerciale: la ricerca parte già filtrata sulla nazione. */
  initialNationality?: string;
}) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [tab, setTab] = useState<'ricerca' | 'taccuino' | 'ds' | 'tavoli'>('ricerca');
  /** Il tavolo aperto a schermo (playerId); gli altri restano vivi nell'hub Tavoli. */
  const [tableSel, setTableSel] = useState<string | null>(null);
  const [filters, setFilters] = useState<PlayerSearchFilters>(() =>
    initialNationality ? { nationality: initialNationality } : {},
  );
  /** Il MANDATO lanciato (richiesta utente): si cerca col bottone, non a ogni tasto. */
  const [hunt, setHunt] = useState<ReturnType<typeof huntMarket> | null>(() =>
    initialNationality ? huntMarket(session, { nationality: initialNationality }) : null,
  );
  const [citySel, setCitySel] = useState<string | null>(null);
  const [clubSel, setClubSel] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const mapDiv = useRef<HTMLDivElement>(null);
  const citySelRef = useRef(setCitySel);
  /** I marker delle città, per accenderli/spegnerli al lancio del mandato. */
  const cityMarkers = useRef(new Map<string, L.Marker>());

  const world = marketWorldView(session);
  const clubs = useMemo(() => marketClubs(session), [session]);
  const cities = useMemo(() => {
    const map = new Map<string, CityGroup>();
    for (const c of clubs) {
      const cid = clubIdentity(c.name, c.reputation, c.league, c.nation);
      const g = map.get(cid.city.name) ?? {
        name: cid.city.name,
        lat: cid.city.lat,
        lon: cid.city.lon,
        clubs: [],
      };
      g.clubs.push({
        id: c.id,
        name: c.name,
        league: c.league,
        reputation: c.reputation,
        avg: c.avg,
        mine: c.mine,
      });
      map.set(cid.city.name, g);
    }
    return [...map.values()];
  }, [clubs]);

  /** Icona-città in tre stati: base, ACCESA dal mandato (badge+pulsazione), spenta. */
  const cityIcon = (mine: boolean, state: 'base' | 'hot' | 'dim', count: number) => {
    const col = mine ? '#facc15' : id.accent;
    const badge =
      state === 'hot' ? `<span class="hunt-badge" style="--hb:${id.accent}">${count}</span>` : '';
    return L.divIcon({
      html: `<div class="hub-in${state === 'hot' ? ' hub-hot' : ''}${state === 'dim' ? ' hub-dim' : ''}" style="--hb:${col}"><svg width="26" height="26" viewBox="0 0 20 20"><circle cx="10" cy="10" r="7" fill="none" stroke="${col}" stroke-width="3"/><circle cx="10" cy="10" r="2.5" fill="${col}"/></svg>${badge}</div>`,
      className: 'hub-marker',
      iconSize: [26, 26],
      iconAnchor: [13, 13],
    });
  };

  // La mappa d'Europa: si costruisce una volta (le città non si muovono).
  // biome-ignore lint/correctness/useExhaustiveDependencies: cityIcon è stabile (dipende solo da id.accent, in deps)
  useEffect(() => {
    if (!mapDiv.current) return;
    const map = L.map(mapDiv.current, {
      center: [47.2, 3.5],
      zoom: 5,
      minZoom: 4,
      maxZoom: 13,
      zoomControl: false,
      attributionControl: true,
      maxBounds: [
        [33, -18],
        [62, 26],
      ],
    });
    map.attributionControl.setPrefix('');
    addBasemap(map);
    const pane = map.getPane('tilePane');
    if (pane) pane.style.filter = clubTintFilter(id.hue, 2.2, 1.9);

    // Città attive: anello acceso col conteggio club.
    for (const city of cities) {
      const mine = city.clubs.some((c) => c.mine);
      const m = L.marker([city.lat, city.lon], {
        icon: cityIcon(mine, 'base', 0),
      }).addTo(map);
      m.bindTooltip(`${city.name} · ${city.clubs.length} club${mine ? ' · casa tua' : ''}`, {
        direction: 'right',
        offset: [12, 0],
        className: 'city-label',
      });
      m.on('click', () => {
        map.flyTo([city.lat, city.lon], 7, { duration: 0.6 });
        citySelRef.current(city.name);
      });
      cityMarkers.current.set(city.name, m);
    }
    // Nazioni in costruzione: marker spenti col cartello.
    for (const f of FUTURE_CITIES) {
      const m = L.marker([f.lat, f.lon], {
        icon: L.divIcon({
          html: `<svg width="18" height="18" viewBox="0 0 20 20"><circle cx="10" cy="10" r="6" fill="none" stroke="#52525b" stroke-width="2" stroke-dasharray="3 2"/></svg>`,
          className: 'hub-marker',
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        }),
        interactive: true,
      }).addTo(map);
      m.bindTooltip(`${f.name} (${f.nation}) · in costruzione 🚧`, {
        direction: 'right',
        offset: [10, 0],
        className: 'city-label city-label-off',
      });
    }
    mapRef.current = map;
    return () => {
      mapRef.current = null;
      cityMarkers.current.clear();
      map.remove();
    };
  }, [cities, id.hue, id.accent]);

  // Il mandato accende la mappa (richiesta utente): città con match pulsanti e
  // numerate, le altre si affievoliscono; senza mandato, tutte in stato base.
  // Dichiarato DOPO la costruzione: al mount i marker esistono già.
  // biome-ignore lint/correctness/useExhaustiveDependencies: cityIcon è stabile (id.accent non cambia in sessione)
  useEffect(() => {
    for (const city of cities) {
      const m = cityMarkers.current.get(city.name);
      if (!m) continue;
      const mine = city.clubs.some((c) => c.mine);
      const count = hunt ? city.clubs.reduce((k, c) => k + (hunt.perClub[c.id] ?? 0), 0) : 0;
      m.setIcon(cityIcon(mine, !hunt ? 'base' : count > 0 ? 'hot' : 'dim', count));
    }
  }, [hunt, cities]);

  const flyToClub = (clubId: string) => {
    const c = clubs.find((x) => x.id === clubId);
    if (!c) return;
    const cid = clubIdentity(c.name, c.reputation, c.league, c.nation);
    mapRef.current?.flyTo([cid.city.lat, cid.city.lon], 7, { duration: 0.6 });
    setCitySel(cid.city.name);
    setClubSel(clubId);
  };

  const openTable = (playerId: string, inPerson: boolean, immediate = false) => {
    const err = startNegotiation(session, playerId, inPerson, immediate);
    if (err) setToast(err);
    else setTableSel(playerId);
    refresh();
  };

  const hub = negotiationHub(session);
  const results =
    tab === 'ricerca' ? (hunt?.rows ?? []) : tab === 'taccuino' ? shortlistRows(session) : [];

  /** I bottoni del tavolo (v4, GALATEO): a freddo subito, o annunciato come plus. */
  const TableButtons = ({ playerId, clubId }: { playerId: string; clubId?: string }) => {
    const call = callInfo(session, playerId);
    const style = clubId ? presidentStyle(session, clubId) : null;
    if (!call)
      return (
        <>
          <button
            type="button"
            title={`chiama ADESSO, senza appuntamento${style ? ` — presidente ${style.label.toLowerCase()}: ${style.hint}` : ''}`}
            onClick={() => openTable(playerId, false, true)}
            className="rounded border border-zinc-700 px-2 py-0.5 text-[11px] hover:bg-zinc-800"
          >
            <Ic name="bolt" /> Chiama ora
          </button>
          <button
            type="button"
            title={`fissa un appuntamento (finisce in agenda): il presidente arriva BEN DISPOSTO${style ? ` — ${style.label}: ${style.hint}` : ''}`}
            onClick={() => openTable(playerId, false)}
            className="rounded border border-zinc-700 px-2 py-0.5 text-[11px] hover:bg-zinc-800"
          >
            <Ic name="call" /> Appuntamento
          </button>
          <button
            type="button"
            title={`presentati in sede SENZA preavviso (${fmtK(world.tripCost)}): il gesto che apre ogni porta`}
            disabled={world.tripDone}
            onClick={() => openTable(playerId, true, true)}
            className="rounded border border-zinc-700 px-2 py-0.5 text-[11px] hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Ic name="flight_takeoff" /> Vola
          </button>
        </>
      );
    if (!call.due)
      return (
        <span
          title={`appuntamento ${call.inPerson ? 'IN SEDE (si vola)' : 'in call'}: ${call.date} — salta lì dal calendario`}
          className="rounded border border-zinc-800 px-2 py-0.5 text-[11px] text-zinc-500"
        >
          <Ic name={call.inPerson ? 'flight' : 'call'} /> {call.date}
        </span>
      );
    return (
      <>
        {!call.inPerson && (
          <button
            type="button"
            title="l'appuntamento è OGGI: entra in call e tratta a distanza"
            onClick={() => openTable(playerId, false)}
            className="rounded border border-emerald-700 px-2 py-0.5 text-[11px] text-emerald-300 hover:bg-zinc-800"
          >
            <Ic name="call" fill /> Entra
          </button>
        )}
        <button
          type="button"
          title={
            call.inPerson
              ? `il presidente ti aspetta in sede OGGI (${fmtK(world.tripCost)}, sconto al tavolo)`
              : `vola a trattare in sede (${fmtK(world.tripCost)}, sconto al tavolo)`
          }
          disabled={world.tripDone}
          onClick={() => openTable(playerId, true)}
          className={`rounded border px-2 py-0.5 text-[11px] hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 ${
            call.inPerson ? 'border-sky-600 text-sky-300' : 'border-zinc-700'
          }`}
        >
          <Ic name="flight_takeoff" /> Vola{call.inPerson ? ' (ti aspetta)' : ''}
        </button>
      </>
    );
  };

  const rowActions = (r: MarketPlayerRow) => (
    <div className="flex items-center gap-1.5">
      <button
        type="button"
        title={r.listed ? 'togli dal taccuino' : 'segna sul taccuino'}
        onClick={() => {
          toggleShortlist(session, r.id);
          refresh();
        }}
        className={`text-base leading-none ${r.listed ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-300'}`}
      >
        <Ic name="star" fill={r.listed} />
      </button>
      <TableButtons playerId={r.id} clubId={r.clubId} />
    </div>
  );

  const playerLine = (r: MarketPlayerRow) => (
    <div key={r.id} className="rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2">
      <div className="flex items-baseline justify-between gap-2">
        <div className="min-w-0">
          <span className="font-semibold">{r.name}</span>
          <span className="ml-2 text-xs text-zinc-500">
            {r.pos} · {r.age} anni · {r.nat}
          </span>
        </div>
        <span
          className="shrink-0 text-xs font-bold"
          style={{ color: id.accent }}
          title={
            r.uncertain
              ? `${r.band} — stima da verificare: fai osservare (schede, trattative, scontri diretti)`
              : r.band
          }
        >
          {r.gradino}
          {r.uncertain && <span className="ml-0.5 text-zinc-500">?</span>}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => flyToClub(r.clubId)}
          className="truncate text-left text-xs text-zinc-400 underline-offset-2 hover:underline"
          title="vai alla città del club"
        >
          {r.club} · {r.league}
        </button>
        <div className="flex items-center gap-2">
          <StatusBadge status={r.status} />
          <span className="text-xs font-bold text-zinc-300">{fmtM(r.ask)}</span>
        </div>
      </div>
      <div className="mt-1.5 flex items-center justify-between">
        <span className="text-[10px] text-zinc-600">
          contratto {r.contractEnd ? `fino al ${r.contractEnd}` : 'in scadenza'}
        </span>
        {rowActions(r)}
      </div>
    </div>
  );

  const cityGroup = citySel ? cities.find((c) => c.name === citySel) : null;
  const squad = clubSel ? marketClubSquad(session, clubSel) : [];
  const clubRow = clubSel ? clubs.find((c) => c.id === clubSel) : null;

  return (
    <div className="relative h-screen w-full overflow-hidden bg-zinc-950">
      <div ref={mapDiv} className="h-full w-full" />

      {/* vignettatura come nell'hub */}
      <div
        className="pointer-events-none absolute inset-0 z-[1000]"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 60%, rgba(9,9,11,0.95) 100%), linear-gradient(to bottom, rgba(9,9,11,0.85), transparent 14%)',
        }}
      />

      {/* header */}
      <div className="absolute left-5 top-4 z-[1010] flex items-center gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-lg border border-zinc-700 bg-zinc-950/85 px-3 py-1.5 text-sm backdrop-blur hover:border-zinc-500"
        >
          ← Città
        </button>
        <div>
          <h1 className="text-xl font-black drop-shadow" style={{ color: id.accent }}>
            Viaggi di mercato
          </h1>
          <p className="text-[11px] text-zinc-400">
            Italia e Inghilterra aperte · il resto d'Europa è in costruzione 🚧
          </p>
        </div>
      </div>

      {/* stato: finestra, budget, jet */}
      <div className="absolute right-5 top-4 z-[1010] flex gap-2 text-sm">
        <div
          className={`rounded-lg border px-3 py-1.5 backdrop-blur ${world.window ? 'border-emerald-700 bg-emerald-950/70' : 'border-zinc-700 bg-zinc-950/85'}`}
        >
          <div className="text-[10px] uppercase tracking-wide text-zinc-500">Finestra</div>
          <div className={`font-bold ${world.window ? 'text-emerald-400' : 'text-zinc-400'}`}>
            {world.window
              ? `${world.window}${world.deadline ? ' — DEADLINE!' : ''}`
              : 'chiusa (pre-accordi)'}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-700 bg-zinc-950/85 px-3 py-1.5 backdrop-blur">
          <div className="text-[10px] uppercase tracking-wide text-zinc-500">Budget mercato</div>
          <div className="font-bold" style={{ color: id.accent }}>
            {fmtM(world.budget)}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-700 bg-zinc-950/85 px-3 py-1.5 backdrop-blur">
          <div className="text-[10px] uppercase tracking-wide text-zinc-500">Jet privato</div>
          <div className={`font-bold ${world.tripDone ? 'text-zinc-500' : 'text-sky-400'}`}>
            {world.tripDone ? 'a terra (già usato)' : `pronto · ${fmtK(world.tripCost)}`}
          </div>
        </div>
        <div className="rounded-lg border border-zinc-700 bg-zinc-950/85 px-3 py-1.5 backdrop-blur">
          <div className="text-[10px] uppercase tracking-wide text-zinc-500">Rosa</div>
          <div className="font-bold">
            {world.squadSize}/{world.squadCap}
          </div>
        </div>
      </div>

      {/* pannello sinistro: ricerca / taccuino / DS / pre-accordi */}
      <div className="panel-left absolute bottom-4 left-5 top-20 z-[1010] flex w-[390px] flex-col rounded-xl border border-zinc-800 bg-zinc-950/90 backdrop-blur">
        <div className="flex border-b border-zinc-800 text-xs">
          {(
            [
              ['ricerca', 'search', 'Ricerca'],
              [
                'taccuino',
                'star',
                `Taccuino${(session.shortlist?.length ?? 0) > 0 ? ` (${session.shortlist!.length})` : ''}`,
              ],
              ['ds', 'psychology', 'Il DS consiglia'],
              ['tavoli', 'table_restaurant', `Tavoli${hub.open > 0 ? ` (${hub.open})` : ''}`],
            ] as const
          ).map(([k, icon, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`flex-1 px-2 py-2.5 ${tab === k ? 'font-bold' : 'text-zinc-500 hover:text-zinc-300'}`}
              style={
                tab === k
                  ? { color: id.accent, boxShadow: `inset 0 -2px 0 ${id.accent}` }
                  : undefined
              }
            >
              <Ic name={icon} fill={tab === k} /> {label}
            </button>
          ))}
        </div>

        {tab === 'ricerca' && (
          <div className="border-b border-zinc-800 p-3">
            <input
              value={filters.name ?? ''}
              onChange={(e) => setFilters({ ...filters, name: e.target.value })}
              placeholder="Nome del giocatore…"
              className="mb-2 w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-sm outline-none focus:border-zinc-500"
            />
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              <select
                value={filters.position ?? ''}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    position: e.target.value as PlayerSearchFilters['position'],
                  })
                }
                className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
              >
                <option value="">Ruolo</option>
                <option value="GK">Portiere</option>
                <option value="DF">Difensore</option>
                <option value="MF">Centrocampista</option>
                <option value="FW">Attaccante</option>
              </select>
              <select
                value={filters.nationality ?? ''}
                onChange={(e) => setFilters({ ...filters, nationality: e.target.value })}
                className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
              >
                <option value="">Nazionalità</option>
                {marketNationalities(session).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <select
                value={filters.league ?? ''}
                onChange={(e) => setFilters({ ...filters, league: e.target.value })}
                className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
              >
                <option value="">Campionato</option>
                {marketLeagues(session).map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
              <select
                value={filters.ageMax ?? ''}
                onChange={(e) =>
                  setFilters({ ...filters, ageMax: e.target.value ? Number(e.target.value) : null })
                }
                className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
              >
                <option value="">Età max</option>
                {[21, 24, 27, 30, 34].map((a) => (
                  <option key={a} value={a}>
                    ≤ {a}
                  </option>
                ))}
              </select>
              <select
                value={filters.maxAsk ?? ''}
                onChange={(e) =>
                  setFilters({ ...filters, maxAsk: e.target.value ? Number(e.target.value) : null })
                }
                className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
              >
                <option value="">Prezzo max</option>
                {[2, 5, 10, 20, 50].map((m) => (
                  <option key={m} value={m * 1e6}>
                    ≤ {m}M
                  </option>
                ))}
              </select>
              <select
                value={filters.minGradino ?? ''}
                onChange={(e) =>
                  setFilters({
                    ...filters,
                    minGradino: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                title="gradino minimo secondo i TUOI osservatori (la scala della scheda): è una stima, non un verdetto"
                className="col-span-2 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
              >
                <option value="">Gradino minimo</option>
                {marketLadder(session).map((g) => (
                  <option key={g.idx} value={g.idx}>
                    almeno: {g.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1">
                <input
                  type="checkbox"
                  checked={!!filters.expiring}
                  onChange={(e) => setFilters({ ...filters, expiring: e.target.checked })}
                />
                in scadenza
              </label>
            </div>
            {/* Il MANDATO si lancia, non gocciola a ogni tasto (richiesta utente). */}
            <div className="mt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setHunt(huntMarket(session, filters))}
                className="rounded-lg border px-3 py-1 text-xs font-bold transition-colors hover:bg-zinc-800"
                style={{ borderColor: id.accent, color: id.accent }}
              >
                <Ic name="travel_explore" /> Cerca
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilters({});
                  setHunt(null);
                }}
                className="rounded-lg border border-zinc-800 px-3 py-1 text-xs font-semibold hover:bg-zinc-800/60"
              >
                Azzera
              </button>
              {hunt && (
                <span className="text-[11px] text-zinc-500">
                  {hunt.total} nel mirino ·{' '}
                  {Object.values(hunt.perClub).filter((n) => n > 0).length} club
                </span>
              )}
            </div>
            {hunt && hunt.total === 0 && (
              <p className="mt-1.5 text-[11px] text-amber-300/80">
                Il DS: «Mandato a vuoto, mister — allarga età o budget, o togli un filtro.»
              </p>
            )}
            {hunt && hunt.total > 120 && (
              <p className="mt-1.5 text-[11px] text-amber-300/80">
                Il DS: «{hunt.total} nomi non sono un mandato, sono l'elenco del telefono — stringi
                su ruolo o livello.»
              </p>
            )}
          </div>
        )}

        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {tab === 'ds' &&
            (() => {
              const advice = dsAdvice(session);
              if (advice.length === 0)
                return (
                  <p className="text-sm text-zinc-500">
                    La rosa è completa: il DS si gode il caffè.
                  </p>
                );
              return advice.map((t) => (
                <div
                  key={t.id}
                  className="rounded-lg border border-zinc-800 bg-zinc-900/80 px-3 py-2"
                >
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold">{t.name}</span>
                    <span className="text-lg font-black" style={{ color: id.accent }}>
                      {t.stars}
                    </span>
                  </div>
                  <div className="text-xs text-zinc-500">
                    {t.pos} · {t.age} anni ·{' '}
                    <button
                      type="button"
                      onClick={() => flyToClub(t.clubId)}
                      className="underline-offset-2 hover:underline"
                    >
                      {t.club}
                    </button>
                  </div>
                  <p className="mt-1 text-[11px] italic text-zinc-400">"{t.why}"</p>
                  <div className="mt-1.5 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={t.status} />
                      <span className="text-xs font-bold">{fmtM(t.ask)}</span>
                    </div>
                    <div className="flex gap-1.5">
                      <TableButtons playerId={t.id} clubId={t.clubId} />
                    </div>
                  </div>
                </div>
              ));
            })()}
          {tab === 'tavoli' && (
            <div className="space-y-2 text-sm">
              {hub.tables.length === 0 && (
                <p className="text-zinc-500">
                  Nessun tavolo aperto. Siediti da un giocatore (<Ic name="handshake" />) e la
                  trattativa resta viva qui, anche se la metti in pausa. Massimo 3 tavoli in
                  parallelo.
                </p>
              )}
              {hub.tables.map((t) => (
                <div
                  key={t.playerId}
                  className={`rounded-lg border px-3 py-2 ${
                    t.stage === 'done'
                      ? 'border-emerald-800/70 bg-emerald-950/30'
                      : t.stage === 'failed'
                        ? 'border-red-900/70 bg-red-950/20'
                        : 'border-zinc-700 bg-zinc-900/70'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{t.player}</span>
                    <span className="text-[11px] text-zinc-500">{t.seller}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-[11px]">
                      {t.stage === 'fee' && (
                        <>
                          <Ic name="table_restaurant" /> al tavolo col presidente
                        </>
                      )}
                      {t.stage === 'pending' && (
                        <>
                          <Ic name="hourglass_top" /> il presidente sta valutando (anche altre
                          offerte)
                        </>
                      )}
                      {t.stage === 'wage' && (
                        <>
                          <Ic name="business_center" /> in chat col procuratore
                          {t.agreedFee != null && (
                            <span className="text-zinc-500">
                              {' '}
                              · cartellino chiuso a {fmtM(t.agreedFee)}
                            </span>
                          )}
                        </>
                      )}
                      {t.stage === 'done' && (
                        <>
                          <Ic name="task_alt" /> accordo totale — da firmare
                        </>
                      )}
                      {t.stage === 'failed' && (
                        <>
                          <Ic name="close" /> trattativa saltata
                        </>
                      )}
                      {t.inPerson && t.stage !== 'failed' && (
                        <span className="text-sky-400">
                          {' '}
                          · <Ic name="flight" /> in sede
                        </span>
                      )}
                    </span>
                    <div className="flex gap-1.5">
                      {t.stage !== 'failed' && (
                        <button
                          type="button"
                          onClick={() => setTableSel(t.playerId)}
                          className="rounded px-2 py-0.5 text-xs font-bold text-zinc-950"
                          style={{ background: id.accent }}
                        >
                          {t.stage === 'done' ? 'Vai alla firma' : 'Riprendi'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const msg = abandonNegotiation(session, t.playerId);
                          if (msg) setToast(msg);
                          refresh();
                        }}
                        className="rounded border border-zinc-700 px-2 py-0.5 text-xs text-zinc-400 hover:bg-zinc-800"
                      >
                        {t.stage === 'failed' ? 'Archivia' : 'Abbandona'}
                      </button>
                    </div>
                  </div>
                </div>
              ))}
              {hub.renewal && (
                <div className="rounded-lg border border-amber-800/60 bg-amber-950/20 px-3 py-2">
                  <Ic name="ink_pen" /> Rinnovo in corso: <b>{hub.renewal.player}</b>
                  <span className="text-zinc-400"> con {hub.renewal.agent}</span>
                  <div className="text-[10px] text-amber-500/80">
                    il tavolo dei rinnovi è in Sede → Contratti
                  </div>
                </div>
              )}
              {hub.preDeals.map((d) => (
                <div
                  key={`${d.player}-${d.from}`}
                  className="rounded-lg border border-amber-800/60 bg-amber-950/30 px-3 py-2"
                >
                  <span className="font-semibold">{d.player}</span>
                  <span className="text-zinc-400"> dal {d.from} · </span>
                  <span className="font-bold">{fmtM(d.fee)}</span>
                  <div className="text-[10px] text-amber-500/80">
                    pre-accordo: firma automatica all'apertura della finestra
                  </div>
                </div>
              ))}
              {hub.offers > 0 && (
                <p className="text-[11px] text-zinc-500">
                  <Ic name="mail" /> {hub.offers} offert{hub.offers === 1 ? 'a' : 'e'} in ARRIVO per
                  i tuoi: sul tavolo del presidente (Sede → Mercato).
                </p>
              )}
            </div>
          )}
          {(tab === 'ricerca' || tab === 'taccuino') &&
            (results.length === 0 ? (
              <p className="text-sm text-zinc-500">
                {tab === 'taccuino'
                  ? 'Il taccuino è vuoto: segna i giocatori con la ☆.'
                  : hunt
                    ? 'Nessun giocatore a mandato: allarga i filtri e rilancia.'
                    : 'Compila il mandato e premi Cerca: sulla mappa si accendono le città dei giocatori giusti. Le stelle sono stime dei tuoi osservatori — il "?" si toglie osservando.'}
              </p>
            ) : (
              results.map(playerLine)
            ))}
        </div>
      </div>

      {/* pannello destro: città → club → rosa */}
      {cityGroup && (
        <div className="panel-right absolute bottom-4 right-5 top-20 z-[1010] flex w-[400px] flex-col rounded-xl border border-zinc-800 bg-zinc-950/90 backdrop-blur">
          <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
            <div>
              <h2 className="font-bold">{cityGroup.name}</h2>
              <p className="text-[11px] text-zinc-500">{cityGroup.clubs.length} club in città</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setCitySel(null);
                setClubSel(null);
              }}
              className="rounded bg-zinc-800 px-2.5 py-1 text-sm hover:bg-zinc-700"
            >
              ✕
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 border-b border-zinc-800 px-4 py-2.5">
            {cityGroup.clubs.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={c.mine}
                onClick={() => setClubSel(c.id)}
                className={`rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                  clubSel === c.id ? 'font-bold' : 'border-zinc-700 hover:bg-zinc-800'
                } ${c.mine ? 'cursor-default opacity-50' : ''}`}
                style={clubSel === c.id ? { borderColor: id.accent, color: id.accent } : undefined}
              >
                {c.name}
                {c.mine ? ' (tuo)' : ''}
                <span className="ml-1.5 text-xs text-amber-300/80">{starString(c.avg)}</span>
              </button>
            ))}
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
            {clubSel && clubRow ? (
              squad.length > 0 ? (
                squad.map(playerLine)
              ) : (
                <p className="text-sm text-zinc-500">Rosa non disponibile.</p>
              )
            ) : (
              <p className="text-sm text-zinc-500">Scegli un club per sfogliarne la rosa.</p>
            )}
          </div>
        </div>
      )}

      {/* toast esiti */}
      {toast && (
        <button
          type="button"
          onClick={() => setToast(null)}
          className="toast-in absolute left-1/2 top-20 z-[1030] max-w-xl -translate-x-1/2 rounded-xl border border-zinc-600 bg-zinc-950/95 px-5 py-2.5 text-sm backdrop-blur hover:border-zinc-400"
        >
          {toast} ✕
        </button>
      )}

      {/* il TAVOLO di trattativa aperto (gli altri vivono nell'hub Tavoli) */}
      {tableSel && (
        <NegotiationTable
          key={tableSel}
          session={session}
          playerId={tableSel}
          accent={id.accent}
          onDone={(msg) => {
            if (msg) setToast(msg);
            setTableSel(null);
            refresh();
          }}
          onPause={() => {
            setTableSel(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------- il tavolo (modal)

function NegotiationTable({
  session,
  playerId,
  accent,
  onDone,
  onPause,
}: {
  session: GameSession;
  playerId: string;
  accent: string;
  onDone: (msg: string | null) => void;
  /** Chiude il modale ma il tavolo resta VIVO nell'hub Tavoli. */
  onPause: () => void;
}) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((t) => t + 1);
  const [feeInput, setFeeInput] = useState<string>('');
  const [wageInput, setWageInput] = useState<string>('');
  // Riprendendo un tavolo dall'hub si rigiocano solo le ultime battute, non tutto il log.
  const [shown, setShown] = useState(() =>
    Math.max(0, (negotiationView(session, playerId)?.log.length ?? 0) - 2),
  );
  // La chat col presidente: aperta → TIMBRO animato all'accordo → chiusa (resta il riassunto).
  const [presState, setPresState] = useState<'open' | 'stamping' | 'closed'>(() => {
    const v = negotiationView(session, playerId);
    return v && v.agentFrom >= 0 && v.log.length - 2 > v.agentFrom ? 'closed' : 'open';
  });
  const logEnd = useRef<HTMLDivElement>(null);

  const nv = negotiationView(session, playerId);

  // Le risposte compaiono una alla volta: il tavolo respira (in pausa durante il timbro).
  useEffect(() => {
    if (!nv || presState === 'stamping') return;
    if (shown < nv.log.length) {
      const t = window.setTimeout(() => setShown((n) => n + 1), shown === 0 ? 150 : 620);
      return () => window.clearTimeout(t);
    }
  }, [shown, nv, presState]);
  // Il procuratore ha parlato: la chat col presidente si chiude col timbro.
  const agentStarted = nv != null && nv.agentFrom >= 0 && shown > nv.agentFrom;
  useEffect(() => {
    if (agentStarted && presState === 'open') {
      setPresState('stamping');
      const t = window.setTimeout(() => setPresState('closed'), 1300);
      return () => window.clearTimeout(t);
    }
  }, [agentStarted, presState]);
  useEffect(() => {
    logEnd.current?.scrollIntoView({ behavior: 'smooth' });
  });
  if (!nv) return null;

  const waiting = shown < nv.log.length || presState === 'stamping';
  const mood = nv.mood;
  const moodColor = mood < 0.3 ? '#ef4444' : mood < 0.5 ? '#f59e0b' : '#34d399';

  const sendFee = (amount: number) => {
    negotiationFee(session, playerId, amount);
    setFeeInput('');
    refresh();
  };
  const sendWage = (weekly: number) => {
    negotiationWage(session, playerId, Math.round(weekly));
    setWageInput('');
    refresh();
  };
  const bubbleStyle = (who: string) =>
    who === 'tu'
      ? 'ml-10 self-end border-zinc-600 bg-zinc-800/90'
      : who === 'agente'
        ? 'mr-10 self-start border-amber-900/70 bg-amber-950/40'
        : who === 'venditore'
          ? 'mr-10 self-start border-zinc-700 bg-zinc-900'
          : 'self-center border-transparent bg-transparent text-center text-[11px] italic text-zinc-500';

  return (
    <div className="backdrop-fade fixed inset-0 z-[1100] flex items-center justify-center bg-black/75 p-4">
      <div className="modal-pop flex h-[620px] max-h-[92vh] w-full max-w-xl flex-col rounded-xl border border-zinc-700 bg-zinc-950 shadow-2xl">
        {/* intestazione del tavolo */}
        <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-3">
          <div>
            <h3 className="font-bold">
              {nv.player} <span className="font-normal text-zinc-500">· {nv.seller}</span>
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
              <StatusBadge status={nv.status} />
              {nv.inPerson && (
                <span className="text-sky-400">
                  <Ic name="flight" /> in sede (sconto al tavolo)
                </span>
              )}
              {nv.etiquette === 'freddo' && (
                <span
                  className="text-amber-400"
                  title="senza appuntamento: tavolo più rigido (tranne con gli squali)"
                >
                  <Ic name="bolt" /> a freddo
                </span>
              )}
              {nv.push === 'si' && (
                <span
                  className="text-emerald-400"
                  title="il giocatore spinge per venire — e il suo club lo sa"
                >
                  <Ic name="trending_up" /> il giocatore spinge
                </span>
              )}
              {nv.push === 'no' && (
                <span
                  className="text-red-400"
                  title="il giocatore non è convinto: il club si farà pagare la serenità"
                >
                  <Ic name="trending_down" /> giocatore freddo
                </span>
              )}
              {nv.stage === 'fee' && (
                <span
                  className="flex items-center gap-1"
                  title={`la pazienza del presidente: ${nv.roundsLeft} rilanci rimasti su ${nv.patienceTotal}`}
                >
                  pazienza
                  {Array.from({ length: nv.patienceTotal }, (_, i) => (
                    <i
                      // biome-ignore lint/suspicious/noArrayIndexKey: i pallini sono posizionali
                      key={i}
                      className="inline-block h-1.5 w-1.5 rounded-full transition-opacity"
                      style={{
                        background: i < nv.roundsLeft ? accent : '#3f3f46',
                        boxShadow: i < nv.roundsLeft ? `0 0 5px ${accent}` : undefined,
                      }}
                    />
                  ))}
                </span>
              )}
              {nv.stage === 'wage' && <span>ingaggio: {nv.wageRoundsLeft} rilanci</span>}
            </div>
            <div className="mt-2 flex flex-wrap items-start gap-3">
              {(() => {
                const heat = playerHeatView(session, playerId);
                return heat ? <HeatCard view={heat} compact /> : null;
              })()}
              {/* G2: il radar dei percentili — scouting-gated per i non tuoi */}
              {(() => {
                const pr = percentilesFor(session, playerId);
                if (!pr) return null;
                if ('gated' in pr && pr.gated)
                  return (
                    <span className="max-w-[170px] text-[10px] text-zinc-600">
                      Radar di rendimento coperto: servono {pr.needed} osservazioni (ne hai{' '}
                      {pr.have}) — manda gli scout o siediti più spesso al tavolo.
                    </span>
                  );
                if ('ready' in pr && pr.ready)
                  return <Radar metrics={pr.metrics} color={accent} size={190} />;
                return null;
              })()}
              {/* G4: i numeri PUBBLICI — stagione in corso e carriera, per chiunque */}
              {(() => {
                const st = playerSeasonLine(session, playerId);
                const career = playerCareer(session, playerId).slice(0, 3);
                if (!st && career.length === 0) return null;
                return (
                  <div className="max-w-[200px] text-[11px] text-zinc-400">
                    {st && (
                      <div>
                        <span className="text-[10px] uppercase tracking-wide text-zinc-600">
                          stagione ·{' '}
                        </span>
                        {st.apps} pres · {st.goals} gol · {st.assists} assist ·{' '}
                        <b
                          style={{
                            color:
                              st.media >= 6.5 ? '#34d399' : st.media >= 6 ? '#e4e4e7' : '#f87171',
                          }}
                        >
                          {st.media.toFixed(2)}
                        </b>
                      </div>
                    )}
                    {career.map((c) => (
                      <div key={c.year} className="text-zinc-500">
                        {c.year}/{String(c.year + 1).slice(2)} {c.clubName}: {c.apps} pres ·{' '}
                        {c.goals} gol · {c.media.toFixed(2)}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
          <div className="flex items-start gap-3">
            <div className="text-right">
              <div className="text-2xl" style={{ color: moodColor }}>
                <Ic name={moodIcon(mood)} fill />
              </div>
              <div className="mt-1 h-1.5 w-20 overflow-hidden rounded bg-zinc-800">
                <div
                  className="h-full transition-all duration-500"
                  style={{ width: `${Math.round(mood * 100)}%`, background: moodColor }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={onPause}
              title="metti in pausa: il tavolo resta vivo nell'hub Tavoli"
              className="rounded bg-zinc-800 px-2 py-1 text-sm text-zinc-400 hover:bg-zinc-700"
            >
              ✕
            </button>
          </div>
        </div>

        {/* le DUE chat: il presidente (cartellino), poi il procuratore (ingaggio) */}
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
          {(() => {
            const shownLog = nv.log.slice(0, shown);
            const presLog = nv.agentFrom >= 0 ? shownLog.slice(0, nv.agentFrom) : shownLog;
            const agentLog = nv.agentFrom >= 0 ? shownLog.slice(nv.agentFrom) : [];
            const feeFailed = nv.stage === 'failed' && nv.agentFrom < 0 && shown >= nv.log.length;
            const wageFailed = nv.stage === 'failed' && nv.agentFrom >= 0 && shown >= nv.log.length;
            const bubble = (e: { who: string; text: string }, i: number) => (
              <div
                key={`${i}-${e.text.slice(0, 12)}`}
                className={`max-w-[85%] rounded-xl border px-3 py-1.5 text-sm ${bubbleStyle(e.who)}`}
              >
                {e.who !== 'sistema' && (
                  <div className="text-[10px] uppercase tracking-wide text-zinc-500">
                    {e.who === 'tu'
                      ? 'la tua offerta'
                      : e.who === 'venditore'
                        ? 'presidente'
                        : e.who}
                  </div>
                )}
                {/* AI opzionale: riscrive in character le battute delle controparti. */}
                {e.who === 'venditore' || e.who === 'agente' ? (
                  <AiText
                    cacheKey={`mkt|${playerId}|${i}|${e.text.slice(0, 24)}`}
                    text={e.text}
                    ctx={{
                      speaker:
                        e.who === 'venditore'
                          ? `il presidente del ${nv.seller}`
                          : `il procuratore di ${nv.player}`,
                      persona: e.who === 'venditore' ? 'presidente di calcio' : 'procuratore',
                      table: `trattativa per ${nv.player}; fase ${nv.stage}; umore del tavolo ${Math.round(nv.mood * 100)}/100`,
                      history: nv.log
                        .slice(Math.max(0, i - 3), i)
                        .map((h) => `${h.who}: ${h.text}`),
                    }}
                  />
                ) : (
                  e.text
                )}
              </div>
            );
            const stamp = (ok: boolean, text: string) => (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <span
                  className={`chat-stamp rounded-lg border-4 bg-zinc-950/80 px-5 py-1.5 text-2xl font-black uppercase tracking-widest ${
                    ok ? 'border-emerald-500 text-emerald-400' : 'border-red-500 text-red-400'
                  }`}
                >
                  {text}
                </span>
              </div>
            );
            return (
              <>
                {/* chat 1: il presidente. All'accordo il TIMBRO, poi si chiude nel riassunto. */}
                {presState === 'closed' ? (
                  <div className="chat-slide-in rounded-lg border border-emerald-900/70 bg-emerald-950/30 px-3 py-2 text-xs text-emerald-200">
                    <Ic name="task_alt" /> Chat col presidente del {nv.seller} CHIUSA — cartellino
                    concordato
                    {nv.agreedFee != null ? (
                      <>
                        {' '}
                        a <b>{fmtM(nv.agreedFee)}</b>
                      </>
                    ) : null}
                    .
                  </div>
                ) : (
                  <div
                    className={`relative flex flex-col gap-2 ${presState === 'stamping' || feeFailed ? 'chat-dimmed' : ''}`}
                  >
                    <div className="text-[10px] uppercase tracking-widest text-zinc-600">
                      <Ic name="table_restaurant" /> il tavolo del presidente — {nv.seller}
                    </div>
                    {presLog.map(bubble)}
                    {presState === 'stamping' && stamp(true, 'Accordo ✔')}
                    {feeFailed && stamp(false, 'Saltata ✗')}
                  </div>
                )}
                {/* chat 2: NUOVA chat col procuratore per l'ingaggio. */}
                {presState === 'closed' && agentLog.length > 0 && (
                  <div
                    className={`chat-slide-in relative mt-1 flex flex-col gap-2 border-t border-amber-900/40 pt-2 ${wageFailed ? 'chat-dimmed' : ''}`}
                  >
                    <div className="text-[10px] uppercase tracking-widest text-amber-600">
                      <Ic name="business_center" /> nuova chat — il procuratore di {nv.player}
                    </div>
                    {agentLog.map(bubble)}
                    {wageFailed && stamp(false, 'Saltata ✗')}
                  </div>
                )}
              </>
            );
          })()}
          {waiting && presState !== 'stamping' && (
            <div className="mr-10 max-w-[85%] self-start rounded-xl border border-zinc-800 bg-zinc-900 px-3 py-1.5 text-sm text-zinc-500">
              <span className="inline-block animate-pulse">sta scrivendo…</span>
            </div>
          )}
          <div ref={logEnd} />
        </div>

        {/* la plancia delle offerte */}
        <div className="border-t border-zinc-800 p-3">
          {nv.rival && nv.stage !== 'done' && nv.stage !== 'failed' && (
            <div className="mb-2 rounded-lg border border-red-900/60 bg-red-950/30 px-2.5 py-1.5 text-xs text-red-300">
              <Ic name="swords" /> Il <b>{nv.rival.name}</b> ha offerto <b>{fmtM(nv.rival.bid)}</b>:
              batti il rilancio o {nv.player} va lì.
            </div>
          )}
          {nv.ultimatum && nv.stage === 'fee' && (
            <div className="mb-2 rounded-lg border border-amber-800/60 bg-amber-950/30 px-2.5 py-1.5 text-xs font-semibold text-amber-300">
              <Ic name="gavel" /> ULTIMA PAROLA: <b>{fmtM(nv.ask)}</b> — il prossimo rilancio o
              chiude o fa saltare il tavolo.
            </div>
          )}
          {/* v4: le CONTROMOSSE del presidente — i bivi accetta/rifiuta. */}
          {nv.wants && nv.stage === 'fee' && (
            <div className="mb-2 rounded-lg border border-sky-900/60 bg-sky-950/30 px-2.5 py-1.5 text-xs text-sky-200">
              <Ic name="swap_horiz" /> Il presidente vuole <b>{nv.wants.name}</b> nel pacchetto: ve
              lo riconosce <b>{fmtM(nv.wants.value)}</b> dentro l'affare.
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  disabled={waiting}
                  onClick={() => {
                    tableCounterAsk(session, playerId, true);
                    refresh();
                  }}
                  className="rounded border border-emerald-700 px-2 py-0.5 font-semibold text-emerald-300 hover:bg-zinc-800 disabled:opacity-40"
                >
                  Entra nel pacchetto
                </button>
                <button
                  type="button"
                  disabled={waiting}
                  onClick={() => {
                    tableCounterAsk(session, playerId, false);
                    refresh();
                  }}
                  className="rounded border border-zinc-700 px-2 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                >
                  Non si tocca
                </button>
              </div>
            </div>
          )}
          {nv.loanAsk && nv.stage === 'fee' && (
            <div className="mb-2 rounded-lg border border-teal-900/60 bg-teal-950/30 px-2.5 py-1.5 text-xs text-teal-200">
              <Ic name="school" /> Il patto: <b>{nv.loanAsk.name}</b> va a giocare da loro UN ANNO
              (prestito secco, rientra cresciuto) — e la richiesta scende.
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  disabled={waiting}
                  onClick={() => {
                    tableLoanAsk(session, playerId, true);
                    refresh();
                  }}
                  className="rounded border border-emerald-700 px-2 py-0.5 font-semibold text-emerald-300 hover:bg-zinc-800 disabled:opacity-40"
                >
                  Patto fatto
                </button>
                <button
                  type="button"
                  disabled={waiting}
                  onClick={() => {
                    tableLoanAsk(session, playerId, false);
                    refresh();
                  }}
                  className="rounded border border-zinc-700 px-2 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                >
                  Resta con me
                </button>
              </div>
            </div>
          )}
          {nv.bundle && !nv.bundle.accepted && nv.stage === 'fee' && (
            <div className="mb-2 rounded-lg border border-violet-900/60 bg-violet-950/30 px-2.5 py-1.5 text-xs text-violet-200">
              <Ic name="redeem" /> Ti offre anche <b>{nv.bundle.name}</b> per{' '}
              <b>{fmtM(nv.bundle.fee)}</b> — e sul pezzo grosso scenderà. Occhio: lo conosci quanto
              l'hai osservato.
              <div className="mt-1.5 flex gap-1.5">
                <button
                  type="button"
                  disabled={waiting}
                  onClick={() => {
                    tableBundle(session, playerId, true);
                    refresh();
                  }}
                  className="rounded border border-emerald-700 px-2 py-0.5 font-semibold text-emerald-300 hover:bg-zinc-800 disabled:opacity-40"
                >
                  Lo prendo
                </button>
                <button
                  type="button"
                  disabled={waiting}
                  onClick={() => {
                    tableBundle(session, playerId, false);
                    refresh();
                  }}
                  className="rounded border border-zinc-700 px-2 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                >
                  No, grazie
                </button>
              </div>
            </div>
          )}
          {nv.stage === 'pending' && nv.pending && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-400">
                <Ic name="hourglass_top" /> Il presidente si è preso del tempo per valutare (anche
                altre offerte).
              </span>
              <button
                type="button"
                disabled={!nv.pending.due || waiting}
                onClick={() => {
                  hearAnswer(session, playerId);
                  refresh();
                }}
                className="rounded-lg border px-3 py-1.5 text-xs font-bold hover:bg-zinc-800 disabled:opacity-40"
                style={{ borderColor: `${accent}88`, color: accent }}
                title={
                  nv.pending.due
                    ? 'la riserva è sciolta: leggi la risposta'
                    : `risponde ${nv.pending.date}: salta lì dal calendario`
                }
              >
                <Ic name="mark_email_unread" />{' '}
                {nv.pending.due ? 'Senti la risposta' : `risponde ${nv.pending.date}`}
              </button>
            </div>
          )}
          {nv.stage === 'fee' && (
            <>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="text-zinc-400">
                  Richiesta attuale: <b className="text-zinc-100">{fmtM(nv.ask)}</b>
                  {nv.dsLo != null && nv.dsHi != null && (
                    <span
                      className="ml-2 text-xs text-zinc-500"
                      title="la stima del tuo DS: in questa zona l'accordo si può chiudere"
                    >
                      · il DS stima {fmtM(nv.dsLo)}–{fmtM(nv.dsHi)}
                    </span>
                  )}
                </span>
                <div className="flex gap-1.5">
                  {[0.75, 0.85, 0.93].map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={waiting}
                      onClick={() => sendFee(Math.round((nv.ask * f) / 100_000) * 100_000)}
                      className="rounded border border-zinc-700 px-2 py-1 text-xs hover:bg-zinc-800 disabled:opacity-40"
                    >
                      {fmtM(Math.round((nv.ask * f) / 100_000) * 100_000)}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={waiting}
                    onClick={() => sendFee(nv.ask)}
                    className="rounded px-2 py-1 text-xs font-bold text-zinc-950 disabled:opacity-40"
                    style={{ background: accent }}
                  >
                    Pareggia
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  value={feeInput}
                  onChange={(e) => setFeeInput(e.target.value)}
                  onKeyDown={(e) => {
                    const v = parseMoney(feeInput);
                    if (e.key === 'Enter' && v !== null) sendFee(v * 1e6);
                  }}
                  placeholder="Offerta in milioni (es. 4.5)"
                  disabled={waiting}
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-500 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={waiting || parseMoney(feeInput) === null}
                  onClick={() => {
                    const v = parseMoney(feeInput);
                    if (v !== null) sendFee(v * 1e6);
                  }}
                  className="rounded-lg border border-zinc-600 px-4 py-2 text-sm font-bold hover:bg-zinc-800 disabled:opacity-40"
                >
                  Offri
                </button>
              </div>
              {/* Fase 2: il PRESTITO del target (solo giovani; chiude il tavolo). */}
              {nv.loanAskable && (
                <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-2 text-xs">
                  <span className="font-bold uppercase tracking-wide text-zinc-500">
                    Prestito
                    <Help text="Per i giovani (U23) puoi chiedere il PRESTITO invece dell'acquisto: canone basso, l'ingaggio lo paghi tu, rientra la prossima estate. Col DIRITTO DI RISCATTO fissi oggi il prezzo per tenerlo: lo eserciti dalla sua scheda a finestra aperta. Il presidente presta solo chi ha il reparto coperto — e se rifiuta, non si richiede." />
                  </span>
                  <button
                    type="button"
                    disabled={waiting}
                    onClick={() => {
                      tableAskLoan(session, playerId, false);
                      refresh();
                    }}
                    className="rounded border border-zinc-700 px-1.5 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    Chiedi prestito secco
                  </button>
                  <button
                    type="button"
                    disabled={waiting}
                    onClick={() => {
                      tableAskLoan(session, playerId, true);
                      refresh();
                    }}
                    className="rounded border border-zinc-700 px-1.5 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    Con diritto di riscatto
                  </button>
                </div>
              )}
              {/* v3: la STRUTTURA dell'affare — scambi, recompra, prestito-ritorno, rate */}
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-zinc-800 pt-2 text-xs">
                <span className="font-bold uppercase tracking-wide text-zinc-500">
                  Struttura
                  <Help text="Arricchisci il pacchetto oltre ai contanti: una CONTROPARTITA tecnica (se gli interessa, vale dentro l'offerta — i contanti da mettere scendono), una RECOMPRA a loro favore (ammorbidisce il prezzo; sui giovani può pretenderla LUI), il PRESTITO-RITORNO (lo paghi ma resta lì un anno: sconto), le RATE (1-3 quote annuali, piccolo premio sul prezzo — chi ha bisogno di contanti rifiuta)." />
                </span>
                <select
                  value={nv.structure.swap?.id ?? ''}
                  disabled={waiting}
                  onChange={(e) => {
                    tableSwap(session, playerId, e.target.value === '' ? null : e.target.value);
                    refresh();
                  }}
                  className="max-w-[210px] rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
                  title="contropartita tecnica: un tuo giocatore dentro l'affare"
                >
                  <option value="">nessuno scambio</option>
                  {swapCandidates(session).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.pos} {c.stars}) ~{fmtM(c.value)}
                    </option>
                  ))}
                </select>
                {nv.structure.buyback ? (
                  <span
                    className={`rounded border px-1.5 py-0.5 ${
                      nv.structure.buyback.asked
                        ? 'border-amber-700 text-amber-300'
                        : 'border-zinc-700 text-zinc-300'
                    }`}
                    title={
                      nv.structure.buyback.asked
                        ? 'il presidente la PRETENDE: fa parte dell’accordo'
                        : 'clausola offerta da te: gli ha ammorbidito il prezzo'
                    }
                  >
                    recompra {fmtM(nv.structure.buyback.fee)}
                    {nv.structure.buyback.asked ? ' (pretesa)' : ''}
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={waiting}
                    onClick={() => {
                      tableBuyback(session, playerId);
                      refresh();
                    }}
                    className="rounded border border-zinc-700 px-1.5 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    + recompra
                  </button>
                )}
                {nv.structure.loanBack ? (
                  <span className="rounded border border-zinc-700 px-1.5 py-0.5 text-zinc-300">
                    resta lì 1 anno ✓
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={waiting}
                    onClick={() => {
                      tableLoanBack(session, playerId);
                      refresh();
                    }}
                    className="rounded border border-zinc-700 px-1.5 py-0.5 hover:bg-zinc-800 disabled:opacity-40"
                  >
                    + resta 1 anno
                  </button>
                )}
                <select
                  value={nv.structure.installments}
                  disabled={waiting}
                  onChange={(e) => {
                    tableInstallments(session, playerId, Number(e.target.value));
                    refresh();
                  }}
                  className="rounded border border-zinc-700 bg-zinc-900 px-1.5 py-1"
                  title="pagamento a rate annuali"
                >
                  {[1, 2, 3].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? 'tutto subito' : `${n} rate`}
                    </option>
                  ))}
                </select>
                {nv.structure.swap && (
                  <span className="text-zinc-400">
                    contanti per pareggiare: <b>{fmtM(nv.structure.cashAsk)}</b>
                  </span>
                )}
              </div>
            </>
          )}
          {nv.stage === 'wage' && nv.wageAsk != null && presState === 'closed' && (
            <>
              <div className="mb-2 flex items-center justify-between text-sm">
                <span className="text-zinc-400">
                  Richiesta d'ingaggio:{' '}
                  <b className="text-zinc-100">{fmtM(nv.wageAsk * 52)}/anno</b>
                </span>
                <div className="flex gap-1.5">
                  {[0.85, 0.93].map((f) => (
                    <button
                      key={f}
                      type="button"
                      disabled={waiting}
                      onClick={() => sendWage(Math.round((nv.wageAsk! * f) / 500) * 500)}
                      className="rounded border border-zinc-700 px-2 py-1 text-xs hover:bg-zinc-800 disabled:opacity-40"
                    >
                      {fmtM(Math.round((nv.wageAsk! * f) / 500) * 500 * 52)}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={waiting}
                    onClick={() => sendWage(nv.wageAsk!)}
                    className="rounded px-2 py-1 text-xs font-bold text-zinc-950 disabled:opacity-40"
                    style={{ background: accent }}
                  >
                    Accontenta
                  </button>
                </div>
              </div>
              <div className="flex gap-2">
                <input
                  value={wageInput}
                  onChange={(e) => setWageInput(e.target.value)}
                  onKeyDown={(e) => {
                    const v = parseMoney(wageInput);
                    if (e.key === 'Enter' && v !== null) sendWage((v * 1e6) / 52);
                  }}
                  placeholder="Ingaggio annuo in milioni (es. 2.5)"
                  disabled={waiting}
                  className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm outline-none focus:border-zinc-500 disabled:opacity-50"
                />
                <button
                  type="button"
                  disabled={waiting || parseMoney(wageInput) === null}
                  onClick={() => {
                    const v = parseMoney(wageInput);
                    if (v !== null) sendWage((v * 1e6) / 52);
                  }}
                  className="rounded-lg border border-zinc-600 px-4 py-2 text-sm font-bold hover:bg-zinc-800 disabled:opacity-40"
                >
                  Proponi
                </button>
              </div>
            </>
          )}
          {nv.stage === 'done' && !waiting && (
            <div className="flex items-center justify-between gap-3">
              <div className="text-sm">
                <div className="font-bold text-emerald-400">Accordo totale raggiunto</div>
                <div className="text-xs text-zinc-400">
                  {fmtM(nv.agreedFee ?? 0)} al club · {fmtM((nv.agreedWage ?? 0) * 52)}/anno
                  {nv.commission > 0 ? ` · ${fmtM(nv.commission)} d'agenzia` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDone(closeNegotiation(session, playerId))}
                className="rounded-lg px-5 py-2 font-bold text-zinc-950"
                style={{ background: accent }}
              >
                {nv.windowOpen ? (
                  <>
                    <Ic name="ink_pen" /> Firma ora
                  </>
                ) : (
                  <>
                    <Ic name="handshake" /> Deposita pre-accordo
                  </>
                )}
              </button>
            </div>
          )}
          {nv.stage === 'failed' && !waiting && (
            <button
              type="button"
              onClick={() => {
                closeNegotiation(session, playerId);
                onDone(null);
              }}
              className="w-full rounded-lg bg-zinc-800 py-2 text-sm hover:bg-zinc-700"
            >
              Il tavolo è saltato — archivia
            </button>
          )}
          {(nv.stage === 'fee' || nv.stage === 'wage') && (
            <div className="mt-2 flex items-center justify-center gap-4 text-[11px]">
              <button
                type="button"
                onClick={onPause}
                className="text-zinc-500 hover:text-zinc-300"
                title="il tavolo resta vivo nell'hub Tavoli"
              >
                ⏸ metti in pausa (resta nell'hub)
              </button>
              <button
                type="button"
                onClick={() => {
                  abandonNegotiation(session, playerId);
                  onDone(null);
                }}
                className="text-zinc-600 hover:text-red-400"
              >
                alzati dal tavolo senza accordo
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
