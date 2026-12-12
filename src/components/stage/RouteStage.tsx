import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls } from '@react-three/drei';
import CameraControlsImpl from 'camera-controls';
import { ACESFilmicToneMapping, Vector3 } from 'three';
import { EffectComposer, N8AO, SMAA, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';

import { Environment } from '@/components/sites/realism';
import { BOARD, boxPosition, STATION_BY_ID, type RunState, type StationId } from './layout';
import { RouteWorld, type WorldLamp } from './RouteWorld';

export type StageView = 'route' | 'box' | StationId;

const { ACTION } = CameraControlsImpl;
const tmp = new Vector3();

/** Where the camera stands for each view. Offsets are from the target, before fitting. */
function poseFor(view: StageView, aspect: number, run: RunState): { target: Vector3; dir: Vector3; dist: number } {
  const tan = Math.tan((FOV * Math.PI) / 360);
  if (view === 'route') {
    const dist = (BOARD.x * 2 + 0.6) / (2 * tan * aspect);
    return { target: new Vector3(0, 0.5, 0.35), dir: new Vector3(0, 0.78, 1).normalize(), dist: Math.max(dist, 22) };
  }
  const fit = Math.max(1, 2.4 / aspect);
  if (view === 'box') {
    const p = boxPosition(run, new Vector3());
    const ship = run.on === 'ship';
    return { target: p.add(new Vector3(ship ? -0.4 : 0.1, 0.1, 0)), dir: new Vector3(0.62, 0.4, 1).normalize(), dist: (ship ? 15 : 8) * fit };
  }
  const s = STATION_BY_ID[view];
  const z = view === 'suez' ? 0.4 : view === 'jnpt' || view === 'rotterdam' ? -0.1 : -0.5;
  return { target: new Vector3(s.x + 0.2, 0.55, z), dir: new Vector3(view === 'duisburg' ? -0.35 : 0.35, 0.46, 1).normalize(), dist: 17 * fit };
}

const FOV = 18;

function Rig({ view, run, still, nudge }: { view: StageView; run: RefObject<RunState>; still: boolean; nudge: number }) {
  const ref = useRef<CameraControlsImpl>(null);
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const first = useRef(true);
  const last = useRef(new Vector3());

  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    // The page scrolls under the pointer, so the wheel stays with the page.
    c.mouseButtons.wheel = ACTION.NONE;
    c.mouseButtons.right = ACTION.TRUCK;
    c.touches.one = ACTION.NONE;
    c.touches.two = ACTION.TOUCH_DOLLY_ROTATE;
    c.minPolarAngle = 0.35;
    c.maxPolarAngle = 1.42;
    c.smoothTime = 0.42;
  }, []);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const p = poseFor(view, size.width / Math.max(1, size.height), run.current);
    last.current.copy(p.target);
    const eye = p.target.clone().addScaledVector(p.dir, p.dist);
    c.minDistance = 3.5;
    c.maxDistance = Math.max(60, p.dist * 1.3);
    void c.setLookAt(eye.x, eye.y, eye.z, p.target.x, p.target.y, p.target.z, !first.current && !still);
    first.current = false;
    invalidate();
  }, [view, size.width, size.height, run, still, invalidate]);

  useEffect(() => {
    if (nudge) void ref.current?.dolly(nudge > 0 ? ref.current.distance * 0.22 : -ref.current.distance * 0.28, !still);
    invalidate();
  }, [nudge, still, invalidate]);

  // Following the box: carry the camera along by however far the box moved.
  useFrame(() => {
    const c = ref.current;
    if (view !== 'box' || !c) return;
    const p = poseFor('box', 2.4, run.current).target;
    tmp.copy(p).sub(last.current);
    if (tmp.lengthSq() < 1e-7) return;
    last.current.copy(p);
    const t = c.getTarget(new Vector3()).add(tmp);
    void c.moveTo(t.x, t.y, t.z, !still);
  });

  return <CameraControls ref={ref} makeDefault />;
}

/** Keeps DOM tags over points on the board without React state. */
export interface Tag {
  el: HTMLElement | null;
  at: () => Vector3;
}

function Tags({ tags }: { tags: RefObject<Record<string, Tag>> }) {
  const p = useRef(new Vector3());
  useFrame(({ camera, size }) => {
    for (const k in tags.current) {
      const t = tags.current[k];
      if (!t.el) continue;
      p.current.copy(t.at()).project(camera);
      const x = (p.current.x * 0.5 + 0.5) * size.width;
      const y = (-p.current.y * 0.5 + 0.5) * size.height;
      const out = p.current.z > 1 || x < -20 || x > size.width + 20 || y < 0 || y > size.height + 10;
      const half = t.el.offsetWidth / 2;
      const cx = Math.max(half + 6, Math.min(size.width - half - 6, x));
      t.el.style.transform = `translate3d(${cx.toFixed(1)}px, ${Math.max(34, y).toFixed(1)}px, 0) translate(-50%, -100%)`;
      t.el.style.opacity = out ? '0' : '1';
      t.el.style.pointerEvents = out ? 'none' : 'auto';
    }
  });
  return null;
}

/** Wakes the demand loop whenever the schedule moves the box. */
function Wake({ signal, smooth }: { signal: number; smooth: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [signal, invalidate]);
  useEffect(() => {
    if (!smooth) return;
    const id = setInterval(invalidate, 66);
    return () => clearInterval(id);
  }, [smooth, invalidate]);
  return null;
}

export default function RouteStage({
  run,
  signal,
  view,
  nudge,
  lamps,
  alert,
  tags,
  still,
  live,
  onPick,
  onReady,
}: {
  run: RefObject<RunState>;
  /** Changes when the box moves, to draw a frame. */
  signal: number;
  view: StageView;
  /** Signed counter: positive steps zoom in, negative zoom out. */
  nudge: number;
  lamps: WorldLamp[];
  alert: 'road' | 'port' | 'sea' | null;
  tags: RefObject<Record<string, Tag>>;
  still: boolean;
  /** Water and wake keep moving (the panel is on screen and motion is allowed). */
  live: boolean;
  onPick: (id: StationId) => void;
  onReady: () => void;
}) {
  return (
    <Canvas
      frameloop="demand"
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ fov: FOV, near: 1, far: 160, position: [0, 18, 36] }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping }}
      onCreated={onReady}
      style={{ touchAction: 'pan-y' }}
    >
      <color attach="background" args={['#cfd3cb']} />
      <Environment name="lab" intensity={0.55} />
      <hemisphereLight args={['#f3f6ff', '#8f8a78', 0.5]} />
      <directionalLight
        position={[-13, 19, 12]}
        intensity={3.1}
        color="#fff3df"
        castShadow
        shadow-mapSize={[4096, 2048]}
        shadow-camera-left={-19}
        shadow-camera-right={19}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-camera-near={6}
        shadow-camera-far={48}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.92, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshStandardMaterial color="#c3c8bf" roughness={0.9} envMapIntensity={0.5} />
      </mesh>
      <RouteWorld run={run} lamps={lamps} alert={alert} onPick={onPick} />
      <Rig view={view} run={run} still={still} nudge={nudge} />
      <Tags tags={tags} />
      <Wake signal={signal} smooth={live} />
      <EffectComposer multisampling={0}>
        <N8AO aoRadius={0.55} distanceFalloff={0.5} intensity={2.6} quality="medium" halfRes />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}
