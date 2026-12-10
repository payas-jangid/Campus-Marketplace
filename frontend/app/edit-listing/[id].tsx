import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import { apiRequest } from "@/services/api";
import { useItemStore } from "@/store/useItemStore";
import { getCategoryIcon } from "@/utils/format";
import { appendPhotoToFormData, type SelectedPhoto } from "@/utils/upload";
import type { Item, ItemStatus } from "@/types/marketplace";

const MAX_PHOTOS = 5;
const STATUS_OPTIONS: { key: ItemStatus; label: string }[] = [
  { key: "AVAILABLE", label: "Available" },
  { key: "NEGOTIATING", label: "Negotiating" },
  { key: "SOLD", label: "Sold" },
];

export default function EditListingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { getToken } = useAuth();

  const categories = useItemStore((state) => state.categories);
  const fetchCategories = useItemStore((state) => state.fetchCategories);
  const updateItemInCache = useItemStore((state) => state.updateItemInCache);
  const removeItemFromCache = useItemStore(
    (state) => state.removeItemFromCache,
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<ItemStatus>("AVAILABLE");
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newPhotos, setNewPhotos] = useState<SelectedPhoto[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (categories.length === 0) {
      void fetchCategories();
    }
  }, [categories.length, fetchCategories]);

  useEffect(() => {
    let cancelled = false;
    const loadItem = async () => {
      try {
        const item = await apiRequest<Item>(`/api/items/${id}`);
        if (cancelled) return;
        setTitle(item.title);
        setPrice(String(item.price));
        setDescription(item.description || "");
        setCategoryId(item.categoryId);
        setStatus(item.status);
        setExistingImages(Array.isArray(item.images) ? item.images : []);
      } catch (err: any) {
        if (!cancelled) {
          setErrorBanner(err?.message || "Could not load listing.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (id) void loadItem();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const totalPhotos = existingImages.length + newPhotos.length;

  const pickMorePhotos = async () => {
    const remaining = MAX_PHOTOS - totalPhotos;
    if (remaining <= 0) return;

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.85,
    });

    if (!result.canceled && result.assets.length > 0) {
      const picked: SelectedPhoto[] = result.assets
        .slice(0, remaining)
        .map((asset) => ({
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          file: (asset as any).file,
        }));
      setNewPhotos((prev) => [...prev, ...picked]);
    }
  };

  const handleSave = async () => {
    setErrorBanner(null);

    const cleanTitle = title.trim();
    const parsedPrice = Number(price);

    if (!cleanTitle) {
      setErrorBanner("Title is required.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorBanner("Enter a valid positive price.");
      return;
    }
    if (!categoryId) {
      setErrorBanner("Choose a category.");
      return;
    }
    if (totalPhotos === 0) {
      setErrorBanner("Keep or upload at least one photo.");
      return;
    }

    setSaving(true);
    try {
      const token = await getToken();
      const formData = new FormData();
      formData.append("title", cleanTitle);
      formData.append("description", description.trim());
      formData.append("price", String(parsedPrice));
      formData.append("categoryId", categoryId);
      formData.append("status", status);
      formData.append("existingImages", JSON.stringify(existingImages));

      for (let i = 0; i < newPhotos.length; i++) {
        await appendPhotoToFormData(formData, "images", newPhotos[i], i);
      }

      const updated = await apiRequest<Item>(`/api/items/${id}`, {
        method: "PATCH",
        token,
        body: formData,
        isFormData: true,
      });

      if (updated.status === "SOLD") {
        removeItemFromCache(updated.id);
      } else {
        updateItemInCache(updated);
      }

      router.back();
    } catch (err: any) {
      const msg = err?.message || "Failed to save changes.";
      setErrorBanner(msg);
      if (Platform.OS !== "web") {
        Alert.alert("Save Failed", msg);
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View className="flex-1 justify-center items-center bg-slate-50 dark:bg-slate-950">
        <ActivityIndicator size="large" color="#4f46e5" />
      </View>
    );
  }

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      {/* Header */}
      <View className="flex-row items-center justify-between px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
        <TouchableOpacity
          onPress={() => router.back()}
          className="p-2 -ml-1 rounded-full"
        >
          <Ionicons name="arrow-back" size={22} color="#4f46e5" />
        </TouchableOpacity>
        <Text className="font-bold text-base text-slate-900 dark:text-white">
          Edit Listing
        </Text>
        <View className="w-9" />
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ padding: 16, paddingBottom: 60 }}
        >
          <View className="w-full max-w-2xl self-center">
            {errorBanner && (
              <View className="bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 rounded-2xl p-3.5 mb-4 flex-row items-center">
                <Ionicons
                  name="alert-circle-outline"
                  size={18}
                  color="#e11d48"
                />
                <Text className="text-rose-700 dark:text-rose-300 text-xs font-semibold ml-2 flex-1">
                  {errorBanner}
                </Text>
              </View>
            )}

            {/* Photos */}
            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              Photos ({totalPhotos}/{MAX_PHOTOS})
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-5"
              contentContainerStyle={{ gap: 10 }}
            >
              {existingImages.map((uri, idx) => (
                <View
                  key={`existing-${uri}-${idx}`}
                  className="relative w-28 h-28 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800"
                >
                  <Image
                    source={{ uri }}
                    className="w-full h-full"
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    onPress={() =>
                      setExistingImages((prev) =>
                        prev.filter((_, i) => i !== idx),
                      )
                    }
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 items-center justify-center"
                  >
                    <Ionicons name="close" size={14} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              ))}

              {newPhotos.map((photo, idx) => (
                <View
                  key={`new-${photo.uri}-${idx}`}
                  className="relative w-28 h-28 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 border-2 border-indigo-500"
                >
                  <Image
                    source={{ uri: photo.uri }}
                    className="w-full h-full"
                    resizeMode="cover"
                  />
                  <TouchableOpacity
                    onPress={() =>
                      setNewPhotos((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 items-center justify-center"
                  >
                    <Ionicons name="close" size={14} color="#ffffff" />
                  </TouchableOpacity>
                </View>
              ))}

              {totalPhotos < MAX_PHOTOS && (
                <TouchableOpacity
                  onPress={pickMorePhotos}
                  className="w-28 h-28 rounded-2xl bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 items-center justify-center"
                >
                  <Ionicons name="add" size={26} color="#4f46e5" />
                  <Text className="text-xs font-semibold text-slate-500 mt-1">
                    Add Photo
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>

            {/* Status */}
            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              Listing Status
            </Text>
            <View className="flex-row gap-2 mb-5">
              {STATUS_OPTIONS.map((opt) => {
                const active = status === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    onPress={() => setStatus(opt.key)}
                    className={`flex-1 py-2.5 rounded-xl border items-center ${
                      active
                        ? "bg-indigo-600 border-indigo-600"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active
                          ? "text-white"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Category */}
            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              Category
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              className="mb-5"
              contentContainerStyle={{ gap: 8 }}
            >
              {categories.map((cat) => {
                const isSelected = categoryId === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => setCategoryId(cat.id)}
                    className={`flex-row items-center px-3.5 py-2 rounded-full border ${
                      isSelected
                        ? "bg-indigo-600 border-indigo-600"
                        : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
                    }`}
                  >
                    <Ionicons
                      name={getCategoryIcon(cat.slug, cat.icon)}
                      size={14}
                      color={isSelected ? "#ffffff" : "#64748b"}
                    />
                    <Text
                      className={`font-semibold text-xs ml-1.5 ${
                        isSelected
                          ? "text-white"
                          : "text-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {cat.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              Title
            </Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              maxLength={120}
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 rounded-2xl mb-4 border border-slate-200 dark:border-slate-800 text-[15px]"
            />

            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              Price (₹)
            </Text>
            <TextInput
              value={price}
              onChangeText={setPrice}
              keyboardType="numeric"
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 rounded-2xl mb-4 border border-slate-200 dark:border-slate-800 text-[15px] font-semibold"
            />

            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              Description
            </Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 rounded-2xl mb-6 border border-slate-200 dark:border-slate-800 min-h-[110px] text-[15px]"
            />

            <TouchableOpacity
              onPress={handleSave}
              disabled={saving}
              className={`py-4 rounded-2xl items-center ${
                saving ? "bg-indigo-400" : "bg-indigo-600"
              }`}
            >
              {saving ? (
                <ActivityIndicator color="white" />
              ) : (
                <Text className="text-white font-bold text-base">
                  Save Changes
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
