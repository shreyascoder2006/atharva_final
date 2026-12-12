import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import type { MotionValue } from 'motion/react';
import * as THREE from 'three';

/**
 * The run: the route as a signal-box model at night. Scroll is the throttle. Each chapter
 * moves the box to the next station, swings the camera to the party who acts, turns that
 * station's lamp from blue to green, and sends the proof up to the one shared record.
 */

export const CHAPTERS = 6;

const STATIONS = [
  { name: 'Chakan', role: 'Exporter', p: new THREE.Vector3(-7.2, 0, 1.4) },
  { name: 'JNPT', role: 'Customs broker · Transporter', p: new THREE.Vector3(-3.4, 0, -0.7) },
  { name: 'Suez', role: 'Shipping line', p: new THREE.Vector3(0.6, 0, 1.3) },
  { name: 'Rotterdam', role: 'Forwarder', p: new THREE.Vector3(4.3, 0, -0.9) },
  { name: 'Duisburg', role: 'Buyer · Bank', p: new THREE.Vector3(7.4, 0, 0.8) },
];
const HUB = new THREE.Vector3(0, 3.2, -2.6);

/** Which station the box sits at, and which one is "yours", in each chapter. */
const BOX_AT = [0, 0, 1, 1, 2, 4];
const ACTIVE = [-1, 0, 1, 1, 2, 4];

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** Camera position and look-at per chapter. `shift` slides the subject off-centre on wide screens. */
const SHOTS = [
  { pos: v(2.6, 11, 21.5), at: v(0, 2.2, 0), shift: -4.4 },
  { pos: v(-10.4, 3.4, 6.6), at: v(-6.8, 0.7, 1.2), shift: 1.4 },
  { pos: v(-6.8, 3.6, 6.2), at: v(-4, 0.6, 0), shift: 1.4 },
  { pos: v(-1.2, 3.9, 9.2), at: v(-3, 1.6, -0.8), shift: 2 },
  { pos: v(2.6, 3.8, 6.8), at: v(0.8, 0.6, 0.6), shift: 1.6 },
  { pos: v(0.6, 11.5, 20), at: v(0, 1.4, 0), shift: 2.8 },
];

const GREEN = new THREE.Color('#2FA866');
const BLUE = new THREE.Color('#5b7cff');
const AMBER = new THREE.Color('#E7A51C');
const DIM = new THREE.Color('#3a4440');

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Story position: integer part is the chapter, fraction is the move to the next one (last 55% of each chapter). */
function story(p: number) {
  const x = Math.min(Math.max(p, 0), 0.9999) * CHAPTERS;
  const c = Math.floor(x);
  const f = x - c;
  const move = c < CHAPTERS - 1 ? ease(Math.max(0, (f - 0.45) / 0.55)) : 0;
  return { c, move };
}

function useCurve() {
  return useMemo(() => {
    const curve = new THREE.CatmullRomCurve3(STATIONS.map((s) => s.p.clone().setY(0.06)), false, 'catmullrom', 0.4);
    // Arc-length position of each station on the curve.
    const us = STATIONS.map((s) => {
      let best = 0;
      let d = Infinity;
      for (let i = 0; i <= 600; i++) {
        const q = curve.getPointAt(i / 600);
        const dd = q.distanceToSquared(s.p.clone().setY(0.06));
        if (dd < d) [d, best] = [dd, i / 600];
      }
      return best;
    });
    return { curve, us };
  }, []);
}

function Run({ progress, reduce }: { progress: MotionValue<number>; reduce: boolean }) {
  const { curve, us } = useCurve();
  const track = useMemo(() => new THREE.TubeGeometry(curve, 320, 0.05, 10, false), [curve]);
  const lit = useMemo(() => new THREE.TubeGeometry(curve, 320, 0.066, 10, false), [curve]);
  const sleepers = useMemo(
    () =>
      Array.from({ length: 110 }, (_, i) => {
        const p = curve.getPointAt(i / 109);
        const tan = curve.getTangentAt(i / 109);
        return { p, a: Math.atan2(tan.x, tan.z) };
      }),
    [curve],
  );
  const box = useRef<THREE.Group>(null);
  const lamps = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const rings = useRef<(THREE.Mesh | null)[]>([]);
  const hubGlow = useRef<THREE.MeshStandardMaterial>(null);
  const hub = useRef<THREE.Group>(null);
  const u = useRef(0.035);
  const { camera, size, pointer } = useThree();
  const camPos = useMemo(() => new THREE.Vector3(), []);
  const camAt = useMemo(() => new THREE.Vector3(), []);
  const lookAt = useRef(SHOTS[0].at.clone());
  const tmpA = useMemo(() => new THREE.Vector3(), []);
  const tmpB = useMemo(() => new THREE.Vector3(), []);
  const col = useMemo(() => new THREE.Color(), []);

  useFrame(({ clock }, dt) => {
    const { c, move } = story(progress.get());
    const wide = size.width / size.height > 1.15;
    const t = clock.elapsedTime;
    const k = reduce ? 1 : 1 - Math.exp(-dt * 3.2);

    // The box: from this chapter's station to the next one's.
    // Stop on the line beside each station, not inside its plinth.
    const stop = (i: number) => (i === 0 ? us[0] + 0.035 : us[i] - 0.035);
    const u0 = stop(BOX_AT[c]);
    const u1 = stop(BOX_AT[Math.min(c + 1, CHAPTERS - 1)]);
    const target = u0 + (u1 - u0) * move;
    u.current += (target - u.current) * k;
    if (box.current) {
      const p = curve.getPointAt(Math.min(Math.max(u.current, 0), 1));
      const tan = curve.getTangentAt(Math.min(Math.max(u.current, 0.001), 0.999));
      box.current.position.set(p.x, 0.27, p.z);
      box.current.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
    }
    const idx = lit.index!.count;
    lit.setDrawRange(0, Math.floor((idx * Math.min(u.current + 0.002, 1)) / 6) * 6);

    // Camera: blend this chapter's shot into the next one's.
    const a = SHOTS[c];
    const b = SHOTS[Math.min(c + 1, CHAPTERS - 1)];
    camPos.lerpVectors(a.pos, b.pos, move);
    tmpA.copy(a.at).setX(a.at.x + (wide ? a.shift : 0));
    tmpB.copy(b.at).setX(b.at.x + (wide ? b.shift : 0));
    camAt.lerpVectors(tmpA, tmpB, move);
    if (!wide) camPos.multiplyScalar(c === 0 || c === CHAPTERS - 1 ? 1.35 : 1.15);
    if (!wide) camAt.y += c === 0 ? 4.6 : -1.5;
    camPos.x += reduce ? 0 : pointer.x * 0.8;
    camPos.y += reduce ? 0 : pointer.y * 0.4;
    camera.position.lerp(camPos, k);
    lookAt.current.lerp(camAt, k);
    camera.lookAt(lookAt.current);

    // Lamps: green behind the box, blue (blinking) where the move is yours, amber in the Red Sea.
    const active = ACTIVE[c];
    const blink = reduce || Math.floor(t * 1.8) % 2 === 0;
    STATIONS.forEach((_, i) => {
      const m = lamps.current[i];
      if (!m) return;
      const done = c === CHAPTERS - 1 ? true : i < active || (i <= BOX_AT[c] && i !== active);
      if (c === 4 && i === 2) col.copy(AMBER);
      else if (done) col.copy(GREEN);
      else if (i === active) col.copy(BLUE);
      else col.copy(DIM);
      m.color.copy(col);
      m.emissive.copy(col);
      const on = i === active && c !== CHAPTERS - 1 ? (blink ? 3 : 0.3) : done || (c === 4 && i === 2) ? 2.2 : 0.25;
      m.emissiveIntensity += (on - m.emissiveIntensity) * (reduce ? 1 : 0.35);
      const r = rings.current[i];
      if (r) {
        const pulsing = i === active && c !== CHAPTERS - 1;
        const s = pulsing && !reduce ? 1 + ((t * 0.9) % 1) * 1.6 : 0.001;
        r.scale.setScalar(s);
        (r.material as THREE.MeshBasicMaterial).opacity = pulsing ? 0.6 * (1 - ((t * 0.9) % 1)) : 0;
      }
    });

    if (hub.current) {
      hub.current.position.y = HUB.y + (reduce ? 0 : Math.sin(t * 0.8) * 0.08);
      hub.current.rotation.y = reduce ? 0 : Math.sin(t * 0.3) * 0.1;
    }
    if (hubGlow.current) hubGlow.current.emissiveIntensity = 0.6 + (c / (CHAPTERS - 1)) * 1.6;
  });

  return (
    <group>
      {sleepers.map((s, i) => (
        <mesh key={i} position={[s.p.x, 0.02, s.p.z]} rotation={[0, s.a, 0]}>
          <boxGeometry args={[0.36, 0.03, 0.05]} />
          <meshStandardMaterial color="#2c3532" roughness={0.9} />
        </mesh>
      ))}
      <mesh geometry={track}>
        <meshStandardMaterial color="#56615c" roughness={0.45} metalness={0.6} />
      </mesh>
      <mesh geometry={lit}>
        <meshStandardMaterial color="#2FA866" emissive="#2FA866" emissiveIntensity={1.6} toneMapped={false} />
      </mesh>

      <group ref={box}>
        <RoundedBox args={[0.66, 0.36, 0.32]} radius={0.03}>
          <meshStandardMaterial color="#2747B8" roughness={0.3} metalness={0.35} emissive="#2747B8" emissiveIntensity={0.25} />
        </RoundedBox>
        {[-0.24, -0.12, 0, 0.12, 0.24].map((x) => (
          <mesh key={x} position={[x, 0, 0.162]}>
            <boxGeometry args={[0.012, 0.3, 0.005]} />
            <meshStandardMaterial color="#9fb4ff" emissive="#9fb4ff" emissiveIntensity={0.8} toneMapped={false} />
          </mesh>
        ))}
        <pointLight color="#5b7cff" intensity={2.5} distance={2.2} position={[0, 0.5, 0]} />
      </group>

      {STATIONS.map((s, i) => (
        <group key={s.name} position={s.p}>
          <RoundedBox args={[0.72, 0.5, 0.72]} radius={0.06} position={[0, 0.25, 0]}>
            <meshStandardMaterial color="#232b28" roughness={0.55} metalness={0.2} />
          </RoundedBox>
          <mesh position={[0, 0.505, 0]}>
            <boxGeometry args={[0.6, 0.012, 0.6]} />
            <meshStandardMaterial color="#d9dcd3" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.66, 0]}>
            <cylinderGeometry args={[0.035, 0.035, 0.3, 12]} />
            <meshStandardMaterial color="#0f1312" />
          </mesh>
          <mesh position={[0, 0.88, 0]}>
            <sphereGeometry args={[0.13, 24, 24]} />
            <meshStandardMaterial ref={(m) => void (lamps.current[i] = m)} color="#3a4440" emissive="#3a4440" emissiveIntensity={0.3} toneMapped={false} />
          </mesh>
          <mesh ref={(m) => void (rings.current[i] = m)} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.5, 0.54, 48]} />
            <meshBasicMaterial color="#5b7cff" transparent opacity={0} toneMapped={false} />
          </mesh>
          <Html position={[0, -0.1, 0.8]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
            <div className="text-center whitespace-nowrap select-none">
              <div className="plate-title text-[12.5px] text-[#e9ece5]">{s.name.toUpperCase()}</div>
              <div className="text-[10.5px] text-[#9aa39e]">{s.role}</div>
            </div>
          </Html>
        </group>
      ))}

      <group ref={hub} position={HUB}>
        <RoundedBox args={[2.8, 0.12, 1.4]} radius={0.05}>
          <meshStandardMaterial color="#1c2321" roughness={0.35} metalness={0.4} />
        </RoundedBox>
        <mesh position={[0, -0.075, 0]}>
          <boxGeometry args={[2.7, 0.02, 1.3]} />
          <meshStandardMaterial ref={hubGlow} color="#2747B8" emissive="#4F6FE8" emissiveIntensity={0.8} toneMapped={false} />
        </mesh>
        <Html position={[0, 0.48, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="rounded-[5px] bg-[#e4e6df] px-3 py-1.5 text-center whitespace-nowrap text-[#1c2321] shadow-lg select-none">
            <div className="num text-[12px] font-semibold">SHP-2611-0482</div>
            <div className="text-[10px] text-[#4b5450]">one shared record</div>
          </div>
        </Html>
      </group>

      <Packets reduce={reduce} />
    </group>
  );
}

/** Proof travelling up from every station to the record, and state coming back down. */
function Packets({ reduce }: { reduce: boolean }) {
  const N = 30;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const curves = useMemo(
    () =>
      STATIONS.map((s) => {
        const a = s.p.clone().setY(0.95);
        const mid = a.clone().lerp(HUB, 0.5).add(new THREE.Vector3(0, 1.1, 0));
        return new THREE.QuadraticBezierCurve3(a, mid, HUB.clone().setY(HUB.y - 0.1));
      }),
    [],
  );
  const lines = useMemo(
    () =>
      curves.map((c) => {
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(48)), new THREE.LineDashedMaterial({ color: '#7d8a84', transparent: true, opacity: 0.35, dashSize: 0.1, gapSize: 0.08 }));
        l.computeLineDistances();
        return l;
      }),
    [curves],
  );
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => ({ c: i % STATIONS.length, off: (i * 0.137) % 1, up: i % 2 === 0, speed: 0.16 + ((i * 7) % 5) * 0.03 })), []);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => [new THREE.Color('#7f9bff'), new THREE.Color('#4fd08a')], []);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    const time = reduce ? 0 : clock.elapsedTime;
    seeds.forEach((sd, i) => {
      let t = (time * sd.speed + sd.off) % 1;
      if (!sd.up) t = 1 - t;
      tmp.position.copy(curves[sd.c].getPoint(t));
      tmp.scale.setScalar(0.026 + Math.sin(t * Math.PI) * 0.02);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
      m.setColorAt(i, colors[sd.up ? 0 : 1]);
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
  return (
    <group>
      {lines.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      <instancedMesh ref={mesh} args={[undefined, undefined, N]}>
        <sphereGeometry args={[1, 12, 12]} />
        <meshStandardMaterial emissive="#ffffff" emissiveIntensity={1.6} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

export default function RunScene({ progress, active }: { progress: MotionValue<number>; active: boolean }) {
  const reduce = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return (
    <Canvas dpr={[1, 1.75]} frameloop={active ? 'always' : 'never'} camera={{ position: SHOTS[0].pos.toArray(), fov: 34 }} gl={{ antialias: true }}>
      <color attach="background" args={['#111614']} />
      <fog attach="fog" args={['#111614', 16, 42]} />
      <hemisphereLight args={['#c9d4ff', '#0c100e', 0.55]} />
      <directionalLight position={[-6, 10, 6]} intensity={1.1} color="#dfe6ff" />
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#141a18" roughness={0.95} />
      </mesh>
      <gridHelper args={[60, 60, '#26302c', '#1b2220']} position={[0, 0.004, 0]} />
      <Run progress={progress} reduce={reduce} />
      <EffectComposer>
        <Bloom intensity={0.95} luminanceThreshold={0.62} luminanceSmoothing={0.2} mipmapBlur />
        <Vignette eskil={false} offset={0.25} darkness={0.65} />
      </EffectComposer>
    </Canvas>
  );
}
