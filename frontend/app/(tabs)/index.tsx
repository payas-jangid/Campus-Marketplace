import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ScrollView,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Href, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useItemStore } from "@/store/useItemStore";
import { useSavedStore } from "@/store/useSavedStore";
import ItemSkeleton from "@/components/ItemSkeleton";
import ItemCard from "@/components/ItemCard";
import { getCategoryIcon } from "@/utils/format";
import type { SortOption } from "@/types/marketplace";

const SORT_OPTIONS: { key: SortOption; label: string }[] = [
  { key: "newest", label: "Newest" },
  { key: "price_asc", label: "Price: Low–High" },
  { key: "price_desc", label: "Price: High–Low" },
];

export default function HomeScreen() {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [categoryId, setCategoryId] = useState<string>("");
  const [sortOption, setSortOption] = useState<SortOption>("newest");

  const {
    items,
    categories,
    loading,
    error,
    fetchItems,
    fetchCategories,
  } = useItemStore();
  const savedCount = useSavedStore((state) => state.savedIds.length);

  useEffect(() => {
    void fetchCategories();
    void fetchItems({ sort: sortOption });
  }, [fetchCategories, fetchItems, sortOption]);

  useFocusEffect(
    useCallback(() => {
      if (items.length > 0) {
        void fetchItems({ sort: sortOption, silent: true });
      }
    }, [fetchItems, sortOption, items.length]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([
      fetchCategories(),
      fetchItems({ sort: sortOption, silent: true }),
    ]);
    setRefreshing(false);
  };

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = items.filter((item) => {
      const matchesSearch =
        !query ||
        item.title?.toLowerCase().includes(query) ||
        item.description?.toLowerCase().includes(query) ||
        item.category?.name?.toLowerCase().includes(query);
      const matchesCategory = categoryId
        ? item.category?.id === categoryId
        : true;
      return matchesSearch && matchesCategory;
    });

    if (sortOption === "price_asc") {
      return [...list].sort((a, b) => a.price - b.price);
    }
    if (sortOption === "price_desc") {
      return [...list].sort((a, b) => b.price - a.price);
    }
    return [...list].sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }, [items, search, categoryId, sortOption]);

  const hasActiveFilters = Boolean(search.trim() || categoryId);

  const clearFilters = () => {
    setSearch("");
    setCategoryId("");
  };

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      <View className="flex-1 w-full max-w-5xl self-center px-4 pt-2">
        {/* Header */}
        <View className="flex-row justify-between items-center py-2">
          <View>
            <Text className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
              Campus Market
            </Text>
            <Text className="text-xs text-slate-500 dark:text-slate-400 font-medium">
              Buy, sell & negotiate across campus
            </Text>
          </View>

          <View className="flex-row items-center gap-2">
            <TouchableOpacity
              onPress={() => router.push("/my-listing" as Href)}
              className="w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 items-center justify-center"
            >
              <Ionicons name="pricetags-outline" size={18} color="#4f46e5" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push("/saved-listings" as Href)}
              className="relative w-10 h-10 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 items-center justify-center"
            >
              <Ionicons name="heart-outline" size={19} color="#f43f5e" />
              {savedCount > 0 && (
                <View className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 items-center justify-center">
                  <Text className="text-white text-[10px] font-bold">
                    {savedCount > 9 ? "9+" : savedCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Search Input */}
        <View className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-2.5 mt-2 mb-3 border border-slate-200 dark:border-slate-800 shadow-sm">
          <Ionicons name="search-outline" size={19} color="#64748b" />
          <TextInput
            placeholder="Search textbooks, gadgets, cycles..."
            placeholderTextColor="#94a3b8"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            className="flex-1 ml-2.5 text-sm text-slate-900 dark:text-white"
          />
          {search.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearch("")}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="close-circle" size={18} color="#94a3b8" />
            </TouchableOpacity>
          )}
        </View>

        {/* Category Pills */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ maxHeight: 44 }}
          contentContainerStyle={{ alignItems: "center", paddingRight: 8 }}
          className="mb-3"
        >
          <TouchableOpacity
            onPress={() => setCategoryId("")}
            className={`flex-row items-center px-3.5 py-2 rounded-full mr-2 border ${
              categoryId === ""
                ? "bg-indigo-600 border-indigo-600"
                : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
            }`}
          >
            <Ionicons
              name="grid-outline"
              size={14}
              color={categoryId === "" ? "#ffffff" : "#64748b"}
            />
            <Text
              className={`font-semibold text-xs ml-1.5 ${
                categoryId === ""
                  ? "text-white"
                  : "text-slate-700 dark:text-slate-200"
              }`}
            >
              All
            </Text>
          </TouchableOpacity>

          {categories.map((cat) => {
            const isSelected = categoryId === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setCategoryId(isSelected ? "" : cat.id)}
                className={`flex-row items-center px-3.5 py-2 rounded-full mr-2 border ${
                  isSelected
                    ? "bg-indigo-600 border-indigo-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                }`}
              >
                <Ionicons
                  name={getCategoryIcon(cat.slug, cat.icon)}
                  size={14}
                  color={isSelected ? "#ffffff" : "#64748b"}
                />
                <Text
                  className={`font-semibold text-xs ml-1.5 ${
                    isSelected
                      ? "text-white"
                      : "text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {cat.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Sort & Result Count Bar */}
        <View className="flex-row items-center justify-between mb-3">
          <Text className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {loading
              ? "Loading marketplace..."
              : `${filteredItems.length} ${filteredItems.length === 1 ? "listing" : "listings"}`}
          </Text>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row items-center gap-1.5">
              {SORT_OPTIONS.map((opt) => {
                const active = sortOption === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setSortOption(opt.key)}
                    className={`px-2.5 py-1 rounded-lg border ${
                      active
                        ? "bg-indigo-50 dark:bg-indigo-950/70 border-indigo-200 dark:border-indigo-800"
                        : "bg-transparent border-transparent"
                    }`}
                  >
                    <Text
                      className={`text-[11px] font-semibold ${
                        active
                          ? "text-indigo-600 dark:text-indigo-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>

        {/* Main Content */}
        {loading && items.length === 0 ? (
          <View className="flex-row flex-wrap justify-between">
            {[...Array(6)].map((_, i) => (
              <ItemSkeleton key={i} />
            ))}
          </View>
        ) : error && items.length === 0 ? (
          <View className="flex-1 justify-center items-center pb-28 px-6">
            <View className="w-14 h-14 rounded-full bg-rose-50 dark:bg-rose-950/60 items-center justify-center mb-3">
              <Ionicons name="cloud-offline-outline" size={28} color="#e11d48" />
            </View>
            <Text className="text-slate-900 dark:text-white font-bold text-base text-center">
              Could not load listings
            </Text>
            <Text className="text-slate-500 dark:text-slate-400 text-xs text-center mt-1 mb-4">
              {error}
            </Text>
            <TouchableOpacity
              onPress={() => void fetchItems({ sort: sortOption })}
              className="bg-indigo-600 px-5 py-2.5 rounded-xl"
            >
              <Text className="text-white font-bold text-sm">Try Again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={filteredItems}
            keyExtractor={(item) => item.id}
            numColumns={2}
            contentContainerStyle={{ paddingBottom: 120 }}
            columnWrapperStyle={{ justifyContent: "space-between" }}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={onRefresh}
                tintColor="#4f46e5"
                colors={["#4f46e5"]}
              />
            }
            renderItem={({ item, index }) => (
              <ItemCard
                item={item}
                index={index}
                onPress={() =>
                  router.push({
                    pathname: `/listing/${item.id}`,
                    params: {
                      initialTitle: item.title,
                      initialPrice: String(item.price),
                      initialImage: item.images?.[0] || "",
                    },
                  } as any)
                }
              />
            )}
            ListEmptyComponent={
              <View className="items-center justify-center py-16 px-6">
                <View className="w-16 h-16 rounded-full bg-slate-200/70 dark:bg-slate-800 items-center justify-center mb-4">
                  <Ionicons name="basket-outline" size={30} color="#64748b" />
                </View>
                <Text className="text-slate-800 dark:text-slate-200 font-bold text-base">
                  {hasActiveFilters
                    ? "No matching listings"
                    : "No listings posted yet"}
                </Text>
                <Text className="text-slate-400 text-xs text-center mt-1 mb-5">
                  {hasActiveFilters
                    ? "Try adjusting your search keywords or selected category."
                    : "Be the first student to list an item on Campus Market!"}
                </Text>
                {hasActiveFilters ? (
                  <TouchableOpacity
                    onPress={clearFilters}
                    className="bg-slate-900 dark:bg-white px-5 py-2.5 rounded-xl"
                  >
                    <Text className="text-white dark:text-slate-900 font-bold text-xs">
                      Clear Filters
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => router.push("/(tabs)/create" as Href)}
                    className="bg-indigo-600 px-5 py-2.5 rounded-xl"
                  >
                    <Text className="text-white font-bold text-xs">
                      Post an Item
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            }
          />
        )}
      </View>
    </SafeAreaView>
  );
}
