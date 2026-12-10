import type { Ionicons } from "@expo/vector-icons";

export function formatINR(amount: number | string | undefined | null): string {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₹0";
  const hasDecimals = num % 1 !== 0;
  return `₹${num.toLocaleString("en-IN", {
    minimumFractionDigits: hasDecimals ? 2 : 0,
    maximumFractionDigits: hasDecimals ? 2 : 0,
  })}`;
}

export function formatRelativeTime(isoDate?: string | null): string {
  if (!isoDate) return "";
  const timestamp = new Date(isoDate).getTime();
  if (Number.isNaN(timestamp)) return "";

  const diffSeconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSeconds < 60) return "Just now";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(isoDate).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

export function formatChatTime(isoDate?: string | null): string {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function getInitials(name?: string | null): string {
  if (!name) return "CM";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "CM";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getCategoryIcon(
  slug?: string,
  icon?: string,
): keyof typeof Ionicons.glyphMap {
  const key = (slug || icon || "").toLowerCase();
  if (key.includes("elect") || key.includes("laptop")) return "laptop-outline";
  if (key.includes("vehic") || key.includes("car")) return "bicycle-outline";
  if (key.includes("fash") || key.includes("shirt")) return "shirt-outline";
  if (key.includes("home") || key.includes("furn")) return "bed-outline";
  if (key.includes("book") || key.includes("note")) return "book-outline";
  if (key.includes("sport") || key.includes("activ")) return "basketball-outline";
  return "pricetag-outline";
}
