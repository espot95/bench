/**
 * IL MODELLINO (richiesta utente): porting del modulo "bench-stadium" fornito
 * dall'utente via zip — tribune staccate a file con secondo anello, tetti su
 * colonne d'acciaio, campo regolamentare FIFA con reti e bandierine, panchine
 * in plexiglass, cartelloni LED nei colori del club, torri faro a griglia.
 * Adattato ai NOSTRI dati (MODULE_STADIUM §4-quater): 8 settori veri — i 4
 * angoli diventano spalti smussati a 45° — file DERIVATE dai posti del motore,
 * fino a 3 anelli, copertura per settore, materiali giorno/notte.
 * Primitive unite per (parte, materiale): poche draw call.
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------------------------------------------------------------- dimensioni
const PITCH = { L: 105, W: 68, runoffSide: 6.5, runoffEnd: 8.5 } as const;
const HL = PITCH.L / 2;
const HW = PITCH.W / 2;
const SIDE_FRONT = HW + PITCH.runoffSide; // 40.5
const END_FRONT = HL + PITCH.runoffEnd; // 61
const SIDE_LEN = 96; // accorciate rispetto al pilota: gli ANGOLI sono settori veri
const END_LEN = 56;
const SEAT_W = 0.5;
const AISLE_W = 1.2;
const LINE_W = 0.12;
const CONCOURSE = 3;
const MID_BAND = 4.2;
const PROFILE = {
  side: { depth: 0.8, rise: 0.42, h0: 1.2, upperRise: 0.52 },
  end: { depth: 0.75, rise: 0.5, h0: 1.4, upperRise: 0.55 },
} as const;
const ROW_CAPS = [30, 22, 18] as const;

type Vec3 = [number, number, number];
interface Frame {
  t: Vec3;
  yaw: number;
}

/** Orientati sugli ARCHI del catino (principale a +z, curva sud a +x). */
function sectorFrames(): Record<string, { f: Frame; len: number; end: boolean }> {
  const corner = (sx: number, sz: number) => {
    const pEnd: [number, number] = [sx * END_FRONT, sz * (END_LEN / 2)];
    const pSide: [number, number] = [sx * (SIDE_LEN / 2), sz * SIDE_FRONT];
    const len = Math.hypot(pSide[0] - pEnd[0], pSide[1] - pEnd[1]);
    // local x lungo lo smusso (u), local z = (−uz, ux): deve puntare FUORI.
    let ux = (pSide[0] - pEnd[0]) / len;
    let uz = (pSide[1] - pEnd[1]) / len;
    if (-uz * sx + ux * sz < 0) {
      ux = -ux;
      uz = -uz;
    }
    return {
      f: {
        t: [(pEnd[0] + pSide[0]) / 2, 0, (pEnd[1] + pSide[1]) / 2] as Vec3,
        // toWorld: local x → (cos, −sin), quindi cos=ux e sin=−uz.
        yaw: Math.atan2(-uz, ux),
      },
      len,
      end: true,
    };
  };
  return {
    principale: { f: { t: [0, 0, SIDE_FRONT], yaw: 0 }, len: SIDE_LEN, end: false },
    distinti: { f: { t: [0, 0, -SIDE_FRONT], yaw: Math.PI }, len: SIDE_LEN, end: false },
    curvaSud: { f: { t: [END_FRONT, 0, 0], yaw: Math.PI / 2 }, len: END_LEN, end: true },
    curvaNord: { f: { t: [-END_FRONT, 0, 0], yaw: -Math.PI / 2 }, len: END_LEN, end: true },
    angoloSE: corner(1, 1),
    angoloNE: corner(-1, 1),
    angoloSO: corner(1, -1),
    angoloNO: corner(-1, -1),
  };
}

function toWorld(f: Frame, p: Vec3): Vec3 {
  const c = Math.cos(f.yaw);
  const s = Math.sin(f.yaw);
  return [f.t[0] + p[0] * c + p[2] * s, f.t[1] + p[1], f.t[2] - p[0] * s + p[2] * c];
}

// ---------------------------------------------------------------- primitive
type MatKey =
  | 'grassA'
  | 'grassB'
  | 'line'
  | 'seatPrimary'
  | 'seatPrimaryAlt'
  | 'seatSecondary'
  | 'aisle'
  | 'concrete'
  | 'wall'
  | 'roof'
  | 'steel'
  | 'glass'
  | 'dugoutGlass'
  | 'dugoutSeat'
  | 'tunnel'
  | 'net'
  | 'boardPrimary'
  | 'boardSecondary'
  | 'flood';

type Prim =
  | { kind: 'box'; part: string; mat: MatKey; size: Vec3; pos: Vec3; rotX?: number; rotY?: number }
  | { kind: 'cyl'; part: string; mat: MatKey; r: number; h: number; base: Vec3; seg?: number }
  | {
      kind: 'arc';
      part: string;
      mat: MatKey;
      center: [number, number];
      r: number;
      w: number;
      a0: number;
      a1: number;
      seg?: number;
    };

/** Schiarisce/scurisce senza mai far sparire i colori sociali scuri. */
function shade(hex: string, k: number, minL = 0): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  return c.setHSL(hsl.h, hsl.s, Math.min(1, Math.max(minL, hsl.l * k)));
}

export function kitMaterials(
  primary: string,
  secondary: string,
  night: boolean,
): Record<MatKey, THREE.MeshStandardMaterial> {
  const m = (
    color: THREE.ColorRepresentation,
    o: Partial<THREE.MeshStandardMaterialParameters> = {},
  ) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0, ...o });
  return {
    grassA: m(night ? '#1f5e2a' : '#2f8a3a', { roughness: 0.95 }),
    grassB: m(night ? '#1a5324' : '#287a33', { roughness: 0.95 }),
    line: m('#f4f6f2', { roughness: 0.6 }),
    seatPrimary: m(shade(primary, 1.25, 0.26), { roughness: 0.6 }),
    seatPrimaryAlt: m(shade(primary, 1.5, 0.33), { roughness: 0.6 }),
    seatSecondary: m(secondary, { roughness: 0.55 }),
    aisle: m('#a7acb3', { roughness: 0.9 }),
    concrete: m(night ? '#6a7078' : '#cfd3d8', { roughness: 0.9 }),
    wall: m(night ? '#8a8f96' : '#eef0f2', { roughness: 0.7 }),
    roof: m(night ? '#4a5159' : '#e3e7ec', { metalness: 0.6, roughness: 0.35 }),
    steel: m('#3a414b', { metalness: 0.8, roughness: 0.4 }),
    glass: m('#7fb6e6', {
      transparent: true,
      opacity: 0.55,
      metalness: 0.2,
      roughness: 0.1,
      emissive: night ? '#ffedb8' : '#0c1f33',
      emissiveIntensity: night ? 0.7 : 1,
    }),
    dugoutGlass: m('#cfe6ff', {
      transparent: true,
      opacity: 0.35,
      roughness: 0.05,
      side: THREE.DoubleSide,
    }),
    dugoutSeat: m(secondary, { roughness: 0.5 }),
    tunnel: m('#0b0f16', { roughness: 1 }),
    net: m('#ffffff', { transparent: true, opacity: 0.25, side: THREE.DoubleSide }),
    boardPrimary: m(primary, {
      roughness: 0.4,
      emissive: shade(primary, 0.7, 0.2),
      emissiveIntensity: night ? 1.1 : 0.5,
    }),
    boardSecondary: m(secondary, {
      roughness: 0.4,
      emissive: shade(secondary, 0.7, 0.2),
      emissiveIntensity: night ? 1.1 : 0.5,
    }),
    flood: m('#fffff2', {
      roughness: 0.2,
      emissive: '#fffbe8',
      emissiveIntensity: night ? 1.4 : 0.25,
    }),
  };
}

function primGeometry(p: Prim): THREE.BufferGeometry {
  if (p.kind === 'box') {
    const g = new THREE.BoxGeometry(...p.size);
    const e = new THREE.Euler(p.rotX ?? 0, p.rotY ?? 0, 0, 'YXZ');
    const m4 = new THREE.Matrix4().makeRotationFromEuler(e).setPosition(...p.pos);
    return g.applyMatrix4(m4);
  }
  if (p.kind === 'cyl') {
    const g = new THREE.CylinderGeometry(p.r, p.r, p.h, p.seg ?? 16);
    return g.translate(p.base[0], p.base[1] + p.h / 2, p.base[2]);
  }
  const seg = p.seg ?? 48;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = p.a0 + ((p.a1 - p.a0) * i) / seg;
    for (const rr of [p.r - p.w / 2, p.r + p.w / 2]) {
      pos.push(p.center[0] + rr * Math.cos(a), 0.012, p.center[1] + rr * Math.sin(a));
    }
    if (i) {
      const k = 2 * i;
      idx.push(k - 2, k, k - 1, k - 1, k, k + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

/** Fonde le primitive per (parte, materiale) e le aggiunge alla scena. */
function emit(
  scene: THREE.Scene,
  prims: Prim[],
  mats: Record<MatKey, THREE.MeshStandardMaterial>,
): void {
  const buckets = new Map<string, THREE.BufferGeometry[]>();
  for (const p of prims) {
    const key = `${p.part}__${p.mat}`;
    let g = primGeometry(p);
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv');
    const list = buckets.get(key) ?? [];
    if (list.length === 0) buckets.set(key, list);
    list.push(g);
  }
  for (const [key, geoms] of buckets) {
    const merged = mergeGeometries(geoms, false);
    for (const g of geoms) g.dispose();
    if (!merged) continue;
    const mat = mats[key.split('__')[1] as MatKey];
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = key;
    mesh.castShadow = !mat.transparent;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

// ---------------------------------------------------------------- il campo
/**
 * Campo regolamentare: strisce di taglio, righe FIFA (lunetta inclusa), porte
 * con reti, bandierine, panchine in plexiglass e cartelloni LED (opzionali).
 */
export function buildKitPitch(
  scene: THREE.Scene,
  primary: string,
  secondary: string,
  night: boolean,
  opts: { boards?: boolean; dugouts?: boolean } = {},
): void {
  const mats = kitMaterials(primary, secondary, night);
  const prims: Prim[] = [];
  const box = (part: string, mat: MatKey, size: Vec3, pos: Vec3, rotY = 0, rotX = 0) =>
    prims.push({ kind: 'box', part, mat, size, pos, rotY, rotX });
  const cyl = (part: string, mat: MatKey, r: number, h: number, base: Vec3, seg = 16) =>
    prims.push({ kind: 'cyl', part, mat, r, h, base, seg });
  const arc = (cx: number, cz: number, r: number, w: number, a0: number, a1: number, seg = 48) =>
    prims.push({
      kind: 'arc',
      part: 'Pitch_Lines',
      mat: 'line',
      center: [cx, cz],
      r,
      w,
      a0,
      a1,
      seg,
    });

  const fl = PITCH.L + 2 * PITCH.runoffEnd;
  const fw = PITCH.W + 2 * PITCH.runoffSide;
  const nStrips = 18;
  const sw = fl / nStrips;
  for (let i = 0; i < nStrips; i++) {
    box(
      'Pitch_Grass',
      i % 2 ? 'grassB' : 'grassA',
      [sw, 0.1, fw],
      [-fl / 2 + sw * (i + 0.5), -0.04, 0],
    );
  }
  const lx = (x0: number, x1: number, z: number) =>
    box(
      'Pitch_Lines',
      'line',
      [Math.abs(x1 - x0) + LINE_W, 0.02, LINE_W],
      [(x0 + x1) / 2, 0.012, z],
    );
  const lz = (z0: number, z1: number, x: number) =>
    box('Pitch_Lines', 'line', [LINE_W, 0.02, Math.abs(z1 - z0)], [x, 0.012, (z0 + z1) / 2]);
  lx(-HL, HL, -HW);
  lx(-HL, HL, HW);
  lz(-HW, HW, -HL);
  lz(-HW, HW, HL);
  lz(-HW, HW, 0);
  arc(0, 0, 9.15, LINE_W, 0, 2 * Math.PI, 96);
  arc(0, 0, 0.11, 0.22, 0, 2 * Math.PI, 16);
  for (const s of [-1, 1]) {
    const gx = s * HL;
    const pa = gx - s * 16.5;
    const ga = gx - s * 5.5;
    const spot = gx - s * 11;
    lz(-20.16, 20.16, pa);
    lx(gx, pa, -20.16);
    lx(gx, pa, 20.16);
    lz(-9.16, 9.16, ga);
    lx(gx, ga, -9.16);
    lx(gx, ga, 9.16);
    arc(spot, 0, 0.11, 0.22, 0, 2 * Math.PI, 16);
    const th = Math.acos(5.5 / 9.15);
    const base = s > 0 ? Math.PI : 0;
    arc(spot, 0, 9.15, LINE_W, base - th, base + th);
    for (const t of [-1, 1]) {
      const ac = Math.atan2(-t, -s);
      arc(gx, t * HW, 1, LINE_W, ac - Math.PI / 4, ac + Math.PI / 4, 12);
      cyl('Corner_Flags', 'steel', 0.025, 1.5, [gx, 0, t * HW], 8);
      box('Corner_Flags', 'boardSecondary', [0.02, 0.35, 0.45], [gx, 1.32, t * HW + 0.22]);
    }
    const px = gx + s * 0.06;
    const back = gx + s * 2;
    for (const z of [-3.66, 3.66]) cyl('Goals', 'line', 0.06, 2.44, [px, 0, z], 12);
    box('Goals', 'line', [0.12, 0.12, 7.44], [px, 2.44, 0]);
    box('Goals', 'net', [0.02, 2, 7.32], [back, 1, 0]);
    box('Goals', 'net', [2, 0.02, 7.32], [(px + back) / 2, 2.44, 0]);
    for (const z of [-3.66, 3.66]) box('Goals', 'net', [2, 2.44, 0.02], [(px + back) / 2, 1.22, z]);
  }

  if (opts.dugouts !== false) {
    // Panchine davanti alla tribuna PRINCIPALE (+z) + tunnel disegnato a terra.
    for (const [sx, team] of [
      [-1, 'Home'],
      [1, 'Away'],
    ] as const) {
      const cx = sx * 9;
      const zb = HW + 4.6;
      const dep = 2.2;
      const len = 11;
      const h = 2.3;
      const p = `Dugout_${team}`;
      box(p, 'steel', [len, 0.15, dep], [cx, 0.075, zb - dep / 2]);
      box(p, 'dugoutGlass', [len, h, 0.08], [cx, h / 2, zb]);
      for (const e of [-1, 1])
        box(p, 'dugoutGlass', [0.08, h, dep], [cx + (e * len) / 2, h / 2, zb - dep / 2]);
      box(p, 'dugoutGlass', [len + 0.2, 0.08, dep + 0.5], [cx, h, zb - dep / 2 - 0.25]);
      for (const [yy, zz] of [
        [0.45, zb - 0.55],
        [0.75, zb - 1.35],
      ]) {
        box(p, 'dugoutSeat', [len - 0.6, 0.1, 0.5], [cx, yy, zz]);
        box(p, 'dugoutSeat', [len - 0.6, 0.5, 0.08], [cx, yy + 0.3, zz + 0.25]);
      }
    }
  }

  if (opts.boards !== false) {
    // Cartelloni LED nei colori del club, con il varco del tunnel sulla principale.
    const boardsX = (z: number, x0: number, x1: number, gap?: [number, number]) => {
      for (let x = x0, i = 0; x < x1 - 0.1; i++) {
        const w = Math.min(6, x1 - x);
        const mid = x + w / 2;
        if (!(gap && mid > gap[0] && mid < gap[1])) {
          box(
            'AdBoards',
            i % 2 ? 'boardSecondary' : 'boardPrimary',
            [w - 0.05, 0.9, 0.2],
            [mid, 0.45, z],
          );
        }
        x += w;
      }
    };
    boardsX(-(HW + 4), -HL - 3, HL + 3);
    boardsX(HW + 4, -HL - 3, HL + 3, [-22, 22]);
    for (const s of [-1, 1]) {
      for (let z = -30, i = 0; z < 30; z += 6, i++) {
        box(
          'AdBoards',
          i % 2 ? 'boardSecondary' : 'boardPrimary',
          [0.2, 0.9, 5.95],
          [s * (HL + 5), 0.45, z + 3],
        );
      }
    }
  }

  emit(scene, prims, mats);
}

// ---------------------------------------------------------------- le tribune
export interface KitSector {
  seats: number;
  tiers: number;
  covered: boolean;
}

interface RowItem {
  d: number;
  top: number;
  depth: number;
  band: boolean;
  alt: boolean;
}

/** Dai POSTI del motore alle file del modellino (derivato, mai memorizzato). */
function rowsFor(seats: number, tiers: number, perRow: number): number[] {
  const total = Math.max(3, Math.round(seats / Math.max(1, perRow)));
  if (tiers <= 1) return [Math.min(ROW_CAPS[0], total)];
  const lower = Math.min(ROW_CAPS[0], Math.max(10, Math.ceil(total * (tiers === 2 ? 0.58 : 0.45))));
  const upper = Math.min(
    ROW_CAPS[1],
    Math.max(4, Math.ceil((total - lower) * (tiers === 2 ? 1 : 0.55))),
  );
  if (tiers === 2) return [lower, upper];
  return [lower, upper, Math.min(ROW_CAPS[2], Math.max(4, total - lower - upper))];
}

export interface KitMarker {
  id: string;
  x: number;
  y: number;
  z: number;
}

/**
 * Lo stadio a tribune staccate: una per settore del motore (angoli a 45°),
 * tetto su colonne dove il settore è coperto, vetrata hospitality sulla
 * principale a 2+ anelli, torri faro a griglia. Ritorna le ancore di selezione,
 * la quota massima e le POSIZIONI folla per l'instancing del chiamante.
 */
export function buildKitStadium(
  scene: THREE.Scene,
  sectors: Record<string, KitSector>,
  primary: string,
  secondary: string,
  night: boolean,
): { markers: KitMarker[]; maxTop: number; crowd: { v: THREE.Vector3; h: number }[] } {
  const mats = kitMaterials(primary, secondary, night);
  const prims: Prim[] = [];
  const box = (part: string, mat: MatKey, size: Vec3, pos: Vec3, rotY = 0, rotX = 0) =>
    prims.push({ kind: 'box', part, mat, size, pos, rotY, rotX });
  const sbox = (f: Frame, part: string, mat: MatKey, size: Vec3, p: Vec3, rotX = 0) =>
    box(part, mat, size, toWorld(f, p), f.yaw, rotX);
  const scyl = (f: Frame, part: string, mat: MatKey, r: number, h: number, p: Vec3) =>
    prims.push({ kind: 'cyl', part, mat, r, h, base: toWorld(f, p) });

  const frames = sectorFrames();
  const markers: KitMarker[] = [];
  const crowd: { v: THREE.Vector3; h: number }[] = [];
  let maxTop = 0;
  const depthBySide: Record<string, number> = {};

  for (const [sid, spec] of Object.entries(frames)) {
    const sec = sectors[sid];
    const { f, len: L, end } = spec;
    // L'ancora di selezione vive sul prato davanti al settore, anche se vuoto.
    const anchor = toWorld(f, [0, 0, -5.5]);
    markers.push({ id: sid, x: anchor[0], y: 0, z: anchor[2] });
    if (!sec || sec.seats === 0) continue;

    const P = end ? PROFILE.end : PROFILE.side;
    const part = `Stand_${sid}`;
    const nAisles = Math.max(2, Math.floor(L / 14));
    const perRow = Math.floor((L - (nAisles + 1) * AISLE_W) / SEAT_W);
    const tiers = rowsFor(sec.seats, sec.tiers, perRow);

    // Piano delle file su (fino a) 3 anelli, con passerella tra un anello e l'altro.
    const rows: RowItem[] = [];
    let d0 = 0;
    let h0: number = P.h0;
    let lowerBack = 0;
    let lowerTop = 0;
    let glassBand: { d: number; h: number } | null = null;
    tiers.forEach((n, t) => {
      const rise = t === 0 ? P.rise : P.upperRise;
      const mid = Math.floor(n * 0.45);
      for (let r = 0; r < n; r++) {
        rows.push({
          d: d0 + r * P.depth,
          top: h0 + r * rise,
          depth: P.depth,
          band: r === mid,
          alt: r % 2 === 1,
        });
      }
      const back = d0 + n * P.depth;
      const top = h0 + (n - 1) * rise;
      if (t === 0) {
        lowerBack = back;
        lowerTop = top;
      }
      if (t < tiers.length - 1) {
        if (t === 0) glassBand = { d: back + CONCOURSE, h: top + MID_BAND };
        d0 = back + CONCOURSE;
        h0 = top + MID_BAND;
      } else {
        d0 = back;
        h0 = top;
      }
    });
    const back = d0;
    const top = h0;
    depthBySide[sid] = back;
    maxTop = Math.max(maxTop, top);

    // Muretto frontale, pendenze, scalette.
    sbox(f, part, 'wall', [L, P.h0, 0.3], [0, P.h0 / 2, -0.15]);
    for (const r of rows) {
      const mat: MatKey = r.band ? 'seatSecondary' : r.alt ? 'seatPrimaryAlt' : 'seatPrimary';
      const dz = r.d + r.depth / 2;
      sbox(f, part, mat, [L, r.top, r.depth], [0, r.top / 2, dz]);
      for (let k = 0; k <= nAisles; k++) {
        const ax = Math.max(-L / 2 + 0.6, Math.min(L / 2 - 0.6, -L / 2 + k * (L / nAisles)));
        sbox(
          f,
          part,
          'aisle',
          [AISLE_W, r.top + 0.01, r.depth + 0.01],
          [ax, (r.top + 0.01) / 2, dz],
        );
      }
      // Folla: candidati lungo la fila (l'instancing lo fa il chiamante).
      const step = 1.15;
      for (let x = -L / 2 + 1; x < L / 2 - 1; x += step) {
        const w = toWorld(f, [x + ((Math.abs(x * 7.13) % 1) - 0.5) * 0.4, r.top + 0.85, dz]);
        const h = (Math.imul((x * 97) | 0, 2654435761) ^ Math.imul(r.d * 31, 97)) >>> 0;
        crowd.push({ v: new THREE.Vector3(...w), h: h % 100 });
      }
    }
    // Passerella + vetrata hospitality (principale con 2+ anelli).
    if (glassBand !== null) {
      const gb = glassBand as { d: number; h: number };
      sbox(
        f,
        part,
        'concrete',
        [L, lowerTop + 0.4, CONCOURSE],
        [0, (lowerTop + 0.4) / 2, lowerBack + CONCOURSE / 2],
      );
      const glassH = gb.h - lowerTop - 1.0;
      const glass = sid === 'principale';
      sbox(
        f,
        part,
        glass ? 'glass' : 'concrete',
        [L - 4, glassH, 0.2],
        [0, lowerTop + 0.4 + glassH / 2, gb.d - 0.1],
      );
    }
    // Muro di fondo.
    sbox(f, part, 'concrete', [L, top + 2.5, 1], [0, (top + 2.5) / 2, back + 0.5]);
    // Tetto su colonne d'acciaio dove il settore è coperto.
    if (sec.covered) {
      const roofPart = `Roof_${sid}`;
      const dB = back + 0.5;
      const dF = sid === 'principale' ? -4 : -2.5;
      const hB = top + 4.2;
      const hF = top + (sid === 'principale' ? 8.5 : 7);
      const span = dB - dF;
      const ang = Math.atan2(hF - hB, span);
      const lenR = Math.hypot(span, hF - hB);
      const cz = (dB + dF) / 2;
      const cy = (hB + hF) / 2;
      sbox(f, roofPart, 'roof', [L + 2, 0.35, lenR], [0, cy, cz], ang);
      sbox(f, roofPart, 'steel', [L + 2, 0.9, 0.6], [0, hF - 0.3, dF]);
      const nCols = Math.max(3, Math.round(L / 14) + 1);
      for (let k = 0; k < nCols; k++) {
        const x = -L / 2 + (k * L) / (nCols - 1);
        scyl(f, roofPart, 'steel', 0.45, hB, [x, 0, dB]);
        sbox(f, roofPart, 'steel', [0.35, 0.9, lenR], [x, cy - 0.6, cz], ang);
      }
      maxTop = Math.max(maxTop, hF);
    }
    // Tunnel giocatori sotto la principale.
    if (sid === 'principale') {
      sbox(f, part, 'tunnel', [5, 3, 0.4], [0, 1.5, -0.32]);
      sbox(f, part, 'concrete', [7, 0.6, 3.5], [0, 3.3, -1.75]);
    }
  }

  // Torri faro a griglia 4×3, dietro gli angoli, inclinate sul campo.
  const flood = (sx: number, sz: number) => {
    const dEnd = Math.max(depthBySide[sx > 0 ? 'curvaSud' : 'curvaNord'] ?? 8, 8);
    const dSide = Math.max(depthBySide[sz > 0 ? 'principale' : 'distinti'] ?? 8, 8);
    const px = sx * (END_FRONT + dEnd + 7);
    const pz = sz * (SIDE_FRONT + dSide + 7);
    const H = 46;
    prims.push({
      kind: 'cyl',
      part: 'Floodlights',
      mat: 'steel',
      r: 0.8,
      h: H,
      base: [px, 0, pz],
      seg: 12,
    });
    const yaw = Math.atan2(-px, -pz);
    const tilt = 0.55;
    const head: Frame = { t: [px, H, pz], yaw };
    const local = (p: Vec3): Vec3 => {
      const c = Math.cos(tilt);
      const s = Math.sin(tilt);
      return toWorld(head, [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c]);
    };
    box('Floodlights', 'steel', [11, 7, 0.8], local([0, 0, -0.35]), yaw, tilt);
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        box(
          'Floodlights',
          'flood',
          [2.2, 1.8, 0.2],
          local([-3.9 + i * 2.6, -2.2 + j * 2.2, 0.15]),
          yaw,
          tilt,
        );
      }
    }
  };
  flood(-1, -1);
  flood(-1, 1);
  flood(1, -1);
  flood(1, 1);

  emit(scene, prims, mats);
  return { markers, maxTop, crowd };
}
