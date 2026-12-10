import React, { useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useUser, useClerk, useAuth } from "@clerk/expo";
import { Ionicons } from "@expo/vector-icons";
import { Href, useFocusEffect, useRouter } from "expo-router";
import Avatar from "@/components/Avatar";
import { useAuthProfileStore } from "@/store/useAuthProfileStore";
import { useSavedStore } from "@/store/useSavedStore";
import { useThemeStore, type ThemeMode } from "@/store/useThemeStore";
import { disconnectSocket } from "@/services/socket";

const THEME_OPTIONS: { key: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: "system", label: "Auto", icon: "phone-portrait-outline" },
  { key: "light", label: "Light", icon: "sunny-outline" },
  { key: "dark", label: "Dark", icon: "moon-outline" },
];

export default function ProfileScreen() {
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const { signOut } = useClerk();

  const stats = useAuthProfileStore((state) => state.stats);
  const dbUser = useAuthProfileStore((state) => state.dbUser);
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);
  const savedCount = useSavedStore((state) => state.savedIds.length);
  const themeMode = useThemeStore((state) => state.mode);
  const setThemeMode = useThemeStore((state) => state.setMode);

  useFocusEffect(
    useCallback(() => {
      void getToken().then((token) => {
        if (token) void fetchProfile(token);
      });
    }, [getToken, fetchProfile]),
  );

  const handleSignOut = async () => {
    disconnectSocket();
    await signOut();
  };

  const displayName =
    dbUser?.name || user?.fullName || "Campus Student";
  const displayEmail =
    dbUser?.email || user?.primaryEmailAddress?.emailAddress || "";
  const displayAvatar = dbUser?.avatarUrl || user?.imageUrl;

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ padding: 16, paddingBottom: 130 }}
      >
        <View className="w-full max-w-2xl self-center">
          <Text className="text-2xl font-black text-slate-900 dark:text-white mb-4">
            Profile
          </Text>

          {/* User Card */}
          <View className="bg-white dark:bg-slate-900 rounded-3xl p-5 items-center border border-slate-200/80 dark:border-slate-800 shadow-sm">
            <Avatar uri={displayAvatar} name={displayName} size={84} />
            <View className="flex-row items-center mt-3">
              <Text className="text-xl font-black text-slate-900 dark:text-white">
                {displayName}
              </Text>
              <Ionicons
                name="checkmark-circle"
                size={18}
                color="#4f46e5"
                style={{ marginLeft: 6 }}
              />
            </View>
            {displayEmail ? (
              <Text className="text-slate-500 dark:text-slate-400 text-xs mt-1">
                {displayEmail}
              </Text>
            ) : null}

            {/* Live Marketplace Stats */}
            <View className="flex-row w-full mt-5 pt-4 border-t border-slate-100 dark:border-slate-800">
              <View className="flex-1 items-center">
                <Text className="text-lg font-black text-slate-900 dark:text-white">
                  {stats.activeListings}
                </Text>
                <Text className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Active
                </Text>
              </View>
              <View className="w-px bg-slate-100 dark:bg-slate-800" />
              <View className="flex-1 items-center">
                <Text className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {stats.soldListings}
                </Text>
                <Text className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Sold
                </Text>
              </View>
              <View className="w-px bg-slate-100 dark:bg-slate-800" />
              <View className="flex-1 items-center">
                <Text className="text-lg font-black text-indigo-600 dark:text-indigo-400">
                  {stats.totalChats}
                </Text>
                <Text className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Chats
                </Text>
              </View>
              <View className="w-px bg-slate-100 dark:bg-slate-800" />
              <View className="flex-1 items-center">
                <Text className="text-lg font-black text-rose-500">
                  {savedCount}
                </Text>
                <Text className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Saved
                </Text>
              </View>
            </View>
          </View>

          {/* Marketplace Management */}
          <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-6 mb-2 ml-1">
            Marketplace
          </Text>
          <View className="bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800">
            <TouchableOpacity
              onPress={() => router.push("/my-listing" as Href)}
              className="flex-row items-center p-4 border-b border-slate-100 dark:border-slate-800"
            >
              <View className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 items-center justify-center">
                <Ionicons name="pricetags-outline" size={19} color="#4f46e5" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="font-bold text-sm text-slate-900 dark:text-white">
                  My Listings
                </Text>
                <Text className="text-xs text-slate-400">
                  Manage active, negotiating & sold items
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push("/saved-listings" as Href)}
              className="flex-row items-center p-4 border-b border-slate-100 dark:border-slate-800"
            >
              <View className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/60 items-center justify-center">
                <Ionicons name="heart-outline" size={19} color="#f43f5e" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="font-bold text-sm text-slate-900 dark:text-white">
                  Saved Listings
                </Text>
                <Text className="text-xs text-slate-400">
                  {savedCount} {savedCount === 1 ? "item" : "items"} bookmarked
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.push("/(tabs)/create" as Href)}
              className="flex-row items-center p-4"
            >
              <View className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 items-center justify-center">
                <Ionicons name="add-circle-outline" size={19} color="#10b981" />
              </View>
              <View className="flex-1 ml-3">
                <Text className="font-bold text-sm text-slate-900 dark:text-white">
                  Post New Item
                </Text>
                <Text className="text-xs text-slate-400">
                  List something for students on campus
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Appearance Selector (Mobile Native) */}
          {Platform.OS !== "web" && (
            <>
              <Text className="text-xs font-bold text-slate-400 uppercase tracking-wider mt-6 mb-2 ml-1">
                Appearance
              </Text>
              <View className="bg-white dark:bg-slate-900 rounded-2xl p-2 border border-slate-200/80 dark:border-slate-800 flex-row gap-2">
                {THEME_OPTIONS.map((opt) => {
                  const active = themeMode === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setThemeMode(opt.key)}
                      className={`flex-1 py-2.5 rounded-xl flex-row items-center justify-center ${
                        active ? "bg-indigo-600" : "bg-transparent"
                      }`}
                    >
                      <Ionicons
                        name={opt.icon}
                        size={15}
                        color={active ? "#ffffff" : "#64748b"}
                      />
                      <Text
                        className={`text-xs font-bold ml-1.5 ${
                          active
                            ? "text-white"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </>
          )}

          {/* Sign Out */}
          <TouchableOpacity
            onPress={handleSignOut}
            className="bg-rose-50 dark:bg-rose-950/30 py-4 rounded-2xl mt-7 border border-rose-200 dark:border-rose-900/60 flex-row items-center justify-center"
          >
            <Ionicons name="log-out-outline" size={18} color="#e11d48" />
            <Text className="text-rose-600 dark:text-rose-400 font-bold text-sm ml-2">
              Sign Out
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
