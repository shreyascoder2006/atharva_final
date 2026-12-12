import { TorusGeometry } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { BOX_H, BOX_L, BOX_W, hullGeometry, Kit, type Built } from './kit';

/**
 * The fleet and the buildings of the scale model. Built once per scene from real members;
 * see kit.ts for units and finishes. Vehicles face +X with their wheels on y = 0.
 */

const WHITE = '#edeee9';
const STEEL = '#9aa1a1';
const DARK = '#23292a';

/* --- Road ------------------------------------------------------------------------------------ */

function wheel(k: Kit, x: number, z: number, r = 0.05, w = 0.03) {
  k.cyl('rubber', '#17191a', r, w, x, r, z, 'z', 22);
  k.cyl('steel', '#c9cdcc', r * 0.6, w + 0.003, x, r, z, 'z', 18);
  k.cyl('steel', '#70777a', r * 0.24, w + 0.008, x, r, z, 'z', 12);
}

/** Cab-over tractor and 40 ft skeletal trailer. The container is separate. Deck at TRUCK_DECK. */
export const TRUCK_DECK = 0.125;
export function truck(cab = '#e9ebe6', accent = '#2fa866'): Built {
  const k = new Kit();
  // Trailer: two I-beams, cross members, bogie, landing legs.
  for (const z of [-0.045, 0.045]) {
    k.box('paint', '#3a4245', 1.24, 0.034, 0.012, -0.1, 0.104, z);
    k.box('paint', '#3a4245', 1.24, 0.006, 0.03, -0.1, 0.122, z);
  }
  for (let i = 0; i < 7; i++) k.box('paint', '#2f3638', 0.022, 0.018, 0.236, -0.69 + i * 0.196, 0.112, 0);
  for (const x of [-0.56, -0.43, -0.3]) {
    for (const z of [-0.104, 0.104]) wheel(k, x, z, 0.049, 0.044);
    k.cyl('steel', '#5a6163', 0.008, 0.2, x, 0.05, 0, 'z', 8);
    k.box('paint', '#1d2223', 0.11, 0.006, 0.05, x, 0.105, 0.104);
    k.box('paint', '#1d2223', 0.11, 0.006, 0.05, x, 0.105, -0.104);
  }
  for (const z of [-0.07, 0.07]) {
    k.box('steel', '#7d8587', 0.014, 0.078, 0.014, 0.2, 0.066, z);
    k.box('steel', '#7d8587', 0.034, 0.006, 0.028, 0.2, 0.026, z);
  }
  k.box('paint', '#c53a2c', 0.006, 0.022, 0.236, -0.724, 0.088, 0);
  for (const z of [-0.1, 0.1]) k.box('lamp', '#ff3b2a', 0.004, 0.012, 0.026, -0.728, 0.09, z);
  // Tractor chassis and wheels.
  k.box('paint', DARK, 0.6, 0.034, 0.09, 0.62, 0.082, 0);
  for (const x of [0.44, 0.56]) for (const z of [-0.1, 0.1]) wheel(k, x, z, 0.051, 0.046);
  for (const z of [-0.11, 0.11]) wheel(k, 0.86, z, 0.051, 0.03);
  for (const z of [-0.118, 0.118]) {
    k.cyl('steel', '#d4d8d6', 0.03, 0.11, 0.7, 0.07, z * 0.9, 'x', 18);
    k.box('paint', '#1d2223', 0.25, 0.008, 0.052, 0.5, 0.11, z * 0.86);
  }
  k.cyl('steel', '#8b9294', 0.04, 0.012, 0.5, 0.112, 0, 'y', 18);
  // Cab: one profile, machined edges, separate glass.
  k.profile('paint', cab, [[0.735, 0.085], [0.955, 0.085], [0.966, 0.16], [0.948, 0.275], [0.925, 0.345], [0.74, 0.352]], 0.238, 0, 0.012);
  k.profile('paint', cab, [[0.735, 0.35], [0.905, 0.345], [0.872, 0.392], [0.742, 0.418]], 0.214, 0, 0.01);
  k.box('glass', '#10181b', 0.006, 0.094, 0.208, 0.952, 0.262, 0, [0, 0, 0.16]);
  for (const z of [-0.1212, 0.1212]) {
    k.box('glass', '#10181b', 0.088, 0.07, 0.004, 0.872, 0.268, z);
    k.box('paint', accent, 0.2, 0.012, 0.003, 0.848, 0.196, z);
    k.box('paint', '#202628', 0.016, 0.06, 0.022, 0.962, 0.272, z * 1.16);
    k.box('steel', '#c0c5c4', 0.07, 0.006, 0.014, 0.87, 0.1, z);
  }
  k.box('matte', '#15191a', 0.006, 0.062, 0.16, 0.966, 0.172, 0);
  for (let i = 0; i < 4; i++) k.box('steel', '#b7bdbb', 0.005, 0.004, 0.15, 0.97, 0.15 + i * 0.015, 0);
  k.block('paint', '#2b3133', 0.03, 0.044, 0.24, 0.962, 0.098, 0, 0.008);
  for (const z of [-0.09, 0.09]) k.box('lamp', '#fff3d6', 0.006, 0.017, 0.036, 0.978, 0.112, z);
  for (const z of [-0.07, 0, 0.07]) k.box('lamp', '#ffb84a', 0.008, 0.005, 0.014, 0.9, 0.356, z);
  k.cyl('steel', '#aeb4b3', 0.009, 0.27, 0.722, 0.23, -0.104, 'y', 10);
  k.box('paint', '#2b3133', 0.02, 0.14, 0.16, 0.715, 0.19, 0);
  return k.build();
}

/* --- Sea ------------------------------------------------------------------------------------- */

export const SHIP = { L: 5.5, beam: 0.84, depth: 0.6, waterline: 0.34, deckY: 0.6 };

/** A 2,800 TEU-class feeder at model scale: hull, hatch coamings, lashing bridges, house, funnel, masts. */
export function ship(side = '#1f3a5c'): Built {
  const k = new Kit();
  const { L, beam, depth } = SHIP;
  const D = depth;
  // Hatch covers and coamings, lashing bridges between bays.
  for (let i = 0; i < 7; i++) {
    const x = -1.0 + i * 0.475;
    const w = beam * (i > 5 ? 0.72 : 0.9);
    k.box('paint', '#8d3a2c', 0.43, 0.045, w, x, D + 0.02, 0);
    k.box('steel', '#8a9192', 0.014, 0.17, w, x - 0.236, D + 0.1, 0);
    for (let j = 0; j < 5; j++) k.box('steel', '#9aa1a1', 0.02, 0.2, 0.01, x - 0.236, D + 0.1, (j / 4 - 0.5) * (w - 0.02));
  }
  // Rails.
  for (const z of [-1, 1]) {
    k.bar('steel', '#c5cac8', [-2.66, D + 0.07, z * beam * 0.36], [1.25, D + 0.07, z * beam * 0.49], 0.006);
    for (let i = 0; i < 26; i++) k.box('steel', '#c5cac8', 0.005, 0.07, 0.005, -2.6 + i * 0.152, D + 0.035, z * beam * (0.365 + i * 0.0048));
  }
  // Accommodation block: seven decks with window bands, bridge and wings.
  const hx = -1.63;
  k.block('paint', WHITE, 0.46, 0.2, beam * 0.86, hx, D + 0.1, 0, 0.01);
  for (let d = 0; d < 6; d++) {
    const y = D + 0.2 + d * 0.098;
    k.block('paint', WHITE, 0.4 - d * 0.008, 0.094, beam * 0.74, hx, y + 0.048, 0, 0.006);
    k.box('paint', '#d5d8d2', 0.43 - d * 0.008, 0.007, beam * 0.8, hx, y + 0.096, 0);
    for (let i = 0; i < 8; i++) k.box('window', '#1a2730', 0.004, 0.03, 0.034, hx + 0.201 - d * 0.004, y + 0.052, (i / 7 - 0.5) * beam * 0.62);
    for (const z of [-1, 1]) for (let i = 0; i < 4; i++) k.box('window', '#1a2730', 0.04, 0.03, 0.004, hx - 0.12 + i * 0.08, y + 0.052, z * beam * 0.3702);
  }
  const by = D + 0.2 + 6 * 0.098;
  k.block('paint', WHITE, 0.3, 0.1, beam * 0.6, hx + 0.03, by + 0.05, 0, 0.008);
  k.block('paint', WHITE, 0.14, 0.05, beam * 1.04, hx + 0.08, by + 0.024, 0, 0.008);
  k.box('glass', '#0e171b', 0.006, 0.05, beam * 0.58, hx + 0.181, by + 0.058, 0);
  for (const z of [-1, 1]) k.box('glass', '#0e171b', 0.26, 0.046, 0.005, hx + 0.03, by + 0.058, z * beam * 0.301);
  k.cyl('steel', '#e7e9e4', 0.012, 0.28, hx + 0.02, by + 0.24, 0, 'y', 10, 0.007);
  k.box('steel', '#e7e9e4', 0.02, 0.012, 0.2, hx + 0.02, by + 0.28, 0);
  k.box('paint', '#d63a2f', 0.016, 0.016, 0.1, hx + 0.02, by + 0.33, 0);
  k.box('lamp', '#fff1cf', 0.014, 0.014, 0.014, hx + 0.02, by + 0.39, 0);
  for (const z of [-1, 1]) k.box('lamp', z < 0 ? '#ff3a2a' : '#35d67a', 0.016, 0.012, 0.01, hx + 0.08, by + 0.056, z * beam * 0.515);
  // Funnel and engine casing.
  k.block('paint', '#e9ebe5', 0.3, 0.42, beam * 0.5, hx - 0.42, D + 0.21, 0, 0.012);
  k.profile('paint', side, [[-0.12, 0], [0.12, 0], [0.09, 0.28], [-0.12, 0.28]].map(([x, y]) => [x + hx - 0.42, y + D + 0.42] as [number, number]), beam * 0.28, 0, 0.012);
  k.box('paint', '#2fa866', 0.22, 0.05, beam * 0.284, hx - 0.428, D + 0.56, 0);
  for (const z of [-0.04, 0.04]) k.cyl('steel', '#3b4244', 0.018, 0.08, hx - 0.43, D + 0.73, z, 'y', 12);
  // Free-fall lifeboat, stern gear, foremast, windlasses.
  k.profile('paint', '#e2702a', [[-0.1, 0], [0.08, 0.02], [0.1, 0.05], [0.04, 0.08], [-0.1, 0.07]].map(([x, y]) => [x - 2.3, y + D + 0.18] as [number, number]), 0.09, 0, 0.012);
  k.bar('steel', '#c5cac8', [-2.5, D, 0.05], [-2.2, D + 0.2, 0.05], 0.012);
  k.bar('steel', '#c5cac8', [-2.5, D, -0.05], [-2.2, D + 0.2, -0.05], 0.012);
  k.cyl('steel', '#e7e9e4', 0.014, 0.4, 2.36, D + 0.28, 0, 'y', 10, 0.008);
  k.box('lamp', '#fff1cf', 0.014, 0.014, 0.014, 2.36, D + 0.49, 0);
  k.box('paint', '#7a3a2f', 0.42, 0.02, 0.3, 2.26, D + 0.05, 0);
  for (const z of [-0.08, 0.08]) k.cyl('paint', '#39423f', 0.03, 0.09, 2.15, D + 0.09, z, 'z', 14);
  // Bulbous bow, rudder, bow thruster mark.
  k.cyl('paint', '#8a2f26', 0.06, 0.34, 2.72, 0.08, 0, 'x', 18, 0.03);
  k.box('paint', '#8a2f26', 0.12, 0.2, 0.02, -2.78, 0.12, 0);
  const out = k.build();
  out.paint = mergeGeometries([out.paint!, hullGeometry(L, beam, depth, { keel: '#8a2f26', side, line: '#eef0ea', deck: '#7c4438' }, SHIP.waterline)])!;
  return out;
}

/** Where boxes stand on deck: bays by rows by tiers, at 0.39 scale. */
export function shipStow(): { x: number; y: number; z: number; s: number }[] {
  const s = 0.36;
  const out: { x: number; y: number; z: number; s: number }[] = [];
  for (let bay = 0; bay < 7; bay++) {
    const rows = bay > 5 ? 5 : 8;
    const tiers = [4, 4, 5, 4, 4, 3, 2][bay];
    for (let r = 0; r < rows; r++)
      for (let t = 0; t < tiers; t++) {
        if (t === tiers - 1 && (r * 7 + bay * 3) % 5 === 0) continue;
        out.push({ x: -1.0 + bay * 0.475, y: SHIP.deckY + 0.043 + t * (BOX_H * s + 0.002), z: (r - (rows - 1) / 2) * (BOX_W * s + 0.006), s });
      }
  }
  return out;
}

/* --- Rail ------------------------------------------------------------------------------------ */

export const LOCO_L = 1.72;
export const WAGON_L = 1.36;
export const WAGON_DECK = 0.118;

function bogie(k: Kit, x: number) {
  for (const dx of [-0.1, 0.1]) {
    for (const z of [-0.072, 0.072]) k.cyl('steel', '#8b9294', 0.044, 0.014, x + dx, 0.05, z, 'z', 22);
    k.cyl('steel', '#5a6163', 0.01, 0.14, x + dx, 0.05, 0, 'z', 8);
  }
  for (const z of [-0.088, 0.088]) {
    k.box('paint', '#2a3032', 0.28, 0.026, 0.012, x, 0.058, z);
    for (const dx of [-0.03, 0, 0.03]) k.cyl('steel', '#767d7f', 0.007, 0.034, x + dx, 0.084, z, 'y', 8);
  }
}

export function loco(body = '#b8352a'): Built {
  const k = new Kit();
  bogie(k, -0.5);
  bogie(k, 0.5);
  const h = LOCO_L / 2;
  k.profile('paint', body, [[-h, 0.1], [h, 0.1], [h + 0.012, 0.2], [h - 0.06, 0.325], [h - 0.17, 0.37], [-h + 0.17, 0.37], [-h + 0.06, 0.325], [-h - 0.012, 0.2]], 0.26, 0, 0.012);
  k.box('paint', '#e9ebe6', LOCO_L - 0.02, 0.016, 0.264, 0, 0.142, 0);
  k.box('paint', '#2b3133', LOCO_L - 0.1, 0.05, 0.22, 0, 0.09, 0);
  for (const s of [-1, 1]) {
    k.box('glass', '#0e171b', 0.006, 0.082, 0.208, s * (h - 0.034), 0.272, 0, [0, 0, s * 0.45]);
    for (const z of [-0.085, 0.085]) k.box('lamp', s > 0 ? '#fff3d6' : '#ff3b2a', 0.008, 0.016, 0.026, s * (h + 0.012), 0.175, z);
    for (const z of [-0.1314, 0.1314]) k.box('glass', '#0e171b', 0.08, 0.06, 0.003, s * (h - 0.17), 0.28, z);
    for (const z of [-0.07, 0.07]) k.cyl('steel', '#7d8587', 0.016, 0.04, s * (h + 0.022), 0.112, z, 'x', 12);
  }
  for (const z of [-0.1318, 0.1318]) for (let i = 0; i < 9; i++) k.box('matte', '#5c1a15', 0.07, 0.07, 0.002, -0.4 + i * 0.1, 0.27, z);
  k.box('paint', '#8e9596', 1.1, 0.02, 0.16, 0, 0.376, 0);
  for (const x of [-0.42, 0.1]) for (const z of [-0.05, 0.05]) k.cyl('matte', '#7a4a35', 0.01, 0.04, x, 0.4, z, 'y', 8);
  // Raised pantograph.
  k.bar('steel', '#c0c5c4', [0.36, 0.385, 0], [0.52, 0.46, 0], 0.01);
  k.bar('steel', '#c0c5c4', [0.52, 0.46, 0], [0.34, 0.56, 0], 0.008);
  k.box('steel', '#3b4244', 0.04, 0.006, 0.19, 0.34, 0.563, 0);
  return k.build();
}

export function wagon(): Built {
  const k = new Kit();
  bogie(k, -0.44);
  bogie(k, 0.44);
  for (const z of [-0.07, 0.07]) k.box('paint', '#4b5557', WAGON_L - 0.06, 0.032, 0.02, 0, 0.1, z);
  for (let i = 0; i < 8; i++) k.box('paint', '#3f484a', 0.02, 0.018, 0.24, -0.56 + i * 0.16, 0.106, 0);
  for (const s of [-1, 1]) for (const z of [-0.07, 0.07]) k.cyl('steel', '#7d8587', 0.014, 0.04, s * (WAGON_L / 2 - 0.012), 0.1, z, 'x', 12);
  return k.build();
}

/* --- Port ------------------------------------------------------------------------------------ */

/**
 * Ship-to-shore gantry crane. Landside to the back (−Z), boom out over the water (+Z).
 * Legs straddle z −0.95…−0.15; the outreach ends at z = +1.35.
 */
export function stsCrane(paint = '#2a5d7c'): Built {
  const k = new Kit();
  const zl = -1.0;
  const zw = -0.16;
  const hx = 0.34;
  const H = 1.5;
  const t = 0.062;
  for (const x of [-hx, hx]) {
    k.box('paint', paint, t, H, t, x, H / 2 + 0.08, zl);
    k.box('paint', paint, t, H, t, x, H / 2 + 0.08, zw);
    k.box('paint', paint, t * 0.8, t * 0.8, zw - zl, x, 0.6, (zl + zw) / 2);
    k.box('paint', paint, t * 0.9, t, zw - zl, x, H + 0.06, (zl + zw) / 2);
    k.bar('paint', paint, [x, 0.62, zl], [x, H, zw], 0.034, true);
    for (const z of [zl, zw]) {
      k.box('paint', '#3a4245', 0.22, 0.05, 0.07, x, 0.07, z);
      for (const dx of [-0.07, 0, 0.07]) k.cyl('steel', '#8b9294', 0.024, 0.03, x + dx, 0.026, z, 'z', 14);
    }
  }
  for (const z of [zl, zw]) {
    k.box('paint', paint, hx * 2, t * 0.9, t * 0.9, 0, H + 0.06, z);
    k.box('paint', paint, hx * 2, t * 0.8, t * 0.8, 0, 0.12, z);
  }
  // Boom and trolley girders, with walkway and cross ties.
  const gy = H + 0.15;
  for (const x of [-0.1, 0.1]) {
    k.box('paint', paint, 0.036, 0.09, 2.72, x, gy, 0.0);
    k.box('steel', '#b9bfbd', 0.004, 0.004, 2.7, x * 1.6, gy + 0.1, 0);
  }
  for (let i = 0; i < 18; i++) {
    const z = -1.32 + i * 0.156;
    k.box('paint', paint, 0.2, 0.016, 0.016, 0, gy + 0.03, z);
    for (const x of [-0.16, 0.16]) k.box('steel', '#b9bfbd', 0.004, 0.08, 0.004, x, gy + 0.06, z);
  }
  // A-frame, stays, beacon.
  const ay = H + 0.86;
  for (const x of [-0.1, 0.1]) {
    k.bar('paint', paint, [x * 2.6, H + 0.1, zw], [x, ay, zw + 0.02], 0.04, true);
    k.bar('paint', paint, [x * 2.6, H + 0.1, zl], [x, ay, zw + 0.02], 0.03, true);
    k.bar('steel', '#4d585a', [x, ay, zw], [x, gy + 0.05, 0.62], 0.014);
    k.bar('steel', '#4d585a', [x, ay, zw], [x, gy + 0.05, 1.26], 0.014);
    k.bar('steel', '#4d585a', [x, ay, zw], [x, gy + 0.05, -1.28], 0.014);
  }
  k.box('paint', paint, 0.26, 0.04, 0.04, 0, ay, zw + 0.02);
  k.box('lamp', '#ff4a35', 0.02, 0.02, 0.02, 0, ay + 0.04, zw + 0.02);
  // Machinery house, trolley, cab and spreader.
  k.block('paint', WHITE, 0.3, 0.17, 0.46, 0, gy + 0.14, -0.86, 0.01);
  for (let i = 0; i < 4; i++) k.box('matte', '#b9bfba', 0.304, 0.05, 0.05, 0, gy + 0.15, -1.02 + i * 0.1);
  k.box('paint', '#3a4245', 0.22, 0.04, 0.2, 0, gy - 0.06, 0.62);
  k.block('paint', WHITE, 0.09, 0.09, 0.1, 0.15, gy - 0.12, 0.62, 0.008);
  k.box('glass', '#0e171b', 0.07, 0.06, 0.006, 0.15, gy - 0.13, 0.672);
  for (const x of [-0.09, 0.09]) for (const z of [0.56, 0.68]) k.bar('steel', '#3b4244', [x, gy - 0.07, z], [x, gy - 0.46, z], 0.005);
  k.box('paint', '#e7a51c', 0.44, 0.022, 0.08, 0, gy - 0.48, 0.62);
  for (const x of [-0.2, 0.2]) k.box('paint', '#e7a51c', 0.03, 0.03, 0.1, x, gy - 0.49, 0.62);
  // Floodlights under the girder, stair tower, operator lift.
  for (const z of [-0.5, 0.2, 0.95]) for (const x of [-0.12, 0.12]) k.box('lamp', '#fff1cf', 0.03, 0.008, 0.03, x, gy - 0.052, z);
  for (let i = 0; i < 8; i++) k.bar('steel', '#aab0ae', [hx + 0.04, 0.16 + i * 0.17, i % 2 ? zl : zl + 0.2], [hx + 0.04, 0.33 + i * 0.17, i % 2 ? zl + 0.2 : zl], 0.008);
  return k.build();
}

/** Rubber-tyred yard gantry, spanning six rows. Spans Z. */
export function rtg(paint = '#e0a021'): Built {
  const k = new Kit();
  for (const z of [-0.52, 0.52]) {
    for (const x of [-0.2, 0.2]) k.box('paint', paint, 0.036, 0.74, 0.036, x, 0.45, z);
    k.box('paint', paint, 0.56, 0.05, 0.05, 0, 0.11, z);
    for (const x of [-0.2, 0.2]) k.cyl('rubber', '#17191a', 0.05, 0.04, x, 0.05, z, 'z', 18);
    k.box('paint', paint, 0.44, 0.03, 0.03, 0, 0.8, z);
  }
  for (const x of [-0.14, 0.14]) k.box('paint', paint, 0.036, 0.07, 1.14, x, 0.84, 0);
  k.box('paint', '#3a4245', 0.34, 0.05, 0.18, 0, 0.89, 0.1);
  k.block('paint', WHITE, 0.08, 0.09, 0.08, 0.16, 0.75, 0.16, 0.006);
  k.box('glass', '#0e171b', 0.004, 0.05, 0.06, 0.201, 0.75, 0.16);
  k.box('lamp', '#fff1cf', 0.3, 0.006, 0.02, 0, 0.798, 0.5);
  return k.build();
}

/* --- Buildings ------------------------------------------------------------------------------- */

function docks(k: Kit, n: number, x0: number, pitch: number, z: number, dir: 1 | -1) {
  for (let i = 0; i < n; i++) {
    const x = x0 + i * pitch;
    k.box('matte', '#1b2021', 0.2, 0.2, 0.02, x, 0.19, z + dir * 0.006);
    k.box('steel', '#c3c8c6', 0.16, 0.165, 0.02, x, 0.18, z + dir * 0.012);
    for (let j = 0; j < 4; j++) k.box('steel', '#9aa1a1', 0.16, 0.003, 0.003, x, 0.12 + j * 0.04, z + dir * 0.023);
    k.box('lamp', i % 3 === 1 ? '#ff5a44' : '#46e08a', 0.012, 0.012, 0.006, x + 0.115, 0.27, z + dir * 0.012);
    k.box('paint', '#e0a021', 0.02, 0.05, 0.05, x - 0.1, 0.03, z + dir * 0.04);
    k.box('paint', '#e0a021', 0.02, 0.05, 0.05, x + 0.1, 0.03, z + dir * 0.04);
  }
}

/** The exporter's plant: north-light machining hall, glazed office, stack and silos. Front is +Z. */
export function factory(): Built {
  const k = new Kit();
  const W = 2.9;
  const D = 1.5;
  k.block('paint', '#e4e6df', W, 0.46, D, 0, 0.23, 0, 0.01);
  for (let i = 0; i < 40; i++) k.box('matte', '#cfd3cb', 0.008, 0.4, D + 0.006, -W / 2 + 0.05 + i * 0.0718, 0.25, 0);
  const n = 7;
  const p = W / n;
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + i * p;
    k.profile('paint', '#d8dbd4', [[x, 0.46], [x + p, 0.46], [x + 0.03, 0.68], [x, 0.68]], D - 0.02, 0, 0.004);
    k.box('window', '#22313a', 0.006, 0.16, D - 0.16, x - 0.001, 0.575, 0);
    for (let j = 0; j < 9; j++) k.box('steel', '#d4d8d6', 0.008, 0.17, 0.008, x - 0.003, 0.575, -D / 2 + 0.1 + j * 0.163);
  }
  k.box('paint', '#2747b8', W + 0.008, 0.026, D + 0.01, 0, 0.452, 0);
  docks(k, 6, -1.15, 0.34, D / 2, 1);
  k.box('steel', '#b9bfbd', 2.1, 0.012, 0.22, -0.3, 0.34, D / 2 + 0.11);
  // Office, curtain wall.
  k.block('paint', '#f0f1ec', 0.62, 0.72, 0.9, W / 2 + 0.34, 0.36, 0.25, 0.01);
  for (let f = 0; f < 4; f++)
    for (let i = 0; i < 6; i++) {
      k.box('window', '#22313a', 0.086, 0.12, 0.006, W / 2 + 0.1 + i * 0.096, 0.14 + f * 0.165, 0.7);
      if (i < 5) k.box('window', '#22313a', 0.006, 0.12, 0.13, W / 2 + 0.651, 0.14 + f * 0.165, -0.1 + i * 0.16);
    }
  // Silos, stack, ducts, roof plant.
  for (const z of [-0.5, -0.18]) {
    k.cyl('steel', '#c9cdcb', 0.14, 0.66, -W / 2 - 0.22, 0.33, z, 'y', 28);
    k.cyl('steel', '#b4bab8', 0.14, 0.08, -W / 2 - 0.22, 0.7, z, 'y', 28, 0.03);
    k.add('steel', '#8b9294', new TorusGeometry(0.142, 0.005, 6, 28).rotateX(Math.PI / 2).translate(-W / 2 - 0.22, 0.5, z));
  }
  k.cyl('paint', '#e4e6df', 0.05, 1.25, -W / 2 - 0.2, 0.62, 0.3, 'y', 20, 0.036);
  k.cyl('paint', '#d63a2f', 0.041, 0.1, -W / 2 - 0.2, 1.08, 0.3, 'y', 20, 0.039);
  return k.build();
}

/** The consignee's distribution centre: long dock face, rooflights, solar array. Front is +Z. */
export function warehouse(): Built {
  const k = new Kit();
  const W = 3.3;
  const D = 1.6;
  k.block('paint', '#3f4b4c', W, 0.5, D, 0, 0.25, 0, 0.008);
  for (let i = 0; i < 46; i++) k.box('matte', '#37423f', 0.006, 0.44, D + 0.006, -W / 2 + 0.04 + i * 0.0716, 0.27, 0);
  k.box('paint', '#f0f1ec', W + 0.012, 0.09, D + 0.012, 0, 0.45, 0);
  k.box('matte', '#c8ccc5', W - 0.04, 0.012, D - 0.04, 0, 0.502, 0);
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 3; j++) {
      const x = -W / 2 + 0.32 + i * 0.4;
      const z = -D / 2 + 0.34 + j * 0.42;
      k.box('glass', '#14233a', 0.33, 0.008, 0.2, x, 0.535, z, [0.2, 0, 0]);
      for (let c = 0; c < 4; c++) k.box('steel', '#93a0ad', 0.002, 0.009, 0.2, x - 0.12 + c * 0.08, 0.536, z, [0.2, 0, 0]);
    }
  docks(k, 8, -1.42, 0.32, D / 2, 1);
  k.box('steel', '#b9bfbd', 2.6, 0.012, 0.2, -0.3, 0.33, D / 2 + 0.1);
  // Glazed corner office.
  k.block('paint', '#f0f1ec', 0.66, 0.64, 0.6, W / 2 - 0.18, 0.32, D / 2 - 0.08, 0.008);
  for (let f = 0; f < 3; f++)
    for (let i = 0; i < 5; i++) {
      k.box('window', '#22313a', 0.11, 0.15, 0.006, W / 2 - 0.43 + i * 0.124, 0.14 + f * 0.19, D / 2 + 0.222);
      k.box('window', '#22313a', 0.006, 0.15, 0.1, W / 2 + 0.152, 0.14 + f * 0.19, D / 2 - 0.32 + i * 0.12);
    }
  return k.build();
}

/** A city block for the model's background: massing only, with window bands. */
export function tower(w: number, h: number, d: number, tone = '#e6e8e2'): Built {
  const k = new Kit();
  k.block('matte', tone, w, h, d, 0, h / 2, 0, 0.008);
  const floors = Math.max(2, Math.floor(h / 0.085));
  for (let f = 0; f < floors; f++) {
    const y = 0.05 + f * ((h - 0.05) / floors);
    k.box('window', f % 3 ? '#2c3a41' : '#38474d', w * 0.86, 0.032, d + 0.004, 0, y, 0);
    k.box('window', f % 2 ? '#2c3a41' : '#38474d', w + 0.004, 0.032, d * 0.86, 0, y, 0);
  }
  k.box('matte', '#b9bfba', w * 0.4, 0.04, d * 0.4, 0, h + 0.02, 0);
  return k.build();
}

/** Port high-mast, 30 m. */
export function mast(h = 0.95): Built {
  const k = new Kit();
  k.cyl('steel', STEEL, 0.012, h, 0, h / 2, 0, 'y', 10, 0.006);
  k.cyl('steel', '#767d7f', 0.04, 0.014, 0, h, 0, 'y', 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    k.box('lamp', '#fff1cf', 0.02, 0.008, 0.02, Math.cos(a) * 0.042, h - 0.01, Math.sin(a) * 0.042);
  }
  return k.build();
}

export const CONTAINER_TINTS = ['#24527a', '#1d4467', '#a5402f', '#8a3125', '#3f6c4a', '#69727a', '#b9652b', '#d9d7cf', '#2c7471', '#c19a2b', '#9c9a94', '#53646e'];
export { BOX_H, BOX_L, BOX_W };
