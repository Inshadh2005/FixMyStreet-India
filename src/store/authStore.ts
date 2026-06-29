import { create } from "zustand";
import { User } from "../types";
import { getCurrentUser } from "../api";

interface AuthState {
  user: { uid: string; email: string } | null;
  userProfile: User | null;
  loading: boolean;
  setUser: (user: { uid: string; email: string } | null) => void;
  setUserProfile: (profile: User | null) => void;
  setLoading: (loading: boolean) => void;
  initialize: () => Promise<void>;
  logout: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  userProfile: null,
  loading: true,
  setUser: (user) => set({ user }),
  setUserProfile: (profile) => set({ userProfile: profile }),
  setLoading: (loading) => set({ loading }),
  initialize: async () => {
    try {
      const profile = await getCurrentUser();
      if (profile) {
        set({
          user: { uid: profile.uid, email: profile.email },
          userProfile: profile,
        });
      } else {
        set({ user: null, userProfile: null });
      }
    } catch (err) {
      console.error("Auth init failed:", err);
      set({ user: null, userProfile: null });
    } finally {
      set({ loading: false });
    }
  },
  logout: async () => {
    // Just clear local state for session mock
    set({ user: null, userProfile: null });
    // Switch to rahul on back-end as default if needed
    try {
      await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid: "user_rahul" }),
      });
    } catch (e) {}
  },
}));
