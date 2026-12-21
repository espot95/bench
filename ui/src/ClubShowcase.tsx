/** La vetrina dei club (MODULE_UI): un club per schermata, identità procedurale, animazioni. */

import { useState } from 'react';
import { CityMap } from './CityMap';
import { Crest } from './Crest';
import type { ClubDossier } from './game';
import { clubIdentity, presidentType } from './identity';

export function ClubShowcase({
  clubs,
  onPick,
}: {
  clubs: ClubDossier[];
  onPick: (i: number) => void;
}) {
  const [i, setI] = useState(0);
  const [dir, setDir] = useState<'left' | 'right'>('right');
  const c = clubs[i]!;
  const id = clubIdentity(c.name, c.reputation, c.league, c.nation);

  const go = (d: number) => {
    setDir(d > 0 ? 'right' : 'left');
    setI((i + d + clubs.length) % clubs.length);
  };

  return (
    <div className="pop-bg anim-in-slow relative min-h-screen overflow-hidden p-6">
      {/* la vernice del club spruzzata sul cemento */}
      <div
        className="pointer-events-none absolute inset-0 transition-[background] duration-700"
        style={{
          background: `radial-gradient(ellipse 45% 40% at 18% 22%, ${id.primary}55, transparent 70%), radial-gradient(ellipse 40% 35% at 88% 92%, ${id.secondary}44, transparent 70%)`,
        }}
      />
      <div className="relative mx-auto max-w-5xl">
        <header className="mb-8 flex items-center justify-between">
          <h1 className="pop-h text-3xl">BENCH</h1>
          <span className="pop-tag text-base text-zinc-300">
            {i + 1} / {clubs.length} · {c.league}
          </span>
        </header>

        <div key={c.name} className={dir === 'right' ? 'animate-slide-r' : 'animate-slide-l'}>
          <div className="grid gap-8 md:grid-cols-[300px_1fr]">
            <div className="flex flex-col items-center gap-5">
              <div
                className="pop-card flex flex-col items-center"
                style={{ transform: 'rotate(-1.5deg)' }}
              >
                <Crest id={id} name={c.name} reputation={c.reputation} />
                <div className="mt-2 text-center">
                  <h2 className="text-[34px] leading-tight">{c.name}</h2>
                  <div className="mx-auto mt-1 flex h-2 w-28 overflow-hidden rounded-full border-2 border-[#141414]">
                    <span className="flex-1" style={{ background: id.primary }} />
                    <span className="flex-1" style={{ background: id.secondary }} />
                  </div>
                  <p className="pop-quote !my-2 !text-[24px]">
                    "{id.nickname}" · {id.city.name}, dal {id.founded}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onPick(c.index)}
                className="pop-btn y animate-pulse-slow !min-h-[54px] !px-6 !text-[20px] whitespace-nowrap"
              >
                Presiedi il {c.name}
              </button>
            </div>

            <div className="space-y-7">
              <div className="pop-card no-tape">
                <p className="leading-relaxed">{id.history}</p>
              </div>
              <div className="pop-card !p-2" style={{ transform: 'rotate(0.4deg)' }}>
                <CityMap id={id} />
              </div>
              <div className="pop-card no-tape grid grid-cols-2 gap-x-8 gap-y-3 text-sm md:grid-cols-3">
                <Info k="Budget mercato" v={`${(c.transferBudget / 1e6).toFixed(0)}M`} />
                <Info k="Cassa" v={`${(c.cash / 1e6).toFixed(0)}M`} />
                <Info k="Stadio" v={`${(c.capacity / 1000).toFixed(0)}k posti`} />
                <Info k="Presidenza uscente" v={c.presidentName} />
                <Info k="Stile della casa" v={presidentType(c.presidentTraits)} />
                <Info k="Allenatore" v={c.coachName} />
              </div>
            </div>
          </div>
        </div>

        <div className="mt-10 flex items-center justify-center gap-6">
          <Nav dir={-1} onClick={() => go(-1)} />
          <span className="pop-tag text-lg">sfoglia i club</span>
          <Nav dir={1} onClick={() => go(1)} />
        </div>
      </div>
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="pop-label">{k}</div>
      <div className="text-[17px] font-semibold text-[#141414]">{v}</div>
    </div>
  );
}

function Nav({ dir, onClick }: { dir: -1 | 1; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={dir < 0 ? 'club precedente' : 'club successivo'}
      className="pop-btn !px-6"
    >
      {/* freccia SVG: mai resa come emoji (◀▶ su Windows diventano emoji blu) */}
      <svg viewBox="0 0 12 12" className="h-4 w-4 fill-[#141414]">
        <title>{dir < 0 ? 'precedente' : 'successivo'}</title>
        {dir < 0 ? <path d="M9 1 L3 6 L9 11 Z" /> : <path d="M3 1 L9 6 L3 11 Z" />}
      </svg>
    </button>
  );
}
