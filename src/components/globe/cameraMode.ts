import { create } from 'zustand';

/**
 * How the tower camera behaves.
 *
 * - `corridor`: the whole lane in frame, the planet turning slowly.
 * - `chase`: hangs behind and above the box with the horizon in view, and travels with it.
 * - `overhead`: straight down on the box, north up, and travels with it.
 * - `place`: parked on a point the user picked.
 */
export type CameraMode = 'corridor' | 'chase' | 'overhead' | 'place';

interface CameraState {
  mode: CameraMode;
  at: { lat: number; lon: number } | null;
  nonce: number;
  set: (mode: CameraMode, at?: { lat: number; lon: number }) => void;
}

export const useCameraMode = create<CameraState>((set) => ({
  mode: 'corridor',
  at: null,
  nonce: 0,
  set: (mode, at) => set((s) => ({ mode, at: at ?? null, nonce: s.nonce + 1 })),
}));
