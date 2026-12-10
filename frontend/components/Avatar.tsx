import React, { useState } from "react";
import { View, Text, Image } from "react-native";
import { getInitials } from "@/utils/format";

interface AvatarProps {
  uri?: string | null;
  name?: string | null;
  size?: number;
}

const PALETTE = [
  { bg: "#e0e7ff", text: "#4338ca" },
  { bg: "#d1fae5", text: "#047857" },
  { bg: "#fef3c7", text: "#b45309" },
  { bg: "#fce7f3", text: "#be185d" },
  { bg: "#e0f2fe", text: "#0369a1" },
];

function getPaletteIndex(name?: string | null): number {
  if (!name) return 0;
  let sum = 0;
  for (let i = 0; i < name.length; i++) {
    sum += name.charCodeAt(i);
  }
  return sum % PALETTE.length;
}

export default function Avatar({ uri, name, size = 40 }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const palette = PALETTE[getPaletteIndex(name)];
  const fontSize = Math.max(10, Math.round(size * 0.38));

  if (uri && !failed) {
    return (
      <Image
        source={{ uri }}
        onError={() => setFailed(true)}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: "#e2e8f0",
        }}
        resizeMode="cover"
      />
    );
  }

  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: palette.bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text
        style={{
          color: palette.text,
          fontSize,
          fontWeight: "700",
        }}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
}
