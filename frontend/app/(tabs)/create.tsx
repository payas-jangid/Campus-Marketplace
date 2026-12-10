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
import { Href, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@clerk/expo";
import { apiRequest } from "@/services/api";
import { useItemStore } from "@/store/useItemStore";
import { useAuthProfileStore } from "@/store/useAuthProfileStore";
import { getCategoryIcon } from "@/utils/format";
import { appendPhotoToFormData, type SelectedPhoto } from "@/utils/upload";
import type { Item } from "@/types/marketplace";

const MAX_PHOTOS = 5;

export default function CreateListingScreen() {
  const { getToken } = useAuth();
  const router = useRouter();

  const categories = useItemStore((state) => state.categories);
  const categoriesLoading = useItemStore((state) => state.categoriesLoading);
  const fetchCategories = useItemStore((state) => state.fetchCategories);
  const addItemToCache = useItemStore((state) => state.addItemToCache);
  const fetchProfile = useAuthProfileStore((state) => state.fetchProfile);

  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [categoryId, setCategoryId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  useEffect(() => {
    if (categories.length === 0) {
      void fetchCategories();
    }
  }, [categories.length, fetchCategories]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) {
      setCategoryId(categories[0].id);
    }
  }, [categories, categoryId]);

  const pickImages = async () => {
    const remaining = MAX_PHOTOS - photos.length;
    if (remaining <= 0) {
      Alert.alert(
        "Photo Limit",
        `You can attach up to ${MAX_PHOTOS} photos per listing.`,
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      quality: 0.85,
    });

    if (!result.canceled && result.assets.length > 0) {
      const nextPhotos: SelectedPhoto[] = result.assets
        .slice(0, remaining)
        .map((asset) => ({
          uri: asset.uri,
          fileName: asset.fileName,
          mimeType: asset.mimeType,
          file: (asset as any).file,
        }));
      setPhotos((prev) => [...prev, ...nextPhotos].slice(0, MAX_PHOTOS));
      setErrorBanner(null);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async () => {
    setErrorBanner(null);

    const cleanTitle = title.trim();
    const parsedPrice = Number(price);

    if (!cleanTitle) {
      setErrorBanner("Please enter a title for your item.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setErrorBanner("Please enter a valid positive price in ₹.");
      return;
    }
    if (!categoryId) {
      setErrorBanner("Please choose a category.");
      return;
    }
    if (photos.length === 0) {
      setErrorBanner("Please add at least one photo of your item.");
      return;
    }

    setLoading(true);
    try {
      const token = await getToken();
      const formData = new FormData();
      formData.append("title", cleanTitle);
      formData.append("description", description.trim());
      formData.append("price", String(parsedPrice));
      formData.append("categoryId", categoryId);

      for (let i = 0; i < photos.length; i++) {
        await appendPhotoToFormData(formData, "images", photos[i], i);
      }

      const createdItem = await apiRequest<Item>("/api/items", {
        method: "POST",
        token,
        body: formData,
        isFormData: true,
      });

      addItemToCache(createdItem);
      if (token) {
        void fetchProfile(token);
      }

      setTitle("");
      setPrice("");
      setDescription("");
      setPhotos([]);

      router.replace(`/listing/${createdItem.id}` as Href);
    } catch (err: any) {
      const msg = err?.message || "Failed to publish listing.";
      setErrorBanner(msg);
      if (Platform.OS !== "web") {
        Alert.alert("Could Not Publish", msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView
      className="flex-1 bg-slate-50 dark:bg-slate-950"
      edges={["top"]}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        className="flex-1"
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: 130 }}
          className="flex-1 px-4 pt-3"
        >
          <View className="w-full max-w-2xl self-center">
            <View className="mb-5">
              <Text className="text-2xl font-black text-slate-900 dark:text-white">
                Post an Item
              </Text>
              <Text className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Add clear photos and a fair campus price to attract buyers fast
              </Text>
            </View>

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

            {/* Multi-Photo Picker Strip */}
            <View className="mb-5">
              <View className="flex-row justify-between items-center mb-2">
                <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Photos ({photos.length}/{MAX_PHOTOS})
                </Text>
                {photos.length > 0 && (
                  <Text className="text-[11px] text-slate-400">
                    First photo is the cover
                  </Text>
                )}
              </View>

              {photos.length === 0 ? (
                <TouchableOpacity
                  onPress={pickImages}
                  activeOpacity={0.8}
                  className="w-full h-48 bg-white dark:bg-slate-900 rounded-2xl justify-center items-center border-2 border-dashed border-slate-300 dark:border-slate-700"
                >
                  <View className="w-12 h-12 rounded-full bg-indigo-50 dark:bg-indigo-950/80 items-center justify-center mb-2">
                    <Ionicons
                      name="camera-outline"
                      size={26}
                      color="#4f46e5"
                    />
                  </View>
                  <Text className="text-slate-800 dark:text-slate-200 font-bold text-sm">
                    Add up to {MAX_PHOTOS} photos
                  </Text>
                  <Text className="text-slate-400 text-xs mt-0.5">
                    Tap to choose from gallery
                  </Text>
                </TouchableOpacity>
              ) : (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={{ gap: 10 }}
                >
                  {photos.map((photo, idx) => (
                    <View
                      key={`${photo.uri}-${idx}`}
                      className="relative w-32 h-32 rounded-2xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                    >
                      <Image
                        source={{ uri: photo.uri }}
                        className="w-full h-full"
                        resizeMode="cover"
                      />
                      {idx === 0 && (
                        <View className="absolute bottom-1.5 left-1.5 bg-indigo-600/90 px-2 py-0.5 rounded-full">
                          <Text className="text-white text-[9px] font-bold uppercase">
                            Cover
                          </Text>
                        </View>
                      )}
                      <TouchableOpacity
                        onPress={() => removePhoto(idx)}
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 items-center justify-center"
                      >
                        <Ionicons name="close" size={14} color="#ffffff" />
                      </TouchableOpacity>
                    </View>
                  ))}

                  {photos.length < MAX_PHOTOS && (
                    <TouchableOpacity
                      onPress={pickImages}
                      className="w-32 h-32 rounded-2xl bg-white dark:bg-slate-900 border-2 border-dashed border-slate-300 dark:border-slate-700 items-center justify-center"
                    >
                      <Ionicons name="add" size={28} color="#4f46e5" />
                      <Text className="text-xs font-semibold text-slate-500 mt-1">
                        Add Photo
                      </Text>
                    </TouchableOpacity>
                  )}
                </ScrollView>
              )}
            </View>

            {/* Category Selector */}
            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
              Category
            </Text>
            {categoriesLoading && categories.length === 0 ? (
              <ActivityIndicator size="small" color="#4f46e5" className="mb-4" />
            ) : (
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
                      className={`flex-row items-center px-3.5 py-2.5 rounded-full border ${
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
            )}

            {/* Title */}
            <View className="flex-row justify-between items-center mb-1.5">
              <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                Title
              </Text>
              <Text className="text-[11px] text-slate-400">
                {title.length}/120
              </Text>
            </View>
            <TextInput
              placeholder="e.g. Engineering Mathematics Textbook (Sem 3)"
              placeholderTextColor="#94a3b8"
              maxLength={120}
              value={title}
              onChangeText={setTitle}
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 rounded-2xl mb-4 border border-slate-200 dark:border-slate-800 text-[15px]"
            />

            {/* Price */}
            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              Asking Price
            </Text>
            <View className="flex-row items-center bg-white dark:bg-slate-900 rounded-2xl px-4 mb-4 border border-slate-200 dark:border-slate-800">
              <Text className="text-lg font-bold text-slate-400 mr-1.5">₹</Text>
              <TextInput
                placeholder="450"
                placeholderTextColor="#94a3b8"
                value={price}
                onChangeText={setPrice}
                keyboardType="numeric"
                className="flex-1 text-slate-900 dark:text-white py-4 text-base font-semibold"
              />
            </View>

            {/* Description */}
            <Text className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1.5">
              Description & Condition
            </Text>
            <TextInput
              placeholder="Share condition, age, pickup spot on campus, or negotiable notes..."
              placeholderTextColor="#94a3b8"
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white p-4 rounded-2xl mb-6 border border-slate-200 dark:border-slate-800 min-h-[110px] text-[15px]"
            />

            {/* Publish Button */}
            <TouchableOpacity
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
              className={`py-4 rounded-2xl flex-row justify-center items-center shadow-sm ${
                loading ? "bg-indigo-400" : "bg-indigo-600"
              }`}
            >
              {loading ? (
                <ActivityIndicator color="white" />
              ) : (
                <>
                  <Ionicons
                    name="rocket-outline"
                    size={19}
                    color="#ffffff"
                  />
                  <Text className="text-white font-bold text-base ml-2">
                    Publish Listing
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
