import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  RepeatWrapping,
  Shape,
  SphereGeometry,
  SRGBColorSpace,
  TubeGeometry,
  Vector3,
  type Curve,
} from 'three';

import { waterNormals } from '@/components/live/textures';
import { concrete, makeNoise } from '@/components/sites/textures';
import { containerGeometry, Kit, makeFinishes, type Built, type Finish, type Finishes } from './kit';
import { BERTH, BOARD, RAIL, ROAD, seaX, STATIONS, TRAIN_SPAN, TRUCK_SPAN, type RunState, type StationId } from './layout';
import { CONTAINER_TINTS, factory, loco, LOCO_L, mast, rtg, ship, shipStow, stsCrane, tower, truck, TRUCK_DECK, wagon, WAGON_DECK, WAGON_L, warehouse } from './models';

/**
 * The route as an architect's scale model: the Chakan plant, the ghat, the container
 * terminal at JNPT, the canal, Rotterdam and the buyer's DC, on one board with a truck, a
 * feeder ship and a train that stand where the schedule says the box is.
 *
 * The route panel shows it in daylight; the landing page shows the same board at night.
 * Nothing here knows about time or React state: it reads `run` every frame it draws.
 */
export interface WorldLamp {
  station: StationId;
  color: string;
  on: boolean;
  blink?: boolean;
}

const BOX_BLUE = '#2747B8';
const dummy = new Object3D();
const VS = 0.86;

/* --- Small helpers ---------------------------------------------------------------------------- */

function BuiltMesh({ built, fin, shadow = true }: { built: Built; fin: Finishes; shadow?: boolean }) {
  return (
    <>
      {(Object.keys(built) as Finish[]).map((k) => (
        <mesh key={k} geometry={built[k]} material={fin.mats[k]} castShadow={shadow && k !== 'lamp'} receiveShadow={k !== 'lamp'} />
      ))}
    </>
  );
}

interface Spot {
  x: number;
  y: number;
  z: number;
  s?: number;
  ry?: number;
  color?: string;
}

function Instances({ geo, material, spots, shadow = true }: { geo: BufferGeometry; material: MeshStandardMaterial; spots: Spot[]; shadow?: boolean }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const c = new Color();
    spots.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(0, p.ry ?? 0, 0);
      dummy.scale.setScalar(p.s ?? 1);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (p.color) m.setColorAt(i, c.set(p.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [spots]);
  return <instancedMesh ref={ref} args={[geo, material, spots.length]} castShadow={shadow} receiveShadow />;
}

/** A slab cut to a plan outline (x, z), top face at y = 0. */
function slab(points: [number, number][], thick: number, round = 0): BufferGeometry {
  const s = new Shape();
  points.forEach(([x, z], i) => (i ? s.lineTo(x, -z) : s.moveTo(x, -z)));
  s.closePath();
  const g = new ExtrudeGeometry(s, { depth: thick - round, bevelEnabled: round > 0, bevelSize: round, bevelThickness: round, bevelSegments: 2, bevelOffset: -round });
  return g.rotateX(-Math.PI / 2).translate(0, -thick, 0);
}

/** Contour layers, the way a relief is built in a model shop: stacked board cut to the line. */
function contours(cx: number, cz: number, rx: number, rz: number, layers: number, step: number, seed: number, low: string, high: string): Built {
  const noise = makeNoise(seed);
  const k = new Kit();
  const a = new Color(low);
  const b = new Color(high);
  const c = new Color();
  for (let l = 0; l < layers; l++) {
    const f = 1 - (l / layers) * 0.86;
    const pts: [number, number][] = [];
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * Math.PI * 2;
      const n = noise((i / 72) * 9 + 0.01, l * 0.33 + 0.5, 9) * 0.5 + noise((i / 72) * 18 + 0.01, l * 0.5 + 3.5, 18) * 0.22;
      const r = f * (0.68 + n * 0.52);
      pts.push([cx + Math.cos(t) * rx * r + l * 0.02, Math.max(-BOARD.z + 0.02, Math.min(BOARD.z - 0.02, cz + Math.sin(t) * rz * r))]);
    }
    const g = slab(pts, step);
    g.translate(0, step * (l + 1), 0);
    k.add('matte', `#${c.copy(a).lerp(b, l / Math.max(1, layers - 1)).getHexString()}`, g);
  }
  return k.build();
}

/** A flat strip along a curve, laid on the ground. */
function ribbon(curve: Curve<Vector3>, width: number, y: number, n = 160): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const len = curve.getLength();
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n);
    const t = curve.getTangentAt(i / n);
    const nx = -t.z;
    const nz = t.x;
    pos.push(p.x + (nx * width) / 2, y, p.z + (nz * width) / 2, p.x - (nx * width) / 2, y, p.z - (nz * width) / 2);
    uv.push((i / n) * len, 0, (i / n) * len, 1);
    if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Spots along a curve, offset sideways. */
function along(curve: Curve<Vector3>, every: number, off: number, y: number, from = 0, to = 1): Spot[] {
  const len = curve.getLength();
  const n = Math.floor((len * (to - from)) / every);
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = Math.min(1, from + ((i * every) / len));
    const p = curve.getPointAt(t);
    const d = curve.getTangentAt(t);
    return { x: p.x - d.z * off, y, z: p.z + d.x * off, ry: Math.atan2(-d.z, d.x) };
  });
}

const q = new Quaternion();
const FWD = new Vector3(1, 0, 0);
function place(o: Object3D | null, curve: Curve<Vector3>, t: number, y: number) {
  if (!o) return;
  const u = Math.max(0, Math.min(1, t));
  curve.getPointAt(u, o.position);
  o.position.y = y;
  o.quaternion.copy(q.setFromUnitVectors(FWD, curve.getTangentAt(u).setY(0).normalize()));
}

/* --- Textures painted for the board ------------------------------------------------------------ */

function roadTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#4a4f50';
  x.fillRect(0, 0, 256, 256);
  const im = x.getImageData(0, 0, 256, 256);
  for (let i = 0; i < im.data.length; i += 4) {
    const d = ((i * 7919) % 23) - 11;
    im.data[i] += d;
    im.data[i + 1] += d;
    im.data[i + 2] += d;
  }
  x.putImageData(im, 0, 0);
  x.fillStyle = '#e9e7da';
  x.fillRect(0, 14, 256, 6);
  x.fillRect(0, 236, 256, 6);
  for (const y of [70, 180]) x.fillRect(0, y, 120, 5);
  x.fillStyle = '#6d726f';
  x.fillRect(0, 121, 256, 14);
  x.fillStyle = '#dfb23a';
  x.fillRect(0, 126, 256, 3);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = RepeatWrapping;
  t.anisotropy = 12;
  return t;
}

function nameplate(night: boolean) {
  const c = document.createElement('canvas');
  c.width = 8192;
  c.height = 178;
  const x = c.getContext('2d')!;
  x.fillStyle = '#1b2220';
  x.fillRect(0, 0, c.width, c.height);
  const px = c.width / (BOARD.x * 2);
  x.textAlign = 'left';
  x.textBaseline = 'middle';
  for (const s of STATIONS) {
    const X = (s.x - 1.75 + BOARD.x) * px;
    x.fillStyle = '#f0f1ea';
    x.font = '700 78px "Archivo Variable", sans-serif';
    x.fillText(s.name.toUpperCase(), X, 62);
    x.fillStyle = night ? '#9aa8a2' : '#a9b3ae';
    x.font = '500 38px "JetBrains Mono Variable", monospace';
    x.fillText(s.code, X, 130);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 12;
  return t;
}

/* --- The board --------------------------------------------------------------------------------- */

const WEST: [number, number][] = [[-BOARD.x, -BOARD.z], [-2.9, -BOARD.z], [-2.75, -2.4], [-3.0, -1.2], [-2.95, 0.02], [-9.35, 0.02], [-9.5, 0.8], [-9.1, 1.7], [-9.6, 2.6], [-9.3, BOARD.z], [-BOARD.x, BOARD.z]];
const EAST: [number, number][] = [[4.75, -BOARD.z], [BOARD.x, -BOARD.z], [BOARD.x, BOARD.z], [11.5, BOARD.z], [11.8, 2.5], [11.35, 1.6], [11.6, 0.02], [4.7, 0.02], [4.85, -1.4], [4.6, -2.3]];
const CANAL_N: [number, number][] = [[-1.5, -BOARD.z], [2.9, -BOARD.z], [2.6, -2.2], [2.95, -1.1], [2.45, -0.15], [1.7, 0.06], [-0.4, 0.06], [-1.15, -0.2], [-1.45, -1.3], [-1.2, -2.4]];
const CANAL_S: [number, number][] = [[-1.1, BOARD.z], [-1.3, 2.5], [-0.9, 1.5], [-0.35, 1.18], [1.75, 1.18], [2.35, 1.45], [2.7, 2.4], [2.4, BOARD.z]];

export function RouteWorld({
  run,
  night = false,
  lamps = [],
  alert = null,
  onPick,
  children,
}: {
  run: RefObject<RunState>;
  night?: boolean;
  lamps?: WorldLamp[];
  alert?: 'road' | 'port' | 'sea' | null;
  onPick?: (id: StationId) => void;
  children?: ReactNode;
}) {
  const invalidate = useThree((s) => s.invalidate);
  const gl = useThree((s) => s.gl);
  const fin = useMemo(() => makeFinishes(), []);
  useEffect(() => {
    fin.setNight(night ? 1 : 0);
  }, [fin, night]);

  const m = useMemo(
    () => ({
      truck: truck(),
      ship: ship(),
      loco: loco(),
      wagon: wagon(),
      crane: stsCrane(),
      crane2: stsCrane('#c9502e'),
      rtg: rtg(),
      factory: factory(),
      warehouse: warehouse(),
      mast: mast(),
      box: containerGeometry(true),
      boxLite: containerGeometry(false),
    }),
    [],
  );

  const geo = useMemo(() => {
    const conc = concrete([176, 178, 174], 'stage-concrete', 128);
    const slabs = { west: slab(WEST, 0.34, 0.03), east: slab(EAST, 0.34, 0.03), n: slab(CANAL_N, 0.34, 0.03), s: slab(CANAL_S, 0.34, 0.03) };
    const quay = (x0: number, x1: number) => slab([[x0, -2.95], [x1, -2.95], [x1, 0.03], [x0, 0.03]], 0.02).translate(0, 0.014, 0);
    const uvPlan = (g: BufferGeometry) => {
      const p = g.getAttribute('position');
      const uv = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        uv[i * 2] = p.getX(i) * 0.5;
        uv[i * 2 + 1] = p.getZ(i) * 0.5;
      }
      g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
      return g;
    };
    return {
      conc,
      slabs,
      quayW: uvPlan(quay(-9.2, -3.1)),
      quayE: uvPlan(quay(4.95, 10.4)),
      yardW: uvPlan(slab([[-15.9, -0.4], [-11.9, -0.4], [-11.9, 0.0], [-15.9, 0.0]], 0.02).translate(0, 0.014, 0)),
      road: ribbon(ROAD, 0.46, 0.022),
      ballast: ribbon(RAIL, 0.34, 0.018),
      railL: new TubeGeometry(offsetCurve(RAIL, 0.072 * VS), 220, 0.0085, 5),
      railR: new TubeGeometry(offsetCurve(RAIL, -0.072 * VS), 220, 0.0085, 5),
      ghat: contours(-10.9, -2.55, 1.75, 1.05, 11, 0.085, 5, '#8f9a78', '#5f6f55'),
      ghat2: contours(-11.7, 2.0, 2.0, 1.15, 8, 0.08, 23, '#97a17f', '#6d7b5f'),
      dunesN: contours(0.8, -2.2, 1.35, 0.95, 5, 0.05, 61, '#d6c193', '#c2a671'),
      dunesS: contours(0.8, 2.6, 1.1, 0.7, 4, 0.05, 97, '#d6c193', '#c2a671'),
      rise: contours(15.2, 2.4, 1.5, 0.9, 4, 0.06, 131, '#9aa884', '#7c8d6b'),
    };
  }, []);

  const skyline = useMemo(() => {
    const k = new Kit();
    const rnd = makeNoise(9);
    const at = (x: number, z: number, i: number, h: number) => k.put(tower(0.26 + rnd(i + 0.2, 1.5, 64) * 0.2, h, 0.26 + rnd(i + 0.7, 4.5, 64) * 0.18, i % 3 ? '#e3e5de' : '#d3d7d0'), x, 0, z);
    for (let i = 0; i < 9; i++) at(11.3 + i * 0.62, -2.95 + (i % 2) * 0.42, i, 0.34 + rnd(i * 1.7 + 0.3, 2.2, 64) * 0.9);
    for (let i = 0; i < 6; i++) at(-16.4 + i * 0.6, 2.95 - (i % 2) * 0.45, i + 20, 0.22 + rnd(i * 2.1 + 0.3, 8.2, 64) * 0.45);
    for (let i = 0; i < 4; i++) at(12.6 + i * 0.55, 1.75 + (i % 2) * 0.4, i + 40, 0.2 + rnd(i * 1.3 + 0.3, 5.1, 64) * 0.35);
    return k.build();
  }, []);

  const spots = useMemo(() => {
    const rnd = makeNoise(17);
    const tints = (i: number) => CONTAINER_TINTS[(i * 7 + Math.floor(i / 5) * 3) % CONTAINER_TINTS.length];
    const yard: Spot[] = [];
    let i = 0;
    for (const [x0, x1] of [[-8.5, -3.7], [5.5, 10]] as const)
      for (let x = x0; x <= x1; x += 0.62)
        for (let r = 0; r < 4; r++) {
          const tiers = 1 + Math.floor(rnd(x * 3.1 + 60, r * 2.3 + 1, 256) * 3.6);
          for (let t = 0; t < tiers; t++) yard.push({ x, y: 0.03 + t * 0.147, z: -2.78 + r * 0.15, s: 0.5, color: tints(i++) });
        }
    const stow: Spot[] = shipStow().map((p, j) => ({ ...p, color: p.x > 0.35 && p.x < 0.5 && Math.abs(p.z) < 0.05 && p.y > 1 ? BOX_BLUE : tints(j) }));
    const trees: Spot[] = [];
    const tree = (x: number, z: number, s: number, hue: number) => trees.push({ x, y: s * 0.95, z, s, ry: hue * 6, color: ['#6f8460', '#7d9069', '#5f7556', '#879870'][Math.floor(hue * 4) % 4] });
    for (let j = 0; j < 150; j++) {
      const a = rnd(j * 1.31 + 0.4, 3.3, 256);
      const b = rnd(j * 2.17 + 0.6, 9.7, 256);
      const x = -16.6 + a * 7;
      const z = 0.75 + b * 2.5;
      if (Math.hypot((x + 11.7) / 2, (z - 2) / 1.2) > 0.72) tree(x, z, 0.05 + rnd(j + 0.5, 20.1, 256) * 0.06, rnd(j + 0.1, 30, 256));
    }
    for (let j = 0; j < 90; j++) {
      const x = 11.8 + rnd(j * 1.7 + 0.2, 41.3, 256) * 5;
      const z = 1.05 + rnd(j * 1.1 + 0.8, 52.4, 256) * 2.2;
      if (Math.hypot((x - 15.2) / 1.5, (z - 2.4) / 0.9) > 0.7 && !(x > 12.2 && x < 14.8 && z > 1.4 && z < 2.5)) tree(x, z, 0.05 + rnd(j + 0.5, 60.1, 256) * 0.05, rnd(j + 0.1, 70, 256));
    }
    for (const t of along(ROAD, 0.34, 0.36, 0, 0.02, 0.6)) tree(t.x, t.z, 0.055, 0.3);
    return {
      yard,
      stow,
      trees,
      sleepers: along(RAIL, 0.075, 0, 0.021),
      posts: along(RAIL, 0.9, 0.2, 0),
      masts: [[-9, -1.95], [-6.9, -1.95], [-4.8, -1.95], [5.3, -1.95], [7.4, -1.95], [9.5, -1.95]].map(([x, z]) => ({ x, y: 0.02, z })),
    };
  }, []);

  /* Materials that belong to the board. */
  const mats = useMemo(() => {
    const wn = waterNormals().clone();
    wn.repeat.set(9, 2);
    wn.needsUpdate = true;
    return {
      base: new MeshStandardMaterial({ color: night ? '#161c1a' : '#252d2a', roughness: 0.42, metalness: 0.55 }),
      ground: new MeshStandardMaterial({ color: '#b3b89c', roughness: 0.95 }),
      groundEu: new MeshStandardMaterial({ color: '#a9b696', roughness: 0.95 }),
      sand: new MeshStandardMaterial({ color: '#dac79c', roughness: 0.96 }),
      quay: new MeshStandardMaterial({ map: geo.conc.map, roughnessMap: geo.conc.roughnessMap, normalMap: geo.conc.normalMap, roughness: 1 }),
      road: new MeshStandardMaterial({ map: roadTexture(), roughness: 0.9 }),
      ballast: new MeshStandardMaterial({ color: '#8a857a', roughness: 1 }),
      steel: new MeshStandardMaterial({ color: '#b9bfbd', roughness: 0.28, metalness: 0.95 }),
      sleeper: new MeshStandardMaterial({ color: '#b7b4a8', roughness: 0.9 }),
      tree: new MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true }),
      box: new MeshPhysicalMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.46, metalness: 0.15, clearcoat: 0.3, clearcoatRoughness: 0.35, side: DoubleSide }),
      hero: new MeshPhysicalMaterial({ color: BOX_BLUE, vertexColors: true, roughness: 0.32, metalness: 0.2, clearcoat: 0.9, clearcoatRoughness: 0.18, emissive: new Color(BOX_BLUE), emissiveIntensity: night ? 0.5 : 0.12, side: DoubleSide }),
      water: new MeshPhysicalMaterial({ color: night ? '#0b2530' : '#1c5563', roughness: 0.13, metalness: 0.05, normalMap: wn, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: night ? 0.7 : 1.15 }),
      plate: new MeshStandardMaterial({ map: nameplate(night), roughness: 0.5, metalness: 0.45 }),
      rail: new MeshStandardMaterial({ color: '#39433f', roughness: 0.5, metalness: 0.5 }),
      lit: new MeshBasicMaterial({ color: new Color('#2fd07c').multiplyScalar(night ? 2.4 : 1.05) }),
      alert: new MeshBasicMaterial({ color: new Color('#ff3d2c').multiplyScalar(night ? 2.4 : 1.1) }),
      lens: new MeshBasicMaterial({ color: '#ffffff' }),
      bezel: new MeshStandardMaterial({ color: '#8f9794', roughness: 0.25, metalness: 0.95 }),
      foam: new MeshBasicMaterial({ color: '#dfeef0', transparent: true, opacity: night ? 0.16 : 0.34, depthWrite: false, map: foamTexture() }),
    };
  }, [night, geo]);

  useLayoutEffect(() => {
    mats.water.normalScale.set(0.35, 0.35);
  }, [mats]);

  useEffect(() => () => fin.dispose(), [fin]);

  /* The inlaid route line: graphite ahead of the box, lit green behind it. */
  const lines = useMemo(() => {
    const sea = { getPointAt: (t: number) => new Vector3(BERTH.from + t * (BERTH.to - BERTH.from), -0.12, BERTH.z + 0.62) };
    const mk = (pts: Vector3[], r: number) => {
      return new TubeGeometry(new CatmullRomCurve3(pts), 240, r, 6);
    };
    const side = (curve: Curve<Vector3>, off: number, a: number, b: number) =>
      Array.from({ length: 60 }, (_, i) => {
        const t = a + (i / 59) * (b - a);
        const p = curve.getPointAt(t);
        const d = curve.getTangentAt(t);
        return new Vector3(p.x - d.z * off, 0.04, p.z + d.x * off);
      });
    return {
      road: mk(side(ROAD, 0.27, TRUCK_SPAN[0], 1), 0.016),
      sea: mk(Array.from({ length: 40 }, (_, i) => sea.getPointAt(i / 39)), 0.016),
      rail: mk(side(RAIL, 0.22, 0.2, TRAIN_SPAN[1]), 0.016),
    };
  }, []);
  const litRefs = useRef<Record<'road' | 'sea' | 'rail', Mesh | null>>({ road: null, sea: null, rail: null });
  const litGeo = useMemo(() => ({ road: lines.road.clone(), sea: lines.sea.clone(), rail: lines.rail.clone() }), [lines]);

  /* Movers. */
  const truckRef = useRef<Group>(null);
  const shipRef = useRef<Group>(null);
  const wakeRef = useRef<Mesh>(null);
  const locoRef = useRef<Group>(null);
  const w1 = useRef<Group>(null);
  const w2 = useRef<Group>(null);
  const heroTruck = useRef<Mesh>(null);
  const heroShip = useRef<Mesh>(null);
  const heroTrain = useRef<Mesh>(null);
  const cur = useRef<RunState & { init: boolean }>({ origin: 0, main: 0, dest: 0, on: 'truck', init: false });

  useFrame((state, dt) => {
    const t = run.current;
    const c = cur.current;
    if (!t) return;
    const k = c.init ? 1 - Math.exp(-Math.min(dt, 0.1) * 4.5) : 1;
    let moving = false;
    const speed = Math.abs(t.main - c.main);
    for (const key of ['origin', 'main', 'dest'] as const) {
      const d = t[key] - c[key];
      if (Math.abs(d) > 1e-4) moving = true;
      c[key] += d * k;
    }
    c.init = true;
    place(truckRef.current, ROAD, TRUCK_SPAN[0] + c.origin * (TRUCK_SPAN[1] - TRUCK_SPAN[0]), 0.022);
    if (shipRef.current) {
      const under = c.main > 0.004 && c.main < 0.996;
      shipRef.current.position.set(seaX(c.main), -0.335 + (under ? Math.sin(state.clock.elapsedTime * 0.9) * 0.006 : 0), BERTH.z);
      shipRef.current.rotation.x = under ? Math.sin(state.clock.elapsedTime * 0.7) * 0.006 : 0;
    }
    if (wakeRef.current) {
      wakeRef.current.visible = c.main > 0.01 && c.main < 0.99;
      wakeRef.current.scale.y = 0.7 + Math.min(1, speed * 30) * 0.4;
    }
    const len = RAIL.getLength();
    const tr = TRAIN_SPAN[0] + c.dest * (TRAIN_SPAN[1] - TRAIN_SPAN[0]);
    place(locoRef.current, RAIL, tr - (LOCO_L * VS) / 2 / len, 0.028);
    place(w1.current, RAIL, tr - ((LOCO_L + WAGON_L / 2 + 0.03) * VS) / len, 0.028);
    place(w2.current, RAIL, tr - ((LOCO_L + WAGON_L * 1.5 + 0.06) * VS) / len, 0.028);
    if (heroTruck.current) heroTruck.current.visible = t.on === 'truck';
    if (heroShip.current) heroShip.current.visible = t.on === 'ship';
    if (heroTrain.current) heroTrain.current.visible = t.on === 'train';

    // The lit part of the inlaid line follows the carriers.
    const clip = (g: BufferGeometry, f: number) => g.setDrawRange(0, Math.floor((g.index!.count * Math.max(0, Math.min(1, f))) / 36) * 36);
    clip(litGeo.road, c.origin * 0.94 + (c.main > 0 ? 0.06 : 0));
    clip(litGeo.sea, (seaX(c.main) - BERTH.from) / (BERTH.to - BERTH.from));
    clip(litGeo.rail, c.dest);
    for (const [key, f] of [['road', c.origin], ['sea', c.main], ['rail', c.dest]] as const) {
      const r = litRefs.current[key];
      if (r) r.visible = f > 0.004;
    }

    const wn = mats.water.normalMap!;
    wn.offset.set((state.clock.elapsedTime * 0.006) % 1, (state.clock.elapsedTime * 0.004) % 1);
    if (moving) invalidate();
  });

  /* Lamps on the front console: glass lens over a machined bezel, one per milestone. */
  const lampRef = useRef<InstancedMesh>(null);
  const lampSpots = useMemo(() => {
    const count: Partial<Record<StationId, number>> = {};
    return lamps.map((l) => {
      const i = count[l.station] ?? 0;
      count[l.station] = i + 1;
      const s = STATIONS.find((x) => x.id === l.station)!;
      return { x: s.x + 0.72 + i * 0.27, ...CONSOLE_POINT };
    });
  }, [lamps]);
  const paintLamps = useRef<(on: boolean) => void>(() => undefined);
  useLayoutEffect(() => {
    const mesh = lampRef.current;
    const tint = new Color();
    lampSpots.forEach((p, i) => {
      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(CONSOLE_TILT, 0, 0);
      dummy.scale.set(1, 1, 0.6);
      dummy.updateMatrix();
      mesh?.setMatrixAt(i, dummy.matrix);
    });
    if (mesh) mesh.instanceMatrix.needsUpdate = true;
    paintLamps.current = (phase) => {
      if (!mesh) return;
      lamps.forEach((l, i) => {
        const lit = l.on && (!l.blink || phase);
        mesh.setColorAt(i, tint.set(l.color).multiplyScalar(lit ? (night ? 2.6 : 1.35) : 0.16));
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    paintLamps.current(true);
    invalidate();
  }, [lamps, lampSpots, night, invalidate]);
  const blinking = lamps.some((l) => l.blink && l.on);
  useEffect(() => {
    if (!blinking) return;
    let on = true;
    const id = setInterval(() => {
      on = !on;
      paintLamps.current(on);
      invalidate();
    }, 560);
    return () => clearInterval(id);
  }, [blinking, invalidate]);

  useEffect(() => {
    // The first frames compile and upload; keep drawing until the light has arrived.
    let n = 0;
    const id = setInterval(() => {
      invalidate();
      if (++n > 14) clearInterval(id);
    }, 160);
    return () => clearInterval(id);
  }, [invalidate, gl]);

  const bezelSpots = useMemo<Spot[]>(() => lampSpots, [lampSpots]);
  const bezelGeo = useMemo(() => new CylinderGeometry(0.094, 0.1, 0.035, 28).rotateX(Math.PI / 2 + CONSOLE_TILT), []);
  const treeGeo = useMemo(() => new IcosahedronGeometry(1, 1), []);
  const sleeperGeo = useMemo(() => new BoxGeometry(0.026, 0.014, 0.24), []);
  const postGeo = useMemo(() => {
    const k = new Kit();
    k.cyl('steel', '#8b9294', 0.008, 0.62, 0, 0.31, 0, 'y', 8);
    k.bar('steel', '#8b9294', [0, 0.58, 0], [0, 0.56, -0.21], 0.008);
    return k.build().steel!;
  }, []);
  const wire = useMemo(() => new TubeGeometry(offsetCurve(RAIL, 0, 0.53), 160, 0.0028, 4), []);
  const lensGeo = useMemo(() => new SphereGeometry(0.066, 20, 14), []);
  const wakeGeo = useMemo(() => new PlaneGeometry(3.4, 0.95).rotateX(-Math.PI / 2), []);

  const pick = (id: StationId) => (e: ThreeEvent<MouseEvent>) => {
    if (!onPick || e.delta > 6) return;
    e.stopPropagation();
    onPick(id);
  };

  return (
    <group>
      {/* Plinth, water and land. */}
      <mesh geometry={PLINTH} material={mats.base} position={[0, -0.62, 0]} castShadow receiveShadow />
      <mesh material={mats.water} position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[BOARD.x * 2 - 0.02, BOARD.z * 2 - 0.02]} />
      </mesh>
      <mesh geometry={geo.slabs.west} material={mats.ground} receiveShadow castShadow />
      <mesh geometry={geo.slabs.east} material={mats.groundEu} receiveShadow castShadow />
      <mesh geometry={geo.slabs.n} material={mats.sand} receiveShadow castShadow />
      <mesh geometry={geo.slabs.s} material={mats.sand} receiveShadow castShadow />
      <mesh geometry={geo.quayW} material={mats.quay} receiveShadow />
      <mesh geometry={geo.quayE} material={mats.quay} receiveShadow />
      <mesh geometry={geo.yardW} material={mats.quay} receiveShadow />
      <mesh geometry={geo.road} material={mats.road} receiveShadow />
      <mesh geometry={geo.ballast} material={mats.ballast} receiveShadow />
      <mesh geometry={geo.railL} material={mats.steel} receiveShadow />
      <mesh geometry={geo.railR} material={mats.steel} receiveShadow />
      <mesh geometry={wire} material={mats.steel} />
      <BuiltMesh built={geo.ghat} fin={fin} />
      <BuiltMesh built={geo.ghat2} fin={fin} />
      <BuiltMesh built={geo.dunesN} fin={fin} />
      <BuiltMesh built={geo.dunesS} fin={fin} />
      <BuiltMesh built={geo.rise} fin={fin} />
      <BuiltMesh built={skyline} fin={fin} />
      <Instances geo={treeGeo} material={mats.tree} spots={spots.trees} />
      <Instances geo={sleeperGeo} material={mats.sleeper} spots={spots.sleepers} shadow={false} />
      <Instances geo={postGeo} material={mats.steel} spots={spots.posts} />

      {/* Console with the milestone lamps. */}
      <mesh position={[0, CONSOLE_POINT.y, CONSOLE_POINT.z]} rotation={[CONSOLE_TILT, 0, 0]} material={mats.plate} receiveShadow>
        <planeGeometry args={[BOARD.x * 2, 0.73]} />
      </mesh>
      {lampSpots.length > 0 && (
        <>
          <Instances key={`b${bezelSpots.length}`} geo={bezelGeo} material={mats.bezel} spots={bezelSpots} />
          <instancedMesh key={`l${lampSpots.length}`} ref={lampRef} args={[lensGeo, mats.lens, lampSpots.length]} frustumCulled={false} />
        </>
      )}

      {/* The route line. */}
      {(['road', 'sea', 'rail'] as const).map((k) => (
        <group key={k}>
          <mesh geometry={lines[k]} material={alert && (alert === k || (alert === 'port' && k === 'road')) ? mats.alert : mats.rail} />
          <mesh ref={(r) => void (litRefs.current[k] = r)} geometry={litGeo[k]} material={mats.lit} scale={[1, 1.04, 1]} position={[0, 0.004, 0]} />
        </group>
      ))}

      {/* Chakan. */}
      <group onClick={pick('chakan')} position={[-14.0, 0.01, -1.2]}>
        <BuiltMesh built={m.factory} fin={fin} />
      </group>

      {/* Terminals. */}
      {([['jnpt', -7.6, m.crane], ['jnpt', -6.1, m.crane], ['jnpt', -4.6, m.crane2], ['rotterdam', 6.7, m.crane2], ['rotterdam', 8.4, m.crane]] as const).map(([id, x, c], i) => (
        <group key={i} position={[x, 0.015, -0.08]} onClick={pick(id)}>
          <BuiltMesh built={c} fin={fin} />
        </group>
      ))}
      {[-7.1, -4.9, 6.6, 9.1].map((x) => (
        <group key={x} position={[x, 0.015, -2.52]} scale={0.72}>
          <BuiltMesh built={m.rtg} fin={fin} />
        </group>
      ))}
      {spots.masts.map((p, i) => (
        <group key={i} position={[p.x, p.y, p.z]}>
          <BuiltMesh built={m.mast} fin={fin} />
        </group>
      ))}
      <Instances geo={m.boxLite} material={mats.box} spots={spots.yard} />

      {/* Duisburg. */}
      <group onClick={pick('duisburg')} position={[14.3, 0.01, -1.0]}>
        <BuiltMesh built={m.warehouse} fin={fin} />
      </group>

      {/* Truck. */}
      <group ref={truckRef}>
        <group scale={VS}>
          <BuiltMesh built={m.truck} fin={fin} />
          <mesh ref={heroTruck} geometry={m.box} material={mats.hero} position={[-0.11, TRUCK_DECK, 0]} castShadow receiveShadow />
        </group>
      </group>

      {/* Ship. */}
      <group ref={shipRef}>
        <BuiltMesh built={m.ship} fin={fin} />
        <Instances geo={m.boxLite} material={mats.box} spots={spots.stow} />
        <mesh ref={heroShip} geometry={m.box} material={mats.hero} position={[0.425, 1.07, 0]} scale={0.37} castShadow />
        <mesh ref={wakeRef} geometry={wakeGeo} material={mats.foam} position={[-3.6, 0.205, 0]} />
      </group>

      {/* Train. */}
      <group ref={locoRef}>
        <group scale={VS}>
          <BuiltMesh built={m.loco} fin={fin} />
        </group>
      </group>
      <group ref={w1}>
        <group scale={VS}>
          <BuiltMesh built={m.wagon} fin={fin} />
          <mesh ref={heroTrain} geometry={m.box} material={mats.hero} position={[0, WAGON_DECK, 0]} castShadow />
        </group>
      </group>
      <group ref={w2}>
        <group scale={VS}>
          <BuiltMesh built={m.wagon} fin={fin} />
          <mesh geometry={m.box} material={mats.box} position={[0, WAGON_DECK, 0]} castShadow />
        </group>
      </group>
      {children}
    </group>
  );
}

/* --- Shared geometry ---------------------------------------------------------------------------- */

const CONSOLE_TILT = -0.633;
const CONSOLE_POINT = { y: -0.297, z: BOARD.z + 0.312 };

/** Side section of the plinth pushed along the board: flat top, sloped console, short foot. */
const PLINTH = (() => {
  const s = new Shape();
  const z = BOARD.z;
  s.moveTo(-z - 0.08, 0.6);
  s.lineTo(-z, 0.6);
  s.lineTo(-z, 0.45);
  s.lineTo(z, 0.45);
  s.lineTo(z, 0.6);
  s.lineTo(z + 0.06, 0.6);
  s.lineTo(z + 0.5, 0);
  s.lineTo(z + 0.5, -0.28);
  s.lineTo(-z - 0.08, -0.28);
  s.closePath();
  const L = BOARD.x * 2 + 0.16;
  const g = new ExtrudeGeometry(s, { depth: L - 0.04, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2 });
  // Shape X is the board's Z; the extrusion runs along the board's X.
  g.applyMatrix4(new Matrix4().makeBasis(new Vector3(0, 0, 1), new Vector3(0, 1, 0), new Vector3(-1, 0, 0)));
  g.translate(L / 2 - 0.02, 0, 0);
  return g;
})();

function offsetCurve(curve: Curve<Vector3>, off: number, y = 0.036) {
  const pts = Array.from({ length: 120 }, (_, i) => {
    const p = curve.getPointAt(i / 119);
    const d = curve.getTangentAt(i / 119);
    return new Vector3(p.x - d.z * off, y, p.z + d.x * off);
  });
  return new CatmullRomCurve3(pts);
}

function foamTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  const noise = makeNoise(3);
  const im = x.createImageData(512, 128);
  for (let j = 0; j < 128; j++)
    for (let i = 0; i < 512; i++) {
      const u = i / 512;
      const v = Math.abs(j / 64 - 1);
      const spread = 0.28 + (1 - u) * 0.62;
      const edge = Math.exp(-Math.pow((v - spread) / 0.1, 2)) * 0.7 + Math.exp(-Math.pow(v / 0.26, 2)) * u;
      const n = noise(u * 40, (j / 128) * 12, 40);
      const a = edge * Math.pow(u, 0.8) * (0.4 + n * 0.9);
      const k = (j * 512 + i) * 4;
      im.data[k] = im.data[k + 1] = im.data[k + 2] = 255;
      im.data[k + 3] = Math.min(255, a * 255);
    }
  x.putImageData(im, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}
