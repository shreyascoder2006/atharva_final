import {
  BoxGeometry,
  BufferGeometry,
  Color,
  CylinderGeometry,
  Euler,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Matrix4,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  Vector3,
  type Material,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * A small modelling kit for the scale model of the route.
 *
 * Every model is built from real parts (rails, axles, hatch covers, corner castings) that
 * are merged by finish, so a crane with two hundred members still draws in three or four
 * calls. Colour is baked per vertex; the finish (painted steel, bare steel, glass, rubber,
 * lamp) is one shared material each.
 *
 * Model space: +X is forward, +Y is up, 1 unit is 10 m for vehicles and quay equipment.
 */
export type Finish = 'paint' | 'matte' | 'steel' | 'rubber' | 'glass' | 'window' | 'lamp';

export type Built = Partial<Record<Finish, BufferGeometry>>;

const tint = new Color();

function paintOn(g: BufferGeometry, hex: string): BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g;
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  for (const k of Object.keys(out.attributes)) if (k !== 'position' && k !== 'normal') out.deleteAttribute(k);
  tint.set(hex);
  const n = out.getAttribute('position').count;
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = tint.r;
    c[i * 3 + 1] = tint.g;
    c[i * 3 + 2] = tint.b;
  }
  out.setAttribute('color', new Float32BufferAttribute(c, 3));
  return out;
}

const UP = new Vector3(0, 1, 0);

export class Kit {
  private parts: Partial<Record<Finish, BufferGeometry[]>> = {};

  add(f: Finish, hex: string, g: BufferGeometry): this {
    (this.parts[f] ??= []).push(paintOn(g, hex));
    return this;
  }

  box(f: Finish, hex: string, w: number, h: number, d: number, x: number, y: number, z: number, rot?: [number, number, number]): this {
    const g = new BoxGeometry(w, h, d);
    if (rot) g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rot)));
    return this.add(f, hex, g.translate(x, y, z));
  }

  /** A box with a machined edge: the radius is what catches the light. */
  block(f: Finish, hex: string, w: number, h: number, d: number, x: number, y: number, z: number, r = 0.012, rot?: [number, number, number]): this {
    const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
    if (rot) g.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...rot)));
    return this.add(f, hex, g.translate(x, y, z));
  }

  cyl(f: Finish, hex: string, r: number, len: number, x: number, y: number, z: number, axis: 'x' | 'y' | 'z' = 'y', seg = 20, r2 = r): this {
    const g = new CylinderGeometry(r2, r, len, seg);
    if (axis === 'x') g.rotateZ(Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
    return this.add(f, hex, g.translate(x, y, z));
  }

  /** A round or square member between two points: stays, braces, handrails. */
  bar(f: Finish, hex: string, a: [number, number, number], b: [number, number, number], t: number, square = false): this {
    const p = new Vector3(...a);
    const q = new Vector3(...b);
    const len = p.distanceTo(q);
    const g: BufferGeometry = square ? new BoxGeometry(t, len, t) : new CylinderGeometry(t / 2, t / 2, len, 6);
    const dir = q.clone().sub(p).normalize();
    g.applyMatrix4(new Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new Quaternion().setFromUnitVectors(UP, dir), new Vector3(1, 1, 1)));
    return this.add(f, hex, g);
  }

  /** A side profile (x, y) pushed out across the width. */
  profile(f: Finish, hex: string, pts: [number, number][], width: number, z = 0, bevel = 0.008): this {
    const s = new Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const g = new ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    return this.add(f, hex, g.translate(0, 0, z - width / 2 + bevel));
  }

  /** Merge another kit in, moved. */
  put(other: Built, x: number, y: number, z: number, ry = 0, s = 1): this {
    const m = new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromAxisAngle(UP, ry), new Vector3(s, s, s));
    for (const k of Object.keys(other) as Finish[]) (this.parts[k] ??= []).push(other[k]!.clone().applyMatrix4(m));
    return this;
  }

  build(): Built {
    const out: Built = {};
    for (const k of Object.keys(this.parts) as Finish[]) {
      const g = mergeGeometries(this.parts[k]!)!;
      g.computeBoundingSphere();
      out[k] = g;
    }
    return out;
  }
}

/* --- Finishes ------------------------------------------------------------------------------ */

export interface Finishes {
  mats: Record<Finish, Material>;
  /** 0 daylight, 1 night: lamps and windows come on. */
  setNight: (n: number) => void;
  dispose: () => void;
}

export function makeFinishes(): Finishes {
  const paint = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.08, clearcoat: 0.55, clearcoatRoughness: 0.22 });
  const matte = new MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  const steel = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.92 });
  const rubber = new MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.02 });
  const glass = new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.06, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 });
  const win = new MeshStandardMaterial({ vertexColors: true, roughness: 0.12, metalness: 0.4, emissive: new Color('#ffcf8a'), emissiveIntensity: 0, envMapIntensity: 1.4 });
  const lamp = new MeshBasicMaterial({ vertexColors: true });
  const mats = { paint, matte, steel, rubber, glass, window: win, lamp };
  return {
    mats,
    setNight: (n) => {
      win.emissiveIntensity = n * 1.15;
      lamp.color.setScalar(0.85 + n * 2.6);
    },
    dispose: () => Object.values(mats).forEach((m) => m.dispose()),
  };
}

/* --- Corrugated container ------------------------------------------------------------------- */

/** A corrugated panel in the XY plane, facing +Z, with real folded-steel geometry. */
function corrugated(len: number, h: number, folds: number, depth: number): BufferGeometry {
  const p = len / folds;
  const xs: [number, number][] = [];
  for (let i = 0; i < folds; i++) {
    const x = -len / 2 + i * p;
    xs.push([x, 0], [x + p * 0.28, 0], [x + p * 0.5, -depth], [x + p * 0.78, -depth]);
  }
  xs.push([len / 2, 0]);
  const pos: number[] = [];
  for (let i = 0; i < xs.length - 1; i++) {
    const [x0, z0] = xs[i];
    const [x1, z1] = xs[i + 1];
    pos.push(x0, -h / 2, z0, x1, -h / 2, z1, x1, h / 2, z1, x0, -h / 2, z0, x1, h / 2, z1, x0, h / 2, z0);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export const BOX_L = 1.219;
export const BOX_H = 0.29;
export const BOX_W = 0.244;

/**
 * A 40 ft high-cube, origin at the centre of its base: folded sides, corner posts and
 * castings, door gear. White, so an instance colour paints it. `detail` adds the door bars.
 */
export function containerGeometry(detail = true): BufferGeometry {
  const L = BOX_L;
  const H = BOX_H;
  const W = BOX_W;
  const parts: BufferGeometry[] = [];
  const add = (g: BufferGeometry, hex = '#ffffff') => parts.push(paintOn(g, hex));
  const y = H / 2;
  const folds = detail ? 22 : 12;
  add(corrugated(L - 0.03, H - 0.03, folds, 0.006).translate(0, y, W / 2 - 0.004), '#f4f4f4');
  add(corrugated(L - 0.03, H - 0.03, folds, 0.006).rotateY(Math.PI).translate(0, y, -W / 2 + 0.004), '#f4f4f4');
  add(corrugated(L - 0.03, W - 0.02, folds, 0.003).rotateX(-Math.PI / 2).translate(0, H - 0.004, 0), '#ffffff');
  add(corrugated(W - 0.02, H - 0.03, 5, 0.005).rotateY(-Math.PI / 2).translate(-L / 2 + 0.004, y, 0), '#eeeeee');
  add(new BoxGeometry(0.008, H - 0.024, W - 0.02).translate(L / 2 - 0.008, y, 0), '#e6e6e6');
  add(new BoxGeometry(L - 0.02, 0.012, W - 0.02).translate(0, 0.008, 0), '#5a5a5a');
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      add(new BoxGeometry(0.018, H, 0.018).translate(sx * (L / 2 - 0.009), y, sz * (W / 2 - 0.009)), '#d2d2d2');
      if (detail) for (const sy of [0.009, H - 0.009]) add(new BoxGeometry(0.024, 0.018, 0.022).translate(sx * (L / 2 - 0.011), sy, sz * (W / 2 - 0.0105)), '#b4b4b4');
    }
  for (const sz of [-1, 1]) for (const sy of [0.009, H - 0.007]) add(new BoxGeometry(L - 0.03, 0.014, 0.014).translate(0, sy, sz * (W / 2 - 0.007)), '#d8d8d8');
  if (detail) for (const z of [-0.085, -0.032, 0.032, 0.085]) add(new CylinderGeometry(0.0028, 0.0028, H - 0.03, 6).translate(L / 2 + 0.001, y, z), '#9a9a9a');
  const g = mergeGeometries(parts)!;
  g.computeBoundingSphere();
  return g;
}

/* --- Ship hull ------------------------------------------------------------------------------- */

/** A lofted hull: flared bow with a raked stem, a flat run aft and a transom stern. */
export function hullGeometry(L: number, beam: number, depth: number, colors: { keel: string; side: string; line: string; deck: string }, waterline = 0.3): BufferGeometry {
  const NT = 44;
  const NV = 14;
  const keel = new Color(colors.keel);
  const side = new Color(colors.side);
  const line = new Color(colors.line);
  const deck = new Color(colors.deck);
  const at = (i: number, j: number, s: 1 | -1) => {
    const t = i / NT;
    const v = j / NV;
    // Plan: full beam from 12% to 72% of the length, then a fine entry. Flare opens it with height.
    const bow = Math.max(0, (t - 0.7) / 0.3);
    const entry = Math.pow(Math.max(0, 1 - Math.pow(bow, 1.55 + v * 1.15)), 0.82);
    const stern = t < 0.14 ? 0.76 + 0.24 * Math.sin((t / 0.14) * (Math.PI / 2)) * (0.45 + 0.55 * v) : 1;
    const bilge = v < 0.22 ? 0.72 + 0.28 * Math.sin((v / 0.22) * (Math.PI / 2)) : 1;
    const w = (beam / 2) * Math.max(0, entry) * stern * bilge;
    const rake = bow * bow * (v - 0.2) * L * 0.045;
    const sheer = bow * bow * depth * 0.16;
    const run = t < 0.14 && v < 0.3 ? (1 - t / 0.14) * (0.3 - v) * depth * 0.9 : 0;
    return new Vector3((t - 0.5) * L + rake, v * (depth + sheer) + run, s * w);
  };
  const pos: number[] = [];
  const col: number[] = [];
  const push = (p: Vector3, c: Color) => {
    pos.push(p.x, p.y, p.z);
    col.push(c.r, c.g, c.b);
  };
  const shade = (j: number) => {
    const v = (j + 0.5) / NV;
    return v < waterline ? keel : v < waterline + 1 / NV ? line : side;
  };
  for (const s of [1, -1] as const)
    for (let i = 0; i < NT; i++)
      for (let j = 0; j < NV; j++) {
        const a = at(i, j, s);
        const b = at(i + 1, j, s);
        const c = at(i + 1, j + 1, s);
        const d = at(i, j + 1, s);
        const k = shade(j);
        for (const p of s === 1 ? [a, b, c, a, c, d] : [a, c, b, a, d, c]) push(p, k);
      }
  // Deck and transom.
  for (let i = 0; i < NT; i++) {
    const a = at(i, NV, 1);
    const b = at(i + 1, NV, 1);
    const c = at(i + 1, NV, -1);
    const d = at(i, NV, -1);
    for (const p of [a, b, c, a, c, d]) push(p, deck);
  }
  for (let j = 0; j < NV; j++) {
    const a = at(0, j, 1);
    const b = at(0, j + 1, 1);
    const c = at(0, j + 1, -1);
    const d = at(0, j, -1);
    for (const p of [a, b, c, a, c, d]) push(p, shade(j));
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return smoothNormals(g);
}

/** Average normals of coincident vertices whose faces are within 40°, so a loft reads as plate. */
function smoothNormals(g: BufferGeometry): BufferGeometry {
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const map = new Map<string, number[]>();
  for (let i = 0; i < pos.count; i++) {
    const k = `${pos.getX(i).toFixed(4)}|${pos.getY(i).toFixed(4)}|${pos.getZ(i).toFixed(4)}`;
    const l = map.get(k);
    if (l) l.push(i);
    else map.set(k, [i]);
  }
  const out = new Float32Array(pos.count * 3);
  const n = new Vector3();
  const m = new Vector3();
  const sum = new Vector3();
  for (const l of map.values())
    for (const i of l) {
      n.fromBufferAttribute(nor, i);
      sum.set(0, 0, 0);
      for (const k of l) {
        m.fromBufferAttribute(nor, k);
        if (m.dot(n) > 0.766) sum.add(m);
      }
      sum.normalize();
      out[i * 3] = sum.x;
      out[i * 3 + 1] = sum.y;
      out[i * 3 + 2] = sum.z;
    }
  g.setAttribute('normal', new Float32BufferAttribute(out, 3));
  return g;
}
