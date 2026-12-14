/**
 * Card-heatmap (MODULE_SCOUTING §7): il campo visto dall'osservatore — sgranata a poche
 * osservazioni, nitida sui tuoi. RESTYLE (richiesta utente, dal prototipo
 * "bench-lavagna"): campo ORIZZONTALE a strisce di taglio, attacco a destra, calore
 * da arancio a giallo su canvas, righe bianche. I dati restano quelli veri
 * (griglia dell'archetipo per i tuoi, griglia osservata per gli altri).
 */

import { useEffect, useRef } from 'react';
import type { HeatView } from './game';

// Campo ORIZZONTALE (richiesta utente), attacco verso destra.
const W = 440;
const H = 340;

/** Intensità [0,1] → colore del prototipo: giallo caldo che vira all'arancio-rosso. */
function paint(t: number): [number, number, number, number] {
  if (t < 0.06) return [0, 0, 0, 0];
  const a = Math.min(0.9, t * 1.15);
  const k = Math.max(0, Math.min(1, (t - 0.35) / 0.65));
  return [255, Math.round(200 - 110 * k), Math.round(60 - 20 * k), Math.round(a * 255)];
}

function draw(canvas: HTMLCanvasElement, grid: number[][]) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  // Il prato a strisce di taglio (verticali, lungo il campo).
  ctx.fillStyle = '#1a6430';
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 12; i++) {
    if (i % 2) {
      ctx.fillStyle = '#1e7035';
      ctx.fillRect((i * W) / 12, 0, W / 12, H);
    }
  }
  // Il calore: campo d'intensità sommando gaussiane, poi colorato.
  const rows = grid.length;
  const cols = grid[0]?.length ?? 0;
  if (rows && cols) {
    const field = new Float32Array(W * H);
    const sx = W / cols; // lunghezza (attacco a destra) = colonne della griglia
    const sy = H / rows; // larghezza del campo = righe della griglia
    const rad = Math.max(sx, sy) * 1.15;
    const r2 = 2 * rad * rad;
    let max = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = grid[r]?.[c] ?? 0;
        if (v <= 0.02) continue;
        const cx = (c + 0.5) * sx;
        const cy = (r + 0.5) * sy;
        const x0 = Math.max(0, Math.floor(cx - rad * 2.2));
        const x1 = Math.min(W - 1, Math.ceil(cx + rad * 2.2));
        const y0 = Math.max(0, Math.floor(cy - rad * 2.2));
        const y1 = Math.min(H - 1, Math.ceil(cy + rad * 2.2));
        for (let y = y0; y <= y1; y++) {
          for (let x = x0; x <= x1; x++) {
            const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
            const i = y * W + x;
            field[i] = (field[i] ?? 0) + v * Math.exp(-d / r2);
            if ((field[i] ?? 0) > max) max = field[i] ?? 0;
          }
        }
      }
    }
    if (max > 0) {
      const heat = ctx.createImageData(W, H);
      for (let i = 0; i < W * H; i++) {
        const [cr, cg, cb, ca] = paint((field[i] ?? 0) / max);
        heat.data[i * 4] = cr;
        heat.data[i * 4 + 1] = cg;
        heat.data[i * 4 + 2] = cb;
        heat.data[i * 4 + 3] = ca;
      }
      // Sopra il prato in trasparenza (putImageData sostituirebbe i pixel).
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      off.getContext('2d')?.putImageData(heat, 0, 0);
      ctx.drawImage(off, 0, 0);
    }
  }
  // Le righe del campo.
  ctx.strokeStyle = 'rgba(255,255,255,.6)';
  ctx.lineWidth = 2;
  ctx.strokeRect(8, 8, W - 16, H - 16);
  ctx.beginPath();
  ctx.moveTo(W / 2, 8);
  ctx.lineTo(W / 2, H - 8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, H / 2, 40, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeRect(8, H * 0.25, 60, H * 0.5);
  ctx.strokeRect(W - 68, H * 0.25, 60, H * 0.5);
}

export function HeatCard({ view, compact = false }: { view: HeatView; compact?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const sig = JSON.stringify(view.grid);
  // biome-ignore lint/correctness/useExhaustiveDependencies: la firma della griglia è la dipendenza
  useEffect(() => {
    void sig;
    if (ref.current) draw(ref.current, view.grid);
  }, [sig]);
  // Conoscenza scarsa: la mappa è sfocata, come la nebbia del prototipo.
  const foggy = view.obs !== null && view.obs < 3;
  return (
    <div className={compact ? 'w-44' : 'w-full max-w-xs'}>
      <div className="relative">
        <canvas
          ref={ref}
          aria-label="Mappa di calore: dove si muove in campo"
          className="block w-full rounded-xl"
          style={{ aspectRatio: '88 / 68', filter: foggy ? 'blur(4px)' : undefined }}
        />
        <span className="pointer-events-none absolute bottom-1 right-2 text-[9px] font-semibold text-white/70">
          attacco →
        </span>
      </div>
      <div className="mt-1.5 text-[11px] leading-tight text-zinc-400">
        <span className="font-semibold text-zinc-200">{view.archetype}</span> · {view.height} cm ·
        baricentro {view.baricentro}
        <div className="text-zinc-500">
          {view.obs === null
            ? 'lo conosci a memoria'
            : view.obs === 0
              ? 'mai osservato: la mappa è un’ipotesi'
              : `vista da ${view.obs} osservazion${view.obs === 1 ? 'e' : 'i'}${foggy ? ' — ancora sfocata' : ''}`}
        </div>
      </div>
    </div>
  );
}
