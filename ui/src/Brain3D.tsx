/**
 * LA MENTE DI GIOCO in 3D (MODULE_UI §11-quater): porting del cervello del
 * prototipo utente "bench-lavagna". Nuvola di punti a forma di cervello in 5
 * aree; i tratti sono nodi luminosi (luminosità = quanto è TIPICO di lui, non
 * quanto è bravo), le sinapsi portano impulsi (irregolari se la testa è agitata),
 * la nebbia spegne ciò che non hai osservato.
 *
 * Un solo renderer per istanza, RIUSATO tra un giocatore e l'altro: nella Rosa
 * la scheda cambia a ogni click e i contesti WebGL sono contati.
 */

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { BRAIN_REGIONS, type BrainNode, type BrainView } from './game/brain';

const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) {
    h ^= c.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}
function rnd(seed: number): () => number {
  let s = Math.floor(seed * 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const COLOR_OF = Object.fromEntries(BRAIN_REGIONS.map((r) => [r.id, r.color])) as Record<
  string,
  string
>;

// ------------------------------------------------------------- forma del cervello
function lobeOf(v: THREE.Vector3): string {
  if (v.z > 0.55) return 'visione'; // frontale
  if (Math.abs(v.x) > 0.55 && v.y < 0.08 && v.z > -0.7) return 'carattere'; // temporali
  if (v.z > -0.3) return 'tecnica'; // corteccia motoria
  return 'tattica'; // parietale/occipitale
}

interface Cloud {
  pts: number[];
  col: number[];
  lobes: string[];
}

/** La nuvola è sempre la stessa (seed fisso): si calcola una volta sola. */
let CLOUD: Cloud | null = null;
function cloud(): Cloud {
  if (CLOUD) return CLOUD;
  const r = rnd(0.4242);
  const pts: number[] = [];
  const col: number[] = [];
  const lobes: string[] = [];
  const dim = new THREE.Color('#0b1528');
  const add = (v: THREE.Vector3, lobe: string, color: string) => {
    pts.push(v.x, v.y, v.z);
    const c = new THREE.Color(color).lerp(dim, 0.22);
    col.push(c.r, c.g, c.b);
    lobes.push(lobe);
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4600; i++) {
      const u = r() * 2 - 1;
      const th = r() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const dx = s * Math.cos(th);
      const dy = u;
      const dz = s * Math.sin(th);
      if (dx * side < -0.55) continue; // scissura centrale
      const gyri =
        1 +
        0.075 * Math.sin(dz * 12 + dy * 5 + dx * 3) * Math.sin(dy * 14 - dz * 4) +
        0.035 * Math.sin(dz * 26 + dy * 9);
      const depth = 0.965 + r() * 0.035;
      const v = new THREE.Vector3(
        side * 0.53 + dx * 0.56 * gyri * depth,
        0.12 + dy * 0.72 * gyri * depth,
        dz * 1.12 * gyri * depth,
      );
      if (v.y < -0.42) v.y = -0.42 + (v.y + 0.42) * 0.3; // base appiattita
      if (v.z < -0.55 && v.y < -0.2) continue; // spazio per il cervelletto
      const lobe = lobeOf(v);
      add(v, lobe, COLOR_OF[lobe] ?? '#888');
    }
  }
  for (let i = 0; i < 1600; i++) {
    const u = r() * 2 - 1;
    const th = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const st = 1 + 0.09 * Math.sin(u * 30);
    add(
      new THREE.Vector3(
        s * Math.cos(th) * 0.78,
        -0.52 + u * 0.3 * st,
        -0.72 + s * Math.sin(th) * 0.4 * st,
      ),
      'istinto',
      COLOR_OF.istinto ?? '#e76624',
    );
  }
  for (let i = 0; i < 260; i++) {
    const th = r() * Math.PI * 2;
    const h = r();
    add(
      new THREE.Vector3(
        Math.cos(th) * 0.13,
        -0.55 - h * 0.55,
        -0.32 + Math.sin(th) * 0.13 - h * 0.12,
      ),
      'tronco',
      '#3a4a66',
    );
  }
  CLOUD = { pts, col, lobes };
  return CLOUD;
}

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Ctx {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  glow: THREE.Texture;
  dot: THREE.Texture;
  ray: THREE.Raycaster;
  ptr: THREE.Vector2;
  group: THREE.Group | null;
  nodes: THREE.Sprite[];
  pulses: THREE.Sprite[];
  cloudGeo: THREE.BufferGeometry | null;
  baseCol: Float32Array | null;
  hover: THREE.Sprite | null;
  focus: string | null;
  activity: number;
  nervous: boolean;
  centers: { id: string; label: string; color: string; v: THREE.Vector3 }[];
  t0: number;
}

function disposeGroup(g: THREE.Group, keep: THREE.Texture[]) {
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
      const map = (x as THREE.SpriteMaterial).map;
      if (map && !keep.includes(map)) map.dispose();
      x.dispose();
    }
  });
}

function build(c: Ctx, data: BrainView) {
  if (c.group) {
    c.scene.remove(c.group);
    disposeGroup(c.group, [c.glow, c.dot]);
  }
  const g = new THREE.Group();
  c.group = g;
  c.scene.add(g);
  c.nodes = [];
  c.pulses = [];
  c.hover = null;

  const cl = cloud();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(cl.pts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cl.col, 3));
  c.cloudGeo = geo;
  c.baseCol = Float32Array.from(cl.col);
  g.add(
    new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        size: 0.024,
        vertexColors: true,
        map: c.dot,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        alphaTest: 0.01,
      }),
    ),
  );

  // Nodi: un punto della nuvola nella loro area, spinto un filo all'esterno.
  const byLobe: Record<string, number[]> = {};
  cl.lobes.forEach((l, i) => {
    const arr = byLobe[l] ?? [];
    if (arr.length === 0) byLobe[l] = arr;
    arr.push(i);
  });
  const posOf: Record<string, THREE.Vector3> = {};
  for (const n of data.nodes) {
    const list = byLobe[n.r] ?? [0];
    const idx = list[Math.floor(hash(`${n.id}pos`) * list.length)] ?? 0;
    const v = new THREE.Vector3(cl.pts[idx * 3], cl.pts[idx * 3 + 1], cl.pts[idx * 3 + 2]);
    v.add(v.clone().normalize().multiplyScalar(0.04));
    posOf[n.id] = v;
    const mat = new THREE.SpriteMaterial({
      map: c.glow,
      color: n.known ? (COLOR_OF[n.r] ?? '#fff') : '#8a96a8',
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: n.known ? 0.35 + 0.65 * n.sig : 0.45,
    });
    const s = new THREE.Sprite(mat);
    s.position.copy(v);
    const size = n.known ? 0.12 + n.sig * 0.2 : 0.1;
    s.scale.setScalar(size);
    s.userData = { node: n, base: size, baseOp: mat.opacity };
    g.add(s);
    c.nodes.push(s);
    if (n.known && n.sig > 0.65) {
      const core = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: c.glow,
          color: '#ffffff',
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.8,
        }),
      );
      core.position.copy(v);
      core.scale.setScalar(size * 0.35);
      core.userData = { coreOf: n.r };
      g.add(core);
    }
  }

  // Sinapsi: curve interne colorate dalle due aree, con impulsi.
  const byId = new Map(data.nodes.map((n) => [n.id, n]));
  for (const l of data.links) {
    const a = posOf[l.a];
    const b = posOf[l.b];
    const na = byId.get(l.a);
    const nb = byId.get(l.b);
    if (!a || !b || !na || !nb) continue;
    const mid = a.clone().add(b).multiplyScalar(0.5).multiplyScalar(0.55);
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const pts = curve.getPoints(40);
    const lg = new THREE.BufferGeometry().setFromPoints(pts);
    const ca = new THREE.Color(COLOR_OF[na.r]);
    const cb = new THREE.Color(COLOR_OF[nb.r]);
    const cols: number[] = [];
    pts.forEach((_, i) => {
      const cc = ca.clone().lerp(cb, i / (pts.length - 1));
      cols.push(cc.r, cc.g, cc.b);
    });
    lg.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const line = new THREE.Line(
      lg,
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.25 + l.w * 0.6,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    line.userData = { a: na.r, b: nb.r, baseOp: 0.25 + l.w * 0.6 };
    g.add(line);
    const n = l.w > 0.45 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const p = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: c.glow,
          color: '#ffffff',
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          opacity: 0.9,
        }),
      );
      p.scale.setScalar(0.07);
      p.userData = {
        curve,
        phase: hash(l.a + l.b + k),
        speed: 0.12 + l.w * 0.25,
        a: na.r,
        b: nb.r,
      };
      g.add(p);
      c.pulses.push(p);
    }
  }
  c.activity = data.activity;
  c.nervous = data.nervous;

  // Centri delle aree per le etichette (sempre visibili: il colore non basta).
  c.centers = BRAIN_REGIONS.map((rg) => {
    const idx = (byLobe[rg.id] ?? []).filter(
      (i) => rg.id === 'istinto' || (cl.pts[i * 3] ?? 0) > 0.1,
    );
    const v = new THREE.Vector3();
    for (const i of idx)
      v.add(new THREE.Vector3(cl.pts[i * 3], cl.pts[i * 3 + 1], cl.pts[i * 3 + 2]));
    v.multiplyScalar(1 / Math.max(1, idx.length)).multiplyScalar(1.25);
    if (rg.id === 'istinto') v.y -= 0.18;
    return { id: rg.id, label: rg.label, color: rg.color, v };
  });
  applyFocus(c, c.focus);
}

function applyFocus(c: Ctx, focus: string | null) {
  c.focus = focus;
  if (!c.group || !c.cloudGeo || !c.baseCol) return;
  const on = (r: string) => !focus || r === focus;
  for (const s of c.nodes) {
    const n = s.userData.node as BrainNode;
    (s.material as THREE.SpriteMaterial).opacity = on(n.r) ? (s.userData.baseOp as number) : 0.05;
  }
  for (const o of c.group.children) {
    if ((o as THREE.Line).isLine) {
      (o as THREE.Line<THREE.BufferGeometry, THREE.LineBasicMaterial>).material.opacity =
        on(o.userData.a) || on(o.userData.b) ? (o.userData.baseOp as number) : 0.03;
    }
    if (o.userData.coreOf) o.visible = on(o.userData.coreOf as string);
  }
  const col = c.cloudGeo.getAttribute('color') as THREE.BufferAttribute;
  const lobes = cloud().lobes;
  for (let i = 0; i < lobes.length; i++) {
    const k = on(lobes[i] ?? '') ? 1 : 0.18;
    col.setXYZ(i, c.baseCol[i * 3]! * k, c.baseCol[i * 3 + 1]! * k, c.baseCol[i * 3 + 2]! * k);
  }
  col.needsUpdate = true;
}

const TYP = (s: number) => (s > 0.7 ? 'Molto tipico' : s > 0.4 ? 'Tipico' : 'Occasionale');

export function Brain3D({
  data,
  accent,
  shirt,
  height = 460,
}: {
  data: BrainView;
  accent: string;
  shirt: number | null;
  height?: number;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<Ctx | null>(null);
  const [hover, setHover] = useState<BrainNode | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [noGl, setNoGl] = useState(false);

  // Il renderer nasce UNA volta per istanza e muore con lei.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setNoGl(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement);
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 50);
    camera.position.set(3.45, 1.3, 0.85);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 1.9;
    controls.maxDistance = 6;
    controls.autoRotate = !REDUCED;
    controls.autoRotateSpeed = 0.7;
    controls.target.set(0, -0.05, -0.05);
    controls.addEventListener('start', () => {
      controls.autoRotate = false;
    });
    const glow = canvasTexture(128, (g) => {
      const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      grd.addColorStop(0, 'rgba(255,255,255,1)');
      grd.addColorStop(0.18, 'rgba(255,255,255,.9)');
      grd.addColorStop(0.42, 'rgba(255,255,255,.25)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(0, 0, 128, 128);
    });
    const dot = canvasTexture(32, (g) => {
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(16, 16, 14, 0, 7);
      g.fill();
    });
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2(-9, -9);
    const c: Ctx = {
      renderer,
      scene,
      camera,
      controls,
      glow,
      dot,
      ray,
      ptr,
      group: null,
      nodes: [],
      pulses: [],
      cloudGeo: null,
      baseCol: null,
      hover: null,
      focus: null,
      activity: 0.6,
      nervous: false,
      centers: [],
      t0: performance.now(),
    };
    ctxRef.current = c;
    const onMove = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    };
    const onLeave = () => ptr.set(-9, -9);
    renderer.domElement.addEventListener('pointermove', onMove);
    renderer.domElement.addEventListener('pointerleave', onLeave);
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      // Anche lo STILE del canvas (default di setSize): senza, il canvas si
      // mostrava alla risoluzione interna (× densità dello schermo) e strabordava.
      renderer.setSize(w, h);
      camera.aspect = w / h;
      // Cervello un filo a SINISTRA del centro (feedback utente: usciva a destra)
      // e sollevato sopra la fila dei filtri; zoom che lo tiene intero nel riquadro.
      if (w > 760) camera.setViewOffset(w, h, w * 0.06, h * 0.06, w, h);
      else camera.setViewOffset(w, h, 0, h * 0.06, w, h);
      camera.zoom = w < 600 ? 0.8 : 1;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    renderer.setAnimationLoop((now) => {
      if (!el.offsetParent) return; // vista nascosta: niente lavoro
      const t = (now - c.t0) / 1000;
      controls.update();
      for (const p of c.pulses) {
        const u = p.userData;
        const sp = (u.speed as number) * (0.5 + c.activity);
        const k = REDUCED ? (u.phase as number) : ((u.phase as number) + t * sp) % 1;
        p.position.copy((u.curve as THREE.QuadraticBezierCurve3).getPoint(k));
        const on = !c.focus || u.a === c.focus || u.b === c.focus;
        let op = on ? Math.sin(k * Math.PI) * 0.95 : 0;
        if (c.nervous && !REDUCED)
          op *= 0.35 + 0.65 * (Math.sin(t * 17 + (u.phase as number) * 40) > 0.2 ? 1 : 0.2);
        const m = p.material as THREE.SpriteMaterial;
        m.opacity = op;
        m.color.set(
          c.nervous && Math.sin(t * 3 + (u.phase as number) * 9) > 0.7 ? '#ff8a8a' : '#ffffff',
        );
      }
      if (!REDUCED) {
        c.nodes.forEach((s, i) => {
          if (s !== c.hover)
            s.scale.setScalar((s.userData.base as number) * (1 + 0.06 * Math.sin(t * 2 + i)));
        });
      }
      // Hover sui nodi.
      ray.setFromCamera(ptr, camera);
      const hits = ray.intersectObjects(c.nodes, false);
      const h =
        (hits.find((x) => !c.focus || (x.object.userData.node as BrainNode).r === c.focus)
          ?.object as THREE.Sprite | undefined) ?? null;
      if (h !== c.hover) {
        if (c.hover) c.hover.scale.setScalar(c.hover.userData.base as number);
        c.hover = h;
        el.style.cursor = h ? 'pointer' : 'grab';
        setHover(h ? (h.userData.node as BrainNode) : null);
      }
      const W = el.clientWidth;
      const H = el.clientHeight;
      if (c.hover) {
        c.hover.scale.setScalar((c.hover.userData.base as number) * 1.6);
        const v = c.hover.position.clone().project(camera);
        if (tip.current) {
          tip.current.style.left = `${(v.x * 0.5 + 0.5) * W}px`;
          tip.current.style.top = `${(-v.y * 0.5 + 0.5) * H}px`;
        }
      }
      // Etichette delle aree.
      if (labels.current) {
        const spans = labels.current.children;
        c.centers.forEach((r, i) => {
          const s = spans[i] as HTMLElement | undefined;
          if (!s) return;
          const v = r.v.clone().project(camera);
          const x = Math.max(80, Math.min(W - 80, (v.x * 0.5 + 0.5) * W));
          const y = Math.max(18, Math.min(H - 30, (-v.y * 0.5 + 0.5) * H));
          s.style.left = `${x}px`;
          s.style.top = `${y}px`;
          s.style.opacity = c.focus && c.focus !== r.id ? '0.25' : '1';
        });
      }
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointermove', onMove);
      renderer.domElement.removeEventListener('pointerleave', onLeave);
      controls.dispose();
      if (c.group) disposeGroup(c.group, []);
      glow.dispose();
      dot.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      ctxRef.current = null;
    };
  }, []);

  // Cambio giocatore: si ricostruisce SOLO il gruppo, il renderer resta.
  const sig = JSON.stringify([
    data.playerId,
    data.nodes.map((n) => [n.sig, n.known]),
    data.nervous,
  ]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: la firma JSON è la dipendenza (data cambia identità a ogni render)
  useEffect(() => {
    void sig;
    const c = ctxRef.current;
    if (!c) return;
    setFocus(null);
    c.focus = null;
    build(c, data);
  }, [sig]);

  useEffect(() => {
    const c = ctxRef.current;
    if (c) applyFocus(c, focus);
  }, [focus]);

  const known = data.nodes.filter((n) => n.known).length;
  const regionCount = (id: string) => {
    const ns = data.nodes.filter((n) => n.r === id);
    return `${ns.filter((n) => n.known).length}/${ns.length}`;
  };
  const regionLabel = (id: string) => BRAIN_REGIONS.find((r) => r.id === id)?.label ?? id;

  return (
    <section className="mb-5">
      <div
        ref={stage}
        className="relative overflow-hidden rounded-[22px] border border-zinc-800"
        style={{
          height,
          cursor: 'grab',
          background:
            'radial-gradient(55% 60% at 58% 52%, rgba(90,140,255,.22), transparent 70%), radial-gradient(40% 40% at 20% 85%, rgba(34,166,81,.10), transparent 70%), linear-gradient(180deg,#071022,#03070f)',
        }}
      >
        {noGl && (
          <div className="absolute inset-0 grid place-items-center text-sm text-zinc-500">
            Vista 3D non disponibile su questo dispositivo.
          </div>
        )}
        {/* le etichette delle aree: sempre visibili, il colore non basta */}
        <div ref={labels} className="pointer-events-none absolute inset-0">
          {BRAIN_REGIONS.map((r) => (
            <span
              key={r.id}
              className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border bg-zinc-950/75 px-2 py-0.5 text-[11px] font-bold tracking-wide transition-opacity"
              style={{ borderColor: r.color }}
            >
              {r.label}
            </span>
          ))}
        </div>
        {/* HUD: numero e nome */}
        <div className="absolute left-4 top-4 z-[2] flex max-w-[60%] items-start gap-3 rounded-2xl border border-white/10 bg-zinc-950/55 px-4 py-3 backdrop-blur">
          <span
            className="text-5xl font-black leading-none"
            style={{ color: accent, textShadow: `0 0 24px ${accent}` }}
          >
            {shirt ?? '—'}
          </span>
          <div className="min-w-0">
            <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-400">
              {data.mine ? `${data.clubName} · La mente di gioco` : `Osservato · ${data.clubName}`}
            </span>
            <h2 className="truncate text-2xl font-black uppercase">{data.name}</h2>
            <p className="text-sm text-zinc-400">{data.roleLine}</p>
          </div>
        </div>
        {/* HUD: quanto lo conosci */}
        <div className="absolute right-4 top-4 z-[2] hidden w-56 rounded-2xl border border-white/10 bg-zinc-950/55 px-4 py-3 backdrop-blur sm:block">
          <span className="text-xs text-zinc-400">Quanto lo conosci</span>
          <div className="text-xl font-black">{data.knowledgeLabel}</div>
          <div className="mt-1 h-2 overflow-hidden rounded bg-white/10">
            <i
              className="block h-full"
              style={{
                width: `${Math.round(data.knowledge * 100)}%`,
                background: 'linear-gradient(90deg,#5aa6f5,#cfe4ff)',
                boxShadow: '0 0 12px rgba(90,166,245,.7)',
              }}
            />
          </div>
          <span className="mt-1 block text-[11px] text-zinc-500">
            {data.mine
              ? 'È dei tuoi: lo conosci a fondo.'
              : `Visto ${data.obs} volte. Più lo osservi, più la sua mente si accende.`}
          </span>
        </div>
        {/* tooltip sul nodo */}
        <div
          ref={tip}
          hidden={!hover}
          className="pointer-events-none absolute z-[3] max-w-[260px] rounded-xl border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-2xl"
          style={{ transform: 'translate(-50%, calc(-100% - 16px))' }}
        >
          {hover &&
            (hover.known ? (
              <>
                <b className="block text-base font-black">{hover.label}</b>
                {TYP(hover.sig)} · {regionLabel(hover.r)}
                <br />
                <span className="text-zinc-400">{hover.evidence}</span>
              </>
            ) : (
              <>
                <b className="block text-base font-black">Ancora da scoprire</b>
                Una caratteristica di {regionLabel(hover.r).toLowerCase()} non ancora osservata.
              </>
            ))}
        </div>
        {/* filtro per area */}
        <fieldset
          className="absolute inset-x-4 bottom-4 z-[2] flex flex-wrap gap-2"
          aria-label="Aree della mente"
        >
          {[
            { id: null as string | null, label: 'Tutta la mente', color: '#d6deea' },
            ...BRAIN_REGIONS,
          ].map((r) => (
            <button
              key={r.id ?? 'all'}
              type="button"
              aria-pressed={focus === r.id}
              onClick={() => setFocus(r.id)}
              className="flex items-center gap-2 rounded-full border bg-zinc-950/70 px-3 py-1 text-xs font-semibold backdrop-blur"
              style={{ borderColor: focus === r.id ? r.color : 'rgba(255,255,255,.12)' }}
            >
              <i
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: r.color, boxShadow: `0 0 10px ${r.color}` }}
              />
              {r.label}
              <small className="text-zinc-500">
                {r.id ? regionCount(r.id) : `${known}/${data.nodes.length}`}
              </small>
            </button>
          ))}
        </fieldset>
      </div>
      <p className="mt-2 max-w-[90ch] text-sm text-zinc-500">
        Ogni punto acceso è una caratteristica del suo gioco:{' '}
        <b className="text-zinc-300">più è luminoso, più è tipica di lui</b>, non quanto è bravo. Le
        connessioni sono le combinazioni che usa insieme; gli impulsi mostrano com'è la sua testa in
        questi giorni{data.nervous ? ' — oggi irregolari: è agitato' : ''}.
        {known < data.nodes.length
          ? ` ${data.nodes.length - known} caratteristiche sono ancora spente: lo conosci poco.`
          : ''}
      </p>
    </section>
  );
}
