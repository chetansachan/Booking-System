import { create } from 'zustand';
import { restoreSession } from '@/lib/api/auth';
import { consumeRefreshTimeout, setAccessToken } from '@/lib/api/client';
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

/**
 * A sleeping free-tier instance answers long after the boot splash gives up.
 * Retry once in the background so a slow wake costs time, not the session.
 */
const LATE_RESTORE_DELAY_MS = 15_000;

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
          if (user) {
            set({ status: 'authed', user });
          } else {
            set({ status: 'guest', user: null });
            if (consumeRefreshTimeout()) {
              setTimeout(async () => {
                if (get().status !== 'guest') return;
                const late = await restoreSession().catch(() => null);
                if (late) set({ status: 'authed', user: late });
              }, LATE_RESTORE_DELAY_MS);
            }
          }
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
