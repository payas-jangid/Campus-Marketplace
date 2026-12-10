import { useEffect, useState } from "react";
import { useColorScheme as useRNColorScheme } from "react-native";
import { useThemeStore } from "@/store/useThemeStore";

export function useColorScheme() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const systemScheme = useRNColorScheme();
  const mode = useThemeStore((state) => state.mode);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  if (!hasHydrated) {
    return "light";
  }

  if (mode === "light" || mode === "dark") {
    return mode;
  }

  return systemScheme ?? "light";
}
