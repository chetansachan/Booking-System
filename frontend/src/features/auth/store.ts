import { create } from 'zustand';
import { restoreSession } from '@/lib/api/auth';
import { setAccessToken } from '@/lib/api/client';
import type { SessionUser } from '@/lib/api/types';

type AuthStatus = 'loading' | 'authed' | 'guest';

interface AuthState {
  status: AuthStatus;
  user: SessionUser | null;
  setSession: (user: SessionUser) => void;
  clearSession: () => void;
  bootstrap: () => Promise<void>;
}

let bootstrapPromise: Promise<void> | null = null;

export const useAuthStore = create<AuthState>((set, get) => ({
  status: 'loading',
  user: null,

  setSession: (user) => set({ status: 'authed', user }),

  clearSession: () => {
    setAccessToken(null);
    set({ status: 'guest', user: null });
  },

  bootstrap: () => {
    if (get().status === 'authed') return Promise.resolve();
    if (!bootstrapPromise) {
      bootstrapPromise = (async () => {
        try {
          const user = await restoreSession();
          if (user) set({ status: 'authed', user });
          else set({ status: 'guest', user: null });
        } catch {
          set({ status: 'guest', user: null });
        } finally {
          bootstrapPromise = null;
        }
      })();
    }
    return bootstrapPromise;
  },
}));
