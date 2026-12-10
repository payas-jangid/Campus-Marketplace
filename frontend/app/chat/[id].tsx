import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  Alert,
  Image,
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
import { useItemStore } from "@/store/useItemStore";
import Avatar from "@/components/Avatar";
import StatusBadge from "@/components/StatusBadge";
import { formatChatTime, formatINR } from "@/utils/format";
import type { ChatDetail, Item, Message } from "@/types/marketplace";

export default function ChatScreen() {
  const { id: chatId } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { getToken, userId: clerkUserId } = useAuth();
  const insets = useSafeAreaInsets();

  const dbUser = useAuthProfileStore((state) => state.dbUser);
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);
  const removeItemFromCache = useItemStore(
    (state) => state.removeItemFromCache,
  );

  const [chatDetail, setChatDetail] = useState<ChatDetail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(true);
  const [otherTyping, setOtherTyping] = useState(false);
  const [socketConnected, setSocketConnected] = useState(socket.connected);

  const [isOfferModalOpen, setIsOfferModalOpen] = useState(false);
  const [offerValue, setOfferValue] = useState("");
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [markingSold, setMarkingSold] = useState(false);

  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;

    const setupChat = async () => {
      try {
        const token = await getToken();
        if (!token || !chatId) return;

        const [meResult, detailData, msgData] = await Promise.all([
          !dbUser ? fetchProfile(token) : Promise.resolve(dbUser),
          apiRequest<ChatDetail>(`/api/chat/${chatId}`, { token }),
          apiRequest<Message[]>(`/api/chat/${chatId}/messages`, { token }),
        ]);

        if (cancelled) return;
        void meResult;
        setChatDetail(detailData);
        setMessages(Array.isArray(msgData) ? msgData : []);

        ensureSocketConnected(token);
        socket.emit("join_room", chatId);
        setSocketConnected(socket.connected);
      } catch (err) {
        console.error("Error loading chat:", err);
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    const handleConnect = () => {
      setSocketConnected(true);
      if (chatId) socket.emit("join_room", chatId);
    };

    const handleDisconnect = () => {
      setSocketConnected(false);
    };

    const handleReceiveMessage = (newMessage: Message) => {
      if (newMessage.chatId !== chatId) return;
      setOtherTyping(false);
      setMessages((prev) =>
        prev.some((m) => m.id === newMessage.id) ? prev : [newMessage, ...prev],
      );
    };

    const handleOfferUpdated = (updatedMessage: Message) => {
      if (updatedMessage.chatId !== chatId) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === updatedMessage.id ? { ...m, ...updatedMessage } : m,
        ),
      );
      if (updatedMessage.offerStatus === "ACCEPTED") {
        setChatDetail((prev) =>
          prev && prev.item.status === "AVAILABLE"
            ? { ...prev, item: { ...prev.item, status: "NEGOTIATING" } }
            : prev,
        );
      }
    };

    const handleUserTyping = (payload: { chatId: string; userId: string }) => {
      if (payload.chatId === chatId && payload.userId !== dbUser?.id) {
        setOtherTyping(true);
      }
    };

    const handleUserStopTyping = (payload: {
      chatId: string;
      userId: string;
    }) => {
      if (payload.chatId === chatId && payload.userId !== dbUser?.id) {
        setOtherTyping(false);
      }
    };

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("receive_message", handleReceiveMessage);
    socket.on("offer_updated", handleOfferUpdated);
    socket.on("user_typing", handleUserTyping);
    socket.on("user_stop_typing", handleUserStopTyping);

    void setupChat();

    return () => {
      cancelled = true;
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("receive_message", handleReceiveMessage);
      socket.off("offer_updated", handleOfferUpdated);
      socket.off("user_typing", handleUserTyping);
      socket.off("user_stop_typing", handleUserStopTyping);
    };
  }, [chatId, getToken, dbUser, fetchProfile]);

  const currentUserId = dbUser?.id;
  const isSeller = Boolean(
    currentUserId && chatDetail?.sellerId === currentUserId,
  );
  const counterpart = chatDetail
    ? isSeller
      ? chatDetail.buyer
      : chatDetail.seller
    : null;
  const isSold = chatDetail?.item?.status === "SOLD";

  const hasAcceptedOffer = useMemo(
    () =>
      messages.some(
        (m) => m.type === "OFFER" && m.offerStatus === "ACCEPTED",
      ),
    [messages],
  );

  const handleTextChange = (text: string) => {
    setInputText(text);
    if (!chatId) return;

    if (text.trim()) {
      socket.emit("typing_start", chatId);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit("typing_stop", chatId);
      }, 1500);
    } else {
      socket.emit("typing_stop", chatId);
    }
  };

  const handleRespondToOffer = async (
    messageId: string,
    status: "ACCEPTED" | "REJECTED",
  ) => {
    if (respondingId) return;
    setRespondingId(messageId);
    try {
      const token = await getToken();
      const updated = await apiRequest<
        Message & { systemMessage?: Message; itemStatus?: Item["status"] }
      >(`/api/chat/messages/${messageId}/offer-status`, {
        method: "PATCH",
        token,
        body: { status },
      });

      setMessages((prev) => {
        const next = prev.map((msg) =>
          msg.id === messageId ? { ...msg, ...updated } : msg,
        );
        if (
          updated.systemMessage &&
          !next.some((m) => m.id === updated.systemMessage?.id)
        ) {
          return [updated.systemMessage, ...next];
        }
        return next;
      });

      if (updated.itemStatus && chatDetail) {
        setChatDetail({
          ...chatDetail,
          item: { ...chatDetail.item, status: updated.itemStatus },
        });
      }
    } catch (err: any) {
      Alert.alert(
        "Action Failed",
        err?.message || "Could not update offer status.",
      );
    } finally {
      setRespondingId(null);
    }
  };

  const handleMarkItemSold = async () => {
    if (!chatDetail?.item?.id || markingSold) return;
    setMarkingSold(true);
    try {
      const token = await getToken();
      await apiRequest(`/api/items/${chatDetail.item.id}/status`, {
        method: "PATCH",
        token,
        body: { status: "SOLD" },
      });
      setChatDetail((prev) =>
        prev ? { ...prev, item: { ...prev.item, status: "SOLD" } } : prev,
      );
      removeItemFromCache(chatDetail.item.id);
      if (token) void fetchProfile(token);
    } catch (err: any) {
      Alert.alert("Update Failed", err?.message || "Could not mark item sold.");
    } finally {
      setMarkingSold(false);
    }
  };

  const handleSendMessage = () => {
    if (!inputText.trim() || !chatId) return;

    socket.emit("typing_stop", chatId);
    socket.emit("send_message", {
      chatId,
      content: inputText.trim(),
      type: "TEXT",
    });
    setInputText("");
  };

  const handleSendOffer = () => {
    const amount = Number(offerValue);
    if (!Number.isFinite(amount) || amount <= 0 || !chatId) {
      Alert.alert("Invalid Amount", "Please enter a valid positive amount.");
      return;
    }

    socket.emit("send_message", {
      chatId,
      content: `Offered ${formatINR(amount)}`,
      type: "OFFER",
      offerAmount: amount,
    });
    setOfferValue("");
    setIsOfferModalOpen(false);
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-slate-50 dark:bg-slate-950">
        <ActivityIndicator size="large" color="#4f46e5" />
      </View>
    );
  }

  const listingPrice = chatDetail?.item?.price ?? 0;

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-3 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2 -ml-1 rounded-full"
        >
          <Ionicons name="arrow-back" size={22} color="#4f46e5" />
        </TouchableOpacity>

        <View className="flex-row items-center flex-1 ml-1 mr-2">
          <Avatar
            uri={counterpart?.avatarUrl}
            name={counterpart?.name}
            size={38}
          />
          <View className="ml-2.5 flex-1">
            <Text
              numberOfLines={1}
              className="font-bold text-[15px] text-slate-900 dark:text-white"
            >
              {counterpart?.name || "Campus Chat"}
            </Text>
            <Text className="text-[11px] text-slate-500 dark:text-slate-400">
              {otherTyping
                ? "Typing..."
                : !socketConnected
                  ? "Connecting..."
                  : isSeller
                    ? "Interested Buyer"
                    : "Listing Seller"}
            </Text>
          </View>
        </View>

        {!isSold && (
          <TouchableOpacity
            onPress={() => {
              const suggested = listingPrice
                ? String(Math.max(1, Math.round(listingPrice * 0.9)))
                : "";
              setOfferValue(suggested);
              setIsOfferModalOpen(true);
            }}
            className="flex-row items-center bg-indigo-50 dark:bg-indigo-950/70 px-3.5 py-2 rounded-full border border-indigo-200 dark:border-indigo-800"
          >
            <Ionicons name="pricetag-outline" size={14} color="#4f46e5" />
            <Text className="text-indigo-600 dark:text-indigo-400 font-bold text-xs ml-1.5">
              {isSeller ? "Counter" : "Offer"}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Pinned Item Context Banner */}
      {chatDetail?.item && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() =>
            router.push(`/listing/${chatDetail.item.id}` as Href)
          }
          className="flex-row items-center px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800"
        >
          <View className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden items-center justify-center mr-3">
            {chatDetail.item.images?.[0] ? (
              <Image
                source={{ uri: chatDetail.item.images[0] }}
                className="w-full h-full"
                resizeMode="cover"
              />
            ) : (
              <Ionicons name="image-outline" size={18} color="#94a3b8" />
            )}
          </View>
          <View className="flex-1 mr-2">
            <Text
              numberOfLines={1}
              className="font-bold text-xs text-slate-900 dark:text-white"
            >
              {chatDetail.item.title}
            </Text>
            <Text className="text-xs font-extrabold text-indigo-600 dark:text-indigo-400 mt-0.5">
              Listed at {formatINR(chatDetail.item.price)}
            </Text>
          </View>
          <StatusBadge status={chatDetail.item.status} compact />
          <Ionicons
            name="chevron-forward"
            size={16}
            color="#94a3b8"
            style={{ marginLeft: 4 }}
          />
        </TouchableOpacity>
      )}

      {/* Seller Deal-Closing Shortcut */}
      {isSeller && hasAcceptedOffer && !isSold && (
        <View className="flex-row items-center justify-between px-4 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900">
          <View className="flex-row items-center flex-1 mr-2">
            <Ionicons name="checkmark-circle" size={16} color="#10b981" />
            <Text className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 ml-1.5">
              Offer accepted! Ready to close this listing?
            </Text>
          </View>
          <TouchableOpacity
            onPress={handleMarkItemSold}
            disabled={markingSold}
            className="bg-emerald-600 px-3 py-1.5 rounded-lg"
          >
            {markingSold ? (
              <ActivityIndicator size="small" color="white" />
            ) : (
              <Text className="text-white text-xs font-bold">Mark Sold</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* Body + Input */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        className="flex-1"
        keyboardVerticalOffset={0}
      >
        <View className="flex-1 w-full max-w-3xl self-center">
          {messages.length === 0 ? (
            <View className="flex-1 justify-center items-center px-10">
              <View className="w-16 h-16 rounded-full bg-indigo-50 dark:bg-indigo-950/60 justify-center items-center mb-3">
                <Ionicons
                  name="chatbubble-ellipses-outline"
                  size={28}
                  color="#4f46e5"
                />
              </View>
              <Text className="text-slate-800 dark:text-slate-200 font-bold text-base mb-1">
                Start the conversation
              </Text>
              <Text className="text-slate-500 dark:text-slate-400 text-center text-xs">
                Ask about condition, arrange a campus meetup, or send a price
                offer above.
              </Text>
            </View>
          ) : (
            <FlatList
              data={messages}
              keyExtractor={(item) => item.id}
              inverted
              contentContainerStyle={{ padding: 14, paddingBottom: 8 }}
              renderItem={({ item }) => {
                if (item.type === "SYSTEM") {
                  return (
                    <View className="items-center my-2">
                      <View className="bg-slate-200/80 dark:bg-slate-800 px-3.5 py-1 rounded-full">
                        <Text className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 text-center">
                          {item.content}
                        </Text>
                      </View>
                    </View>
                  );
                }

                const isMe =
                  item.senderId === currentUserId ||
                  item.senderId === clerkUserId;
                const isOffer = item.type === "OFFER";
                const isResponding = respondingId === item.id;

                const diffPercent =
                  isOffer && listingPrice > 0 && item.offerAmount
                    ? Math.round(
                        ((listingPrice - item.offerAmount) / listingPrice) *
                          100,
                      )
                    : null;

                return (
                  <View
                    className={`w-full flex-row ${
                      isMe ? "justify-end" : "justify-start"
                    } mb-2.5`}
                  >
                    <View
                      className={`max-w-[80%] px-4 py-3 rounded-2xl ${
                        isMe
                          ? isOffer
                            ? "bg-amber-500 rounded-br-sm"
                            : "bg-indigo-600 rounded-br-sm"
                          : isOffer
                            ? "bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900 rounded-bl-sm"
                            : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-bl-sm"
                      }`}
                    >
                      {isOffer ? (
                        <View className="min-w-[180px]">
                          <View className="flex-row items-center justify-between mb-1">
                            <View className="flex-row items-center">
                              <Ionicons
                                name="pricetag"
                                size={13}
                                color={isMe ? "#fff7ed" : "#d97706"}
                              />
                              <Text
                                className={`font-bold text-[10px] uppercase tracking-wider ml-1 ${
                                  isMe
                                    ? "text-amber-50"
                                    : "text-amber-600 dark:text-amber-400"
                                }`}
                              >
                                Price Offer
                              </Text>
                            </View>
                            {item.offerStatus && (
                              <StatusBadge status={item.offerStatus} compact />
                            )}
                          </View>

                          <Text
                            className={`text-2xl font-black mt-0.5 ${
                              isMe
                                ? "text-white"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {formatINR(item.offerAmount)}
                          </Text>

                          {diffPercent !== null && diffPercent !== 0 && (
                            <Text
                              className={`text-[11px] font-medium mt-0.5 mb-1 ${
                                isMe
                                  ? "text-amber-50/90"
                                  : "text-slate-500 dark:text-slate-400"
                              }`}
                            >
                              {diffPercent > 0
                                ? `${diffPercent}% below listed price`
                                : `${Math.abs(diffPercent)}% above listed price`}
                            </Text>
                          )}

                          {!isMe && item.offerStatus === "PENDING" && (
                            <View className="flex-row gap-2 mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                              <TouchableOpacity
                                disabled={isResponding}
                                onPress={() =>
                                  handleRespondToOffer(item.id, "REJECTED")
                                }
                                className="flex-1 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 py-2 rounded-xl items-center"
                              >
                                <Text className="text-rose-600 dark:text-rose-400 font-bold text-xs">
                                  Decline
                                </Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                disabled={isResponding}
                                onPress={() =>
                                  handleRespondToOffer(item.id, "ACCEPTED")
                                }
                                className="flex-1 bg-emerald-600 py-2 rounded-xl items-center"
                              >
                                {isResponding ? (
                                  <ActivityIndicator
                                    size="small"
                                    color="white"
                                  />
                                ) : (
                                  <Text className="text-white font-bold text-xs">
                                    Accept
                                  </Text>
                                )}
                              </TouchableOpacity>
                            </View>
                          )}

                          <Text
                            className={`text-[10px] mt-1.5 self-end ${
                              isMe ? "text-amber-100/80" : "text-slate-400"
                            }`}
                          >
                            {formatChatTime(item.createdAt)}
                          </Text>
                        </View>
                      ) : (
                        <View>
                          <Text
                            className={`text-[15px] leading-5 ${
                              isMe
                                ? "text-white"
                                : "text-slate-900 dark:text-white"
                            }`}
                          >
                            {item.content}
                          </Text>
                          <Text
                            className={`text-[10px] mt-1 self-end ${
                              isMe ? "text-indigo-100/80" : "text-slate-400"
                            }`}
                          >
                            {formatChatTime(item.createdAt)}
                          </Text>
                        </View>
                      )}
                    </View>
                  </View>
                );
              }}
            />
          )}
        </View>

        {/* Input Bar */}
        <View
          className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 pt-2.5"
          style={{ paddingBottom: Math.max(insets.bottom, 10) }}
        >
          <View className="w-full max-w-3xl self-center flex-row items-center">
            <TextInput
              placeholder={
                isSold
                  ? "This item is marked sold (message anytime)"
                  : "Type a message..."
              }
              placeholderTextColor="#94a3b8"
              value={inputText}
              onChangeText={handleTextChange}
              multiline
              className="flex-1 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white px-4 py-2.5 rounded-3xl mr-2 text-[15px] max-h-24"
            />
            <TouchableOpacity
              onPress={handleSendMessage}
              disabled={!inputText.trim()}
              className={`w-11 h-11 rounded-full justify-center items-center ${
                inputText.trim()
                  ? "bg-indigo-600"
                  : "bg-slate-200 dark:bg-slate-800"
              }`}
            >
              <Ionicons
                name="send"
                size={18}
                color={inputText.trim() ? "white" : "#94a3b8"}
              />
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Make Offer Modal */}
      <Modal
        visible={isOfferModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setIsOfferModalOpen(false)}
      >
        <View className="flex-1 bg-black/50 justify-end">
          <View className="bg-white dark:bg-slate-900 p-6 pb-8 rounded-t-3xl w-full max-w-lg self-center">
            <View className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full self-center mb-4" />

            <Text className="text-xl font-bold text-slate-900 dark:text-white mb-1">
              {isSeller ? "Send Counter Offer" : "Make a Price Offer"}
            </Text>
            <Text className="text-sm text-slate-500 dark:text-slate-400 mb-4">
              {listingPrice > 0
                ? `Listed at ${formatINR(listingPrice)}. Choose a quick suggestion or enter an amount.`
                : "Enter the amount you'd like to offer."}
            </Text>

            {listingPrice > 0 && (
              <View className="flex-row gap-2 mb-4">
                {[0.9, 0.8, 0.7].map((pct) => {
                  const suggested = Math.max(
                    1,
                    Math.round(listingPrice * pct),
                  );
                  return (
                    <TouchableOpacity
                      key={pct}
                      onPress={() => setOfferValue(String(suggested))}
                      className="flex-1 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 items-center border border-slate-200 dark:border-slate-700"
                    >
                      <Text className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {formatINR(suggested)}
                      </Text>
                      <Text className="text-[10px] text-slate-400">
                        {Math.round((1 - pct) * 100)}% off
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View className="flex-row items-center bg-slate-100 dark:bg-slate-800 rounded-2xl mb-5 px-4 border border-slate-200 dark:border-slate-700">
              <Text className="text-xl font-bold text-slate-400 mr-1">₹</Text>
              <TextInput
                placeholder="0"
                placeholderTextColor="#94a3b8"
                keyboardType="numeric"
                value={offerValue}
                onChangeText={setOfferValue}
                autoFocus
                className="flex-1 text-slate-900 dark:text-white py-4 text-xl font-bold"
              />
            </View>

            <View className="flex-row gap-3">
              <TouchableOpacity
                onPress={() => {
                  setIsOfferModalOpen(false);
                  setOfferValue("");
                }}
                className="flex-1 bg-slate-100 dark:bg-slate-800 py-4 rounded-2xl items-center"
              >
                <Text className="font-bold text-slate-700 dark:text-slate-300">
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSendOffer}
                className="flex-1 bg-indigo-600 py-4 rounded-2xl items-center"
              >
                <Text className="font-bold text-white">Send Offer</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
