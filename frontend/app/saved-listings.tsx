import React, { useEffect, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Href, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useItemStore } from "@/store/useItemStore";
import { useSavedStore } from "@/store/useSavedStore";
import ItemCard from "@/components/ItemCard";

export default function SavedListingsScreen() {
  const router = useRouter();
  const items = useItemStore((state) => state.items);
  const fetchItems = useItemStore((state) => state.fetchItems);
  const savedIds = useSavedStore((state) => state.savedIds);

  useEffect(() => {
    if (items.length === 0) {
      void fetchItems();
    }
  }, [items.length, fetchItems]);

  const savedItems = useMemo(
    () => items.filter((item) => savedIds.includes(item.id)),
    [items, savedIds],
  );

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      <View className="flex-row items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2 -ml-1 rounded-full"
        >
          <Ionicons name="arrow-back" size={22} color="#4f46e5" />
        </TouchableOpacity>
        <Text className="font-bold text-lg text-slate-900 dark:text-white">
          Saved Listings
        </Text>
        <View className="w-9" />
      </View>

      <View className="flex-1 w-full max-w-5xl self-center px-4 pt-4">
        <FlatList
          data={savedItems}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={{ justifyContent: "space-between" }}
          contentContainerStyle={{ paddingBottom: 40 }}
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
            <View className="items-center justify-center py-20 px-6">
              <View className="w-16 h-16 rounded-full bg-rose-50 dark:bg-rose-950/50 items-center justify-center mb-4">
                <Ionicons name="heart-outline" size={30} color="#f43f5e" />
              </View>
              <Text className="text-slate-800 dark:text-slate-200 font-bold text-base">
                No saved listings yet
              </Text>
              <Text className="text-slate-400 text-xs text-center mt-1 mb-5">
                Tap the heart icon on any listing to keep track of items you
                like.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)" as Href)}
                className="bg-indigo-600 px-5 py-2.5 rounded-xl"
              >
                <Text className="text-white font-bold text-xs">
                  Browse Marketplace
                </Text>
              </TouchableOpacity>
            </View>
          }
        />
      </View>
    </SafeAreaView>
  );
}
