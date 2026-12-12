import { useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Html, RoundedBox } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';

/**
 * The hero: the route as a physical model on an enamel slab. Five stations on a graphite
 * track, the box running the line, and above it the one shared record. Every party's
 * lamp sends packets up to the record and receives them back: nobody talks to everybody,
 * everybody talks to the record.
 */

const STATIONS = [
  { name: 'Chakan', role: 'Exporter', p: new THREE.Vector3(-6.2, 0, 1.2), lamp: '#2FA866' },
  { name: 'JNPT', role: 'Broker · Transporter', p: new THREE.Vector3(-3, 0, -0.6), lamp: '#4F6FE8' },
  { name: 'Suez', role: 'Line', p: new THREE.Vector3(0.2, 0, 0.9), lamp: '#E7A51C' },
  { name: 'Rotterdam', role: 'Forwarder', p: new THREE.Vector3(3.4, 0, -0.8), lamp: '#F4F1E6' },
  { name: 'Duisburg', role: 'Buyer', p: new THREE.Vector3(6.2, 0, 0.7), lamp: '#9AA19A' },
];
const HUB = new THREE.Vector3(0.2, 2.5, -1.2);

function Track() {
  const curve = useMemo(() => new THREE.CatmullRomCurve3(STATIONS.map((s) => s.p.clone().setY(0.06)), false, 'catmullrom', 0.4), []);
  const geo = useMemo(() => new THREE.TubeGeometry(curve, 240, 0.055, 10, false), [curve]);
  const lit = useMemo(() => new THREE.TubeGeometry(curve, 240, 0.07, 10, false), [curve]);
  const litRef = useRef<THREE.Mesh>(null);
  const box = useRef<THREE.Group>(null);
  const sleepers = useMemo(() => Array.from({ length: 90 }, (_, i) => {
    const t = i / 89;
    const p = curve.getPointAt(t);
    const tan = curve.getTangentAt(t);
    return { p, a: Math.atan2(tan.x, tan.z) };
  }), [curve]);

  useFrame(({ clock }) => {
    const t = (clock.elapsedTime / 18) % 1;
    const idx = lit.index!.count;
    lit.setDrawRange(0, Math.floor((idx * t) / 6) * 6);
    if (box.current) {
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      box.current.position.set(p.x, 0.26, p.z);
      box.current.rotation.y = Math.atan2(tan.x, tan.z) + Math.PI / 2;
    }
  });

  return (
    <group>
      {sleepers.map((s, i) => (
        <mesh key={i} position={[s.p.x, 0.02, s.p.z]} rotation={[0, s.a, 0]} receiveShadow>
          <boxGeometry args={[0.36, 0.03, 0.05]} />
          <meshStandardMaterial color="#9aa19a" roughness={0.9} />
        </mesh>
      ))}
      <mesh geometry={geo} castShadow>
        <meshStandardMaterial color="#1c2321" roughness={0.5} metalness={0.3} />
      </mesh>
      <mesh ref={litRef} geometry={lit}>
        <meshStandardMaterial color="#2FA866" emissive="#2FA866" emissiveIntensity={1.2} toneMapped={false} />
      </mesh>
      <group ref={box}>
        <RoundedBox args={[0.62, 0.34, 0.3]} radius={0.03} castShadow>
          <meshStandardMaterial color="#2747B8" roughness={0.35} metalness={0.25} />
        </RoundedBox>
        {[-0.22, -0.11, 0, 0.11, 0.22].map((x) => (
          <mesh key={x} position={[x, 0, 0.152]}>
            <boxGeometry args={[0.012, 0.28, 0.005]} />
            <meshStandardMaterial color="#9fb4ff" />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Station({ s, i }: { s: (typeof STATIONS)[number]; i: number }) {
  const lamp = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (!lamp.current) return;
    // Stepped blink on the lever lamp, a steady glow on the rest.
    const on = i !== 1 || Math.floor(clock.elapsedTime * 1.8) % 2 === 0;
    lamp.current.emissiveIntensity = on ? 2.4 : 0.15;
  });
  return (
    <group position={s.p}>
      <RoundedBox args={[0.7, 0.5, 0.7]} radius={0.06} position={[0, 0.25, 0]} castShadow receiveShadow>
        <meshStandardMaterial color="#eff0ea" roughness={0.6} />
      </RoundedBox>
      <mesh position={[0, 0.62, 0]} castShadow>
        <cylinderGeometry args={[0.035, 0.035, 0.3, 12]} />
        <meshStandardMaterial color="#1c2321" />
      </mesh>
      <mesh position={[0, 0.84, 0]}>
        <sphereGeometry args={[0.13, 24, 24]} />
        <meshStandardMaterial ref={lamp} color={s.lamp} emissive={s.lamp} emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <Html position={[0, -0.05, 0.75]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
        <div className="text-center whitespace-nowrap">
          <div className="plate-title text-[13px] text-[#1c2321]">{s.name.toUpperCase()}</div>
          <div className="text-[10.5px] text-[#4b5450]">{s.role}</div>
        </div>
      </Html>
    </group>
  );
}

function Record() {
  const g = useRef<THREE.Group>(null);
  const { size } = useThree();
  const wide = size.width / size.height > 1.2;
  useFrame(({ clock }) => {
    if (!g.current) return;
    g.current.position.y = HUB.y + Math.sin(clock.elapsedTime * 0.8) * 0.08;
    g.current.rotation.y = Math.sin(clock.elapsedTime * 0.3) * 0.12;
  });
  return (
    <group ref={g} position={HUB}>
      <RoundedBox args={[2.6, 0.12, 1.3]} radius={0.05} castShadow>
        <meshStandardMaterial color="#f4f5f0" roughness={0.35} metalness={0.05} />
      </RoundedBox>
      <mesh position={[0, -0.075, 0]}>
        <boxGeometry args={[2.5, 0.02, 1.2]} />
        <meshStandardMaterial color="#2747B8" emissive="#2747B8" emissiveIntensity={0.9} toneMapped={false} />
      </mesh>
      <Html position={[0, 0.5, 0]} center zIndexRange={[5, 0]} style={{ pointerEvents: 'none', display: wide ? undefined : 'none' }}>
        <div className="rounded-[5px] bg-[#1c2321] px-3 py-1.5 text-center whitespace-nowrap text-white shadow-lg">
          <div className="num text-[12px] font-semibold">SHP-2611-0482</div>
          <div className="text-[10px] text-white/70">one shared record</div>
        </div>
      </Html>
    </group>
  );
}

/** Packets travelling between each station and the record, both ways. */
function Packets() {
  const N = 26;
  const mesh = useRef<THREE.InstancedMesh>(null);
  const curves = useMemo(
    () =>
      STATIONS.map((s) => {
        const a = s.p.clone().setY(0.9);
        const mid = a.clone().lerp(HUB, 0.5).add(new THREE.Vector3(0, 0.9, 0));
        return new THREE.QuadraticBezierCurve3(a, mid, HUB.clone().setY(HUB.y - 0.1));
      }),
    [],
  );
  const seeds = useMemo(() => Array.from({ length: N }, (_, i) => ({ c: i % STATIONS.length, off: (i * 0.137) % 1, up: i % 2 === 0, speed: 0.18 + ((i * 7) % 5) * 0.03 })), []);
  const lines = useMemo(
    () =>
      curves.map((c) => {
        const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(c.getPoints(40)), new THREE.LineDashedMaterial({ color: '#4b5450', transparent: true, opacity: 0.35, dashSize: 0.1, gapSize: 0.08 }));
        l.computeLineDistances();
        return l;
      }),
    [curves],
  );
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const colors = useMemo(() => [new THREE.Color('#4F6FE8'), new THREE.Color('#2FA866')], []);
  useFrame(({ clock }) => {
    const m = mesh.current;
    if (!m) return;
    seeds.forEach((sd, i) => {
      let t = (clock.elapsedTime * sd.speed + sd.off) % 1;
      if (!sd.up) t = 1 - t;
      const p = curves[sd.c].getPoint(t);
      tmp.position.copy(p);
      const s = 0.05 + Math.sin(t * Math.PI) * 0.04;
      tmp.scale.setScalar(s);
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
        <meshStandardMaterial emissive="#ffffff" emissiveIntensity={1.4} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function Rig() {
  const { camera, pointer } = useThree();
  const target = useMemo(() => new THREE.Vector3(-0.4, 1.2, 0), []);
  useFrame((_, dt) => {
    camera.position.x = THREE.MathUtils.damp(camera.position.x, pointer.x * 2.2, 2, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, 6.2 + pointer.y * 1.2, 2, dt);
    camera.lookAt(target);
  });
  return null;
}

/** Wide screens: the model sits right of the headline. Narrow: centred and smaller. */
function Stage({ children }: { children: React.ReactNode }) {
  const { size } = useThree();
  const wide = size.width / size.height > 1.2;
  return (
    <group position={wide ? [1.9, 0, 0.6] : [0.2, 0, 2.3]} scale={wide ? 0.7 : 0.5}>
      {children}
    </group>
  );
}

export default function HeroScene() {
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return (
    <Canvas shadows dpr={[1, 2]} frameloop={reduce ? 'demand' : 'always'} camera={{ position: [0, 6.2, 11.5], fov: 36 }} gl={{ antialias: true, alpha: true }}>
      <fog attach="fog" args={['#e4e6df', 11, 19]} />
      <hemisphereLight args={['#ffffff', '#c9ccc3', 0.9]} />
      <directionalLight position={[-5, 9, 6]} intensity={1.7} castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-10} shadow-camera-right={10} shadow-camera-top={8} shadow-camera-bottom={-8} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[200, 200]} />
        <meshStandardMaterial color="#e4e6df" roughness={1} />
      </mesh>
      <gridHelper args={[40, 40, '#cfd2c9', '#d8dbd2']} position={[0, 0.004, 0]} />
      <Stage>
        <Track />
        {STATIONS.map((s, i) => (
          <Station key={s.name} s={s} i={i} />
        ))}
        <Record />
        <Packets />
      </Stage>
      <ContactShadows position={[0, 0.01, 0]} opacity={0.35} scale={20} blur={2.4} far={5} />
      <Rig />
      <EffectComposer>
        <Bloom intensity={0.9} luminanceThreshold={0.85} mipmapBlur />
      </EffectComposer>
    </Canvas>
  );
}
