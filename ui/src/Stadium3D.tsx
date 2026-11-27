/**
 * Render 3D procedurale dello stadio (MODULE_UI, richiesta utente): la struttura
 * cambia con la capienza — provinciale (tribuna+gradinate), all'inglese (4 tribune,
 * angoli aperti), catino continuo, grande arena a tre anelli. Seggiolini nei colori
 * sociali, notturna con torri faro. Nessun modello esterno: solo geometria generata.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { FilmPass } from 'three/addons/postprocessing/FilmPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildKitPitch, buildKitStadium } from './StadiumKit';
import {
  addBarrier,
  addCrane,
  addFrame,
  buildingGroup,
  stripeTexture,
  windowTexture,
} from './construction3d';
import type { ClubIdentity } from './identity';

const H = 420;
type Vec3Tuple = [number, number, number];

/** Cantiere in corso (MODULE_STADIUM §4): dove mettere gru e impalcature. */
export interface BuildSite {
  kind: string;
  target?: string | null;
}

/** Stato di un settore per il render per-settore (MODULE_STADIUM §3.3). */
export interface SectorView {
  seats: number;
  tiers: number;
  covered: boolean;
}

/** Ordine fisso dei settori: il NUMERO del medaglione è l'indice+1. */
export const SECTOR_ORDER = [
  'principale',
  'distinti',
  'curvaNord',
  'curvaSud',
  'angoloNE',
  'angoloNO',
  'angoloSE',
  'angoloSO',
] as const;

export function Stadium3D({
  id,
  capacity,
  pitch,
  site,
  built,
  sectors,
  daylight = false,
  fill = 0.74,
  selectedSector = null,
  onPickSector,
  sectorNames,
  editor = false,
  view = null,
}: {
  id: ClubIdentity;
  capacity: number;
  /** Terreno dal modello Stadium; se assente lo deduce dal livello. */
  pitch?: 'terra' | 'erba';
  site?: BuildSite | null;
  /** Attività DELLO STADIO completate: nascono come edifici attorno all'impianto. */
  built?: readonly string[];
  /** Render per-settore: ogni spalto dai SUOI posti/anelli/copertura. */
  sectors?: Record<string, SectorView>;
  /** Giorno o notte (richiesta utente): sole e ombre lunghe, o riflettori e stelle. */
  daylight?: boolean;
  /** Riempimento della gara-tipo [0,1]: la DENSITÀ della folla segue i paganti veri. */
  fill?: number;
  /** Annotazioni numerate (richiesta utente): settore selezionato + click sul 3D. */
  selectedSector?: string | null;
  onPickSector?: (id: string | null) => void;
  /** Nomi dei settori per la barra ‹ › (id → nome). */
  sectorNames?: Record<string, string>;
  /** REGIA DAL CAMPO (richiesta utente, stile FC): camera a bordo erba che
   * vola sul settore selezionato con un tween morbido. */
  editor?: boolean;
  /** Inquadrature preset della demo (Aerea/Regia TV/Panchina/Curva): il nonce
   * fa rivolare anche sullo stesso preset. */
  view?: { k: 'aerea' | 'tv' | 'panchina' | 'curva'; n: number } | null;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // La scena si ricostruisce SOLO quando cambiano i dati veri (firma JSON):
  // prima ogni setState del genitore ricreava renderer, ombre e post-processing,
  // accumulando contesti WebGL fino al limite del browser.
  // (onPickSector è una funzione: JSON.stringify la ignora — resta fuori dalla firma.)
  const propsRef = useRef({
    id,
    capacity,
    pitch,
    site,
    built,
    sectors,
    daylight,
    fill,
    selectedSector,
    editor,
    view,
    onPickSector,
  });
  propsRef.current = {
    id,
    capacity,
    pitch,
    site,
    built,
    sectors,
    daylight,
    fill,
    selectedSector,
    editor,
    view,
    onPickSector,
  };
  const sig = JSON.stringify(propsRef.current);
  /** L'inquadratura sopravvive ai rebuild (click sui medaglioni, giorno/notte). */
  const camState = useRef<{ pos: [number, number, number]; tgt: [number, number, number] } | null>(
    null,
  );
  /** Per capire se la regia è appena entrata/uscita (tween di andata e ritorno). */
  const wasEditor = useRef(false);

  useEffect(() => {
    void sig; // la firma È la dipendenza: i dati si leggono freschi dal ref
    const {
      id,
      capacity,
      pitch,
      site,
      built,
      sectors,
      daylight,
      fill,
      selectedSector,
      editor,
      view,
    } = propsRef.current;
    const el = ref.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
    } catch {
      // Niente WebGL (driver, VM, policy): messaggio al posto del crash.
      el.textContent = 'Vista 3D non disponibile su questo dispositivo.';
      return () => {
        el.textContent = '';
      };
    }
    renderer.setSize(el.clientWidth, H);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    // La ricetta della demo del modellino (richiesta utente: "grafica migliore"):
    // ACES filmic + ombre morbide 4096 con normalBias — colori pieni, niente acne.
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMappingExposure = daylight ? 0.8 : 1.15;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyColor = daylight ? '#8fb3dc' : '#07070b';
    scene.fog = new THREE.Fog(skyColor, daylight ? 340 : 300, daylight ? 950 : 560);
    if (daylight) {
      // Cielo a GRADIENTE chiaro come nella demo del modellino: zenit azzurro,
      // orizzonte luminoso — con l'ACES resta pieno senza bruciarsi.
      const skyTex = canvasTex('daysky', 4, 256, (x) => {
        const grad = x.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, '#5d82b0');
        grad.addColorStop(0.65, '#8fb3dc');
        grad.addColorStop(1, '#a3b8cb');
        x.fillStyle = grad;
        x.fillRect(0, 0, 4, 256);
      });
      scene.background = skyTex;
    } else {
      scene.background = new THREE.Color(skyColor);
    }

    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / H, 1, 1000);
    camera.position.set(150, 95, 165);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 8, 0);
    if (camState.current) {
      camera.position.set(...camState.current.pos);
      controls.target.set(...camState.current.tgt);
    }
    controls.autoRotate = !editor;
    controls.autoRotateSpeed = 0.7;
    controls.enableDamping = true;
    // Dentro il catino (richiesta utente): lo zoom ENTRA nello stadio.
    controls.minDistance = editor ? 6 : 20;
    controls.maxDistance = 360;
    controls.maxPolarAngle = Math.PI * 0.48;

    // ---- REGIA DAL CAMPO (richiesta utente, stile FC): voli di camera morbidi.
    let tween: {
      fromP: THREE.Vector3;
      fromT: THREE.Vector3;
      toP: THREE.Vector3;
      toT: THREE.Vector3;
      t0: number;
      dur: number;
    } | null = null;
    const flyTo = (toP: THREE.Vector3, toT: THREE.Vector3, dur = 1500) => {
      tween = {
        fromP: camera.position.clone(),
        fromT: controls.target.clone(),
        toP,
        toT,
        t0: performance.now(),
        dur,
      };
    };
    // Se l'utente afferra i controlli, la regia gli cede il volante.
    controls.addEventListener('start', () => {
      tween = null;
    });
    if (editor) {
      const arc = selectedSector ? SECTOR_ARCS[selectedSector] : undefined;
      if (arc) {
        // Dal prato sul lato opposto, occhi quasi a terra, sguardo sul settore.
        const th = (arc[0] * Math.PI) / 180;
        const edge = ringPoint(th, 0, 63, 45, 2.6);
        const u = new THREE.Vector2(edge.x, edge.y).normalize();
        flyTo(
          new THREE.Vector3(-u.x * 32, 5, -u.y * 32),
          new THREE.Vector3(edge.x * 0.82, 9.5, edge.y * 0.82),
        );
      } else if (!wasEditor.current) {
        // Ingresso in regia senza settore: discesa a bordo campo.
        flyTo(new THREE.Vector3(0, 8, 58), new THREE.Vector3(0, 7, -8));
      }
    } else if (view) {
      // Le inquadrature della demo: Aerea, Regia TV, Panchina, Curva.
      const VIEWS: Record<string, [Vec3Tuple, Vec3Tuple]> = {
        aerea: [
          [150, 125, -160],
          [0, 8, 0],
        ],
        tv: [
          [0, 26, 52],
          [0, 1, -6],
        ],
        panchina: [
          [-9, 1.8, 34],
          [6, 1.2, 0],
        ],
        curva: [
          [76, 15, 0],
          [0, 2, 0],
        ],
      };
      const [p, t] = VIEWS[view.k]!;
      flyTo(new THREE.Vector3(...p), new THREE.Vector3(...t));
    } else if (wasEditor.current) {
      // Uscita dalla regia: risalita all'inquadratura da plastico.
      flyTo(new THREE.Vector3(150, 95, 165), new THREE.Vector3(0, 8, 0), 1800);
    }
    wasEditor.current = editor;

    if (daylight) {
      // Pomeriggio di partita come nella demo: cielo generoso, sole caldo 2.6,
      // ombre morbide ad alta risoluzione.
      scene.add(new THREE.HemisphereLight('#dfeaff', '#8a8f86', 1.1));
      const sun = new THREE.DirectionalLight('#fff3df', 2.6);
      sun.position.set(160, 190, 70);
      sun.castShadow = true;
      sun.shadow.mapSize.set(4096, 4096);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.4;
      const cam = sun.shadow.camera;
      cam.left = -260;
      cam.right = 260;
      cam.top = 260;
      cam.bottom = -260;
      cam.far = 600;
      scene.add(sun);
    } else {
      // Notturna fisica: cielo freddo dall'alto, rimbalzo caldo dal prato, luna tenue,
      // e i VERI riflettori: spot con ombre che piovono sul campo.
      scene.add(new THREE.HemisphereLight('#26314d', '#141b12', 0.65));
      const moon = new THREE.DirectionalLight('#cfd8ee', 0.35);
      moon.position.set(-140, 180, -90);
      scene.add(moon);
      for (const [x, z, shadows] of [
        [110, 90, true],
        [-110, -90, false],
        [-110, 90, false],
        [110, -90, false],
      ] as const) {
        const spot = new THREE.SpotLight('#fff3d8', 2600, 600, Math.PI / 5, 0.45, 1.6);
        spot.position.set(x, 130, z);
        spot.target.position.set(0, 0, 0);
        spot.castShadow = shadows;
        if (shadows) {
          spot.shadow.mapSize.set(1024, 1024);
          spot.shadow.bias = -0.0004;
        }
        scene.add(spot, spot.target);
      }
      addNightSky(scene);
    }
    // Niente città (scelta utente): lo stadio vive nel suo spazio scenografico.
    const markers = buildStadium(
      scene,
      capacity,
      id,
      pitch,
      site,
      built,
      sectors,
      !daylight,
      fill,
      selectedSector,
    );

    // Niente più numeri sospesi (feedback utente: inutili) — resta l'ANELLO
    // d'accento a terra sotto il settore selezionato dalla barra o dal builder.
    const selMk = markers.find((mk) => mk.id === selectedSector);
    let selRing: THREE.Mesh | null = null;
    if (selMk) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(7, 0.5, 10, 48),
        new THREE.MeshBasicMaterial({ color: id.accent, fog: false, transparent: true }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(selMk.x, 0.6, selMk.z);
      scene.add(ring);
      selRing = ring;
    }

    // Post-processing: di GIORNO pulito come la demo del modellino; di NOTTE
    // restano bloom sui fari, AO e un velo di grana. NIENTE vignetta (feedback
    // utente: con l'ACES faceva un alone sporco a cornice).
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    if (!daylight) {
      // Occlusione ambientale: incolla edifici e tribune a terra nella notturna.
      composer.addPass(new GTAOPass(scene, camera, el.clientWidth, H));
      composer.addPass(new UnrealBloomPass(new THREE.Vector2(el.clientWidth, H), 0.25, 0.3, 0.92));
      composer.addPass(new FilmPass(0.14));
    }
    composer.addPass(new OutputPass());

    let raf = 0;
    const loop = () => {
      const now = performance.now();
      if (tween) {
        const f = Math.min(1, (now - tween.t0) / tween.dur);
        const e = f < 0.5 ? 4 * f * f * f : 1 - (-2 * f + 2) ** 3 / 2; // ease in-out cubico
        camera.position.lerpVectors(tween.fromP, tween.toP, e);
        controls.target.lerpVectors(tween.fromT, tween.toT, e);
        if (f >= 1) tween = null;
      }
      // L'autorotate riposa durante i voli di regia.
      controls.autoRotate = !propsRef.current.editor && !tween;
      if (selRing) {
        // Respiro LED dell'anello di selezione.
        const s = 1 + 0.05 * Math.sin(now / 420);
        selRing.scale.set(s, s, 1);
        (selRing.material as THREE.MeshBasicMaterial).opacity = 0.7 + 0.3 * Math.sin(now / 420);
      }
      controls.update();
      composer.render();
      raf = requestAnimationFrame(loop);
    };
    loop();
    const onResize = () => {
      renderer.setSize(el.clientWidth, H);
      composer.setSize(el.clientWidth, H);
      camera.aspect = el.clientWidth / H;
      camera.updateProjectionMatrix();
    };
    window.addEventListener('resize', onResize);

    return () => {
      camState.current = {
        pos: [camera.position.x, camera.position.y, camera.position.z],
        tgt: [controls.target.x, controls.target.y, controls.target.z],
      };
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          for (const mat of Array.isArray(m.material) ? m.material : [m.material]) {
            // Anche le TEXTURE: senza dispose restavano in VRAM a ogni rebuild.
            (mat as THREE.MeshStandardMaterial).map?.dispose();
            mat.dispose();
          }
        }
        const light = o as unknown as {
          isLight?: boolean;
          shadow?: { map?: { dispose(): void } | null };
        };
        if (light.isLight && light.shadow?.map) light.shadow.map.dispose();
      });
      if (scene.background instanceof THREE.Texture) scene.background.dispose();
      composer.dispose();
      renderer.dispose();
      // Rilascio ESPLICITO del contesto WebGL: il garbage collector non basta,
      // il browser ne tiene al massimo ~16 e poi spegne il più vecchio.
      renderer.forceContextLoss();
      el.removeChild(renderer.domElement);
    };
  }, [sig]);

  // La barra ‹ › delle annotazioni (come i visori dei plastici): scorre TUTTI
  // i settori, anche quelli vuoti (richiesta utente: si costruisce pure negli
  // angoli — la regia inquadra il prato dove sorgerà lo spalto).
  const builtIds = sectors ? SECTOR_ORDER.filter((sid) => sectors[sid] !== undefined) : [];
  const cycle = (dir: -1 | 1) => {
    if (!onPickSector || builtIds.length === 0) return;
    const i = selectedSector ? builtIds.indexOf(selectedSector as (typeof builtIds)[number]) : -1;
    const next = builtIds[(i + dir + builtIds.length) % builtIds.length];
    onPickSector(next ?? null);
  };
  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-zinc-800">
      <div ref={ref} className="w-full" />
      {onPickSector && builtIds.length > 0 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-zinc-700/70 bg-zinc-950/80 px-2 py-1 text-xs text-zinc-300 backdrop-blur">
            <button
              type="button"
              onClick={() => cycle(-1)}
              className="grid h-6 w-6 place-items-center rounded-full hover:bg-zinc-800"
              aria-label="settore precedente"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => onPickSector(null)}
              className="min-w-[160px] px-2 text-center font-semibold"
              title={selectedSector ? 'deseleziona' : undefined}
            >
              {selectedSector
                ? `${SECTOR_ORDER.indexOf(selectedSector as (typeof SECTOR_ORDER)[number]) + 1} · ${
                    sectorNames?.[selectedSector] ?? selectedSector
                  }`
                : 'Seleziona un settore'}
            </button>
            <button
              type="button"
              onClick={() => cycle(1)}
              className="grid h-6 w-6 place-items-center rounded-full hover:bg-zinc-800"
              aria-label="settore successivo"
            >
              ›
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- costruzione

interface SectorMarker {
  id: string;
  x: number;
  y: number;
  z: number;
}

function buildStadium(
  scene: THREE.Scene,
  capacity: number,
  id: ClubIdentity,
  pitchType?: 'terra' | 'erba',
  site?: BuildSite | null,
  built?: readonly string[],
  sectors?: Record<string, SectorView>,
  night = true,
  fill = 0.74,
  _selected: string | null = null,
): SectorMarker[] {
  const markers: SectorMarker[] = [];
  // Livelli strutturali: la capienza decide campo, anelli, angoli e copertura.
  // 0 ≤1k: terra battuta, una tribunetta scoperta sul lato lungo.
  // 1 ≤3k: erba, 4 tribunette scoperte (2 lati + 2 curve), angoli vuoti.
  // 2 <15k: provinciale — tribuna coperta + gradinate basse, torri faro.
  // 3 <40k: all'inglese — 4 tribune coperte, 2 anelli, angoli aperti, torri faro.
  // 4 <60k: catino continuo, angoli chiusi.  5 ≥60k: arena 3 anelli, tetto completo.
  const level =
    capacity < 1000
      ? 0
      : capacity < 3000
        ? 1
        : capacity < 15000
          ? 2
          : capacity < 40000
            ? 3
            : capacity < 60000
              ? 4
              : 5;
  const tiers = level <= 2 ? 1 : level === 3 ? 2 : 3;
  const closedCorners = level >= 4;
  const fullRoof = level >= 5;
  const pylons = level === 2 || level === 3;
  const dirt = pitchType ? pitchType === 'terra' : level === 0;

  // Orizzonte sotto il plastico (richiesta utente: stile maquette architettonica).
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(430, 56),
    new THREE.MeshStandardMaterial({ color: night ? '#0a0a0f' : '#a7aba0', roughness: 0.95 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -8.4;
  ground.receiveShadow = true;
  scene.add(ground);
  // Il PODIO ovale col prato e gli alberi: il plastico su cui vive lo stadio.
  addPodium(scene, night);
  // Bordo campo bagnato: appena riflettente, coglie i riflettori.
  const apron = new THREE.Mesh(
    new THREE.PlaneGeometry(126, 90),
    new THREE.MeshStandardMaterial({ color: '#26262c', roughness: 0.35, metalness: 0.1 }),
  );
  apron.rotation.x = -Math.PI / 2;
  apron.position.y = -0.05;
  apron.receiveShadow = true;
  scene.add(apron);
  // Il modellino usa il CAMPO REGOLAMENTARE del kit (porting del modulo
  // fornito dall'utente): righe FIFA vere, porte con reti, bandierine,
  // panchine plexi. La terra battuta dei campetti resta su texture.
  const kitStands = !!sectors && capacity >= 1000 && capacity < 40000;
  if (dirt) {
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(105, 68),
      new THREE.MeshStandardMaterial({ map: pitchTexture(true), roughness: 0.9 }),
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.receiveShadow = true;
    scene.add(pitch);
  } else {
    buildKitPitch(scene, id.primary, id.secondary, night, {
      boards: kitStands, // nel catino i LED a bordocampo li mette già il nastro
      dugouts: capacity >= 1000,
    });
  }

  // Materiali fisici: i seggiolini opachi, il tetto leggermente metallico che coglie i fari.
  const seatA = new THREE.MeshStandardMaterial({ color: id.primary, roughness: 0.85 });
  const seatB = new THREE.MeshStandardMaterial({ color: id.secondary, roughness: 0.85 });
  const concrete = new THREE.MeshStandardMaterial({ color: '#3d3d44', roughness: 0.97 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#26262c',
    roughness: 0.45,
    metalness: 0.55,
  });
  const fascia = new THREE.MeshStandardMaterial({
    color: id.accent,
    roughness: 0.5,
    metalness: 0.2,
    // Nei grandi stadi la fascia del tetto si accende di notte: anello di colore.
    emissive: new THREE.Color(id.accent),
    emissiveIntensity: night && capacity >= 40000 ? 0.9 : 0.05,
  });
  // Varianti double-side per le gradinate curve degli angoli (lathe aperto ai lati).
  const seatADS = seatA.clone();
  const seatBDS = seatB.clone();
  const concreteDS = concrete.clone();
  const roofDS = roofMat.clone();
  const fasciaDS = fascia.clone();
  for (const m of [seatADS, seatBDS, concreteDS, roofDS, fasciaDS]) m.side = THREE.DoubleSide;
  const cornerMats = {
    seatA: seatADS,
    seatB: seatBDS,
    concrete: concreteDS,
    roof: roofDS,
    fascia: fasciaDS,
  };
  // Facciata esterna: scura di notte, bianco-gesso da maquette di giorno.
  const facadeMat = new THREE.MeshStandardMaterial({
    color: night ? '#2c3340' : '#dcdbd4',
    roughness: 0.9,
  });
  const bandMat = new THREE.MeshStandardMaterial({
    color: id.accent,
    roughness: 0.4,
    emissive: new THREE.Color(id.accent),
    emissiveIntensity: night ? 1.35 : 0.12,
  });
  // La folla nei colori sociali (sciarpe, maglie, giacconi scuri).
  const crowdColors = [
    new THREE.Color(id.primary),
    new THREE.Color(id.secondary),
    new THREE.Color('#d8d0bc'),
    new THREE.Color('#23232c'),
  ];
  // La densità della folla segue il riempimento VERO della gara-tipo (hq.stadiumView).
  const crowdThr = Math.round(Math.max(0.12, Math.min(1, fill)) * 100);

  // Quattro lati: [lunghezza tribuna, distanza dal centro] — lati lunghi e curve.
  const SIDES: { len: number; dist: number; angle: number }[] = [
    { len: 110, dist: 41, angle: 0 },
    { len: 110, dist: 41, angle: Math.PI },
    { len: 74, dist: 59.5, angle: Math.PI / 2 },
    { len: 74, dist: 59.5, angle: -Math.PI / 2 },
  ];

  let showPylons = pylons;
  let maxTop = 0;

  if (sectors && kitStands) {
    // ---- IL MODELLINO (richiesta utente: "voglio proprio quello") ----
    // Tribune staccate a file dal kit, una per settore del motore, angoli
    // smussati a 45° inclusi; tetti su colonne, hospitality, torri a griglia.
    const kit = buildKitStadium(scene, sectors, id.primary, id.secondary, night);
    markers.push(...kit.markers);
    maxTop = kit.maxTop;
    showPylons = false; // le torri faro le costruisce il kit
    // Folla instanced dai paganti veri (stessa densità del catino).
    const seen = kit.crowd.filter((c) => c.h < crowdThr);
    if (seen.length > 0) {
      const dummyK = new THREE.Object3D();
      const inst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.85, 1.4, 0.6),
        new THREE.MeshStandardMaterial({ roughness: 0.95 }),
        seen.length,
      );
      seen.forEach((p, i) => {
        dummyK.position.copy(p.v);
        dummyK.rotation.y = Math.atan2(-p.v.x, -p.v.z);
        dummyK.updateMatrix();
        inst.setMatrixAt(i, dummyK.matrix);
        inst.setColorAt(i, crowdColors[p.h % crowdColors.length]!);
      });
      scene.add(inst);
    }
  } else if (sectors && capacity >= 40000) {
    // ---- IL CATINO CONTINUO dei giganti (richiesta utente: "come nelle foto") ----
    // Un'unica ciotola ellittica parametrica che segue i POSTI VERI di ogni
    // settore; la PELLE col nastro sponsor e la cupola possibile.
    const bowl = buildBowl(scene, sectors, {
      seatA,
      seatB,
      concrete,
      roof: roofMat,
      fascia,
      band: bandMat,
      crowdColors,
      crowdThr,
      night,
      accent: id.accent,
      grand: capacity >= 15000,
    });
    markers.push(...bowl.markers);
    maxTop = bowl.maxTop;
    const MAIN_OF = ['principale', 'distinti', 'curvaNord', 'curvaSud'] as const;
    showPylons = MAIN_OF.some(
      (m) => !sectors[m] || !sectors[m]!.covered || sectors[m]!.seats === 0,
    );
  } else {
    SIDES.forEach((side, s) => {
      const isMain = s === 0;
      // ≤1k posti: solo la tribunetta sul lato lungo, il resto è prato.
      if (level === 0 && !isMain) return;
      // Tribunette dei campetti (livelli 0-1) e gradinate della provinciale.
      const tiny = level <= 1;
      const lowTerrace = tiny || (level === 2 && !isMain);
      const sideLen = tiny ? { ...side, len: side.len * 0.62 } : side;
      let dist = side.dist;
      let base = 0;
      for (let t = 0; t < (lowTerrace ? 1 : tiers); t++) {
        const depth = tiny ? 6 : lowTerrace ? 8 : 13 + t;
        const height = tiny ? 3 : lowTerrace ? 4.5 : 9 + t * 2.5;
        addStand(
          scene,
          sideLen,
          dist,
          base,
          depth,
          height,
          t % 2 === 0 ? seatA : seatB,
          concrete,
          crowdColors,
          crowdThr,
        );
        dist += depth + 1.5;
        base += height + 2;
      }
      // Copertura: dai 3k in su la provinciale copre la principale, poi tutte.
      const roofed = level >= 3 || (level === 2 && isMain);
      if (roofed) {
        addRoof(scene, side, dist - 6, base + 3, 12 + tiers * 2, roofMat, fascia);
      }
      if (level >= 4 && !lowTerrace) {
        addFacade(scene, sideLen, dist, base, facadeMat, roofMat, bandMat);
      }
      maxTop = Math.max(maxTop, base);
    });

    // Angoli: chiusi nel catino e nell'arena — gradinate curve che raccordano.
    if (closedCorners) {
      const tiersArr = Array.from({ length: tiers }, (_, t) => ({
        depth: 13 + t,
        height: 9 + t * 2.5,
      }));
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const arc = cornerSpan(sx, sz, 55, 41, 59.5, 37);
          addCornerArc(scene, arc, tiersArr, fullRoof, cornerMats, crowdColors, crowdThr);
        }
      }
    }
  }

  // Le LAMELLE della via legacy (il catino continuo le integra da sé).
  if (!sectors && capacity >= 15000) addFins(scene, maxTop, night);

  // Maxischermi: solo nella via legacy — nel catino nuovo c'è il nastro LED
  // (feedback utente: via gli "schermi nell'aria").
  if (!sectors && capacity >= 30000) addScreens(scene, maxTop + 9, night, concrete);

  // Torri faro per gli stadi senza copertura completa.
  if (showPylons) {
    const px = sectors ? 92 : 70;
    const pz = sectors ? 76 : 52;
    for (const dx of [-1, 1]) {
      for (const dz of [-1, 1]) {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.1, 42, 8), concrete);
        tower.position.set(dx * px, 21, dz * pz);
        scene.add(tower);
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(7, 5, 1.2),
          // Colore HDR sopra 1: è quello che accende il bloom dei fari.
          night
            ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.6, 1.3) })
            : new THREE.MeshStandardMaterial({ color: '#c9ccd4', roughness: 0.5, metalness: 0.4 }),
        );
        head.position.set(dx * px, 44, dz * pz);
        head.lookAt(0, 0, 0);
        scene.add(head);
      }
    }
  }

  // ---- Attività dello stadio completate: edifici attorno all'impianto ----
  // Slot fissi sul perimetro (x, z, rotazione verso lo stadio); concerti = licenza.
  const SLOTS: Record<string, [number, number, number]> = {
    bar: [-96, 60, 0.5],
    ristorante: [98, 60, -0.5],
    hotel: [-110, -72, 0.9],
    centroCommerciale: [122, -80, -2.3],
    teatro: [-64, 98, Math.PI],
    opera: [64, 98, Math.PI],
  };
  for (const b of built ?? []) {
    const slot = SLOTS[b];
    if (!slot) continue;
    const g = buildingGroup(b, id.accent);
    g.position.set(slot[0], 0, slot[1]);
    g.rotation.y = slot[2];
    scene.add(g);
  }

  // ---- Cantiere visibile (MODULE_STADIUM §4) ----
  if (site) {
    const SIDE_OF: Record<string, number> = {
      principale: 0,
      distinti: 1,
      curvaNord: 2,
      curvaSud: 3,
    };
    const CORNER_OF: Record<string, [number, number]> = {
      angoloNE: [1, -1],
      angoloNO: [-1, -1],
      angoloSE: [1, 1],
      angoloSO: [-1, 1],
    };
    if (site.kind === 'terreno') {
      // Campo in rifacimento: teli di terra, transenne e un rullo al lavoro.
      const cover = new THREE.Mesh(
        new THREE.PlaneGeometry(105, 68),
        new THREE.MeshLambertMaterial({ color: '#7a5432', transparent: true, opacity: 0.65 }),
      );
      cover.rotation.x = -Math.PI / 2;
      cover.position.y = 0.15;
      scene.add(cover);
      for (const [bx, bz] of [
        [-30, 0],
        [30, 0],
        [0, -22],
        [0, 22],
      ] as const) {
        addBarrier(scene, bx, bz, 0);
      }
      addCrane(scene, 62, -44, 24, 0.6);
    } else if (site.kind === 'commerciale') {
      // L'attività nasce FUORI dallo stadio: scheletro in cemento + gru.
      addFrame(scene, 100, 66);
      addCrane(scene, 116, 76, 34, -2.2);
    } else if (site.target && site.target in SIDE_OF) {
      const side = SIDES[SIDE_OF[site.target]!]!;
      addSectorWorks(scene, side, tiers);
    } else if (site.target && site.target in CORNER_OF) {
      const [dx, dz] = CORNER_OF[site.target]!;
      addCrane(scene, dx * 78, dz * 62, 30, Math.atan2(-dz, -dx));
      addBarrier(scene, dx * 62, dz * 50, Math.atan2(dz, dx));
    }
  }
  return markers;
}

/**
 * IL PODIO del plastico (richiesta utente, riferimenti "La Cattedrale" e "Royal
 * Club Arena"): piattaforma ovale con bordo smussato, anello di GIARDINI a spicchi
 * tagliato dalle passerelle radiali, alberi low-poly deterministici. Di giorno
 * bianco-gesso da maquette; di notte blu profondo con le passerelle illuminate.
 */
function addPodium(scene: THREE.Scene, night: boolean): void {
  const RX = 215;
  const RZ = 180;
  // La piattaforma: ellisse estrusa con bevel (bordo morbido da plastico).
  const shape = new THREE.Shape();
  shape.absellipse(0, 0, RX, RZ, 0, Math.PI * 2, false, 0);
  const podium = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: 5.5,
      bevelEnabled: true,
      bevelThickness: 2.2,
      bevelSize: 2.6,
      bevelSegments: 3,
      curveSegments: 72,
    }),
    new THREE.MeshStandardMaterial({
      color: night ? '#16306b' : '#e9e8e2',
      roughness: night ? 0.75 : 0.9,
    }),
  );
  podium.rotation.x = -Math.PI / 2;
  podium.position.y = -8.1; // top ≈ -0.4: lo stadio appoggia sul plastico
  podium.receiveShadow = true;
  scene.add(podium);

  // Anello dei giardini: prato tra il piazzale interno e la corona esterna.
  const g0 = 0.6; // frazione interna dell'anello verde
  const g1 = 0.85; // frazione esterna
  const grassShape = new THREE.Shape();
  grassShape.absellipse(0, 0, RX * g1, RZ * g1, 0, Math.PI * 2, false, 0);
  const hole = new THREE.Path();
  hole.absellipse(0, 0, RX * g0, RZ * g0, 0, Math.PI * 2, true, 0);
  grassShape.holes.push(hole);
  const grass = new THREE.Mesh(
    new THREE.ExtrudeGeometry(grassShape, { depth: 0.5, bevelEnabled: false, curveSegments: 72 }),
    new THREE.MeshStandardMaterial({
      color: night ? '#17522c' : '#4d8c40',
      roughness: 0.95,
      emissive: night ? new THREE.Color('#0a3b1c') : new THREE.Color('#000000'),
      emissiveIntensity: night ? 0.25 : 0,
    }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.38;
  grass.receiveShadow = true;
  scene.add(grass);

  // Le PASSERELLE radiali che tagliano i giardini (illuminate di notte).
  const walkMat = new THREE.MeshStandardMaterial({
    color: night ? '#9db8d6' : '#f3f2ec',
    roughness: 0.8,
    emissive: night ? new THREE.Color('#5d7da6') : new THREE.Color('#000000'),
    emissiveIntensity: night ? 0.4 : 0,
  });
  const spokes = 6;
  for (let k = 0; k < spokes; k++) {
    const a = (k / spokes) * Math.PI * 2 + Math.PI / 6;
    const rIn = ((RX + RZ) / 2) * g0;
    const rOut = ((RX + RZ) / 2) * g1;
    const len = (rOut - rIn) * 1.12;
    const mid = (rIn + rOut) / 2;
    const walk = new THREE.Mesh(new THREE.BoxGeometry(10, 0.7, len), walkMat);
    // Scalatura ellittica: la passerella segue il raggio dell'ovale a quest'angolo.
    const ex = RX / ((RX + RZ) / 2);
    const ez = RZ / ((RX + RZ) / 2);
    walk.position.set(mid * Math.sin(a) * ex, -0.25, mid * Math.cos(a) * ez);
    walk.rotation.y = Math.atan2(Math.sin(a) * ex, Math.cos(a) * ez);
    walk.receiveShadow = true;
    scene.add(walk);
  }

  // Gli ALBERI: tronco+chioma istanziati, disposizione deterministica via hash,
  // mai sopra le passerelle.
  const trunkGeo = new THREE.CylinderGeometry(0.5, 0.7, 4.2, 6);
  const canopyGeo = new THREE.IcosahedronGeometry(3.4, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4e36', roughness: 0.95 });
  const canopyMat = new THREE.MeshStandardMaterial({
    color: night ? '#24513a' : '#47813d',
    roughness: 0.95,
  });
  const N = 44;
  const dummy = new THREE.Object3D();
  const spots: { x: number; z: number; s: number }[] = [];
  for (let i = 0; i < N; i++) {
    const h = (i * 2654435761) >>> 0;
    const a = ((h % 3600) / 3600) * Math.PI * 2;
    // Troppo vicino a una passerella? L'albero non cresce sul cemento.
    const spokeA = ((a - Math.PI / 6) / (Math.PI * 2)) * spokes;
    if (Math.abs(spokeA - Math.round(spokeA)) < 0.09) continue;
    const t = g0 + 0.04 + (((h >> 8) % 1000) / 1000) * (g1 - g0 - 0.1);
    spots.push({
      x: RX * t * Math.sin(a),
      z: RZ * t * Math.cos(a),
      s: 0.75 + (((h >> 16) % 100) / 100) * 0.6,
    });
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, spots.length);
  const canopies = new THREE.InstancedMesh(canopyGeo, canopyMat, spots.length);
  trunks.castShadow = true;
  canopies.castShadow = true;
  spots.forEach((p, i) => {
    dummy.position.set(p.x, 2.1 * p.s, p.z);
    dummy.scale.setScalar(p.s);
    dummy.rotation.y = 0;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(p.x, (4.2 + 2.4) * p.s, p.z);
    dummy.rotation.y = (p.x * 13 + p.z * 7) % 3;
    dummy.updateMatrix();
    canopies.setMatrixAt(i, dummy.matrix);
  });
  scene.add(trunks, canopies);
}

/**
 * Le LAMELLE verticali della facciata (stile "La Cattedrale"): un anello di
 * listelli sottili che avvolge il catino, istanziato (un draw call).
 */
function addFins(scene: THREE.Scene, maxTop: number, night: boolean): void {
  const RX = 104;
  const RZ = 90;
  const hFin = Math.max(10, Math.min(30, maxTop * 0.85 + 6));
  const n = 168;
  const mat = new THREE.MeshStandardMaterial({
    color: night ? '#3a4556' : '#edece6',
    roughness: night ? 0.7 : 0.85,
    emissive: night ? new THREE.Color('#1d2b45') : new THREE.Color('#000000'),
    emissiveIntensity: night ? 0.35 : 0,
  });
  const fins = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, hFin, 2.4), mat, n);
  fins.castShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = RX * Math.sin(a);
    const z = RZ * Math.cos(a);
    dummy.position.set(x, hFin / 2 - 0.3, z);
    dummy.rotation.y = Math.atan2(x / (RX * RX), z / (RZ * RZ)); // normale dell'ellisse
    dummy.updateMatrix();
    fins.setMatrixAt(i, dummy.matrix);
  }
  scene.add(fins);
}

// ════════════════════════ IL CATINO CONTINUO (stile Royal Club Arena) ═══════════════════════

/** Punto della superellisse (n alto = rettangolo stondato) con normale esterna. */
function ringPoint(theta: number, d: number, a: number, b: number, n: number): THREE.Vector2 {
  const f = (u: number) => Math.sign(u) * Math.abs(u) ** (2 / n);
  const px = a * f(Math.cos(theta));
  const pz = b * f(Math.sin(theta));
  const nx = px / (a * a);
  const nz = pz / (b * b);
  const l = Math.hypot(nx, nz) || 1;
  return new THREE.Vector2(px + (nx / l) * d, pz + (nz / l) * d);
}

/** Anello swept: per ogni θ due punti 3D (interno/esterno) → striscia chiusa. */
function sweep(
  scene: THREE.Scene,
  mat: THREE.Material,
  N: number,
  fn: (theta: number) => { in: THREE.Vector3; out: THREE.Vector3 } | null,
  opts: { castShadow?: boolean; thetaFrom?: number; thetaTo?: number } = {},
): void {
  const t0 = opts.thetaFrom ?? 0;
  const t1 = opts.thetaTo ?? Math.PI * 2;
  const pos: number[] = [];
  const idx: number[] = [];
  const uv: number[] = [];
  let prev: { in: THREE.Vector3; out: THREE.Vector3 } | null = null;
  let count = 0;
  for (let i = 0; i <= N; i++) {
    const theta = t0 + ((t1 - t0) * i) / N;
    const p = fn(theta);
    if (!p) {
      prev = null;
      continue;
    }
    pos.push(p.in.x, p.in.y, p.in.z, p.out.x, p.out.y, p.out.z);
    uv.push(i / N, 0, i / N, 1);
    if (prev) {
      const k = count * 2;
      idx.push(k - 2, k - 1, k, k - 1, k + 1, k);
    }
    prev = p;
    count++;
  }
  if (idx.length === 0) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = opts.castShadow ?? false;
  mesh.receiveShadow = true;
  scene.add(mesh);
}

/** Gli archi dei settori sul giro [gradi]: centro e semiampiezza. */
const SECTOR_ARCS: Record<string, [number, number]> = {
  curvaSud: [0, 30],
  angoloSE: [45, 15],
  principale: [90, 30],
  angoloSO: [135, 15],
  curvaNord: [180, 30],
  angoloNO: [225, 15],
  distinti: [270, 30],
  angoloNE: [315, 15],
};

function sectorAtDeg(deg: number): string {
  const d = ((deg % 360) + 360) % 360;
  for (const [id, [c, h]] of Object.entries(SECTOR_ARCS)) {
    const delta = Math.abs(((d - c + 540) % 360) - 180);
    if (delta <= h) return id;
  }
  return 'curvaSud';
}

interface BowlMats {
  seatA: THREE.Material;
  seatB: THREE.Material;
  concrete: THREE.Material;
  roof: THREE.Material;
  fascia: THREE.Material;
  band: THREE.Material;
  crowdColors: THREE.Color[];
  crowdThr: number;
  night: boolean;
  accent: string;
  /** Grande impianto (≥15k): pelle esterna col nastro sponsor e cupola possibile. */
  grand: boolean;
}

/**
 * La CIOTOLA unica (richiesta utente: "come nelle foto, copiali e rifalli"):
 * anelli continui che seguono i posti veri di ogni settore (raccordi morbidi),
 * scalinate radiali color accento, ringhiere, nastro-pubblicità luminoso in
 * facciata; cupola chiusa con oculo luminoso e anello LED quando TUTTO è
 * coperto, tettoie ad arco altrimenti.
 */
function buildBowl(
  scene: THREE.Scene,
  sectors: Record<string, SectorView>,
  m: BowlMats,
): { markers: SectorMarker[]; maxTop: number } {
  const A0 = 63;
  const B0 = 45;
  const EXP = 2.6;
  const N = 160;
  const TIERS = [
    { depth: 13, h: 8 },
    { depth: 15, h: 10.5 },
    { depth: 17, h: 13 },
  ];
  const GAP = 1.8;

  const scaleOf = (id: string): number => {
    const sec = sectors[id];
    if (!sec || sec.seats === 0) return 0;
    const ref = id.startsWith('angolo') ? 2500 : id.startsWith('curva') ? 9000 : 15000;
    return Math.min(1.45, Math.max(0.35, Math.sqrt(sec.seats / ref)));
  };
  const tierRaw = (id: string, t: number): number => {
    const sec = sectors[id];
    if (!sec || sec.seats === 0 || t >= sec.tiers) return 0;
    return TIERS[t]!.h * scaleOf(id);
  };
  /**
   * Altezza dell'anello t a θ: il gradino per-settore convoluto con un coseno
   * rialzato (±12°), precalcolato per grado e interpolato. Il vecchio raccordo
   * a 3 campioni era una scala: con settori alti accanto ad angoli vuoti (es.
   * 27k di default) produceva denti verticali (feedback utente: "deformato").
   */
  const SMOOTH = 12;
  const profiles: Float32Array[] = [];
  for (let t = 0; t < TIERS.length; t++) {
    const prof = new Float32Array(360);
    for (let deg = 0; deg < 360; deg++) {
      let s = 0;
      let wSum = 0;
      for (let k = -SMOOTH; k <= SMOOTH; k++) {
        const w = 1 + Math.cos((Math.PI * k) / SMOOTH);
        s += w * tierRaw(sectorAtDeg(deg + k), t);
        wSum += w;
      }
      prof[deg] = s / wSum;
    }
    profiles.push(prof);
  }
  const hAt = (theta: number, t: number): number => {
    const deg = ((((theta * 180) / Math.PI) % 360) + 360) % 360;
    const i0 = Math.floor(deg) % 360;
    const f = deg - Math.floor(deg);
    const p = profiles[t]!;
    return p[i0]! * (1 - f) + p[(i0 + 1) % 360]! * f;
  };
  const dStart = (t: number): number => {
    let d = 2.5;
    for (let u = 0; u < t; u++) d += TIERS[u]!.depth + GAP;
    return d;
  };
  const yBaseAt = (theta: number, t: number): number => {
    let y = 0;
    for (let u = 0; u < t; u++) {
      const h = hAt(theta, u);
      y += h + Math.min(1.6, h * 0.5);
    }
    return y;
  };
  const topYAt = (theta: number): number => yBaseAt(theta, TIERS.length);
  const dShell = dStart(TIERS.length) + 1.2;

  const P = (theta: number, d: number, y: number): THREE.Vector3 => {
    const p = ringPoint(theta, d, A0, B0, EXP);
    return new THREE.Vector3(p.x, y, p.y);
  };

  // ---- Bordocampo: muretto scuro + LED pubblicitario che corre tutto il giro.
  const boardTex = adsTexture(`boards-${m.accent}-${m.night}`, m.accent, m.night);
  sweep(scene, m.concrete, N, (th) => ({ in: P(th, -1.6, 0), out: P(th, -1.6, 1.0) }));
  sweep(
    scene,
    m.night
      ? new THREE.MeshBasicMaterial({ map: boardTex })
      : new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.6 }),
    N,
    (th) => ({ in: P(th, -1.5, 0.1), out: P(th, -1.5, 1.15) }),
  );

  // ---- Gli ANELLI: pendenza, passerella, risalita — continui, raccordati.
  const railMat = new THREE.MeshStandardMaterial({
    color: '#e8e9ec',
    roughness: 0.4,
    emissive: new THREE.Color('#9aa3b6'),
    emissiveIntensity: m.night ? 0.35 : 0,
  });
  for (let t = 0; t < TIERS.length; t++) {
    const d0 = dStart(t);
    const d1 = d0 + TIERS[t]!.depth;
    const seat = t % 2 === 0 ? m.seatA : m.seatB;
    (seat as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    // Pendenza dei seggiolini.
    sweep(
      scene,
      seat,
      N,
      (th) => {
        const h = hAt(th, t);
        const y0 = yBaseAt(th, t);
        return { in: P(th, d0, y0), out: P(th, d1, y0 + h) };
      },
      { castShadow: true },
    );
    // Passerella dietro l'anello.
    sweep(scene, m.concrete, N, (th) => {
      const y = yBaseAt(th, t) + hAt(th, t);
      return { in: P(th, d1, y), out: P(th, d1 + GAP, y) };
    });
    // Risalita verticale verso l'anello sopra (solo dove esiste).
    if (t < TIERS.length - 1) {
      sweep(scene, m.concrete, N, (th) => {
        const yTop = yBaseAt(th, t) + hAt(th, t);
        const yNext = yBaseAt(th, t + 1);
        if (yNext <= yTop + 0.05) return null;
        return { in: P(th, d1 + GAP, yTop), out: P(th, d1 + GAP, yNext) };
      });
    }
    // Ringhiera bianca sul fronte dell'anello.
    sweep(scene, railMat, N, (th) => {
      const y0 = yBaseAt(th, t);
      if (hAt(th, t) < 1) return null;
      return { in: P(th, d0 + 0.15, y0 + 0.05), out: P(th, d0 + 0.15, y0 + 0.95) };
    });
  }

  // Le SCALINATE radiali (feedback utente: le scatole parevano pali storti) —
  // ora sono strisce swept APPOGGIATE alla pendenza, color accento.
  const aisleMat = new THREE.MeshStandardMaterial({
    color: m.accent,
    roughness: 0.6,
    emissive: new THREE.Color(m.accent),
    emissiveIntensity: m.night ? 0.3 : 0,
    side: THREE.DoubleSide,
  });
  const AISLES = 26;
  const halfW = 0.85 / ((A0 + B0) / 2); // ~0.85 unità di larghezza, in radianti
  for (let k = 0; k < AISLES; k++) {
    const thC = (k / AISLES) * Math.PI * 2 + Math.PI / AISLES;
    for (let t = 0; t < TIERS.length; t++) {
      if (hAt(thC, t) < 1.2) continue;
      const d0 = dStart(t);
      const d1 = d0 + TIERS[t]!.depth;
      sweep(
        scene,
        aisleMat,
        2,
        (th) => {
          const h = hAt(th, t);
          const y0 = yBaseAt(th, t);
          return { in: P(th, d0, y0 + 0.15), out: P(th, d1, y0 + h + 0.15) };
        },
        { thetaFrom: thC - halfW, thetaTo: thC + halfW },
      );
    }
  }

  // ---- La FOLLA sulla ciotola (istanze, densità dai paganti veri).
  const dummy = new THREE.Object3D();
  const crowdPos: { v: THREE.Vector3; c: THREE.Color }[] = [];
  for (let t = 0; t < TIERS.length; t++) {
    const d0 = dStart(t);
    const rows = Math.max(3, Math.floor(TIERS[t]!.depth / 2.3));
    for (let i = 0; i < N; i++) {
      const th = (i / N) * Math.PI * 2;
      const h = hAt(th, t);
      if (h < 1.2) continue;
      for (let r = 0; r < rows; r++) {
        for (let s = 0; s < 2; s++) {
          const hsh = (i * 73856093 + r * 19349663 + s * 83492791 + t * 97) >>> 0;
          if (hsh % 100 >= m.crowdThr) continue;
          const dd = d0 + ((r + 0.5) / rows) * TIERS[t]!.depth;
          const thJ = th + (((s - 0.5) * 0.55 + ((hsh % 7) - 3) * 0.02) * (Math.PI * 2)) / N;
          const y = yBaseAt(thJ, t) + ((r + 0.5) / rows) * hAt(thJ, t) + 0.8;
          crowdPos.push({ v: P(thJ, dd, y), c: m.crowdColors[hsh % m.crowdColors.length]! });
        }
      }
    }
  }
  if (crowdPos.length > 0) {
    const inst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1.0, 1.5, 0.75),
      new THREE.MeshStandardMaterial({ roughness: 0.95 }),
      crowdPos.length,
    );
    crowdPos.forEach((p, i) => {
      dummy.position.copy(p.v);
      dummy.rotation.y = Math.atan2(p.v.x, p.v.z);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      inst.setColorAt(i, p.c);
    });
    scene.add(inst);
  }

  // Quota del guscio: LISCIATA (feedback utente: "lo stadio è ondulato") —
  // media su ±14°; con la cupola piena, quota COSTANTE al colmo.
  const ids = Object.keys(SECTOR_ARCS);
  const builtIds = ids.filter((sid) => (sectors[sid]?.seats ?? 0) > 0);
  const fullDome =
    m.grand && builtIds.length === ids.length && builtIds.every((sid) => sectors[sid]!.covered);
  let maxTop = 0;
  for (let i = 0; i < N; i++) maxTop = Math.max(maxTop, topYAt((i / N) * Math.PI * 2));
  const topSmoothAt = (theta: number): number => {
    if (fullDome) return maxTop;
    let s = 0;
    for (let k = -2; k <= 2; k++) s += topYAt(theta + (k * 7 * Math.PI) / 180);
    // Mai sotto le gradinate vere: il guscio non deve farsi bucare dai settori
    // alti quando i vicini sono bassi o vuoti.
    return Math.max(topYAt(theta), s / 5);
  };

  if (m.grand) {
    // ---- La PELLE esterna dei grandi: muro + nastro sponsor luminoso con filetti.
    sweep(
      scene,
      new THREE.MeshStandardMaterial({ color: m.night ? '#15234d' : '#e3e2db', roughness: 0.85 }),
      N,
      (th) => ({ in: P(th, dShell, 0), out: P(th, dShell, Math.max(4, topSmoothAt(th) + 1.2)) }),
      { castShadow: true },
    );
    const ribbonTex = adsTexture(`ribbon-${m.accent}-${m.night}`, m.accent, m.night);
    sweep(
      scene,
      m.night
        ? new THREE.MeshBasicMaterial({ map: ribbonTex })
        : new THREE.MeshStandardMaterial({ map: ribbonTex, roughness: 0.55 }),
      N,
      (th) => {
        const top = topSmoothAt(th);
        if (top < 5) return null;
        return { in: P(th, dShell + 0.4, top * 0.42), out: P(th, dShell + 0.4, top * 0.42 + 4.6) };
      },
    );
    const trimMat = new THREE.MeshBasicMaterial({
      color: m.night ? new THREE.Color(1.1, 1.5, 1.4) : new THREE.Color('#9fd8cd'),
    });
    for (const off of [-0.5, 4.7]) {
      sweep(scene, trimMat, N, (th) => {
        const top = topSmoothAt(th);
        if (top < 5) return null;
        const y = top * 0.42 + off;
        return { in: P(th, dShell + 0.5, y), out: P(th, dShell + 0.5, y + 0.4) };
      });
    }
  } else {
    // ---- Il PROVINCIALE (3k-15k): catino aperto, retro in cemento a vista.
    sweep(
      scene,
      m.concrete,
      N,
      (th) => {
        const top = topSmoothAt(th);
        if (top < 1.5) return null;
        return { in: P(th, dShell, 0), out: P(th, dShell, top + 0.6) };
      },
      { castShadow: true },
    );
  }

  if (fullDome) {
    const rise = 9;
    const domeMat = new THREE.MeshStandardMaterial({
      color: m.night ? '#0e1b3f' : '#e9e8e2',
      roughness: 0.5,
      metalness: m.night ? 0.35 : 0.05,
      side: THREE.DoubleSide,
    });
    const opening = (th: number, d = 0) => {
      const p = ringPoint(th, d, 40, 27, 6); // oculo: rettangolo stondato sopra il campo
      return p;
    };
    const steps = 5;
    for (let s = 0; s < steps; s++) {
      const f0 = s / steps;
      const f1 = (s + 1) / steps;
      sweep(
        scene,
        domeMat,
        N,
        (th) => {
          const o = ringPoint(th, dShell + 0.6, A0, B0, EXP);
          const c = opening(th);
          // Bordo PIATTO al colmo (niente onde): la cupola parte da quota costante.
          const y0 = maxTop + 1.6 + Math.sin((f0 * Math.PI) / 2) * rise;
          const y1 = maxTop + 1.6 + Math.sin((f1 * Math.PI) / 2) * rise;
          return {
            in: new THREE.Vector3(o.x + (c.x - o.x) * f0, y0, o.y + (c.y - o.y) * f0),
            out: new THREE.Vector3(o.x + (c.x - o.x) * f1, y1, o.y + (c.y - o.y) * f1),
          };
        },
        { castShadow: true },
      );
    }
    const apexY = maxTop + 1.6 + rise;
    // L'anello LUMINOSO dell'oculo (ne accende il bloom) + il nastro LED appeso.
    sweep(
      scene,
      new THREE.MeshBasicMaterial({
        color: m.night ? new THREE.Color(1.8, 1.8, 1.6) : new THREE.Color('#f5f5ef'),
        side: THREE.DoubleSide,
      }),
      N,
      (th) => {
        const c = opening(th);
        return {
          in: new THREE.Vector3(c.x, apexY + 0.2, c.y),
          out: new THREE.Vector3(c.x, apexY - 1.0, c.y),
        };
      },
    );
    const ledTex = adsTexture(`oculus-${m.accent}-${m.night}`, m.accent, true);
    sweep(scene, new THREE.MeshBasicMaterial({ map: ledTex, side: THREE.DoubleSide }), N, (th) => {
      const c = opening(th, -0.4);
      return {
        in: new THREE.Vector3(c.x, apexY - 1.1, c.y),
        out: new THREE.Vector3(c.x, apexY - 3.2, c.y),
      };
    });
  } else {
    // Tettoie sui settori coperti: PIATTE per settore, alla quota massima del
    // loro arco, arretrate sopra le gradinate. Prima inseguivano il profilo
    // lisciato partendo quasi sul campo: con i vicini vuoti si torcevano in
    // lame scure sospese (feedback utente: "tutto deformato").
    const canopyMat = new THREE.MeshStandardMaterial({
      color: m.night ? '#262a33' : '#d8d9d1',
      roughness: 0.55,
      metalness: m.night ? 0.5 : 0.1,
      side: THREE.DoubleSide,
    });
    const dRoofIn = dStart(1);
    for (const sid of builtIds) {
      const sec = sectors[sid]!;
      if (!sec.covered) continue;
      const [c, h] = SECTOR_ARCS[sid]!;
      const t0 = ((c - h) * Math.PI) / 180;
      const t1 = ((c + h) * Math.PI) / 180;
      const segs = Math.max(10, Math.round((h / 180) * N));
      let yRoof = 0;
      for (let s = 0; s <= segs; s++) {
        yRoof = Math.max(yRoof, topSmoothAt(t0 + ((t1 - t0) * s) / segs));
      }
      if (yRoof < 2) continue;
      sweep(
        scene,
        canopyMat,
        segs,
        (th) => ({ in: P(th, dRoofIn, yRoof + 1.4), out: P(th, dShell + 2.4, yRoof + 3.0) }),
        { castShadow: true, thetaFrom: t0, thetaTo: t1 },
      );
      sweep(
        scene,
        m.fascia,
        segs,
        (th) => ({ in: P(th, dRoofIn, yRoof + 0.4), out: P(th, dRoofIn, yRoof + 1.4) }),
        { thetaFrom: t0, thetaTo: t1 },
      );
    }
  }

  // ---- Le ancore dei settori (anello di selezione): anche per i settori
  // VUOTI, così la regia può inquadrare l'angolo da costruire.
  const markers: SectorMarker[] = [];
  for (const sid of ids) {
    const [c] = SECTOR_ARCS[sid]!;
    const th = (c * Math.PI) / 180;
    const p = ringPoint(th, dShell + 5, A0, B0, EXP);
    markers.push({ id: sid, x: p.x, y: topSmoothAt(th) + (fullDome ? 14 : 8), z: p.y });
  }
  return { markers, maxTop };
}

/**
 * Texture "pubblicità": blocchi colorati deterministici su fondo blu notte —
 * il nastro sponsor della Royal (e i LED a bordocampo).
 */
function adsTexture(key: string, accent: string, lit: boolean): THREE.CanvasTexture {
  const t = canvasTex(key, 1024, 64, (x) => {
    x.fillStyle = lit ? '#0c1f4a' : '#20304f';
    x.fillRect(0, 0, 1024, 64);
    const cols = [accent, '#e8e9ee', '#6fb3ff', '#ffd166', '#ff6b81', '#3ddc97'];
    let px = 4;
    let i = 0;
    while (px < 1000) {
      const h = (i * 2654435761) >>> 0;
      const w = 34 + (h % 60);
      x.fillStyle = cols[h % cols.length]!;
      x.globalAlpha = lit ? 0.92 : 0.8;
      x.fillRect(px, 12, w, 40);
      // "Scritte": barrette scure dentro il blocco.
      x.globalAlpha = 0.85;
      x.fillStyle = '#0d1430';
      for (let b = 0; b < 3; b++) x.fillRect(px + 5, 20 + b * 10, w - 10, 3);
      px += w + 14;
      i++;
    }
    x.globalAlpha = 1;
  });
  t.repeat.set(4, 1);
  return t;
}

/** Impalcature + pannelli a strisce + gru sul settore in lavori. */
function addSectorWorks(
  scene: THREE.Scene,
  side: { len: number; dist: number; angle: number },
  tiers: number,
): void {
  const g = new THREE.Group();
  const height = 10 + tiers * 4;
  // Pannellatura da cantiere sulla facciata interna del settore.
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(side.len * 0.9, height * 0.55),
    new THREE.MeshLambertMaterial({
      map: stripeTexture(),
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    }),
  );
  panel.position.set(0, height * 0.32, -1.2);
  g.add(panel);
  // Tubi dell'impalcatura.
  const pole = new THREE.MeshLambertMaterial({ color: '#8b8b93' });
  const n = Math.max(4, Math.floor(side.len / 12));
  for (let i = 0; i <= n; i++) {
    const x = -side.len * 0.45 + (side.len * 0.9 * i) / n;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, height, 0.35), pole);
    m.position.set(x, height / 2, -0.4);
    g.add(m);
  }
  for (const y of [height * 0.33, height * 0.66]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(side.len * 0.9, 0.3, 0.3), pole);
    bar.position.set(0, y, -0.4);
    g.add(bar);
  }
  g.rotation.y = -side.angle;
  g.translateZ(side.dist - 1.5);
  scene.add(g);
  // La gru dietro il settore, oltre l'ultimo anello.
  const crane = new THREE.Group();
  addCrane(crane, side.len * 0.28, 0, 26 + tiers * 5, Math.PI);
  crane.rotation.y = -side.angle;
  crane.translateZ(side.dist + 16 + tiers * 6);
  scene.add(crane);
}

/** Una tribuna: cuneo estruso (spalti) su base in cemento — e la FOLLA sopra. */
function addStand(
  scene: THREE.Scene,
  side: { len: number; angle: number },
  dist: number,
  base: number,
  depth: number,
  height: number,
  seat: THREE.Material,
  concrete: THREE.Material,
  crowd?: THREE.Color[],
  crowdThr = 74,
): void {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(depth, height);
  shape.lineTo(depth, 0);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: side.len, bevelEnabled: false });
  // Profilo (X=profondità, Y=altezza) estruso lungo Z → ruota perché la lunghezza
  // corra lungo il lato e la salita vada VERSO L'ESTERNO del campo (+Z locale).
  geo.rotateY(-Math.PI / 2);
  geo.translate(side.len / 2, 0, 0);
  const mesh = new THREE.Mesh(geo, seat);
  mesh.position.y = base;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const g = new THREE.Group();
  g.add(mesh);
  if (base > 0) {
    // Basamento in cemento sotto gli anelli superiori.
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(side.len, base, depth), concrete);
    plinth.position.set(0, base / 2, depth / 2);
    plinth.castShadow = true;
    g.add(plinth);
  }

  // La folla: istanze sedute sulla pendenza, colori sociali con buchi realistici.
  if (crowd && crowd.length > 0 && height > 2) {
    const rows = Math.max(2, Math.floor(depth / 2.2));
    const perRow = Math.max(4, Math.floor(side.len / 1.9));
    const dummy = new THREE.Object3D();
    const positions: { x: number; y: number; z: number; c: THREE.Color }[] = [];
    for (let r = 0; r < rows; r++) {
      for (let i = 0; i < perRow; i++) {
        // Pseudo-caso deterministico: niente Math.random, la folla è stabile.
        const h = (r * 73856093 + i * 19349663 + Math.floor(dist * 7)) >>> 0;
        if (h % 100 >= crowdThr) continue; // seggiolini vuoti: densità dai paganti veri
        const zz = ((r + 0.5) / rows) * depth;
        positions.push({
          x: -side.len / 2 + ((i + 0.5) / perRow) * side.len + ((h % 7) - 3) * 0.08,
          y: base + (zz / depth) * height + 0.75,
          z: zz,
          c: crowd[h % crowd.length]!,
        });
      }
    }
    if (positions.length > 0) {
      const inst = new THREE.InstancedMesh(
        new THREE.BoxGeometry(1.05, 1.5, 0.75),
        new THREE.MeshStandardMaterial({ roughness: 0.95 }),
        positions.length,
      );
      positions.forEach((p, i) => {
        dummy.position.set(p.x, p.y, p.z);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        inst.setColorAt(i, p.c);
      });
      g.add(inst);
    }
  }

  g.rotation.y = -side.angle;
  // Dopo la rotazione, spingi il gruppo verso l'esterno lungo la normale del lato.
  g.translateZ(dist);
  scene.add(g);
}

/**
 * LA CITTÀ VERA IN 3D (richiesta utente, 2ª iterazione): gli edifici REALI di
 * OpenStreetMap attorno alle coordinate dello stadio, estrusi alle loro altezze —
 * i palazzi veri allineati alle strade vere della mappa a terra. Cache per club
 * (il toggle giorno/notte non riscarica). Fallback: contesto procedurale.
 */
// ---- Canvas texture con cache (usata dal cielo a gradiente diurno) ----
const texCache = new Map<string, THREE.CanvasTexture>();
function canvasTex(
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const hit = texCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  texCache.set(key, t);
  return t;
}

/** Cielo notturno: una cupola di stelle deterministiche sopra lo stadio. */
function addNightSky(scene: THREE.Scene): void {
  const pts: number[] = [];
  for (let i = 0; i < 550; i++) {
    const h = (i * 2654435761) >>> 0;
    const az = ((h % 3600) / 3600) * Math.PI * 2;
    const el = 0.08 + (((h >> 8) % 1000) / 1000) * 1.35;
    const r = 430;
    pts.push(r * Math.cos(el) * Math.cos(az), r * Math.sin(el), r * Math.cos(el) * Math.sin(az));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(
    geo,
    new THREE.PointsMaterial({ color: '#c8cfe4', size: 1.6, sizeAttenuation: false, fog: false }),
  );
  scene.add(stars);
}

/** Tettoia a sbalzo sopra l'ultimo anello, con fascia nel colore d'accento. */
function addRoof(
  scene: THREE.Scene,
  side: { len: number; angle: number },
  outerDist: number,
  y: number,
  depth: number,
  roofMat: THREE.Material,
  fascia: THREE.Material,
): void {
  const g = new THREE.Group();
  const slab = new THREE.Mesh(new THREE.BoxGeometry(side.len + 2, 0.8, depth), roofMat);
  slab.position.set(0, y, -depth / 2 + 2);
  slab.rotation.x = 0.06;
  g.add(slab);
  const edge = new THREE.Mesh(new THREE.BoxGeometry(side.len + 2, 1.6, 0.5), fascia);
  edge.position.set(0, y - 0.4, -depth + 2.2);
  g.add(edge);
  g.rotation.y = -side.angle;
  g.translateZ(outerDist);
  scene.add(g);
}

/**
 * L'arco di un settore angolare: dai due spigoli interni delle tribune adiacenti
 * (mezza lunghezza + fronte) ricava inizio, ampiezza e raggio interno del vuoto.
 * Ogni punto dell'arco a raggio ≥ r0 resta FUORI dai corpi delle tribune: è la
 * garanzia geometrica che elimina le compenetrazioni.
 */
function cornerSpan(
  sx: number,
  sz: number,
  halfLong: number,
  distLong: number,
  distShort: number,
  halfShort: number,
): { phiStart: number; phiSpan: number; r0: number } {
  const a1 = Math.atan2(sx * halfLong, sz * distLong);
  let a2 = Math.atan2(sx * distShort, sz * halfShort);
  if (a2 - a1 > Math.PI) a2 -= 2 * Math.PI;
  if (a1 - a2 > Math.PI) a2 += 2 * Math.PI;
  const phiStart = Math.min(a1, a2) + 0.03;
  const phiSpan = Math.max(0.12, Math.abs(a2 - a1) - 0.06);
  const r0 = Math.max(Math.hypot(halfLong, distLong), Math.hypot(distShort, halfShort)) + 0.5;
  return { phiStart, phiSpan, r0 };
}

/**
 * Gradinata angolare CURVA (lathe): anelli che raccordano le tribune come in un
 * vero catino, con folla, testate di cemento e tettoia ad arco se coperta.
 */
function addCornerArc(
  scene: THREE.Scene,
  arc: { phiStart: number; phiSpan: number; r0: number },
  tiers: { depth: number; height: number }[],
  covered: boolean,
  m: {
    seatA: THREE.Material;
    seatB: THREE.Material;
    concrete: THREE.Material;
    roof: THREE.Material;
    fascia: THREE.Material;
  },
  crowd?: THREE.Color[],
  crowdThr = 74,
): void {
  const { phiStart, phiSpan, r0 } = arc;
  const segs = Math.max(6, Math.round(phiSpan * 30));
  let r = r0;
  let base = 0;
  tiers.forEach((tier, t) => {
    const r1 = r + tier.depth;
    const yTop = base + tier.height;
    // Profilo chiuso (pendenza, retro, fondo) rivoluto sull'arco.
    const profile = [
      new THREE.Vector2(r, base),
      new THREE.Vector2(r1, yTop),
      new THREE.Vector2(r1, 0),
      new THREE.Vector2(r, 0),
      new THREE.Vector2(r, base),
    ];
    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(profile, segs, phiStart, phiSpan),
      t % 2 === 0 ? m.seatB : m.seatA,
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    // Testate: chiudono le estremità dell'arco verso le tribune.
    for (const phi of [phiStart, phiStart + phiSpan]) {
      const shape = new THREE.Shape();
      shape.moveTo(r, 0);
      shape.lineTo(r, base);
      shape.lineTo(r1, yTop);
      shape.lineTo(r1, 0);
      shape.closePath();
      const cap = new THREE.Mesh(new THREE.ShapeGeometry(shape), m.concrete);
      cap.rotation.y = phi - Math.PI / 2;
      scene.add(cap);
    }
    // La folla sull'arco, stessa mano deterministica delle tribune.
    if (crowd && crowd.length > 0 && tier.height > 2) {
      const rows = Math.max(2, Math.floor(tier.depth / 2.2));
      const dummy = new THREE.Object3D();
      const positions: { x: number; y: number; z: number; c: THREE.Color }[] = [];
      for (let rr = 0; rr < rows; rr++) {
        const rad = r + ((rr + 0.5) / rows) * tier.depth;
        const per = Math.max(3, Math.floor((rad * phiSpan) / 1.9));
        for (let i = 0; i < per; i++) {
          const h = (rr * 73856093 + i * 19349663 + Math.floor(r0 * 7) + t * 97) >>> 0;
          if (h % 100 >= crowdThr) continue;
          const phi = phiStart + ((i + 0.5) / per) * phiSpan;
          positions.push({
            x: rad * Math.sin(phi),
            z: rad * Math.cos(phi),
            y: base + ((rr + 0.5) / rows) * tier.height + 0.75,
            c: crowd[h % crowd.length]!,
          });
        }
      }
      if (positions.length > 0) {
        const inst = new THREE.InstancedMesh(
          new THREE.BoxGeometry(1.05, 1.5, 0.75),
          new THREE.MeshStandardMaterial({ roughness: 0.95 }),
          positions.length,
        );
        positions.forEach((p, i) => {
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.y = Math.atan2(p.x, p.z);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
          inst.setColorAt(i, p.c);
        });
        scene.add(inst);
      }
    }
    r = r1 + 1.5;
    base = yTop + 2;
  });
  if (covered) {
    // Tettoia curva: slab ad arco con fascia interna nel colore d'accento.
    const rOut = r + 0.5;
    const rIn = rOut - (10 + tiers.length * 2);
    const y = base + 2;
    const slab = new THREE.Mesh(
      new THREE.LatheGeometry(
        [
          new THREE.Vector2(rIn, y - 0.5),
          new THREE.Vector2(rOut, y + 0.4),
          new THREE.Vector2(rOut, y + 1.1),
          new THREE.Vector2(rIn, y + 0.2),
          new THREE.Vector2(rIn, y - 0.5),
        ],
        segs,
        phiStart,
        phiSpan,
      ),
      m.roof,
    );
    slab.castShadow = true;
    scene.add(slab);
    const edge = new THREE.Mesh(
      new THREE.LatheGeometry(
        [new THREE.Vector2(rIn + 0.3, y - 1.6), new THREE.Vector2(rIn + 0.3, y - 0.2)],
        segs,
        phiStart,
        phiSpan,
      ),
      m.fascia,
    );
    scene.add(edge);
  }
}

/**
 * Facciata esterna dei grandi stadi (≥40k): muro perimetrale dietro la tribuna,
 * costoloni verticali e banda orizzontale nel colore d'accento — che di notte
 * si accende in un anello luminoso attorno all'impianto.
 */
function addFacade(
  scene: THREE.Scene,
  side: { len: number; angle: number },
  outerDist: number,
  topBase: number,
  wallMat: THREE.Material,
  ribMat: THREE.Material,
  bandMat: THREE.Material,
): void {
  const g = new THREE.Group();
  const H = Math.max(10, topBase * 0.85);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(side.len + 4, H, 2), wallMat);
  wall.position.set(0, H / 2, 1);
  wall.castShadow = true;
  wall.receiveShadow = true;
  g.add(wall);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(side.len + 4.6, 1.4, 2.5), bandMat);
  stripe.position.set(0, H * 0.74, 1);
  g.add(stripe);
  const nRibs = Math.max(4, Math.round(side.len / 14));
  for (let i = 0; i <= nRibs; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.9, H, 2.6), ribMat);
    rib.position.set(-side.len / 2 + (i / nRibs) * side.len, H / 2, 1);
    g.add(rib);
  }
  g.rotation.y = -side.angle;
  g.translateZ(outerDist + 0.5);
  scene.add(g);
}

/** Maxischermi su due angoli opposti, montati su piloni, schermo acceso. */
function addScreens(scene: THREE.Scene, y: number, night: boolean, post: THREE.Material): void {
  for (const [sx, sz] of [
    [1, -1],
    [-1, 1],
  ] as const) {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(18, 10.5, 1),
      new THREE.MeshStandardMaterial({ color: '#101016', roughness: 0.6, metalness: 0.3 }),
    );
    frame.castShadow = true;
    g.add(frame);
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(16.6, 9),
      night
        ? // Colore sopra 1: lo schermo acceso entra nel bloom notturno.
          new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.72, 1.15) })
        : new THREE.MeshStandardMaterial({
            color: '#42506a',
            emissive: '#22354e',
            emissiveIntensity: 0.5,
            roughness: 0.4,
          }),
    );
    screen.position.z = 0.56;
    g.add(screen);
    const h = Math.max(4, y - 5.2);
    for (const px of [-6.5, 6.5]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.7, h, 8), post);
      pole.position.set(px, -5.2 - h / 2, -0.3);
      g.add(pole);
    }
    const d = 86 * Math.SQRT1_2;
    g.position.set(sx * d, y, sz * d);
    g.lookAt(0, Math.max(2, y * 0.45), 0);
    scene.add(g);
  }
}

/** Il terreno di gioco su canvas: erba con righe di taglio, o terra battuta. */
function pitchTexture(dirt: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1050;
  c.height = 680;
  const x = c.getContext('2d')!;
  if (dirt) {
    // Terra battuta: fondo bruno con chiazze irregolari (deterministiche).
    x.fillStyle = '#8a5f36';
    x.fillRect(0, 0, c.width, c.height);
    for (let i = 0; i < 60; i++) {
      const px = ((i * 197) % 1050) + 10;
      const py = ((i * 131) % 660) + 10;
      x.fillStyle = i % 2 === 0 ? 'rgba(120,79,44,0.5)' : 'rgba(158,113,66,0.45)';
      x.beginPath();
      x.ellipse(px, py, 26 + (i % 5) * 9, 14 + (i % 3) * 7, (i % 7) * 0.5, 0, Math.PI * 2);
      x.fill();
    }
  } else {
    for (let i = 0; i < 10; i++) {
      x.fillStyle = i % 2 === 0 ? '#1d6b35' : '#1a5f2f';
      x.fillRect((c.width / 10) * i, 0, c.width / 10, c.height);
    }
  }
  x.strokeStyle = dirt ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.85)';
  x.lineWidth = 4;
  x.strokeRect(30, 30, c.width - 60, c.height - 60);
  x.beginPath();
  x.moveTo(c.width / 2, 30);
  x.lineTo(c.width / 2, c.height - 30);
  x.stroke();
  x.beginPath();
  x.arc(c.width / 2, c.height / 2, 90, 0, Math.PI * 2);
  x.stroke();
  x.strokeRect(30, c.height / 2 - 200, 160, 400);
  x.strokeRect(c.width - 190, c.height / 2 - 200, 160, 400);
  x.strokeRect(30, c.height / 2 - 90, 55, 180);
  x.strokeRect(c.width - 85, c.height / 2 - 90, 55, 180);
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  return t;
}
