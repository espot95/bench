/**
 * LA PLANCIA DI LUCE (MODULE_UI §11-sexies): porting di pitch3d.js dal prototipo
 * utente "bench-lavagna". Il campo è una lastra di vetro con le righe luminose;
 * ogni titolare è una COLONNA DI LUCE alta quanto è pronto, con 4 anelli (fisico,
 * ritmo, testa, tattica); l'intesa corre sulle sinapsi con impulsi (ambra a
 * scatti se fragile); le minacce sono zone rosse col tubo del duello e, se il
 * duello è a rischio, la scia fino alla nostra porta. Si LEGGE, non si edita:
 * l'editor resta la lavagna 2D. Un renderer per istanza, distrutto alla chiusura.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { IntesaLink, PlanciaSlot, Threat } from './game';

const REDUCED =
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const LV = ['#ef5f60', '#f18a59', '#fbb315', '#a6d96a', '#53c556'];
const FW = 6.8;
const FL = 10.5;
const KEYS = ['fisico', 'ritmo', 'testa', 'tattica'] as const;
type CamName = 'porta' | 'alto' | 'panchina';
// Viste che inquadrano il campo INTERO (feedback utente: troppo grande).
const CAMS: Record<CamName, { pos: [number, number, number]; target: [number, number, number] }> = {
  porta: { pos: [0, 12.5, 12.8], target: [0, 0, -0.3] },
  alto: { pos: [0, 18, 0.9], target: [0, 0, 0] },
  panchina: { pos: [13.5, 7.5, 2.4], target: [0, 0, -0.2] },
};

const toWorld = (x: number, y: number) =>
  new THREE.Vector3(((x - 50) / 100) * FW, 0, ((y - 50) / 100) * FL);
const easeBack = (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2;
const avg = (r: PlanciaSlot['ready']) => {
  const v = KEYS.map((k) => r[k]).filter((x): x is number => x !== null);
  return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
};

function canvasTex(
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const glowTex = () =>
  canvasTex(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.25, 'rgba(255,255,255,.55)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
const ringTex = () =>
  canvasTex(256, 256, (g) => {
    const r = g.createRadialGradient(128, 128, 60, 128, 128, 128);
    r.addColorStop(0, 'rgba(255,255,255,0)');
    r.addColorStop(0.55, 'rgba(255,255,255,.08)');
    r.addColorStop(0.78, 'rgba(255,255,255,.9)');
    r.addColorStop(0.86, 'rgba(255,255,255,.25)');
    r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 256, 256);
  });
const dashTex = () =>
  canvasTex(256, 256, (g) => {
    g.strokeStyle = '#fff';
    g.lineWidth = 7;
    g.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      g.beginPath();
      g.arc(128, 128, 112, a, a + 0.13);
      g.stroke();
    }
  });

function pitchTex() {
  const PX = 160;
  const W = Math.round((FW + 0.8) * PX);
  const H = Math.round((FL + 0.8) * PX);
  const M = 0.4 * PX;
  return canvasTex(W, H, (g) => {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#0d0b1c');
    bg.addColorStop(0.5, '#06111f');
    bg.addColorStop(1, '#061a1c');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 12; i++)
      if (i % 2) {
        g.fillStyle = 'rgba(90,166,245,.035)';
        g.fillRect(M, M + (i * (H - 2 * M)) / 12, W - 2 * M, (H - 2 * M) / 12);
      }
    g.fillStyle = 'rgba(140,190,255,.10)';
    for (let y = M; y < H - M; y += 40) for (let x = M; x < W - M; x += 40) g.fillRect(x, y, 2, 2);
    const tint = g.createLinearGradient(0, 0, 0, H);
    tint.addColorStop(0, 'rgba(239,95,96,.10)');
    tint.addColorStop(0.45, 'rgba(0,0,0,0)');
    tint.addColorStop(0.55, 'rgba(0,0,0,0)');
    tint.addColorStop(1, 'rgba(34,166,81,.10)');
    g.fillStyle = tint;
    g.fillRect(0, 0, W, H);
    const fx = M;
    const fy = M;
    const fw = W - 2 * M;
    const fh = H - 2 * M;
    const u = fw / 68;
    const lines = () => {
      g.beginPath();
      g.rect(fx, fy, fw, fh);
      g.moveTo(fx, fy + fh / 2);
      g.lineTo(fx + fw, fy + fh / 2);
      g.moveTo(fx + fw / 2 + 9.15 * u, fy + fh / 2);
      g.arc(fx + fw / 2, fy + fh / 2, 9.15 * u, 0, Math.PI * 2);
      for (const top of [true, false]) {
        const y0 = top ? fy : fy + fh;
        const sgn = top ? 1 : -1;
        const R = 9.15 * u;
        g.rect(fx + fw / 2 - 20.15 * u, top ? y0 : y0 - 16.5 * u, 40.3 * u, 16.5 * u);
        g.rect(fx + fw / 2 - 9.16 * u, top ? y0 : y0 - 5.5 * u, 18.32 * u, 5.5 * u);
        const py = y0 + sgn * 11 * u;
        const da = Math.acos(5.5 / 9.15);
        const a0 = top ? Math.PI / 2 - da : -Math.PI / 2 - da;
        g.moveTo(fx + fw / 2 + Math.cos(a0) * R, py + Math.sin(a0) * R);
        g.arc(fx + fw / 2, py, R, a0, a0 + 2 * da);
      }
      g.stroke();
    };
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(90,166,245,.55)';
    g.lineWidth = 9;
    g.shadowColor = '#5aa6f5';
    g.shadowBlur = 40;
    lines();
    g.strokeStyle = 'rgba(225,240,255,.95)';
    g.lineWidth = 3;
    g.shadowBlur = 8;
    lines();
  });
}

const beamMat = (color: THREE.Color, ghost = 0) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: color },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uGhost: { value: ghost },
    },
    vertexShader:
      'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: `uniform vec3 uColor; uniform float uOpacity, uTime, uGhost; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        float rim = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float fade = pow(1. - vUv.y, 1.15);
        float scan = .78 + .22 * sin(vUv.y * 70. - uTime * 5.);
        float a = (0.22 + rim * 0.9) * fade * scan * uOpacity;
        if (uGhost > .5) { a *= (.55 + .45 * step(.5, fract(vUv.y * 22. - uTime * 2.))) * (.8 + .2 * sin(uTime * 31.)); }
        gl_FragColor = vec4(uColor * (1. + rim), a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
const addMat = (color: THREE.ColorRepresentation, opacity = 1, map: THREE.Texture | null = null) =>
  new THREE.MeshBasicMaterial({
    color,
    opacity,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    map,
    toneMapped: false,
    side: THREE.DoubleSide,
  });

interface Totem {
  g: THREE.Group;
  h: number;
  beam: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>;
  rings: { r: THREE.Mesh; gl: THREE.Sprite; v: number | null }[];
  halo: THREE.Mesh;
  hit: THREE.Mesh;
  col: THREE.Color;
  rise: number;
  born: number;
  delay: number;
  key: string;
}

interface Ctx {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  glow: THREE.Texture;
  ring: THREE.Texture;
  dash: THREE.Texture;
  dyn: THREE.Group;
  totems: Map<string, Totem>;
  links: {
    g: THREE.Group;
    curve: THREE.QuadraticBezierCurve3;
    pulses: { p: THREE.Sprite; ph: number }[];
    weak: boolean;
    speed: number;
    a: string;
    b: string;
    c: number;
    /** Fra le 3 coppie più fragili: visibile anche senza selezione. */
    worst: boolean;
  }[];
  threats: {
    g: THREE.Group;
    heat: THREE.Mesh;
    gem: THREE.Mesh;
    gg: THREE.Sprite;
    P: THREE.Vector3;
    dp: { p: THREE.Sprite; ph: number }[];
    duel: THREE.QuadraticBezierCurve3;
    stream: { path: THREE.CatmullRomCurve3; geo: THREE.BufferGeometry; N: number } | null;
    i: number;
  }[];
  ripples: { m: THREE.Mesh; t0: number; dur: number; max: number }[];
  ghost: Totem | null;
  ghostFor: string | null;
  selRing: THREE.Mesh | null;
  lastWave: number;
  camTo: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
  sel: string | null;
  hover: string | null;
  ray: THREE.Raycaster;
  ptr: THREE.Vector2;
  t0: number;
  last: number;
  first: boolean;
}

function sprite(c: Ctx, color: THREE.ColorRepresentation, size: number, opacity = 1) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: c.glow,
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

function disposeObj(c: Ctx, o: THREE.Object3D) {
  o.traverse((x) => {
    const m = x as THREE.Mesh;
    m.geometry?.dispose();
    const mat = m.material as THREE.Material | undefined;
    if (mat) mat.dispose();
  });
  void c;
}

function makeTotem(c: Ctx, ready: PlanciaSlot['ready'], ghost = false): Totem {
  const g = new THREE.Group();
  const m = avg(ready);
  const h = 0.55 + (m / 4) * 1.05;
  const col = new THREE.Color(LV[Math.round(m)]).lerp(new THREE.Color('#ffffff'), 0.25);
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.13, h, 32, 1, true),
    beamMat(col, ghost ? 1 : 0),
  );
  beam.position.y = h / 2;
  g.add(beam);
  const core = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.03, h * 0.92, 8, 1, true),
    addMat('#ffffff', ghost ? 0.2 : 0.4),
  );
  core.position.y = h * 0.46;
  g.add(core);
  const rings = KEYS.map((k, i) => {
    const v = ready[k];
    const rc = v !== null ? (LV[v] ?? '#56657e') : '#56657e';
    const r = new THREE.Mesh(
      new THREE.TorusGeometry(0.19, ghost ? 0.009 : 0.017, 10, 64),
      addMat(rc, v !== null ? 1 : 0.35),
    );
    r.rotation.x = Math.PI / 2;
    r.position.y = h * (0.16 + i * 0.2);
    g.add(r);
    const gl = sprite(c, rc, v !== null ? 0.42 + v * 0.05 : 0.25, ghost ? 0.18 : 0.3);
    gl.position.y = r.position.y;
    g.add(gl);
    return { r, gl, v };
  });
  const cap = sprite(c, '#ffffff', 0.3, ghost ? 0.5 : 0.75);
  cap.position.y = h;
  g.add(cap);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(col, 0.8, c.ring));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.012;
  g.add(halo);
  const hit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.36, h + 0.3, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  );
  hit.position.y = (h + 0.3) / 2;
  g.add(hit);
  return {
    g,
    h,
    beam,
    rings,
    halo,
    hit,
    col,
    rise: ghost ? 1 : 0,
    born: performance.now(),
    delay: 0,
    key: '',
  };
}

function ripple(
  c: Ctx,
  p: THREE.Vector3,
  col: THREE.ColorRepresentation,
  t0: number,
  dur: number,
  max: number,
) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), addMat(col, 0.9, c.ring));
  m.rotation.x = -Math.PI / 2;
  m.position.copy(p).setY(0.02);
  c.dyn.add(m);
  c.ripples.push({ m, t0, dur, max });
}

export interface Pitch3DProps {
  slots: PlanciaSlot[];
  links: IntesaLink[];
  threats: Threat[];
  sel: string | null;
  ghost: { slot: string; ready: PlanciaSlot['ready']; label: string } | null;
  onPick: (playerId: string) => void;
  height?: number;
}

export function Pitch3D({ slots, links, threats, sel, ghost, onPick, height = 600 }: Pitch3DProps) {
  const stage = useRef<HTMLDivElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const ctxRef = useRef<Ctx | null>(null);
  const dataRef = useRef({ slots, links, threats, sel, ghost, onPick });
  dataRef.current = { slots, links, threats, sel, ghost, onPick };

  // Il renderer nasce con la plancia e muore con lei.
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    } catch {
      el.dataset.nogl = '1';
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.position = 'absolute';
    renderer.domElement.style.inset = '0';
    el.prepend(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#030812');
    scene.fog = new THREE.Fog('#030812', 16, 30);
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 80);
    camera.position.set(...CAMS.porta.pos);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 6;
    controls.maxDistance = 20;
    controls.maxPolarAngle = 1.38;
    controls.target.set(...CAMS.porta.target);
    const c: Ctx = {
      renderer,
      scene,
      camera,
      controls,
      glow: glowTex(),
      ring: ringTex(),
      dash: dashTex(),
      dyn: new THREE.Group(),
      totems: new Map(),
      links: [],
      threats: [],
      ripples: [],
      ghost: null,
      ghostFor: null,
      selRing: null,
      lastWave: 0,
      camTo: null,
      sel: null,
      hover: null,
      ray: new THREE.Raycaster(),
      ptr: new THREE.Vector2(-9, -9),
      t0: performance.now(),
      last: performance.now(),
      first: true,
    };
    ctxRef.current = c;

    // La lastra di vetro, le porte, il pulviscolo.
    const tex = pitchTex();
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(FW + 0.8, FL + 0.8),
      new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }),
    );
    plane.rotation.x = -Math.PI / 2;
    scene.add(plane);
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(FW + 0.8, 0.32, FL + 0.8),
      new THREE.MeshBasicMaterial({ color: '#07142a' }),
    );
    slab.position.y = -0.165;
    scene.add(slab);
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(slab.geometry),
      new THREE.LineBasicMaterial({
        color: '#5aa6f5',
        transparent: true,
        opacity: 0.55,
        toneMapped: false,
      }),
    );
    edges.position.copy(slab.position);
    scene.add(edges);
    const under = new THREE.Mesh(new THREE.PlaneGeometry(22, 26), addMat('#2a5bd7', 0.28, c.glow));
    under.rotation.x = -Math.PI / 2;
    under.position.y = -0.4;
    scene.add(under);
    for (const [z, col] of [
      [FL / 2, '#cfe6ff'],
      [-FL / 2, '#ff6b6b'],
    ] as const) {
      const pts = [
        [-0.37, 0, z],
        [-0.37, 0.24, z],
        [0.37, 0.24, z],
        [0.37, 0, z],
      ].map((p) => new THREE.Vector3(p[0], p[1], p[2]));
      scene.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: col, toneMapped: false }),
        ),
      );
      const gs = sprite(c, col, 1.6, 0.35);
      gs.position.set(0, 0.12, z);
      scene.add(gs);
    }
    const nDust = REDUCED ? 0 : 520;
    const dpos = new Float32Array(nDust * 3);
    for (let i = 0; i < nDust; i++) {
      // Pulviscolo da hash: niente Math.random nemmeno nella grafica.
      const hx = ((i * 2654435761) >>> 0) / 4294967296;
      const hy = ((i * 1597334677) >>> 0) / 4294967296;
      const hz = ((i * 3812015801) >>> 0) / 4294967296;
      dpos[i * 3] = (hx - 0.5) * (FW + 3);
      dpos[i * 3 + 1] = hy * 4;
      dpos[i * 3 + 2] = (hz - 0.5) * (FL + 3);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dpos, 3));
    const dust = new THREE.Points(
      dg,
      new THREE.PointsMaterial({
        size: 0.035,
        map: c.glow,
        color: '#9cc4ff',
        transparent: true,
        opacity: 0.45,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    scene.add(dust);
    scene.add(c.dyn);

    // Puntatore: hover e click sulle colonne (senza trascinare).
    const ndc = (e: PointerEvent) => {
      const r = renderer.domElement.getBoundingClientRect();
      return new THREE.Vector2(
        ((e.clientX - r.left) / r.width) * 2 - 1,
        -((e.clientY - r.top) / r.height) * 2 + 1,
      );
    };
    let down: { x: number; y: number } | null = null;
    const pick = (): string | null => {
      c.ray.setFromCamera(c.ptr, camera);
      const hits = c.ray.intersectObjects(
        [...c.totems.values()].map((t) => t.hit),
        false,
      );
      if (!hits.length) return null;
      for (const [id, t] of c.totems) if (t.hit === hits[0]!.object) return id;
      return null;
    };
    const onMove = (e: PointerEvent) => c.ptr.copy(ndc(e));
    const onLeave = () => c.ptr.set(-9, -9);
    const onDown = (e: PointerEvent) => {
      down = { x: e.clientX, y: e.clientY };
      c.camTo = null;
    };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      c.ptr.copy(ndc(e));
      const id = pick();
      if (id) dataRef.current.onPick(id);
    };
    const dom = renderer.domElement;
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerleave', onLeave);
    dom.addEventListener('pointerdown', onDown);
    dom.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!w || !h) return;
      // Anche lo STILE del canvas (default di setSize): senza, il canvas si
      // mostrava alla risoluzione interna (× densità dello schermo), il campo
      // usciva dal riquadro e le etichette non stavano sulle colonne.
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.fov = w / h < 0.8 ? 52 : 40;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const P = (v: THREE.Vector3): [number, number, number] => {
      const p = v.clone().project(camera);
      return [((p.x + 1) / 2) * el.clientWidth, ((-p.y + 1) / 2) * el.clientHeight, p.z];
    };

    renderer.setAnimationLoop((now) => {
      if (!el.offsetParent) return;
      const t = (now - c.t0) / 1000;
      c.last = now;
      if (c.camTo) {
        camera.position.lerp(c.camTo.pos, 0.07);
        controls.target.lerp(c.camTo.target, 0.07);
        if (camera.position.distanceTo(c.camTo.pos) < 0.02) c.camTo = null;
      }
      controls.update();
      const hov = c.ptr.x > -5 ? pick() : null;
      if (hov !== c.hover) {
        c.hover = hov;
        el.style.cursor = hov ? 'pointer' : 'grab';
      }
      for (const [id, tt] of c.totems) {
        if (tt.rise < 1) {
          const k = Math.max(0, (now - tt.born) / 1000 - tt.delay) / 0.85;
          tt.rise = Math.min(1, k);
        }
        tt.g.scale.set(1, Math.max(0.001, easeBack(tt.rise)), 1);
        const isSel = id === c.sel;
        const dim = c.ghost && c.ghostFor === id;
        tt.beam.material.uniforms.uTime!.value = t;
        tt.beam.material.uniforms.uOpacity!.value =
          (dim ? 0.18 : isSel ? 1.5 : id === c.hover ? 1.25 : 1) * Math.min(1, tt.rise * 2);
        tt.rings.forEach((r, i) => {
          (r.r.material as THREE.MeshBasicMaterial).opacity = dim
            ? 0.15
            : r.v === null
              ? 0.35
              : 0.95;
          const crit = r.v !== null && r.v <= 1;
          (r.gl.material as THREE.SpriteMaterial).opacity =
            (dim ? 0.06 : 0.3) *
            (crit && !REDUCED ? 0.6 + 0.6 * Math.abs(Math.sin(t * 3.2 + i)) : 1);
          if (!REDUCED) r.r.rotation.z = t * (0.4 + i * 0.15);
        });
        (tt.halo.material as THREE.MeshBasicMaterial).opacity =
          (isSel ? 1 : 0.55) * (REDUCED ? 1 : 0.8 + 0.2 * Math.sin(t * 2 + tt.g.position.x));
        tt.halo.scale.setScalar(isSel ? 1.25 + 0.08 * Math.sin(t * 3) : 1);
      }
      // Anello di selezione e onde periodiche.
      const st = c.sel ? c.totems.get(c.sel) : undefined;
      if (st) {
        if (!c.selRing) {
          c.selRing = new THREE.Mesh(
            new THREE.PlaneGeometry(1.35, 1.35),
            addMat('#ffffff', 0.85, c.dash),
          );
          c.selRing.rotation.x = -Math.PI / 2;
          scene.add(c.selRing);
        }
        c.selRing.visible = true;
        c.selRing.position.copy(st.g.position).setY(0.02);
        c.selRing.rotation.z = -t * 0.6;
        if (!REDUCED && now - c.lastWave > 1700) {
          c.lastWave = now;
          ripple(c, st.g.position, '#d9f0ff', now, 1500, 2.6);
        }
      } else if (c.selRing) c.selRing.visible = false;
      if (c.ghost) {
        c.ghost.beam.material.uniforms.uTime!.value = t;
        c.ghost.g.position.y = 0.02 * Math.sin(t * 9);
      }
      for (const L of c.links) {
        const touch = c.sel && (L.a === c.sel || L.b === c.sel);
        // Leggibilità (feedback utente): con una selezione solo le SUE intese;
        // senza, le intese solide e le 3 coppie più fragili.
        L.g.visible = c.sel ? !!touch : !L.weak || L.worst;
        if (!L.g.visible) continue;
        for (const o of L.g.children)
          if ((o as THREE.Mesh).isMesh)
            ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity =
              (L.weak ? 0.55 : 0.2 + L.c * 0.5) * (touch ? 1.6 : 1);
        for (const p of L.pulses) {
          const k = REDUCED ? p.ph : (p.ph + t * L.speed) % 1;
          p.p.position.copy(L.curve.getPoint(k));
          let op = Math.sin(k * Math.PI);
          if (L.weak && !REDUCED) op *= Math.sin(t * 13 + p.ph * 50) > 0.1 ? 1 : 0.1;
          (p.p.material as THREE.SpriteMaterial).opacity = op;
        }
      }
      for (const T of c.threats) {
        T.gem.rotation.y = t * 1.2;
        T.gem.rotation.x = t * 0.7;
        T.gem.position.y = 0.62 + 0.06 * Math.sin(t * 2 + T.i);
        T.gg.position.y = T.gem.position.y;
        (T.heat.material as THREE.MeshBasicMaterial).opacity =
          (REDUCED ? 0.4 : 0.3 + 0.2 * Math.sin(t * 2.4 + T.i)) * (T.stream ? 1.3 : 1);
        for (const dp of T.dp) {
          const k = REDUCED ? dp.ph : (dp.ph + t * 0.45) % 1;
          dp.p.position.copy(T.duel.getPoint(k));
          (dp.p.material as THREE.SpriteMaterial).opacity = Math.sin(k * Math.PI);
        }
        if (T.stream) {
          const a = T.stream.geo.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i < T.stream.N; i++) {
            const k = REDUCED ? i / T.stream.N : (i / T.stream.N + t * 0.12) % 1;
            const p = T.stream.path.getPoint(k);
            a.setXYZ(
              i,
              p.x + Math.sin(i * 7.1 + t * 2) * 0.06,
              p.y + Math.abs(Math.sin(i * 3.3 + t * 3)) * 0.08,
              p.z,
            );
          }
          a.needsUpdate = true;
        }
      }
      c.ripples = c.ripples.filter((R) => {
        const k = (now - R.t0) / R.dur;
        if (k < 0) {
          R.m.visible = false;
          return true;
        }
        R.m.visible = true;
        if (k >= 1) {
          c.dyn.remove(R.m);
          disposeObj(c, R.m);
          return false;
        }
        R.m.scale.setScalar(0.4 + k * R.max);
        (R.m.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
        return true;
      });
      if (!REDUCED) {
        const a = dust.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < a.count; i++) {
          let y = a.getY(i) + 0.002;
          if (y > 4) y = 0;
          a.setY(i, y);
        }
        a.needsUpdate = true;
      }
      // Etichette HTML sopra le colonne (sono bottoni: si cliccano anche loro).
      const lab = labels.current;
      if (lab) {
        for (const node of Array.from(lab.children) as HTMLElement[]) {
          const id = node.dataset.slot;
          const th = node.dataset.threat;
          if (id) {
            const tt = c.totems.get(id);
            if (!tt) continue;
            const [x, y, z] = P(
              tt.g.position.clone().setY(tt.h * easeBack(Math.max(0.001, tt.rise)) + 0.32),
            );
            node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,-100%)`;
            node.style.zIndex = String(100 + Math.round((1 - z) * 1000));
            node.style.opacity = tt.rise > 0.3 ? '1' : '0';
            node.classList.toggle('ring-2', id === c.hover);
          } else if (th !== undefined) {
            const T = c.threats[Number(th)];
            if (!T) continue;
            const [x, y] = P(T.P.clone().setY(0));
            node.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0) translate(-50%,14px)`;
          } else if (node.dataset.ghost !== undefined && c.ghost) {
            const [x, y] = P(c.ghost.g.position.clone().setY(c.ghost.h + 0.3));
            node.style.transform = `translate3d(${x.toFixed(1)}px,${(y - 46).toFixed(1)}px,0) translate(-50%,-100%)`;
          }
        }
      }
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      ro.disconnect();
      dom.removeEventListener('pointermove', onMove);
      dom.removeEventListener('pointerleave', onLeave);
      dom.removeEventListener('pointerdown', onDown);
      dom.removeEventListener('pointerup', onUp);
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        for (const x of Array.isArray(mat) ? mat : mat ? [mat] : []) {
          (x as THREE.MeshBasicMaterial).map?.dispose();
          x.dispose();
        }
      });
      c.glow.dispose();
      c.ring.dispose();
      c.dash.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
      ctxRef.current = null;
    };
  }, []);

  // Ricostruzione dei dati: colonne solo se cambiano, sinapsi e minacce sempre.
  const sig = JSON.stringify([slots, links, threats]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: la firma JSON è la dipendenza
  useEffect(() => {
    void sig;
    const c = ctxRef.current;
    if (!c) return;
    const xy = (id: string) => {
      const s = slots.find((x) => x.id === id);
      return s ? toWorld(s.x, s.y) : new THREE.Vector3();
    };
    const alive = new Set(slots.map((s) => s.id));
    for (const [id, t] of c.totems)
      if (!alive.has(id)) {
        c.dyn.remove(t.g);
        disposeObj(c, t.g);
        c.totems.delete(id);
      }
    for (const s of slots) {
      const key = JSON.stringify([s.ready, s.x, s.y]);
      const old = c.totems.get(s.id);
      if (old && old.key === key) continue;
      if (old) {
        c.dyn.remove(old.g);
        disposeObj(c, old.g);
      }
      const t = makeTotem(c, s.ready);
      t.key = key;
      const p = toWorld(s.x, s.y);
      t.g.position.copy(p);
      t.delay = c.first && !REDUCED ? ((90 - s.y) / 74) * 1.1 + 0.2 : 0;
      if (REDUCED) t.rise = 1;
      if (!c.first) ripple(c, p, t.col, performance.now(), 900, 3.2);
      c.dyn.add(t.g);
      c.totems.set(s.id, t);
    }
    c.first = false;
    // Sinapsi d'intesa.
    for (const l of c.links) {
      c.dyn.remove(l.g);
      disposeObj(c, l.g);
    }
    c.links = [];
    for (const L of links) {
      const A2 = xy(L.a);
      const B2 = xy(L.b);
      const weak = L.c < 0.35;
      const dist = A2.distanceTo(B2);
      A2.y = 0.06;
      B2.y = 0.06;
      const mid = A2.clone().add(B2).multiplyScalar(0.5);
      mid.y = 0.3 + dist * 0.08;
      const curve = new THREE.QuadraticBezierCurve3(A2, mid, B2);
      const g = new THREE.Group();
      const color = weak ? '#fbb315' : '#bfe3ff';
      if (weak) {
        for (let i = 0; i < 9; i += 2) {
          const seg = new THREE.CatmullRomCurve3(
            [0, 0.5, 1].map((k) => curve.getPoint((i + k) / 9)),
          );
          g.add(new THREE.Mesh(new THREE.TubeGeometry(seg, 6, 0.011, 6), addMat(color, 0.55)));
        }
      } else
        g.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, 40, 0.008 + L.c * 0.014, 6),
            addMat(color, 0.2 + L.c * 0.5),
          ),
        );
      const n = weak ? 1 : 1 + Math.round(L.c * 2);
      const pulses = Array.from({ length: n }, (_, i) => {
        const p = sprite(c, weak ? '#ffc24a' : '#e8f6ff', weak ? 0.26 : 0.3 + L.c * 0.12);
        g.add(p);
        return { p, ph: i / n };
      });
      c.dyn.add(g);
      c.links.push({
        g,
        curve,
        pulses,
        weak,
        speed: weak ? 0.09 : 0.14 + L.c * 0.32,
        a: L.a,
        b: L.b,
        c: L.c,
        worst: false,
      });
    }
    for (const L of [...c.links]
      .filter((l) => l.weak)
      .sort((x, y) => x.c - y.c)
      .slice(0, 3))
      L.worst = true;
    // Minacce.
    for (const T of c.threats) {
      c.dyn.remove(T.g);
      disposeObj(c, T.g);
    }
    c.threats = [];
    threats.forEach((T, i) => {
      const S = xy(T.facesId);
      const P0 = S.clone().add(new THREE.Vector3(0, 0, -1.35));
      const g = new THREE.Group();
      const red = T.duel === 'good' ? '#ff8a6b' : '#ff4d5e';
      const heat = new THREE.Mesh(
        new THREE.PlaneGeometry(2.4, 2.4),
        addMat(red, T.duel === 'bad' ? 0.55 : 0.32, c.glow),
      );
      heat.rotation.x = -Math.PI / 2;
      heat.position.copy(P0).setY(0.015);
      g.add(heat);
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.15),
        new THREE.MeshBasicMaterial({ color: red, wireframe: true, toneMapped: false }),
      );
      gem.position.copy(P0).setY(0.62);
      g.add(gem);
      const gg = sprite(c, red, 0.8, 0.8);
      gg.position.copy(gem.position);
      g.add(gg);
      const duelCol = T.duel === 'bad' ? '#ff4d5e' : T.duel === 'good' ? '#53c556' : '#fbb315';
      const a = P0.clone().setY(0.08);
      const b = S.clone().setY(0.08);
      const m = a.clone().add(b).multiplyScalar(0.5).setY(0.42);
      const duel = new THREE.QuadraticBezierCurve3(
        T.duel === 'good' ? b : a,
        m,
        T.duel === 'good' ? a : b,
      );
      g.add(new THREE.Mesh(new THREE.TubeGeometry(duel, 24, 0.012, 6), addMat(duelCol, 0.45)));
      const dp = [0, 0.5].map((ph) => {
        const s = sprite(c, duelCol, 0.34);
        g.add(s);
        return { p: s, ph };
      });
      let stream: Ctx['threats'][number]['stream'] = null;
      if (T.duel === 'bad') {
        const path = new THREE.CatmullRomCurve3([
          P0.clone().setY(0.1),
          S.clone()
            .setY(0.12)
            .add(new THREE.Vector3(0.25, 0, 0)),
          new THREE.Vector3(S.x * 0.45, 0.1, FL / 2 - 1.6),
          new THREE.Vector3(0, 0.1, FL / 2),
        ]);
        const N = 46;
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
        g.add(
          new THREE.Points(
            geo,
            new THREE.PointsMaterial({
              size: 0.11,
              map: c.glow,
              color: '#ff4d5e',
              transparent: true,
              opacity: 0.85,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
              toneMapped: false,
            }),
          ),
        );
        stream = { path, geo, N };
      }
      c.dyn.add(g);
      c.threats.push({ g, heat, gem, gg, P: P0, dp, duel, stream, i });
    });
  }, [sig]);

  // Selezione e anteprima olografica: legate al CONTENUTO (firma), non all'identità.
  const ghostSig = JSON.stringify(ghost);
  // biome-ignore lint/correctness/useExhaustiveDependencies: firme JSON come dipendenze
  useEffect(() => {
    const c = ctxRef.current;
    if (!c) return;
    c.sel = sel;
    if (c.ghost) {
      c.dyn.remove(c.ghost.g);
      disposeObj(c, c.ghost.g);
      c.ghost = null;
      c.ghostFor = null;
    }
    const gh = dataRef.current.ghost;
    if (gh) {
      const s = dataRef.current.slots.find((x) => x.id === gh.slot);
      if (s) {
        const g = makeTotem(c, gh.ready, true);
        g.g.position.copy(toWorld(s.x, s.y));
        c.dyn.add(g.g);
        c.ghost = g;
        c.ghostFor = gh.slot;
      }
    }
  }, [sel, ghostSig, sig]);

  const setCam = (name: CamName) => {
    const c = ctxRef.current;
    if (!c) return;
    const p = CAMS[name];
    c.camTo = { pos: new THREE.Vector3(...p.pos), target: new THREE.Vector3(...p.target) };
  };

  const dotColor = (r: PlanciaSlot['ready']) => LV[Math.round(avg(r))] ?? '#a6d96a';
  const surname = (n: string) => n.split(' ').slice(-1)[0] ?? n;

  return (
    <>
      <div
        ref={stage}
        className="relative w-full overflow-hidden rounded-[22px] border border-sky-400/20"
        style={{
          height,
          cursor: 'grab',
          background:
            'radial-gradient(60% 50% at 40% 55%, rgba(42,91,215,.25), transparent 70%), #030812',
          boxShadow: '0 0 80px -30px rgba(90,166,245,.35)',
        }}
      >
        <div ref={labels} className="pointer-events-none absolute inset-0">
          {slots.map((s) => (
            <button
              key={s.id}
              type="button"
              data-slot={s.id}
              onClick={() => onPick(s.id)}
              className={`pointer-events-auto absolute left-0 top-0 flex items-center gap-1 whitespace-nowrap rounded-full border py-px pl-px pr-2 text-[11px] font-bold ring-white/70 backdrop-blur transition-opacity ${
                sel === s.id
                  ? 'border-white bg-sky-50 text-slate-950'
                  : 'border-sky-200/30 bg-slate-950/70 text-zinc-100'
              }`}
              aria-pressed={sel === s.id}
              aria-label={`${s.name}: fisico ${s.ready.fisico}, ritmo ${s.ready.ritmo}, testa ${s.ready.testa}`}
            >
              <span
                className="grid h-[18px] w-[18px] place-items-center rounded-full text-[10px] font-black text-slate-950"
                style={{ background: dotColor(s.ready), boxShadow: `0 0 8px ${dotColor(s.ready)}` }}
              >
                {s.no ?? '·'}
              </span>
              {surname(s.name)}
              {s.risk === 'high' && (
                <b
                  className="rounded-full bg-red-500 px-1.5 text-[10px] text-white"
                  title="rischio fisico"
                >
                  !
                </b>
              )}
              {s.risk === 'mid' && (
                <b
                  className="rounded-full bg-amber-400 px-1.5 text-[10px] text-black"
                  title="da gestire"
                >
                  !
                </b>
              )}
              {s.fr && (
                <b
                  className="rounded-full bg-white px-1.5 text-[10px] text-slate-900"
                  title="fuori ruolo"
                >
                  FR
                </b>
              )}
              {s.duel && (
                <b
                  className={`rounded-full px-1.5 text-[10px] ${s.duel === 'good' ? 'bg-emerald-500 text-black' : 'bg-red-500 text-white'}`}
                  title={s.duel === 'good' ? 'duello favorevole' : 'duello a rischio'}
                >
                  VS
                </b>
              )}
            </button>
          ))}
          {threats.map((t, i) => (
            <span
              key={t.name}
              data-threat={i}
              className="absolute left-0 top-0 whitespace-nowrap rounded-md border border-red-500/45 bg-red-950/60 px-1.5 py-px text-center text-[10px] text-red-200"
            >
              <b className="block text-[11px] text-red-100">{surname(t.name)}</b>
              {t.facesId === sel && <small>{t.trait}</small>}
            </span>
          ))}
          {ghost && (
            <span
              data-ghost=""
              className="absolute left-0 top-0 whitespace-nowrap rounded-full bg-sky-200 px-2.5 py-0.5 text-[12px] font-bold text-slate-950 shadow-[0_0_24px_rgba(190,227,255,.8)]"
            >
              Anteprima: {ghost.label}
            </span>
          )}
        </div>
        <div className="absolute left-4 top-4 z-[4] flex flex-wrap gap-1.5">
          {(
            [
              ['porta', 'Dietro la porta'],
              ['alto', "Dall'alto"],
              ['panchina', 'Dalla panchina'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setCam(k)}
              className="rounded-full border border-white/15 bg-slate-950/60 px-3 py-1 text-xs font-semibold text-zinc-300 hover:bg-sky-100 hover:text-slate-950"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {/* La legenda SOTTO il campo (feedback utente: sopra copriva le pedine). */}
      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-zinc-500">
        <span>
          <b className="text-zinc-300">Più alta, più pronto</b> · anelli dal basso: fisico, ritmo,
          testa, tattica
        </span>
        <span>
          <b className="text-zinc-300">Linee bianche</b>: si conoscono ·{' '}
          <b className="text-amber-300">ambra a scatti</b>: le 3 coppie più fragili
        </span>
        <span>
          <b className="text-red-300">Zona rossa</b>: loro pericolo · scia in porta = duello a
          rischio
        </span>
        <span>Clicca un giocatore per vedere solo le sue intese e i candidati.</span>
      </div>
    </>
  );
}
