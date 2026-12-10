import React from "react";
import { View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AuthView } from "@clerk/expo/native";

export default function AuthViewWrapper() {
  return (
    <SafeAreaView className="flex-1 bg-white dark:bg-slate-950">
      <View className="flex-1">
        <AuthView isDismissible={false} />
      </View>
    </SafeAreaView>
  );
}
