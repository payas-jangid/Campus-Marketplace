import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
  FlatList,
  Modal,
  TextInput,
  ActivityIndicator,
  Share,
  Dimensions,
} from "react-native";
import { Href, useLocalSearchParams, useRouter } from "expo-router";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import { apiRequest } from "@/services/api";
import { ensureSocketConnected, socket } from "@/services/socket";
import { useAuthProfileStore } from "@/store/useAuthProfileStore";
import { useSavedStore } from "@/store/useSavedStore";
import ListingDetailsSkeleton from "@/components/ListingDetailsSkeleton";
import Avatar from "@/components/Avatar";
import StatusBadge from "@/components/StatusBadge";
import {
  formatINR,
  formatRelativeTime,
  getCategoryIcon,
} from "@/utils/format";
import type { ChatDetail, Item } from "@/types/marketplace";

export default function ListingDetailScreen() {
  const { getToken } = useAuth();
  const { id, initialTitle, initialPrice, initialImage } =
    useLocalSearchParams<{
      id: string;
      initialTitle?: string;
      initialPrice?: string;
      initialImage?: string;
    }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const dbUser = useAuthProfileStore((state) => state.dbUser);
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);
  const isSaved = useSavedStore((state) =>
    id ? state.savedIds.includes(id) : false,
  );
  const toggleSaved = useSavedStore((state) => state.toggleSaved);

  const [item, setItem] = useState<Item | null>(null);
  const [loading, setLoading] = useState(true);
  const [startingChat, setStartingChat] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [galleryWidth, setGalleryWidth] = useState(
    Dimensions.get("window").width,
  );
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [offerAmount, setOfferAmount] = useState("");
  const [sendingOffer, setSendingOffer] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [itemData] = await Promise.all([
          apiRequest<Item>(`/api/items/${id}`),
          !dbUser
            ? getToken().then((t) => (t ? fetchProfile(t) : null))
            : Promise.resolve(dbUser),
        ]);
        if (!cancelled) {
          setItem(itemData);
        }
      } catch (err) {
        console.error("Error fetching item details:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    if (id) void load();
    return () => {
      cancelled = true;
    };
  }, [id, dbUser, getToken, fetchProfile]);

  const images: string[] =
    item?.images && item.images.length > 0
      ? item.images
      : initialImage
        ? [initialImage]
        : [];

  const displayTitle = item?.title || initialTitle || "Listing";
  const displayPrice =
    item?.price !== undefined ? item.price : initialPrice || 0;

  const isOwner = Boolean(
    dbUser?.id && item?.seller?.id && dbUser.id === item.seller.id,
  );
  const isSold = item?.status === "SOLD";

  const handleShare = async () => {
    try {
      await Share.share({
        message: `Check out "${displayTitle}" for ${formatINR(displayPrice)} on Campus Market!`,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const handleContactSeller = async () => {
    if (!item || startingChat) return;
    setStartingChat(true);
    try {
      const token = await getToken();
      const chatData = await apiRequest<ChatDetail>("/api/chat", {
        method: "POST",
        token,
        body: { itemId: item.id },
      });
      router.push(`/chat/${chatData.id}` as Href);
    } catch (err: any) {
      Alert.alert(
        "Unable to Message",
        err?.message || "Could not start conversation with seller.",
      );
    } finally {
      setStartingChat(false);
    }
  };

  const handleSendQuickOffer = async () => {
    if (!item || sendingOffer) return;
    const parsed = Number(offerAmount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      Alert.alert("Invalid Amount", "Please enter a valid positive amount.");
      return;
    }

    setSendingOffer(true);
    try {
      const token = await getToken();
      const chatData = await apiRequest<ChatDetail>("/api/chat", {
        method: "POST",
        token,
        body: { itemId: item.id },
      });

      ensureSocketConnected(token);
      socket.emit("join_room", chatData.id);
      socket.emit("send_message", {
        chatId: chatData.id,
        content: `Offered ${formatINR(parsed)}`,
        type: "OFFER",
        offerAmount: parsed,
      });

      setOfferModalOpen(false);
      setOfferAmount("");
      router.push(`/chat/${chatData.id}` as Href);
    } catch (err: any) {
      Alert.alert(
        "Offer Failed",
        err?.message || "Could not send your offer.",
      );
    } finally {
      setSendingOffer(false);
    }
  };

  const sellerJoinedYear = item?.seller?.createdAt
    ? new Date(item.seller.createdAt).toLocaleDateString("en-IN", {
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <SafeAreaView
      className="flex-1 bg-white dark:bg-slate-950"
      edges={["top"]}
    >
      {/* Top Bar */}
      <View className="flex-row items-center justify-between px-4 py-2.5 border-b border-slate-100 dark:border-slate-900">
        <TouchableOpacity
          onPress={() => router.back()}
          className="w-10 h-10 bg-slate-100 dark:bg-slate-900 rounded-full items-center justify-center"
        >
          <Ionicons name="arrow-back" size={20} color="#4f46e5" />
        </TouchableOpacity>

        <Text className="font-bold text-base text-slate-900 dark:text-white">
          Listing Details
        </Text>

        <View className="flex-row items-center gap-2">
          {id && (
            <TouchableOpacity
              onPress={() => toggleSaved(id)}
              className="w-10 h-10 bg-slate-100 dark:bg-slate-900 rounded-full items-center justify-center"
            >
              <Ionicons
                name={isSaved ? "heart" : "heart-outline"}
                size={20}
                color={isSaved ? "#f43f5e" : "#475569"}
              />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={handleShare}
            className="w-10 h-10 bg-slate-100 dark:bg-slate-900 rounded-full items-center justify-center"
          >
            <Ionicons name="share-outline" size={20} color="#475569" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: 120 }}
      >
        <View className="w-full max-w-3xl self-center">
          {/* Swipeable Photo Gallery */}
          <View
            onLayout={(e) => {
              const w = e.nativeEvent.layout.width;
              if (w > 0) setGalleryWidth(w);
            }}
            className="relative w-full h-80 bg-slate-100 dark:bg-slate-900"
          >
            {images.length > 0 ? (
              <>
                <FlatList
                  data={images}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  keyExtractor={(uri, idx) => `${uri}-${idx}`}
                  onMomentumScrollEnd={(ev) => {
                    const idx = Math.round(
                      ev.nativeEvent.contentOffset.x / galleryWidth,
                    );
                    setActiveImageIndex(idx);
                  }}
                  renderItem={({ item: uri }) => (
                    <TouchableOpacity
                      activeOpacity={0.95}
                      onPress={() => setLightboxOpen(true)}
                      style={{ width: galleryWidth, height: 320 }}
                    >
                      <Image
                        source={{ uri }}
                        style={{ width: "100%", height: "100%" }}
                        resizeMode="cover"
                      />
                    </TouchableOpacity>
                  )}
                />

                {images.length > 1 && (
                  <View className="absolute bottom-3 self-center flex-row items-center bg-black/50 px-2.5 py-1.5 rounded-full gap-1.5">
                    {images.map((_, idx) => (
                      <View
                        key={idx}
                        className={`rounded-full ${
                          idx === activeImageIndex
                            ? "w-4 h-1.5 bg-white"
                            : "w-1.5 h-1.5 bg-white/50"
                        }`}
                      />
                    ))}
                  </View>
                )}

                <View className="absolute bottom-3 right-3 bg-black/55 px-2.5 py-1 rounded-full flex-row items-center">
                  <Ionicons name="expand-outline" size={12} color="#ffffff" />
                  <Text className="text-white text-[11px] font-medium ml-1">
                    {activeImageIndex + 1}/{images.length}
                  </Text>
                </View>
              </>
            ) : (
              <View className="w-full h-full items-center justify-center">
                <Ionicons name="image-outline" size={44} color="#94a3b8" />
                <Text className="text-slate-400 text-xs font-medium mt-2">
                  No photos attached
                </Text>
              </View>
            )}
          </View>

          <View className="p-5">
            {/* Title, Price & Status */}
            <View className="flex-row justify-between items-start gap-3">
              <Text className="text-2xl font-black text-slate-900 dark:text-white flex-1 leading-tight">
                {displayTitle}
              </Text>
              <Text className="text-2xl font-black text-indigo-600 dark:text-indigo-400">
                {formatINR(displayPrice)}
              </Text>
            </View>

            {loading ? (
              <ListingDetailsSkeleton bodyOnly />
            ) : (
              <>
                {/* Badges & Metadata Row */}
                <View className="flex-row flex-wrap items-center gap-2 mt-3 mb-4">
                  {item?.status && <StatusBadge status={item.status} />}

                  {item?.category && (
                    <View className="flex-row items-center bg-indigo-50 dark:bg-indigo-950/70 px-3 py-1 rounded-full border border-indigo-100 dark:border-indigo-900">
                      <Ionicons
                        name={getCategoryIcon(
                          item.category.slug,
                          item.category.icon,
                        )}
                        size={12}
                        color="#4f46e5"
                      />
                      <Text className="text-indigo-700 dark:text-indigo-300 font-semibold text-xs ml-1.5">
                        {item.category.name}
                      </Text>
                    </View>
                  )}

                  {item?.createdAt && (
                    <Text className="text-xs text-slate-400 dark:text-slate-500 ml-auto">
                      Posted {formatRelativeTime(item.createdAt)}
                    </Text>
                  )}
                </View>

                {item?._count && item._count.chats > 0 && (
                  <View className="flex-row items-center bg-amber-50 dark:bg-amber-950/40 px-3 py-2 rounded-xl mb-4 border border-amber-100 dark:border-amber-900/50">
                    <Ionicons
                      name="flame-outline"
                      size={15}
                      color="#d97706"
                    />
                    <Text className="text-xs font-semibold text-amber-800 dark:text-amber-300 ml-1.5">
                      {item._count.chats}{" "}
                      {item._count.chats === 1 ? "student has" : "students have"}{" "}
                      messaged about this item
                    </Text>
                  </View>
                )}

                <View className="h-px bg-slate-200 dark:bg-slate-800 my-2" />

                {/* Description */}
                <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-3 mb-2">
                  Description
                </Text>
                <Text className="text-slate-700 dark:text-slate-300 text-[15px] leading-6 mb-6">
                  {item?.description?.trim()
                    ? item.description
                    : "No additional description provided by the seller."}
                </Text>

                {/* Seller Card */}
                {item?.seller && (
                  <View className="p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 flex-row items-center">
                    <Avatar
                      uri={item.seller.avatarUrl}
                      name={item.seller.name}
                      size={48}
                    />
                    <View className="flex-1 ml-3.5">
                      <View className="flex-row items-center">
                        <Text className="text-base font-bold text-slate-900 dark:text-white">
                          {item.seller.name || "Campus Seller"}
                        </Text>
                        <Ionicons
                          name="checkmark-circle"
                          size={15}
                          color="#4f46e5"
                          style={{ marginLeft: 5 }}
                        />
                      </View>
                      <Text className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {item.seller.email || "Verified Campus Member"}
                      </Text>
                      <Text className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">
                        {sellerJoinedYear ? `Member since ${sellerJoinedYear}` : "Campus Member"}
                        {item.seller._count?.items !== undefined
                          ? ` • ${item.seller._count.items} ${item.seller._count.items === 1 ? "listing" : "listings"}`
                          : ""}
                      </Text>
                    </View>
                  </View>
                )}
              </>
            )}
          </View>
        </View>
      </ScrollView>

      {/* Contextual Bottom CTA */}
      <View
        className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 px-4 pt-3"
        style={{ paddingBottom: Math.max(insets.bottom, 14) }}
      >
        <View className="w-full max-w-3xl self-center flex-row gap-3">
          {loading ? (
            <View className="flex-1 bg-indigo-400 py-4 rounded-2xl items-center">
              <Text className="text-white font-bold text-base">Loading...</Text>
            </View>
          ) : isOwner ? (
            <>
              <TouchableOpacity
                onPress={() => router.push("/my-listing" as Href)}
                className="flex-1 bg-slate-100 dark:bg-slate-800 py-4 rounded-2xl flex-row justify-center items-center"
              >
                <Ionicons name="pricetags-outline" size={18} color="#475569" />
                <Text className="text-slate-800 dark:text-slate-200 font-bold text-sm ml-2">
                  My Listings
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() =>
                  router.push(`/edit-listing/${item?.id}` as Href)
                }
                className="flex-1 bg-indigo-600 py-4 rounded-2xl flex-row justify-center items-center"
              >
                <Ionicons name="create-outline" size={18} color="#ffffff" />
                <Text className="text-white font-bold text-sm ml-2">
                  Edit Listing
                </Text>
              </TouchableOpacity>
            </>
          ) : isSold ? (
            <View className="flex-1 bg-slate-200 dark:bg-slate-800 py-4 rounded-2xl flex-row justify-center items-center">
              <Ionicons name="lock-closed-outline" size={18} color="#64748b" />
              <Text className="text-slate-600 dark:text-slate-300 font-bold text-base ml-2">
                This Item Has Been Sold
              </Text>
            </View>
          ) : (
            <>
              <TouchableOpacity
                onPress={() => {
                  const suggested = Math.max(
                    1,
                    Math.round(Number(displayPrice) * 0.9),
                  );
                  setOfferAmount(String(suggested));
                  setOfferModalOpen(true);
                }}
                className="px-5 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 py-4 rounded-2xl flex-row justify-center items-center"
              >
                <Ionicons name="pricetag-outline" size={18} color="#d97706" />
                <Text className="text-amber-700 dark:text-amber-300 font-bold text-sm ml-1.5">
                  Offer
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleContactSeller}
                disabled={startingChat}
                className="flex-1 bg-indigo-600 py-4 rounded-2xl flex-row justify-center items-center shadow-sm"
              >
                {startingChat ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <>
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={20}
                      color="white"
                    />
                    <Text className="text-white font-bold text-base ml-2">
                      Message Seller
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            </>
          )}
        </View>
      </View>

      {/* Fullscreen Photo Lightbox */}
      <Modal
        visible={lightboxOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxOpen(false)}
      >
        <View className="flex-1 bg-black justify-center items-center">
          <TouchableOpacity
            onPress={() => setLightboxOpen(false)}
            className="absolute top-12 right-5 z-10 w-10 h-10 rounded-full bg-white/20 items-center justify-center"
          >
            <Ionicons name="close" size={24} color="#ffffff" />
          </TouchableOpacity>

          {images[activeImageIndex] && (
            <Image
              source={{ uri: images[activeImageIndex] }}
              style={{ width: "100%", height: "80%" }}
              resizeMode="contain"
            />
          )}
        </View>
      </Modal>

      {/* Quick Offer Modal */}
      <Modal
        visible={offerModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setOfferModalOpen(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-white dark:bg-slate-900 p-6 pb-8 rounded-t-3xl w-full max-w-lg self-center">
            <View className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-4" />

            <Text className="text-xl font-bold text-slate-900 dark:text-white mb-1">
              Make an Offer
            </Text>
            <Text className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              Listed at {formatINR(displayPrice)}. Send an offer straight to{" "}
              {item?.seller?.name || "the seller"}.
            </Text>

            <View className="flex-row gap-2 mb-4">
              {[0.9, 0.8, 0.7].map((pct) => {
                const suggested = Math.max(
                  1,
                  Math.round(Number(displayPrice) * pct),
                );
                return (
                  <TouchableOpacity
                    key={pct}
                    onPress={() => setOfferAmount(String(suggested))}
                    className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 items-center border border-slate-200 dark:border-slate-700"
                  >
                    <Text className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {formatINR(suggested)}
                    </Text>
                    <Text className="text-[10px] text-slate-400">
                      {Math.round((1 - pct) * 100)}% off
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View className="flex-row items-center bg-slate-100 dark:bg-slate-800 rounded-2xl mb-5 px-4 border border-slate-200 dark:border-slate-700">
              <Text className="text-xl font-bold text-slate-400 mr-1">₹</Text>
              <TextInput
                placeholder="0"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                value={offerAmount}
                onChangeText={setOfferAmount}
                autoFocus
                className="flex-1 text-slate-900 dark:text-white py-4 text-xl font-bold"
              />
            </View>

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => setOfferModalOpen(false)}
                className="flex-1 bg-slate-100 dark:bg-slate-800 py-4 rounded-2xl items-center"
              >
                <Text className="font-bold text-slate-700 dark:text-slate-300">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSendQuickOffer}
                disabled={sendingOffer}
                className="flex-1 bg-indigo-600 py-4 rounded-2xl items-center"
              >
                {sendingOffer ? (
                  <ActivityIndicator color="white" />
                ) : (
                  <Text className="font-bold text-white">Send Offer</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
