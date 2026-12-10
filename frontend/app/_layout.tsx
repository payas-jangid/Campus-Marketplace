import "@/global.css";
import React, { useEffect } from "react";
import { DarkTheme, DefaultTheme, ThemeProvider } from "@react-navigation/native";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import "react-native-reanimated";
import { ClerkProvider, ClerkLoaded, useAuth } from "@clerk/expo";
import { tokenCache } from "@clerk/expo/token-cache";
import { useColorScheme } from "@/hooks/use-color-scheme";
import { useSavedStore } from "@/store/useSavedStore";
import { useThemeStore } from "@/store/useThemeStore";
import { useAuthProfileStore } from "@/store/useAuthProfileStore";
import { disconnectSocket, ensureSocketConnected } from "@/services/socket";

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;

if (!publishableKey) {
  throw new Error("Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY in frontend/.env");
}

function AppBootstrap() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const hydrateSaved = useSavedStore((state) => state.hydrate);
  const hydrateTheme = useThemeStore((state) => state.hydrate);
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);
  const clearProfile = useAuthProfileStore((state) => state.clearProfile);

  useEffect(() => {
    void hydrateSaved();
    void hydrateTheme();
  }, [hydrateSaved, hydrateTheme]);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      clearProfile();
      disconnectSocket();
      return;
    }

    let cancelled = false;
    const syncSession = async () => {
      try {
        const token = await getToken();
        if (cancelled || !token) return;
        await fetchProfile(token);
        if (!cancelled) {
          ensureSocketConnected(token);
        }
      } catch (err) {
        console.error("Session bootstrap error:", err);
      }
    };

    void syncSession();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, getToken, fetchProfile, clearProfile]);

  return null;
}

export default function RootLayout() {
  const colorScheme = useColorScheme();

  return (
    <ClerkProvider tokenCache={tokenCache} publishableKey={publishableKey}>
      <ClerkLoaded>
        <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
          <AppBootstrap />
          <Stack screenOptions={{ headerShown: false }} />
          <StatusBar style={colorScheme === "dark" ? "light" : "dark"} />
        </ThemeProvider>
      </ClerkLoaded>
    </ClerkProvider>
  );
}
