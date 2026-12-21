/**
 * LAVAGNA PRE-PARTITA — Fase 2 (MODULE_UI §11-quinquies): i pezzi grafici dal
 * prototipo utente "bench-lavagna". Stato del momento a PAROLE (mai un voto),
 * il colore non è mai l'unico segnale.
 */

import { useState } from 'react';
import { Ic } from './Ic';
import {
  type Candidate,
  type FormMark,
  type GameSession,
  LEVELS,
  LEVEL_COLOR,
  READY_KEYS,
  READY_LABEL,
  type Readiness,
  applyViceProposal,
  candidatesFor,
  issuesView,
  matchBarView,
  staffReport,
} from './game';

/** L'anello in quattro spicchi attorno a una pedina (fisico, ritmo, testa, tattica). */
export function readyArcs(r: Readiness, cx: number, cy: number, rad: number, w = 3) {
  const gap = 0.22;
  return READY_KEYS.map((k, i) => {
    const v = r[k];
    if (v === null) return null;
    const a0 = -Math.PI / 2 + (i * Math.PI) / 2 + gap / 2;
    const a1 = a0 + Math.PI / 2 - gap;
    const p = (a: number) =>
      `${(cx + rad * Math.cos(a)).toFixed(2)} ${(cy + rad * Math.sin(a)).toFixed(2)}`;
    return (
      <path
        key={k}
        d={`M${p(a0)} A${rad} ${rad} 0 0 1 ${p(a1)}`}
        fill="none"
        stroke={LEVEL_COLOR[v]}
        strokeWidth={w}
        strokeLinecap="round"
      />
    );
  });
}

/** I quattro stati: titolo, pips colorati e la PAROLA del livello. */
export function ReadyStates({ r }: { r: Readiness }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {READY_KEYS.map((k) => {
        const v = r[k];
        if (v === null) return <div key={k} />;
        return (
          <div key={k} className="grid gap-1">
            <span className="text-[10px] tracking-wide text-zinc-500">{READY_LABEL[k]}</span>
            <span className="flex gap-0.5">
              {[0, 1, 2, 3].map((i) => (
                <i
                  key={i}
                  className="h-1.5 flex-1 rounded-sm"
                  style={{ background: i < v ? LEVEL_COLOR[v] : 'rgba(255,255,255,.1)' }}
                />
              ))}
            </span>
            <span className="whitespace-nowrap text-xs font-bold" style={{ color: LEVEL_COLOR[v] }}>
              {LEVELS[k][v]}
            </span>
          </div>
        );
      })}
    </div>
  );
}

const MARK_STYLE: Record<FormMark, { bg: string; fg: string; ch: string; word: string }> = {
  D: { bg: '#ffd76a', fg: '#04140a', ch: '★', word: 'decisivo' },
  '+': { bg: '#53c556', fg: '#04140a', ch: '+', word: 'buona partita' },
  '=': { bg: '#8a96a8', fg: '#04140a', ch: '=', word: 'partita normale' },
  '-': { bg: '#ef5f60', fg: '#fff', ch: '−', word: 'partita negativa' },
  X: { bg: 'transparent', fg: '#7686a0', ch: '', word: 'non ha giocato' },
};

/** La forma delle ultime 5 di lega, con il tooltip «contro chi». */
export function FormStrip5({ form }: { form: Readiness['form'] }) {
  if (form.length === 0)
    return <span className="text-[11px] text-zinc-600">ancora nessuna partita</span>;
  return (
    <span className="flex gap-1">
      {form.map((f) => {
        const st = MARK_STYLE[f.mark];
        return (
          <i
            key={f.round}
            title={`${f.round}ª contro ${f.vs}: ${st.word}`}
            className="grid h-5 w-5 place-items-center rounded-md text-[11px] font-black not-italic"
            style={{
              background: st.bg,
              color: st.fg,
              border: f.mark === 'X' ? '1.5px dashed rgba(255,255,255,.25)' : undefined,
            }}
          >
            {st.ch}
          </i>
        );
      })}
    </span>
  );
}

/** La barra della partita in testa alla lavagna. */
export function MatchBar({ session, accent }: { session: GameSession; accent: string }) {
  const mb = matchBarView(session);
  if (!mb) return null;
  return (
    <div className="theme-dark pc-glass mb-3 flex flex-wrap items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="rounded-full px-2.5 py-0.5 text-xs font-bold"
            style={{ background: accent, color: '#04140a' }}
          >
            {mb.round}ª giornata · {mb.home ? 'in casa' : 'in trasferta'}
          </span>
          {mb.oppStyle && (
            <span className="text-xs text-zinc-400">il loro allenatore: {mb.oppStyle}</span>
          )}
        </div>
        <div className="mt-1 truncate text-2xl font-black uppercase">
          {mb.home ? 'noi' : mb.opponent} <span className="text-zinc-500">vs</span>{' '}
          {mb.home ? mb.opponent : 'noi'}
        </div>
        <div className="text-xs text-zinc-500">
          loro {mb.oppPos}ª in classifica · noi {mb.myPos}ª
        </div>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1">
          <i
            className="h-2 w-2 rounded-full"
            style={{ background: mb.teamColor, boxShadow: `0 0 10px ${mb.teamColor}` }}
          />
          {mb.teamState}
        </span>
        {(
          [
            [mb.intesa, mb.intesaColor],
            [mb.duels, mb.duelsColor],
          ] as const
        ).map(([text, col]) => (
          <span
            key={text}
            className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1"
          >
            <i
              className="h-2 w-2 rounded-full"
              style={{ background: col, boxShadow: `0 0 10px ${col}` }}
            />
            {text}
          </span>
        ))}
        <span className="flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1">
          <i
            className="h-2 w-2 rounded-full"
            style={{
              background: mb.issues ? '#fbb315' : '#53c556',
              boxShadow: `0 0 10px ${mb.issues ? '#fbb315' : '#53c556'}`,
            }}
          />
          {mb.issues
            ? `${mb.issues} ${mb.issues === 1 ? 'punto debole' : 'punti deboli'}`
            : 'Nessun punto debole'}
        </span>
      </div>
    </div>
  );
}

function CandidateCard({
  c,
  accent,
  comparing,
  onPut,
  onCompare,
  onEnter,
}: {
  c: Candidate;
  accent: string;
  comparing: boolean;
  onPut: () => void;
  onCompare: () => void;
  onEnter?: () => void;
}) {
  const tags: { text: string; cls: string }[] = [];
  if (c.inSlot) tags.push({ text: 'In campo', cls: 'bg-emerald-500 text-black' });
  else if (c.inXi) tags.push({ text: 'Già schierato', cls: 'bg-white/10 text-zinc-300' });
  if (c.ready.unavailable)
    tags.push({ text: 'Non disponibile', cls: 'bg-red-500/20 text-red-300' });
  if (c.ready.risk === 'high')
    tags.push({ text: 'Rischio infortunio', cls: 'bg-red-500/20 text-red-300' });
  else if (c.ready.risk === 'mid')
    tags.push({ text: 'Da gestire', cls: 'bg-amber-500/15 text-amber-300' });
  return (
    <article
      onPointerEnter={onEnter}
      onFocus={onEnter}
      className="grid gap-2.5 rounded-2xl border bg-white/[0.04] p-3 transition-colors"
      style={{
        borderColor: c.inSlot ? accent : comparing ? '#5aa6f5' : 'rgba(255,255,255,.09)',
        boxShadow: c.inSlot ? `0 0 24px -10px ${accent}` : undefined,
      }}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <b className="block truncate">{c.name}</b>
          <span className="text-xs text-zinc-500">{c.age} anni</span>
        </div>
        <div className="flex flex-wrap justify-end gap-1">
          {tags.map((t) => (
            <span
              key={t.text}
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${t.cls}`}
            >
              {t.text}
            </span>
          ))}
        </div>
      </div>
      <ReadyStates r={c.ready} />
      <div className="flex items-center gap-2 text-xs text-zinc-500">
        Ultime 5 <FormStrip5 form={c.ready.form} />
      </div>
      <div className="flex gap-1.5">
        <button
          type="button"
          disabled={c.inSlot || c.inXi || c.ready.unavailable}
          onClick={onPut}
          className="rounded-lg px-3 py-1 text-xs font-bold transition-opacity disabled:opacity-40"
          style={{ background: accent, color: '#04140a' }}
        >
          {c.inSlot ? 'In campo' : 'Schiera qui'}
        </button>
        <button
          type="button"
          aria-pressed={comparing}
          onClick={onCompare}
          className="rounded-lg border border-sky-500/70 px-3 py-1 text-xs font-semibold text-sky-200 hover:bg-sky-500/10"
        >
          {comparing ? 'Togli dal confronto' : 'Confronta'}
        </button>
      </div>
    </article>
  );
}

/** Il pannello dei candidati per la pedina scelta, con il confronto a due. */
export function CandidatesPanel({
  session,
  xiPlayerId,
  accent,
  onSwap,
  onHover,
}: {
  session: GameSession;
  xiPlayerId: string;
  accent: string;
  onSwap: (candidateId: string) => void;
  /** Fase 3: passando su un candidato, la sua colonna olografica sulla plancia. */
  onHover?: (c: Candidate | null) => void;
}) {
  const [cmp, setCmp] = useState<string[]>([]);
  const list = candidatesFor(session, xiPlayerId);
  const pair = cmp.map((id) => list.find((c) => c.id === id)).filter((c): c is Candidate => !!c);
  return (
    <div className="theme-dark pc-glass anim-in mb-3 p-3">
      <div className="pc-h mb-1">Candidati per il ruolo</div>
      <p className="mb-2 text-xs text-zinc-500">
        Dal più abituato al meno abituato a quella posizione. Lo stato è di questa settimana.
      </p>
      {pair.length === 2 && (
        <div className="mb-3 grid grid-cols-[1fr_auto_1fr] items-start gap-2 rounded-2xl border border-sky-500/40 bg-sky-500/10 p-3">
          {pair.map((c, i) => (
            <div key={c.id} className={i === 1 ? 'col-start-3' : ''}>
              <b className="mb-1 block truncate text-sm">{c.name}</b>
              {READY_KEYS.map((k) =>
                c.ready[k] === null ? null : (
                  <div key={k} className="flex justify-between gap-2 text-[11px]">
                    <span className="text-zinc-500">{READY_LABEL[k]}</span>
                    <span
                      className="font-bold"
                      style={{ color: LEVEL_COLOR[c.ready[k] as number] }}
                    >
                      {LEVELS[k][c.ready[k] as number]}
                    </span>
                  </div>
                ),
              )}
              <div className="mt-1">
                <FormStrip5 form={c.ready.form} />
              </div>
            </div>
          ))}
          <span className="col-start-2 row-start-1 self-center text-xl font-black text-sky-200">
            VS
          </span>
        </div>
      )}
      {pair.length === 1 && (
        <p className="mb-2 text-xs text-sky-300">Scegli un secondo giocatore da confrontare.</p>
      )}
      <div
        className="grid max-h-[520px] gap-2 overflow-y-auto pr-1"
        onPointerLeave={() => onHover?.(null)}
      >
        {list.map((c) => (
          <CandidateCard
            onEnter={() => onHover?.(c.inSlot ? null : c)}
            key={c.id}
            c={c}
            accent={accent}
            comparing={cmp.includes(c.id)}
            onPut={() => onSwap(c.id)}
            onCompare={() =>
              setCmp((prev) =>
                prev.includes(c.id) ? prev.filter((x) => x !== c.id) : [...prev, c.id].slice(-2),
              )
            }
          />
        ))}
      </div>
    </div>
  );
}

const LVL_COLOR = { good: '#53c556', warn: '#fbb315', bad: '#ef5f60' } as const;

/** «Come sta la formazione»: i punti deboli, aggiornati a ogni cambio. */
export function DiagnosisPanel({ session }: { session: GameSession }) {
  const lines = issuesView(session);
  return (
    <div className="theme-dark pc-glass mt-3 max-w-[360px] p-3">
      <div className="pc-h mb-2">
        <Ic name="monitor_heart" /> Come sta la formazione
      </div>
      <ul className="grid gap-1.5">
        {lines.map((l) => (
          <li
            key={l.text}
            className="flex gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs leading-snug text-zinc-200"
          >
            <i
              className="mt-1 h-2 w-2 shrink-0 rounded-full"
              style={{ background: LVL_COLOR[l.lvl] }}
              aria-label={l.lvl === 'good' ? 'positivo' : l.lvl === 'warn' ? 'attenzione' : 'grave'}
            />
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StaffHead({
  v,
  color,
}: {
  v: { name: string; role: string; reliability: string; initials: string };
  color: string;
}) {
  return (
    <div className="mb-2 flex items-center gap-2.5">
      <span
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-black text-white"
        style={{ background: color }}
      >
        {v.initials}
      </span>
      <div className="min-w-0">
        <b className="block truncate">{v.name}</b>
        <span className="text-[11px] text-zinc-500">{v.role}</span>{' '}
        <span className="rounded-full bg-white/10 px-2 py-px text-[10px] font-bold text-zinc-300">
          {v.reliability}
        </span>
      </div>
    </div>
  );
}

function Lines({ lines }: { lines: { lvl: 'good' | 'warn' | 'bad'; text: string }[] }) {
  return (
    <ul className="grid gap-1.5">
      {lines.map((l) => (
        <li
          key={l.text}
          className="flex gap-2 rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs leading-snug text-zinc-200"
        >
          <i
            className="mt-1 h-2 w-2 shrink-0 rounded-full"
            style={{ background: LVL_COLOR[l.lvl] }}
          />
          <span>{l.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Lo staff VERO del club: la proposta del vice, il preparatore, i duelli chiave. */
export function StaffCards({
  session,
  onChanged,
  onPreview,
}: {
  session: GameSession;
  onChanged: (msg: string | null) => void;
  /** Passando su un cambio proposto: anteprima olografica sulla plancia. */
  onPreview?: (change: { outId: string; inId: string } | null) => void;
}) {
  const rep = staffReport(session);
  return (
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      <div className="theme-dark pc-glass p-3">
        <StaffHead v={rep.vice} color="#2c6e49" />
        <div className="pc-h mb-2">La mia proposta</div>
        {rep.changes.length === 0 ? (
          <p className="text-xs text-zinc-400">Sono d’accordo con la tua formazione.</p>
        ) : (
          <>
            <ul className="mb-2 grid gap-1.5" onPointerLeave={() => onPreview?.(null)}>
              {rep.changes.map((c) => (
                <li
                  key={c.inId}
                  onPointerEnter={() => onPreview?.({ outId: c.outId, inId: c.inId })}
                  className="rounded-lg bg-white/[0.04] px-2.5 py-1.5 text-xs leading-snug text-zinc-200"
                >
                  <b className="text-amber-200">{c.inName}</b> al posto di {c.outName}. {c.reason}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onChanged(applyViceProposal(session) || null)}
              className="rounded-lg bg-emerald-500 px-3 py-1 text-xs font-bold text-black"
            >
              Applica la proposta
            </button>
            <p className="mt-2 text-[11px] text-zinc-500">
              Il vice vede la bravura meglio di te, ma non sempre: è un consiglio, non la verità.
            </p>
          </>
        )}
      </div>
      <div className="theme-dark pc-glass p-3">
        <StaffHead v={rep.prep} color="#7a1f2b" />
        <div className="pc-h mb-2">Condizione fisica</div>
        <Lines lines={rep.prepLines} />
      </div>
      <div className="theme-dark pc-glass p-3">
        <StaffHead v={rep.vice} color="#1b5fa8" />
        <div className="pc-h mb-2">I duelli chiave</div>
        {rep.duels.length ? (
          <Lines lines={rep.duels} />
        ) : (
          <p className="text-xs text-zinc-400">Nessun avversario che spicca nei duelli.</p>
        )}
      </div>
    </div>
  );
}
