import React, { useState } from "react";
import { View, Text, Image, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import Animated, { FadeInUp, Layout } from "react-native-reanimated";
import type { Item } from "@/types/marketplace";
import { formatINR, formatRelativeTime } from "@/utils/format";
import { useSavedStore } from "@/store/useSavedStore";
import Avatar from "./Avatar";
import StatusBadge from "./StatusBadge";

interface ItemCardProps {
  item: Item;
  index: number;
  onPress: () => void;
}

export default function ItemCard({ item, index, onPress }: ItemCardProps) {
  const [imageError, setImageError] = useState(false);
  const isSaved = useSavedStore((state) => state.savedIds.includes(item.id));
  const toggleSaved = useSavedStore((state) => state.toggleSaved);

  const primaryImage =
    Array.isArray(item.images) && item.images.length > 0
      ? item.images[0]
      : null;

  const firstName = item.seller?.name?.split(" ")[0] || "Student";

  return (
    <Animated.View
      entering={FadeInUp.delay(Math.min(index, 8) * 50)
        .springify()
        .damping(32)}
      layout={Layout.springify()}
      className="w-[48.5%] mb-3.5"
    >
      <TouchableOpacity
        activeOpacity={0.88}
        onPress={onPress}
        className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800 shadow-sm"
      >
        {/* Image Frame */}
        <View className="relative w-full h-40 bg-slate-100 dark:bg-slate-800">
          {primaryImage && !imageError ? (
            <Image
              source={{ uri: primaryImage }}
              onError={() => setImageError(true)}
              className="w-full h-full"
              resizeMode="cover"
            />
          ) : (
            <View className="w-full h-full items-center justify-center bg-slate-100 dark:bg-slate-800">
              <Ionicons name="image-outline" size={32} color="#94a3b8" />
              <Text className="text-[11px] text-slate-400 mt-1 font-medium">
                No photo
              </Text>
            </View>
          )}

          {/* Status overlay if Negotiating or Sold */}
          {item.status !== "AVAILABLE" && (
            <View className="absolute top-2 left-2">
              <StatusBadge status={item.status} compact />
            </View>
          )}

          {/* Multi-image badge */}
          {Array.isArray(item.images) && item.images.length > 1 && (
            <View className="absolute bottom-2 left-2 bg-black/60 px-2 py-0.5 rounded-full flex-row items-center">
              <Ionicons name="images-outline" size={10} color="#ffffff" />
              <Text className="text-white text-[10px] font-semibold ml-1">
                {item.images.length}
              </Text>
            </View>
          )}

          {/* Save Heart Button */}
          <TouchableOpacity
            onPress={() => toggleSaved(item.id)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-white/90 dark:bg-slate-900/90 items-center justify-center shadow-sm"
          >
            <Ionicons
              name={isSaved ? "heart" : "heart-outline"}
              size={16}
              color={isSaved ? "#f43f5e" : "#475569"}
            />
          </TouchableOpacity>
        </View>

        {/* Card Content */}
        <View className="p-3">
          {item.category?.name && (
            <Text
              numberOfLines={1}
              className="text-[10px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 mb-0.5"
            >
              {item.category.name}
            </Text>
          )}

          <Text
            numberOfLines={1}
            className="font-bold text-slate-900 dark:text-white text-[15px]"
          >
            {item.title}
          </Text>

          <Text className="text-indigo-600 dark:text-indigo-400 font-extrabold text-base mt-1">
            {formatINR(item.price)}
          </Text>

          <View className="flex-row items-center justify-between mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <View className="flex-row items-center flex-1 mr-1">
              <Avatar
                uri={item.seller?.avatarUrl}
                name={item.seller?.name}
                size={18}
              />
              <Text
                numberOfLines={1}
                className="text-[11px] text-slate-500 dark:text-slate-400 ml-1.5 font-medium flex-1"
              >
                {firstName}
              </Text>
            </View>
            <Text className="text-[10px] text-slate-400 dark:text-slate-500">
              {formatRelativeTime(item.createdAt)}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}
