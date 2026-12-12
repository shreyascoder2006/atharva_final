import { create } from 'zustand';

interface GlossaryState {
  open: boolean;
  /** A term to scroll to and expand when the panel opens. */
  focus: string | null;
  show: (termId?: string) => void;
  hide: () => void;
}

export const useGlossary = create<GlossaryState>((set) => ({
  open: false,
  focus: null,
  show: (termId) => set({ open: true, focus: termId ?? null }),
  hide: () => set({ open: false, focus: null }),
}));
