import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { useMotionValueEvent, type MotionValue } from 'motion/react';
import { ToneMappingMode } from 'postprocessing';
import { ACESFilmicToneMapping, MathUtils, Vector3, type PerspectiveCamera } from 'three';

import { Environment } from '@/components/sites/realism';
import { boxPosition, COLUMNS, STATIONS, type RunState } from '@/components/stage/layout';
import { RouteWorld, type WorldLamp } from '@/components/stage/RouteWorld';

/**
 * The run: the same scale model the workspace uses, after dark. Scroll is the throttle.
 * Each chapter drives the box over its own section of the route while the camera moves to
 * whoever acts next.
 */
const CHAPTERS = 6;

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Scroll progress to chapter number and how far through it we are. */
function story(p: number) {
  const x = clamp(Math.min(p, 0.9999)) * CHAPTERS;
  return { c: Math.floor(x), f: x - Math.floor(x) };
}

function runAt(p: number): RunState {
  const { c, f } = story(p);
  const drive = smooth(clamp((f - 0.08) / 0.8));
  return {
    origin: c < 2 ? 0 : c === 2 ? drive : 1,
    main: c < 4 ? 0 : c === 4 ? drive : 1,
    dest: c < 5 ? 0 : smooth(clamp(f / 0.6)),
    on: c < 3 || (c === 3 && f < 0.72) ? 'truck' : c < 5 ? 'ship' : 'train',
  };
}

interface Shot {
  /** Fixed target, or the box itself. */
  at: Vector3 | 'box';
  /** Offset from the target, as azimuth and elevation in degrees, and a distance. */
  az: number;
  el: number;
  d: number;
  /** Where the subject sits: fraction of the width right of centre, and of the height below it. */
  x: number;
  y: number;
}

const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
const WIDE: Shot[] = [
  { at: v(-5.4, 0.9, -0.2), az: 47, el: 13, d: 27, x: 0.25, y: 0.16 },
  { at: v(-13.6, 0.5, -0.4), az: -24, el: 22, d: 17, x: -0.2, y: 0.05 },
  { at: 'box', az: 38, el: 20, d: 13, x: -0.18, y: 0.05 },
  { at: v(-6.4, 0.9, -0.6), az: 22, el: 17, d: 19, x: -0.2, y: 0.08 },
  { at: 'box', az: 30, el: 18, d: 17, x: -0.18, y: 0.04 },
  { at: v(0, 0.2, 0), az: 24, el: 24, d: 72, x: 0, y: -0.15 },
];
/** On a phone the copy covers the top or the bottom, so the subject moves vertically instead. */
const TALL: Shot[] = WIDE.map((s, i) => ({ ...s, x: 0, y: i === 0 ? 0.26 : -0.2, d: s.d * (i === 5 ? 1.9 : 1.55) }));

const FOV = 20;

function Director({ progress, run, still }: { progress: MotionValue<number>; run: RefObject<RunState>; still: boolean }) {
  const { camera, size, invalidate } = useThree();
  const st = useRef({ p: -1, at: new Vector3(), px: 0, py: 0 });
  const tmp = useMemo(() => ({ a: new Vector3(), b: new Vector3() }), []);
  useMotionValueEvent(progress, 'change', () => invalidate());
  useFrame(({ pointer }, dt) => {
    const s = st.current;
    const goal = progress.get();
    const first = s.p < 0;
    const k = first || still ? 1 : 1 - Math.exp(-Math.min(dt, 0.1) * 5);
    s.p = first ? goal : s.p + (goal - s.p) * k;
    run.current = runAt(s.p);

    const shots = size.width / size.height > 1.15 ? WIDE : TALL;
    const { c, f } = story(s.p);
    const a = shots[c];
    const b = shots[Math.min(c + 1, CHAPTERS - 1)];
    // Hold each shot for most of its chapter, then travel.
    const t = smooth(clamp((f - 0.62) / 0.38));
    const point = (q: Shot, out: Vector3) => (q.at === 'box' ? boxPosition(run.current, out) : out.copy(q.at));
    s.at.lerpVectors(point(a, tmp.a), point(b, tmp.b), t);
    const mix = (key: 'az' | 'el' | 'd' | 'x' | 'y') => MathUtils.lerp(a[key], b[key], t);
    s.px += ((still ? 0 : pointer.x) - s.px) * 0.06;
    s.py += ((still ? 0 : pointer.y) - s.py) * 0.06;
    const az = MathUtils.degToRad(mix('az') + s.px * 3);
    const el = MathUtils.degToRad(mix('el') - s.py * 1.5);
    const d = mix('d');
    const cam = camera as PerspectiveCamera;
    cam.position.set(s.at.x + Math.sin(az) * Math.cos(el) * d, s.at.y + Math.sin(el) * d, s.at.z + Math.cos(az) * Math.cos(el) * d);
    cam.lookAt(s.at);
    cam.setViewOffset(size.width, size.height, -mix('x') * size.width, -mix('y') * size.height, size.width, size.height);
    if (Math.abs(goal - s.p) > 1e-5) invalidate();
  }, -1);
  return null;
}

/** A slow heartbeat keeps the water and lamps alive without drawing at full rate. */
function Beat({ on }: { on: boolean }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
    if (!on) return;
    const id = setInterval(invalidate, 40);
    return () => clearInterval(id);
  }, [on, invalidate]);
  return null;
}

export default function RunScene({ progress, active }: { progress: MotionValue<number>; active: boolean }) {
  const still = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const run = useRef<RunState>(runAt(0));
  const [ch, setCh] = useState(() => story(progress.get()).c);
  useMotionValueEvent(progress, 'change', (p) => setCh(story(p).c));
  /** Station index the run has reached in each chapter. */
  const reached = [0, 0, 1, 1, 2, 5][ch];
  const lamps = useMemo<WorldLamp[]>(
    () =>
      STATIONS.flatMap((s, i) =>
        COLUMNS[s.id].map((_, k) => ({
          station: s.id,
          color: i < reached ? '#2fd07c' : i === reached && k === 0 ? '#5b7cff' : '#7d8a84',
          on: i < reached || (i === reached && k === 0),
          blink: i === reached,
        })),
      ),
    [reached],
  );
  return (
    <Canvas
      frameloop={active ? 'demand' : 'never'}
      shadows="percentage"
      dpr={[1, 1.75]}
      camera={{ fov: FOV, near: 1, far: 160, position: [8, 8, 24] }}
      gl={{ antialias: false, powerPreference: 'high-performance', toneMapping: ACESFilmicToneMapping }}
    >
      <color attach="background" args={['#0c1110']} />
      <fog attach="fog" args={['#0c1110', 70, 170]} />
      <Environment name="sunset" intensity={0.34} />
      <hemisphereLight args={['#8fa8d8', '#1a1512', 0.5]} />
      <directionalLight
        position={[-12, 15, -13]}
        intensity={3.2}
        color="#b9ccff"
        castShadow
        shadow-mapSize={[4096, 2048]}
        shadow-camera-left={-19}
        shadow-camera-right={19}
        shadow-camera-top={9}
        shadow-camera-bottom={-9}
        shadow-camera-near={4}
        shadow-camera-far={48}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-radius={3}
      />
      <directionalLight position={[16, 7, 14]} intensity={1.15} color="#ffbd85" />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.92, 0]} receiveShadow>
        <planeGeometry args={[240, 240]} />
        <meshLambertMaterial color="#0a0e0d" />
      </mesh>
      <Director progress={progress} run={run} still={still} />
      <RouteWorld run={run} night lamps={lamps} />
      <Beat on={active && !still} />
      <EffectComposer multisampling={0}>
        <N8AO aoRadius={0.55} distanceFalloff={0.5} intensity={2.4} quality="medium" halfRes />
        <Bloom intensity={0.5} luminanceThreshold={1} luminanceSmoothing={0.25} mipmapBlur />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.22} darkness={0.55} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}
