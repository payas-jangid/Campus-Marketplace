import React from "react";
import { View, Text } from "react-native";
import type { ItemStatus, OfferStatus } from "@/types/marketplace";

type BadgeStatus = ItemStatus | OfferStatus;

interface StatusBadgeProps {
  status: BadgeStatus;
  compact?: boolean;
}

const CONFIG: Record<
  BadgeStatus,
  { label: string; bgClass: string; textClass: string; dotColor: string }
> = {
  AVAILABLE: {
    label: "Available",
    bgClass: "bg-emerald-100 dark:bg-emerald-950/80",
    textClass: "text-emerald-700 dark:text-emerald-300",
    dotColor: "#10b981",
  },
  NEGOTIATING: {
    label: "Negotiating",
    bgClass: "bg-amber-100 dark:bg-amber-950/80",
    textClass: "text-amber-700 dark:text-amber-300",
    dotColor: "#f59e0b",
  },
  SOLD: {
    label: "Sold",
    bgClass: "bg-rose-100 dark:bg-rose-950/80",
    textClass: "text-rose-700 dark:text-rose-300",
    dotColor: "#f43f5e",
  },
  PENDING: {
    label: "Pending",
    bgClass: "bg-amber-100 dark:bg-amber-950/80",
    textClass: "text-amber-800 dark:text-amber-300",
    dotColor: "#f59e0b",
  },
  ACCEPTED: {
    label: "Accepted",
    bgClass: "bg-emerald-100 dark:bg-emerald-950/80",
    textClass: "text-emerald-800 dark:text-emerald-300",
    dotColor: "#10b981",
  },
  REJECTED: {
    label: "Declined",
    bgClass: "bg-rose-100 dark:bg-rose-950/80",
    textClass: "text-rose-800 dark:text-rose-300",
    dotColor: "#f43f5e",
  },
};

export default function StatusBadge({
  status,
  compact = false,
}: StatusBadgeProps) {
  const cfg = CONFIG[status] ?? CONFIG.AVAILABLE;

  return (
    <View
      className={`flex-row items-center rounded-full ${cfg.bgClass} ${
        compact ? "px-2 py-0.5" : "px-2.5 py-1"
      }`}
    >
      <View
        style={{
          width: compact ? 5 : 6,
          height: compact ? 5 : 6,
          borderRadius: 999,
          backgroundColor: cfg.dotColor,
          marginRight: 5,
        }}
      />
      <Text
        className={`font-bold uppercase tracking-wider ${cfg.textClass} ${
          compact ? "text-[9px]" : "text-[10px]"
        }`}
      >
        {cfg.label}
      </Text>
    </View>
  );
}
