import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls, RoundedBox } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';

import { BOARD, riskHex, type BoardRow } from '@/lib/command';

/**
 * Lane terrain: every shipment on the board is a row, the next 14 days run front to back,
 * and bar height is the delay risk for that day. Lit lamps glow; the board can be orbited,
 * hovered for the figure and clicked to select a shipment across the whole command center.
 */
const GAP = 0.62;
const DAYS = 14;

function Bar({ x, z, v, row, day, selected, dim, onHover, onPick }: { x: number; z: number; v: number; row: BoardRow; day: number; selected: boolean; dim: boolean; onHover: (h: { row: BoardRow; day: number; v: number; pos: [number, number, number] } | null) => void; onPick: (id: string) => void }) {
  const ref = useRef<THREE.Mesh>(null);
  const target = 0.06 + (v / 100) * 1.5;
  const color = useMemo(() => new THREE.Color(riskHex(v)), [v]);
  useFrame((_, dt) => {
    const m = ref.current;
    if (!m) return;
    m.scale.y = THREE.MathUtils.damp(m.scale.y, target, 6, dt);
    m.position.y = m.scale.y / 2;
    const mat = m.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, selected ? 1.6 : dim ? 0.05 : v >= 66 ? 0.9 : 0.35, 8, dt);
    mat.opacity = THREE.MathUtils.damp(mat.opacity, dim ? 0.22 : 1, 8, dt);
  });
  return (
    <mesh
      ref={ref}
      position={[x, 0.05, z]}
      scale={[1, 0.1, 1]}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover({ row, day, v, pos: [x, target + 0.35, z] });
      }}
      onPointerOut={() => onHover(null)}
      onClick={(e) => {
        e.stopPropagation();
        onPick(row.id);
      }}
      castShadow
    >
      <boxGeometry args={[0.44, 1, 0.44]} />
      <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.3} roughness={0.45} metalness={0.1} transparent />
    </mesh>
  );
}

function Board({ selected, onSelect, visible }: { selected: string | null; onSelect: (id: string | null) => void; visible: Set<string> }) {
  const [hover, setHover] = useState<{ row: BoardRow; day: number; v: number; pos: [number, number, number] } | null>(null);
  const rows = BOARD;
  const w = (rows.length - 1) * GAP;
  const d = (DAYS - 1) * GAP;
  return (
    <group position={[-w / 2, 0, -d / 2]}>
      <RoundedBox args={[w + 1.4, 0.12, d + 1.4]} radius={0.05} position={[w / 2, -0.07, d / 2]} receiveShadow>
        <meshStandardMaterial color="#232b28" roughness={0.9} />
      </RoundedBox>
      {rows.map((row, i) =>
        row.outlook.map((v, day) => (
          <Bar
            key={`${row.id}-${day}`}
            x={i * GAP}
            z={day * GAP}
            v={v}
            row={row}
            day={day}
            selected={selected === row.id}
            dim={(selected !== null && selected !== row.id) || !visible.has(row.id)}
            onHover={setHover}
            onPick={(id) => onSelect(selected === id ? null : id)}
          />
        )),
      )}
      {rows.map((row, i) => (
        <Html key={row.id} position={[i * GAP, 0.02, -0.75]} center zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
          <div className="num rotate-[-50deg] text-[9.5px] whitespace-nowrap" style={{ color: selected === row.id ? '#9fb4ff' : 'rgb(255 255 255 / 0.55)', transformOrigin: 'right center', translate: '-50% 0' }}>
            {row.id.replace('SHP-', '').slice(-9)}
          </div>
        </Html>
      ))}
      {[0, 7, 13].map((day) => (
        <Html key={day} position={[w + 0.8, 0.02, day * GAP]} center style={{ pointerEvents: 'none' }}>
          <div className="num text-[9.5px] whitespace-nowrap text-white/50">{day === 0 ? 'today' : `+${day} d`}</div>
        </Html>
      ))}
      {hover && (
        <Html position={hover.pos} center zIndexRange={[20, 10]} style={{ pointerEvents: 'none' }}>
          <div className="-translate-y-3 rounded-[4px] bg-white px-2.5 py-1.5 text-[11.5px] whitespace-nowrap text-[#1c2321] shadow-lg">
            <div className="font-semibold">{hover.row.lane}</div>
            <div className="num text-[11px] text-[#4b5450]">
              {hover.row.id} · {hover.day === 0 ? 'today' : `day +${hover.day}`} · risk {hover.v}%
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

export function LaneTerrain({ selected, onSelect, visible, height = 440 }: { selected: string | null; onSelect: (id: string | null) => void; visible: Set<string>; height?: number }) {
  const [interacted, setInteracted] = useState(false);
  return (
    <div className="relative overflow-hidden rounded-[6px] bg-[#161c1a]" style={{ height }}>
      <Canvas shadows dpr={[1, 2]} camera={{ position: [9.5, 7.4, 10.5], fov: 36 }} onPointerMissed={() => onSelect(null)} onPointerDown={() => setInteracted(true)}>
        <color attach="background" args={['#161c1a']} />
        <fog attach="fog" args={['#161c1a', 14, 26]} />
        <hemisphereLight args={['#dfe6ff', '#1c2321', 0.55]} />
        <directionalLight position={[6, 10, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
        <Board selected={selected} onSelect={onSelect} visible={visible} />
        <OrbitControls makeDefault enablePan={false} enableZoom={false} minDistance={8} maxDistance={22} maxPolarAngle={1.32} autoRotate={!interacted} autoRotateSpeed={0.5} />
        <EffectComposer>
          <Bloom intensity={0.7} luminanceThreshold={0.5} mipmapBlur />
        </EffectComposer>
      </Canvas>
      <div className="pointer-events-none absolute top-3 left-3 flex items-center gap-3 text-[11px] text-white/60">
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#2FA866]" /> under 40%</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#E7A51C]" /> 40–65%</span>
        <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#D63A2F]" /> 66% and over</span>
      </div>
      <div className="pointer-events-none absolute right-3 bottom-3 text-[11px] text-white/45">Drag to orbit · click a bar to select its shipment</div>
    </div>
  );
}
