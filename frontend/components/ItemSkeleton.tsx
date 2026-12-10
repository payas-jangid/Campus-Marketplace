import React, { useEffect } from "react";
import { View, Dimensions } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  interpolate,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

const { width } = Dimensions.get("window");
const CARD_WIDTH = Math.max(140, width / 2 - 24);

export default function ItemSkeleton() {
  const shimmer = useSharedValue(0);

  useEffect(() => {
    shimmer.value = withRepeat(withTiming(1, { duration: 1200 }), -1, false);
  }, [shimmer]);

  const animatedStyle = useAnimatedStyle(() => {
    const translateX = interpolate(
      shimmer.value,
      [0, 1],
      [-CARD_WIDTH, CARD_WIDTH],
    );
    return {
      transform: [{ translateX }],
    };
  });

  return (
    <View className="w-[48.5%] mb-3.5 bg-white dark:bg-slate-900 rounded-2xl overflow-hidden border border-slate-200/80 dark:border-slate-800">
      <View className="h-40 bg-slate-200 dark:bg-slate-800 overflow-hidden relative">
        <Animated.View className="absolute inset-0" style={animatedStyle}>
          <LinearGradient
            colors={["transparent", "rgba(255,255,255,0.35)", "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            className="w-full h-full"
          />
        </Animated.View>
      </View>

      <View className="p-3">
        <View className="h-2.5 bg-slate-200 dark:bg-slate-800 rounded-md w-2/5 mb-2" />
        <View className="h-4 bg-slate-200 dark:bg-slate-800 rounded-md w-4/5 mb-2" />
        <View className="h-5 bg-slate-200 dark:bg-slate-800 rounded-md w-1/3 mb-3" />
        <View className="h-3 bg-slate-100 dark:bg-slate-800 rounded-md w-full" />
      </View>
    </View>
  );
}
