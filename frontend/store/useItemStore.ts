import { create } from "zustand";
import { apiRequest } from "@/services/api";
import type { Category, Item, SortOption } from "@/types/marketplace";

export type { Item } from "@/types/marketplace";

interface FetchItemsOptions {
  categorySlug?: string;
  search?: string;
  sort?: SortOption;
  silent?: boolean;
}

interface ItemStore {
  items: Item[];
  categories: Category[];
  loading: boolean;
  categoriesLoading: boolean;
  error: string | null;
  fetchItems: (options?: FetchItemsOptions) => Promise<void>;
  fetchCategories: () => Promise<void>;
  addItemToCache: (newItem: Item) => void;
  updateItemInCache: (updatedItem: Item) => void;
  removeItemFromCache: (itemId: string) => void;
}

export const useItemStore = create<ItemStore>()((set) => ({
  items: [],
  categories: [],
  loading: false,
  categoriesLoading: false,
  error: null,

  fetchItems: async (options = {}) => {
    const { categorySlug, search, sort, silent = false } = options;
    if (!silent) {
      set({ loading: true, error: null });
    }

    try {
      const params = new URLSearchParams();
      if (categorySlug && categorySlug !== "all") {
        params.append("categorySlug", categorySlug);
      }
      if (search && search.trim()) {
        params.append("search", search.trim());
      }
      if (sort) {
        params.append("sort", sort);
      }

      const queryString = params.toString();
      const path = queryString ? `/api/items?${queryString}` : "/api/items";
      const data = await apiRequest<Item[]>(path);

      set({
        items: Array.isArray(data) ? data : [],
        loading: false,
        error: null,
      });
    } catch (err: any) {
      console.error("Error fetching items:", err);
      set({
        error: err?.message || "Failed to load listings",
        loading: false,
      });
    }
  },

  fetchCategories: async () => {
    set({ categoriesLoading: true });
    try {
      const data = await apiRequest<Category[]>("/api/items/categories");
      set({
        categories: Array.isArray(data) ? data : [],
        categoriesLoading: false,
      });
    } catch (err) {
      console.error("Failed to load categories:", err);
      set({ categoriesLoading: false });
    }
  },

  addItemToCache: (newItem) =>
    set((state) => ({
      items: [newItem, ...state.items.filter((item) => item.id !== newItem.id)],
    })),

  updateItemInCache: (updatedItem) =>
    set((state) => ({
      items: state.items.map((item) =>
        item.id === updatedItem.id ? { ...item, ...updatedItem } : item,
      ),
    })),

  removeItemFromCache: (itemId) =>
    set((state) => ({
      items: state.items.filter((item) => item.id !== itemId),
    })),
}));
