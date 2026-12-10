import { Appearance, Platform } from "react-native";
import { create } from "zustand";
import { getStoredValue, setStoredValue } from "@/utils/storage";

export type ThemeMode = "system" | "light" | "dark";

const THEME_STORAGE_KEY = "campus_market_theme_mode_v1";

function applyColorScheme(mode: ThemeMode) {
  if (Platform.OS !== "web" && typeof Appearance.setColorScheme === "function") {
    try {
      Appearance.setColorScheme(
        mode === "system" ? (undefined as any) : mode,
      );
    } catch (err) {
      console.error("Failed to apply color scheme:", err);
    }
  }
}

interface ThemeStore {
  mode: ThemeMode;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  setMode: (mode: ThemeMode) => void;
}

export const useThemeStore = create<ThemeStore>()((set, get) => ({
  mode: "system",
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const stored = await getStoredValue(THEME_STORAGE_KEY);
      if (stored === "light" || stored === "dark" || stored === "system") {
        applyColorScheme(stored);
        set({ mode: stored, hydrated: true });
        return;
      }
    } catch (err) {
      console.error("Failed to hydrate theme:", err);
    }
    set({ hydrated: true });
  },

  setMode: (mode) => {
    applyColorScheme(mode);
    set({ mode });
    void setStoredValue(THEME_STORAGE_KEY, mode);
  },
}));
