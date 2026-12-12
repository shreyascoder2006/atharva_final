import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import CameraControlsImpl from 'camera-controls';
import { ToneMappingMode } from 'postprocessing';
import {
  CanvasTexture,
  Color,
  ExtrudeGeometry,
  InstancedMesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  Shape,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

import { Environment } from '@/components/sites/realism';
import { BOARD, riskHex, type BoardRow } from '@/lib/command';
import { showUsdCompact } from '@/lib/money';

/**
 * Fourteen shipments by fourteen days, as an instrument: anodised columns standing in a
 * milled plate, each capped with a lit glass lens. Height is the chosen measure, the lens
 * colour is the risk band. Seen from above it reads as a plain heat map.
 */
export type TerrainMetric = 'risk' | 'cost';
export type TerrainView = 'relief' | 'plan';

const DAYS = 14;
const PX = 1.06;
const PZ = 0.98;
const S = 0.74;
const MAX = 4.1;
const { ACTION } = CameraControlsImpl;
const dummy = new Object3D();

/** Back row first: the worst shipments stand at the back, so nothing hides them. */
const ROWS: BoardRow[] = [...BOARD].sort((a, b) => b.risk - a.risk);
const N = ROWS.length * DAYS;
const X0 = -((DAYS - 1) * PX) / 2 + 1.9;
const Z0 = -((ROWS.length - 1) * PZ) / 2;
const PLATE = { w: 20.2, d: ROWS.length * PZ + 2.5, cx: 0.4, cz: 0.55 };
const COST_MAX = Math.max(...ROWS.flatMap((r) => r.outlook.map((v) => (v / 100) * r.exposureUsd)));

const valueOf = (r: BoardRow, d: number, m: TerrainMetric) => (m === 'risk' ? r.outlook[d] / 100 : ((r.outlook[d] / 100) * r.exposureUsd) / COST_MAX);

function roundedSquare(s: number, r: number) {
  const h = s / 2;
  const p = new Shape();
  p.moveTo(-h + r, -h);
  p.lineTo(h - r, -h);
  p.quadraticCurveTo(h, -h, h, -h + r);
  p.lineTo(h, h - r);
  p.quadraticCurveTo(h, h, h - r, h);
  p.lineTo(-h + r, h);
  p.quadraticCurveTo(-h, h, -h, h - r);
  p.lineTo(-h, -h + r);
  p.quadraticCurveTo(-h, -h, -h + r, -h);
  return p;
}

/** Unit-height shaft: scaling it in Y never distorts the machined corners. */
const shaftGeometry = () => new ExtrudeGeometry(roundedSquare(S, 0.07), { depth: 1, bevelEnabled: false, curveSegments: 5 }).rotateX(-Math.PI / 2);

/** The lens: a bevelled glass block over a thin lit neck. */
function capGeometry(): BufferGeometry {
  const top = new RoundedBoxGeometry(S, 0.15, S, 3, 0.055).translate(0, 0.115, 0);
  const neck = new RoundedBoxGeometry(S * 0.9, 0.05, S * 0.9, 1, 0.01).translate(0, 0.02, 0);
  return mergeGeometries([top, neck])!;
}

function plateTexture() {
  const c = document.createElement('canvas');
  const k = 200;
  c.width = Math.round(PLATE.w * k);
  c.height = Math.round(PLATE.d * k);
  const x = c.getContext('2d')!;
  x.fillStyle = '#1b2220';
  x.fillRect(0, 0, c.width, c.height);
  // Brushed finish along the long axis.
  for (let i = 0; i < 2600; i++) {
    const y = (i * 7919) % c.height;
    x.fillStyle = i % 2 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.05)';
    x.fillRect((i * 104729) % c.width, y, 500 + ((i * 31) % 900), 1);
  }
  const X = (wx: number) => (wx - PLATE.cx + PLATE.w / 2) * k;
  const Z = (wz: number) => (wz - PLATE.cz + PLATE.d / 2) * k;
  // Milled pockets the columns stand in.
  ROWS.forEach((r, i) => {
    for (let d = 0; d < DAYS; d++) {
      x.fillStyle = '#0b0f0e';
      const s = (S + 0.11) * k;
      x.beginPath();
      x.roundRect(X(X0 + d * PX) - s / 2, Z(Z0 + i * PZ) - s / 2, s, s, 18);
      x.fill();
    }
    x.textAlign = 'right';
    x.textBaseline = 'middle';
    x.fillStyle = '#f0f1ea';
    x.font = '650 62px "Archivo Variable", sans-serif';
    x.fillText(r.lane.length > 24 ? `${r.lane.slice(0, 23)}…` : r.lane, X(X0 - 0.72), Z(Z0 + i * PZ) - 22);
    x.fillStyle = '#93a09a';
    x.font = '500 44px "JetBrains Mono Variable", monospace';
    x.fillText(r.id.replace('SHP-', ''), X(X0 - 0.72), Z(Z0 + i * PZ) + 38);
  });
  x.textAlign = 'center';
  for (let d = 0; d < DAYS; d++) {
    x.fillStyle = d === 0 ? '#f0f1ea' : '#a5b0ab';
    x.font = `${d === 0 ? 700 : 500} 60px "JetBrains Mono Variable", monospace`;
    x.fillText(d === 0 ? 'Today' : `+${d}d`, X(X0 + d * PX), Z(Z0 + ROWS.length * PZ - 0.08));
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 16;
  return t;
}

export interface TerrainHover {
  row: BoardRow;
  day: number;
  x: number;
  y: number;
}

function Columns({ selected, visible, metric, onSelect, onHover }: { selected: string | null; visible: Set<string>; metric: TerrainMetric; onSelect: (id: string | null) => void; onHover: (h: TerrainHover | null) => void }) {
  const invalidate = useThree((s) => s.invalidate);
  const shafts = useRef<InstancedMesh>(null);
  const caps = useRef<InstancedMesh>(null);
  const heights = useRef(new Float32Array(N));
  const glow = useRef(new Float32Array(N));
  const hover = useRef(-1);
  const geo = useMemo(() => ({ shaft: shaftGeometry(), cap: capGeometry() }), []);
  const mats = useMemo(() => {
    const shaft = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.34, metalness: 0.94, clearcoat: 0.25, clearcoatRoughness: 0.4, anisotropy: 0.5, envMapIntensity: 1.25 });
    const cap = new MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, ior: 1.5, envMapIntensity: 1.1 });
    // The lens is lit from inside by its own colour, which an instance colour alone cannot do.
    cap.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.62;');
    };
    return { shaft, cap };
  }, []);

  useEffect(() => {
    invalidate();
  }, [selected, visible, metric, invalidate]);

  useFrame((_, dt) => {
    const a = shafts.current;
    const b = caps.current;
    if (!a || !b) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.08) * 6);
    let busy = false;
    const col = new Color();
    const metal = new Color('#7d8a89');
    const hr = hover.current >= 0 ? Math.floor(hover.current / DAYS) : -1;
    for (let i = 0; i < N; i++) {
      const r = ROWS[Math.floor(i / DAYS)];
      const d = i % DAYS;
      const on = visible.has(r.id);
      const target = on ? 0.06 + valueOf(r, d, metric) * MAX : 0.03;
      const diff = target - heights.current[i];
      if (Math.abs(diff) > 0.002) busy = true;
      heights.current[i] += diff * k;
      const focus = !on ? 0.12 : selected ? (selected === r.id ? 1.25 : 0.3) : hr >= 0 ? (hr === Math.floor(i / DAYS) ? 1.2 : 0.62) : 0.92;
      const gd = (i === hover.current ? 1.9 : focus) - glow.current[i];
      if (Math.abs(gd) > 0.01) busy = true;
      glow.current[i] += gd * Math.min(1, k * 1.8);
      const px = X0 + d * PX;
      const pz = Z0 + Math.floor(i / DAYS) * PZ;
      dummy.position.set(px, 0, pz);
      dummy.scale.set(1, heights.current[i], 1);
      dummy.updateMatrix();
      a.setMatrixAt(i, dummy.matrix);
      a.setColorAt(i, col.copy(metal).multiplyScalar(0.35 + Math.min(1, glow.current[i]) * 0.65));
      dummy.position.y = heights.current[i];
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix);
      b.setColorAt(i, col.set(riskHex(r.outlook[d])).multiplyScalar(0.06 + glow.current[i] * 0.86));
    }
    a.instanceMatrix.needsUpdate = b.instanceMatrix.needsUpdate = true;
    if (a.instanceColor) a.instanceColor.needsUpdate = true;
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (busy) invalidate();
  });

  const move = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const i = e.instanceId ?? -1;
    if (i < 0) return;
    const r = ROWS[Math.floor(i / DAYS)];
    if (!visible.has(r.id)) return;
    hover.current = i;
    onHover({ row: r, day: i % DAYS, x: e.nativeEvent.offsetX, y: e.nativeEvent.offsetY });
    invalidate();
  };
  const leave = () => {
    hover.current = -1;
    onHover(null);
    invalidate();
  };
  const click = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > 5 || e.instanceId === undefined) return;
    e.stopPropagation();
    const id = ROWS[Math.floor(e.instanceId / DAYS)].id;
    onSelect(selected === id ? null : id);
  };
  // Bounds for picking: columns only ever grow inside this box.
  useLayoutEffect(() => {
    for (const m of [shafts.current, caps.current]) if (m) m.frustumCulled = false;
  }, []);

  return (
    <>
      <instancedMesh ref={shafts} args={[geo.shaft, mats.shaft, N]} castShadow receiveShadow onPointerMove={move} onPointerOut={leave} onClick={click} />
      <instancedMesh ref={caps} args={[geo.cap, mats.cap, N]} castShadow onPointerMove={move} onPointerOut={leave} onClick={click} />
    </>
  );
}

function Plate() {
  const mats = useMemo(() => {
    const t = plateTexture();
    return {
      top: new MeshPhysicalMaterial({ map: t, roughness: 0.42, metalness: 0.65, clearcoat: 0.35, clearcoatRoughness: 0.3 }),
      edge: new MeshStandardMaterial({ color: '#4a5553', roughness: 0.28, metalness: 0.95 }),
    };
  }, []);
  const body = useMemo(() => new RoundedBoxGeometry(PLATE.w + 0.3, 0.5, PLATE.d + 0.3, 3, 0.09), []);
  return (
    <group position={[PLATE.cx, 0, PLATE.cz]}>
      <mesh geometry={body} material={mats.edge} position={[0, -0.262, 0]} castShadow receiveShadow />
      <mesh rotation={[-Math.PI / 2, 0, 0]} material={mats.top} receiveShadow>
        <planeGeometry args={[PLATE.w, PLATE.d]} />
      </mesh>
      {[-1, 1].map((sx) =>
        [-1, 1].map((sz) => (
          <mesh key={`${sx}${sz}`} position={[sx * (PLATE.w / 2 - 0.3), 0.01, sz * (PLATE.d / 2 - 0.3)]} material={mats.edge}>
            <cylinderGeometry args={[0.12, 0.13, 0.05, 6]} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Rig({ view }: { view: TerrainView }) {
  const ref = useRef<CameraControlsImpl>(null);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const first = useRef(true);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.mouseButtons.wheel = ACTION.NONE;
    c.mouseButtons.right = ACTION.NONE;
    c.touches.one = ACTION.NONE;
    c.touches.two = ACTION.TOUCH_DOLLY_ROTATE;
    c.maxPolarAngle = 1.42;
    c.smoothTime = 0.5;
  }, []);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const a = size.width / Math.max(1, size.height);
    const f = Math.max(1, 1.95 / a);
    if (view === 'plan') void c.setLookAt(PLATE.cx, 41 * f, PLATE.cz + 0.01, PLATE.cx, 0, PLATE.cz, !first.current);
    else void c.setLookAt(PLATE.cx + 10.5 * f, 17 * f, PLATE.cz + 25 * f, PLATE.cx, 0.9, PLATE.cz, !first.current);
    first.current = false;
    invalidate();
  }, [view, size.width, size.height, invalidate]);
  return <CameraControls ref={ref} makeDefault />;
}

/** Draw a few extra frames while the environment map and the fonts arrive. */
function Settle() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => (invalidate(), ++n > 10 && clearInterval(id)), 200);
    return () => clearInterval(id);
  }, [invalidate]);
  return null;
}

export function LaneTerrain({
  selected,
  onSelect,
  visible,
  height = 480,
  metric = 'risk',
  view = 'relief',
}: {
  selected: string | null;
  onSelect: (id: string | null) => void;
  visible: Set<string>;
  height?: number;
  metric?: TerrainMetric;
  view?: TerrainView;
}) {
  const [hover, setHover] = useState<TerrainHover | null>(null);
  return (
    <div className="relative overflow-hidden" style={{ height }} role="img" aria-label={`Risk for ${BOARD.length} shipments over the next 14 days. The board beside it lists the same shipments.`}>
      <Canvas frameloop="demand" shadows="percentage" dpr={[1, 2]} camera={{ fov: 25, near: 1, far: 120, position: [11, 17, 25] }} gl={{ antialias: false, powerPreference: 'high-performance' }} onPointerMissed={() => onSelect(null)} style={{ touchAction: 'pan-y', cursor: hover ? 'pointer' : 'grab' }}>
        <color attach="background" args={['#0c100f']} />
        <fog attach="fog" args={['#0c100f', 38, 78]} />
        <Environment name="workshop" intensity={0.62} />
        <directionalLight
          position={[-9, 17, 5]}
          intensity={2.1}
          color="#e9f1ff"
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-13}
          shadow-camera-right={13}
          shadow-camera-top={12}
          shadow-camera-bottom={-12}
          shadow-camera-far={42}
          shadow-normalBias={0.03}
        />
        <directionalLight position={[12, 5, -14]} intensity={1.1} color="#8fb3ff" />
        <Columns selected={selected} visible={visible} metric={metric} onSelect={onSelect} onHover={setHover} />
        <Plate />
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.52, 0]} receiveShadow>
          <planeGeometry args={[160, 160]} />
          <meshStandardMaterial color="#0e1312" roughness={0.55} metalness={0.5} />
        </mesh>
        <Rig view={view} />
        <Settle />
        <EffectComposer multisampling={0}>
          <N8AO aoRadius={0.9} distanceFalloff={0.6} intensity={2.4} quality="medium" halfRes />
          <Bloom mipmapBlur luminanceThreshold={0.9} luminanceSmoothing={0.25} intensity={0.5} radius={0.6} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
          <SMAA />
        </EffectComposer>
      </Canvas>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 w-[218px] rounded-[7px] bg-[#f3f4ee] px-3 py-2.5 text-[12px] text-[#1c2321] shadow-[0_18px_40px_-12px_rgb(0_0_0/0.8)]"
          style={{ left: hover.x, top: hover.y, transform: `translate(${hover.x > 420 ? 'calc(-100% - 14px)' : '14px'}, -50%)` }}
        >
          <div className="font-semibold">{hover.row.lane}</div>
          <div className="num text-[11px] text-[#5d6662]">
            {hover.row.id} · {hover.day === 0 ? 'today' : `in ${hover.day} days`}
          </div>
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1">
            <dt className="flex items-center gap-1.5 text-[#4b5450]">
              <span className="h-2 w-2 rounded-full" style={{ background: riskHex(hover.row.outlook[hover.day]) }} /> Delay risk
            </dt>
            <dd className="num text-right font-semibold">{hover.row.outlook[hover.day]}%</dd>
            <dt className="text-[#4b5450]">Likely demurrage</dt>
            <dd className="num text-right font-semibold">{showUsdCompact((hover.row.outlook[hover.day] / 100) * hover.row.exposureUsd)}/day</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
