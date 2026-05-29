import { create } from 'zustand';
import type { LovedOne } from '@/types/lovedOne';

interface AppState {
  lovedOnes: LovedOne[];
  activeProfileId: string | null;
  isGoogleConnected: boolean;
  setLovedOnes: (people: LovedOne[]) => void;
  setActiveProfile: (id: string | null) => void;
  setIsGoogleConnected: (connected: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  lovedOnes: [],
  activeProfileId: null,
  isGoogleConnected: false,
  setLovedOnes: (lovedOnes) => set({ lovedOnes }),
  setActiveProfile: (activeProfileId) => set({ activeProfileId }),
  setIsGoogleConnected: (isGoogleConnected) => set({ isGoogleConnected }),
}));