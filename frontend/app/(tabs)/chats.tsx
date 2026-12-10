import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  RefreshControl,
  TextInput,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useFocusEffect, Href } from "expo-router";
import { useAuth } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { apiRequest } from "@/services/api";
import { ensureSocketConnected, socket } from "@/services/socket";
import { useAuthProfileStore } from "@/store/useAuthProfileStore";
import Avatar from "@/components/Avatar";
import StatusBadge from "@/components/StatusBadge";
import { formatINR, formatRelativeTime } from "@/utils/format";
import type { ChatThread } from "@/types/marketplace";

type InboxFilter = "ALL" | "BUYING" | "SELLING";

function formatLastMessagePreview(thread: ChatThread): string {
  const last = thread.messages?.[0];
  if (!last) return "Conversation started";

  if (last.type === "OFFER") {
    const amt =
      last.offerAmount !== null && last.offerAmount !== undefined
        ? formatINR(last.offerAmount)
        : "Offer";
    if (last.offerStatus === "ACCEPTED") return `Offer ${amt} accepted`;
    if (last.offerStatus === "REJECTED") return `Offer ${amt} declined`;
    return `Price Offer • ${amt}`;
  }

  return last.content || "New message";
}

export default function InboxScreen() {
  const router = useRouter();
  const { getToken } = useAuth();
  const dbUser = useAuthProfileStore((state) => state.dbUser);
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);

  const [chats, setChats] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<InboxFilter>("ALL");
  const [search, setSearch] = useState("");

  const fetchChats = useCallback(async () => {
    try {
      const token = await getToken();
      if (!token) return;

      ensureSocketConnected(token);

      const [chatData] = await Promise.all([
        apiRequest<ChatThread[]>("/api/chat", { token }),
        !dbUser ? fetchProfile(token) : Promise.resolve(dbUser),
      ]);

      setChats(Array.isArray(chatData) ? chatData : []);
    } catch (err) {
      console.error("Failed to fetch chats:", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [getToken, dbUser, fetchProfile]);

  useFocusEffect(
    useCallback(() => {
      void fetchChats();
    }, [fetchChats]),
  );

  useEffect(() => {
    const handleInboxUpdated = () => {
      void fetchChats();
    };
    socket.on("inbox_updated", handleInboxUpdated);
    return () => {
      socket.off("inbox_updated", handleInboxUpdated);
    };
  }, [fetchChats]);

  const onRefresh = () => {
    setRefreshing(true);
    void fetchChats();
  };

  const filteredChats = useMemo(() => {
    const query = search.trim().toLowerCase();
    return chats.filter((thread) => {
      const isUserSeller = dbUser?.id ? thread.sellerId === dbUser.id : false;

      if (filter === "SELLING" && !isUserSeller) return false;
      if (filter === "BUYING" && isUserSeller) return false;

      if (!query) return true;
      const otherParty = isUserSeller ? thread.buyer : thread.seller;
      return (
        thread.item?.title?.toLowerCase().includes(query) ||
        otherParty?.name?.toLowerCase().includes(query)
      );
    });
  }, [chats, dbUser?.id, filter, search]);

  const counts = useMemo(() => {
    let buying = 0;
    let selling = 0;
    for (const c of chats) {
      if (dbUser?.id && c.sellerId === dbUser.id) {
        selling += 1;
      } else {
        buying += 1;
      }
    }
    return { all: chats.length, buying, selling };
  }, [chats, dbUser?.id]);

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
      <View className="flex-1 w-full max-w-3xl self-center">
        {/* Header */}
        <View className="px-4 pt-3 pb-2">
          <Text className="text-2xl font-black text-slate-900 dark:text-white">
            Inbox
          </Text>
          <Text className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Track offers and messages with campus buyers & sellers
          </Text>

          {/* Search */}
          <View className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl px-3.5 py-2.5 mt-3 border border-slate-200 dark:border-slate-800">
            <Ionicons name="search-outline" size={18} color="#64748b" />
            <TextInput
              placeholder="Search chats by item or student..."
              placeholderTextColor="#94a3b8"
              value={search}
              onChangeText={setSearch}
              className="flex-1 ml-2 text-sm text-slate-900 dark:text-white"
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={() => setSearch("")}>
                <Ionicons name="close-circle" size={18} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Tabs */}
          <View className="flex-row gap-2 mt-3">
            {(
              [
                { key: "ALL", label: `All (${counts.all})` },
                { key: "BUYING", label: `Buying (${counts.buying})` },
                { key: "SELLING", label: `Selling (${counts.selling})` },
              ] as { key: InboxFilter; label: string }[]
            ).map((tab) => {
              const active = filter === tab.key;
              return (
                <TouchableOpacity
                  key={tab.key}
                  onPress={() => setFilter(tab.key)}
                  className={`px-3.5 py-1.5 rounded-full border ${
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
                    {tab.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Chat List */}
        <FlatList
          data={filteredChats}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="#4f46e5"
              colors={["#4f46e5"]}
            />
          }
          contentContainerStyle={{ padding: 16, paddingBottom: 120 }}
          ListEmptyComponent={
            <View className="items-center justify-center py-20 px-6">
              <View className="w-16 h-16 rounded-full bg-slate-200/80 dark:bg-slate-800 items-center justify-center mb-4">
                <Ionicons
                  name="chatbubbles-outline"
                  size={30}
                  color="#64748b"
                />
              </View>
              <Text className="text-slate-800 dark:text-slate-200 font-bold text-lg mb-1">
                {chats.length === 0
                  ? "No conversations yet"
                  : "No matching chats"}
              </Text>
              <Text className="text-slate-400 text-center text-xs px-6">
                {chats.length === 0
                  ? "Message a seller from any listing to ask questions or send a price offer."
                  : "Try clearing your filter or search keywords."}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isUserSeller = Boolean(
              dbUser?.id && item.sellerId === dbUser.id,
            );
            const otherParty = isUserSeller ? item.buyer : item.seller;
            const lastMessage = item.messages?.[0];
            const previewText = formatLastMessagePreview(item);
            const activityTime = formatRelativeTime(
              lastMessage?.createdAt ?? item.createdAt,
            );

            const itemImage =
              item.item?.images && item.item.images.length > 0
                ? item.item.images[0]
                : null;

            return (
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => router.push(`/chat/${item.id}` as Href)}
                className="bg-white dark:bg-slate-900 p-3.5 rounded-2xl mb-3 border border-slate-200/80 dark:border-slate-800 flex-row items-center shadow-sm"
              >
                {/* Item Thumbnail */}
                <View className="relative w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden items-center justify-center mr-3.5">
                  {itemImage ? (
                    <Image
                      source={{ uri: itemImage }}
                      className="w-full h-full"
                      resizeMode="cover"
                    />
                  ) : (
                    <Ionicons name="image-outline" size={22} color="#94a3b8" />
                  )}
                </View>

                {/* Thread Details */}
                <View className="flex-1 justify-center">
                  <View className="flex-row items-center justify-between mb-1">
                    <Text
                      className="font-bold text-[15px] text-slate-900 dark:text-white flex-1 mr-2"
                      numberOfLines={1}
                    >
                      {item.item?.title || "Listing"}
                    </Text>
                    <Text className="text-[11px] text-slate-400 font-medium">
                      {activityTime}
                    </Text>
                  </View>

                  <View className="flex-row items-center gap-1.5 mb-1.5">
                    <Avatar
                      uri={otherParty?.avatarUrl}
                      name={otherParty?.name}
                      size={18}
                    />
                    <Text
                      className="text-xs text-slate-600 dark:text-slate-300 font-medium flex-1"
                      numberOfLines={1}
                    >
                      {otherParty?.name || "Campus Member"}
                    </Text>

                    <View
                      className={`px-2 py-0.5 rounded-full ${
                        isUserSeller
                          ? "bg-amber-100 dark:bg-amber-950/80"
                          : "bg-indigo-100 dark:bg-indigo-950/80"
                      }`}
                    >
                      <Text
                        className={`text-[9px] font-bold uppercase ${
                          isUserSeller
                            ? "text-amber-700 dark:text-amber-300"
                            : "text-indigo-700 dark:text-indigo-300"
                        }`}
                      >
                        {isUserSeller ? "Selling" : "Buying"}
                      </Text>
                    </View>

                    {item.item?.status && item.item.status !== "AVAILABLE" && (
                      <StatusBadge status={item.item.status} compact />
                    )}
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Text
                      className={`text-xs flex-1 mr-2 ${
                        lastMessage?.type === "OFFER"
                          ? "font-semibold text-indigo-600 dark:text-indigo-400"
                          : "text-slate-500 dark:text-slate-400"
                      }`}
                      numberOfLines={1}
                    >
                      {previewText}
                    </Text>
                    <Text className="text-xs font-extrabold text-slate-800 dark:text-slate-200">
                      {formatINR(item.item?.price)}
                    </Text>
                  </View>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      </View>
    </SafeAreaView>
  );
}
