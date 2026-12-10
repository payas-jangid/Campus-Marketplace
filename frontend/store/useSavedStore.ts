import { create } from "zustand";
import { getStoredValue, setStoredValue } from "@/utils/storage";

const SAVED_STORAGE_KEY = "campus_market_saved_items_v1";
const MAX_SAVED_ITEMS = 40;

interface SavedStore {
  savedIds: string[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggleSaved: (itemId: string) => void;
  isSaved: (itemId: string) => boolean;
}

export const useSavedStore = create<SavedStore>()((set, get) => ({
  savedIds: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await getStoredValue(SAVED_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          set({
            savedIds: parsed.filter((id): id is string => typeof id === "string"),
            hydrated: true,
          });
          return;
        }
      }
    } catch (err) {
      console.error("Failed to hydrate saved items:", err);
    }
    set({ hydrated: true });
  },

  toggleSaved: (itemId) => {
    const current = get().savedIds;
    const exists = current.includes(itemId);
    const next = exists
      ? current.filter((id) => id !== itemId)
      : [itemId, ...current].slice(0, MAX_SAVED_ITEMS);

    set({ savedIds: next });
    void setStoredValue(SAVED_STORAGE_KEY, JSON.stringify(next));
  },

  isSaved: (itemId) => get().savedIds.includes(itemId),
}));
