import React, { useCallback, useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Href, useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import { apiRequest } from "@/services/api";
import { useItemStore } from "@/store/useItemStore";
import { useAuthProfileStore } from "@/store/useAuthProfileStore";
import StatusBadge from "@/components/StatusBadge";
import { formatINR, formatRelativeTime } from "@/utils/format";
import type { ItemStatus, MyItem } from "@/types/marketplace";

type FilterTab = "ALL" | ItemStatus;

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "ALL", label: "All" },
  { key: "AVAILABLE", label: "Available" },
  { key: "NEGOTIATING", label: "Negotiating" },
  { key: "SOLD", label: "Sold" },
];

export default function MyListingsScreen() {
  const router = useRouter();
  const { getToken } = useAuth();

  const updateItemInCache = useItemStore((state) => state.updateItemInCache);
  const removeItemFromCache = useItemStore(
    (state) => state.removeItemFromCache,
  );
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);

  const [items, setItems] = useState<MyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [deleteTarget, setDeleteTarget] = useState<MyItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchMyItems = useCallback(async () => {
    try {
      const token = await getToken();
      const data = await apiRequest<MyItem[]>("/api/items/me", { token });
      setItems(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error("Error fetching my listings:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken]);

  useFocusEffect(
    useCallback(() => {
      void fetchMyItems();
    }, [fetchMyItems]),
  );

  const handleToggleStatus = async (item: MyItem) => {
    const nextStatus: ItemStatus =
      item.status === "SOLD" ? "AVAILABLE" : "SOLD";
    try {
      const token = await getToken();
      const updated = await apiRequest<MyItem>(`/api/items/${item.id}/status`, {
        method: "PATCH",
        token,
        body: { status: nextStatus },
      });

      setItems((prev) =>
        prev.map((entry) =>
          entry.id === item.id ? { ...entry, status: nextStatus } : entry,
        ),
      );

      if (nextStatus === "SOLD") {
        removeItemFromCache(item.id);
      } else {
        updateItemInCache(updated);
      }
      if (token) void fetchProfile(token);
    } catch (error) {
      console.error("Error updating status:", error);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const token = await getToken();
      await apiRequest(`/api/items/${deleteTarget.id}`, {
        method: "DELETE",
        token,
      });

      setItems((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      removeItemFromCache(deleteTarget.id);
      if (token) void fetchProfile(token);
      setDeleteTarget(null);
    } catch (error) {
      console.error("Error deleting item:", error);
    } finally {
      setDeleting(false);
    }
  };

  const filteredItems = useMemo(() => {
    if (activeTab === "ALL") return items;
    return items.filter((item) => item.status === activeTab);
  }, [items, activeTab]);

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-slate-50 dark:bg-slate-950">
        <ActivityIndicator size="large" color="#4f46e5" />
      </View>
    );
  }

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2 -ml-1 rounded-full"
        >
          <Ionicons name="arrow-back" size={22} color="#4f46e5" />
        </TouchableOpacity>
        <Text className="font-bold text-lg text-slate-900 dark:text-white">
          My Listings
        </Text>
        <TouchableOpacity
          onPress={() => router.push("/(tabs)/create" as Href)}
          className="w-9 h-9 rounded-full bg-indigo-50 dark:bg-indigo-950/70 items-center justify-center"
        >
          <Ionicons name="add" size={20} color="#4f46e5" />
        </TouchableOpacity>
      </View>

      <View className="flex-1 w-full max-w-3xl self-center">
        {/* Filter Tabs */}
        <View className="flex-row px-4 pt-3 pb-1 gap-2">
          {FILTER_TABS.map((tab) => {
            const active = activeTab === tab.key;
            const count =
              tab.key === "ALL"
                ? items.length
                : items.filter((i) => i.status === tab.key).length;
            return (
              <TouchableOpacity
                key={tab.key}
                onPress={() => setActiveTab(tab.key)}
                className={`px-3 py-1.5 rounded-full border ${
                  active
                    ? "bg-indigo-600 border-indigo-600"
                    : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                }`}
              >
                <Text
                  className={`text-xs font-semibold ${
                    active
                      ? "text-white"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {tab.label} ({count})
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <FlatList
          data={filteredItems}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void fetchMyItems();
              }}
              tintColor="#4f46e5"
              colors={["#4f46e5"]}
            />
          }
          contentContainerStyle={{ padding: 16, paddingBottom: 80 }}
          renderItem={({ item }) => {
            const imageUrl = item.images?.[0] || null;
            const chatCount = item._count?.chats ?? 0;

            return (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => router.push(`/listing/${item.id}` as Href)}
                className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl mb-3.5 border border-slate-200 dark:border-slate-800 shadow-sm"
              >
                <View className="flex-row">
                  <View className="w-24 h-24 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden items-center justify-center">
                    {imageUrl ? (
                      <Image
                        source={{ uri: imageUrl }}
                        className="w-full h-full"
                        resizeMode="cover"
                      />
                    ) : (
                      <Ionicons
                        name="image-outline"
                        size={26}
                        color="#94a3b8"
                      />
                    )}
                  </View>

                  <View className="flex-1 ml-3.5 justify-between">
                    <View className="flex-row justify-between items-start gap-2">
                      <Text
                        className="font-bold text-base text-slate-900 dark:text-white flex-1"
                        numberOfLines={2}
                      >
                        {item.title}
                      </Text>
                      <StatusBadge status={item.status} compact />
                    </View>

                    <Text className="text-indigo-600 dark:text-indigo-400 font-extrabold text-lg mt-1">
                      {formatINR(item.price)}
                    </Text>

                    <View className="flex-row items-center justify-between mt-1">
                      <Text className="text-[11px] text-slate-400">
                        {item.category?.name || "General"} •{" "}
                        {formatRelativeTime(item.createdAt)}
                      </Text>
                      {chatCount > 0 && (
                        <View className="flex-row items-center">
                          <Ionicons
                            name="chatbubble-outline"
                            size={12}
                            color="#6366f1"
                          />
                          <Text className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 ml-1">
                            {chatCount}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Actions Row */}
                <View className="flex-row gap-2 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <TouchableOpacity
                    onPress={() => handleToggleStatus(item)}
                    className={`flex-1 py-2 rounded-xl border items-center ${
                      item.status === "SOLD"
                        ? "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800"
                        : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Text
                      className={`font-bold text-xs ${
                        item.status === "SOLD"
                          ? "text-emerald-700 dark:text-emerald-300"
                          : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {item.status === "SOLD"
                        ? "Relist as Available"
                        : "Mark as Sold"}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() =>
                      router.push(`/edit-listing/${item.id}` as Href)
                    }
                    className="py-2 px-3.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex-row items-center"
                  >
                    <Ionicons
                      name="create-outline"
                      size={15}
                      color="#4f46e5"
                    />
                    <Text className="text-indigo-600 dark:text-indigo-400 font-bold text-xs ml-1">
                      Edit
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => setDeleteTarget(item)}
                    className="py-2 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 items-center justify-center"
                  >
                    <Ionicons name="trash-outline" size={16} color="#e11d48" />
                  </TouchableOpacity>
                </View>
              </TouchableOpacity>
            );
          }}
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-6">
              <View className="w-16 h-16 rounded-full bg-slate-200/70 dark:bg-slate-800 items-center justify-center mb-4">
                <Ionicons name="pricetags-outline" size={30} color="#64748b" />
              </View>
              <Text className="text-slate-700 dark:text-slate-300 font-bold text-base">
                No listings here yet
              </Text>
              <Text className="text-slate-400 text-xs text-center mt-1 mb-5">
                Post items you no longer need and sell them to students nearby.
              </Text>
              <TouchableOpacity
                onPress={() => router.push("/(tabs)/create" as Href)}
                className="bg-indigo-600 px-5 py-2.5 rounded-xl"
              >
                <Text className="text-white font-bold text-xs">
                  Create Listing
                </Text>
              </TouchableOpacity>
            </View>
          }
        />
      </View>

      {/* Cross-Platform Delete Confirmation Modal */}
      <Modal
        visible={Boolean(deleteTarget)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeleteTarget(null)}
      >
        <View className="flex-1 bg-black/50 justify-center items-center p-6">
          <View className="w-full max-w-sm bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800">
            <View className="w-12 h-12 rounded-full bg-rose-50 dark:bg-rose-950/60 items-center justify-center mb-3">
              <Ionicons name="trash-outline" size={24} color="#e11d48" />
            </View>
            <Text className="text-lg font-bold text-slate-900 dark:text-white mb-1">
              Delete Listing?
            </Text>
            <Text className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              &ldquo;{deleteTarget?.title}&rdquo; and its chat history will be
              permanently removed.
            </Text>

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => setDeleteTarget(null)}
                disabled={deleting}
                className="flex-1 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 items-center"
              >
                <Text className="font-bold text-slate-700 dark:text-slate-300 text-sm">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmDelete}
                disabled={deleting}
                className="flex-1 py-3 rounded-xl bg-rose-600 items-center"
              >
                {deleting ? (
                  <ActivityIndicator color="white" size="small" />
                ) : (
                  <Text className="font-bold text-white text-sm">Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
