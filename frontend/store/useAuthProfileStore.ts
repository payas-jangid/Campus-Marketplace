import { create } from "zustand";
import { apiRequest } from "@/services/api";
import type { AuthMeResponse, AuthStats, UserRecord } from "@/types/marketplace";

interface AuthProfileStore {
  dbUser: UserRecord | null;
  stats: AuthStats;
  loading: boolean;
  fetchProfile: (token: string | null) => Promise<UserRecord | null>;
  clearProfile: () => void;
}

const initialStats: AuthStats = {
  activeListings: 0,
  soldListings: 0,
  totalChats: 0,
};

export const useAuthProfileStore = create<AuthProfileStore>()((set) => ({
  dbUser: null,
  stats: initialStats,
  loading: false,

  fetchProfile: async (token) => {
    if (!token) return null;
    set({ loading: true });
    try {
      const data = await apiRequest<AuthMeResponse>("/api/auth/me", {
        token,
      });
      set({
        dbUser: data.user,
        stats: data.stats ?? initialStats,
        loading: false,
      });
      return data.user;
    } catch (err) {
      console.error("Failed to fetch DB profile:", err);
      set({ loading: false });
      return null;
    }
  },

  clearProfile: () => set({ dbUser: null, stats: initialStats }),
}));
