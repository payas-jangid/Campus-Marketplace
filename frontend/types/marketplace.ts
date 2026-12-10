export type ItemStatus = "AVAILABLE" | "NEGOTIATING" | "SOLD";
export type MessageType = "TEXT" | "OFFER" | "SYSTEM";
export type OfferStatus = "PENDING" | "ACCEPTED" | "REJECTED";
export type SortOption = "newest" | "price_asc" | "price_desc";

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon: string;
  _count?: {
    items: number;
  };
}

export interface SellerSummary {
  id: string;
  name: string;
  avatarUrl?: string | null;
  email?: string | null;
  createdAt?: string;
  _count?: {
    items: number;
  };
}

export interface Item {
  id: string;
  sellerId: string;
  categoryId: string;
  title: string;
  description: string;
  price: number;
  images: string[];
  status: ItemStatus;
  createdAt: string;
  updatedAt: string;
  category: Category;
  seller?: SellerSummary;
  _count?: {
    chats: number;
  };
}

export interface MyItem extends Item {
  category: Category;
  _count?: {
    chats: number;
  };
}

export interface UserRecord {
  id: string;
  name: string;
  clerkId: string;
  email: string;
  avatarUrl?: string | null;
  createdAt: string;
}

export interface AuthStats {
  activeListings: number;
  soldListings: number;
  totalChats: number;
}

export interface AuthMeResponse {
  message: string;
  user: UserRecord;
  stats?: AuthStats;
}

export interface ChatParticipant {
  id: string;
  name: string;
  email?: string | null;
  avatarUrl?: string | null;
}

export interface ChatItemPreview {
  id: string;
  title: string;
  price: number;
  images: string[];
  status: ItemStatus;
  sellerId?: string;
}

export interface ChatMessagePreview {
  id: string;
  content?: string | null;
  type: MessageType;
  offerAmount?: number | null;
  offerStatus?: OfferStatus | null;
  senderId: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  itemId: string;
  buyerId: string;
  sellerId: string;
  createdAt: string;
  item: ChatItemPreview;
  seller: ChatParticipant;
  buyer: ChatParticipant;
  messages: ChatMessagePreview[];
}

export interface ChatDetail {
  id: string;
  itemId: string;
  buyerId: string;
  sellerId: string;
  createdAt: string;
  item: ChatItemPreview;
  seller: ChatParticipant;
  buyer: ChatParticipant;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  type: MessageType;
  content?: string | null;
  offerAmount?: number | null;
  offerStatus?: OfferStatus | null;
  createdAt: string;
  sender?: ChatParticipant;
}
