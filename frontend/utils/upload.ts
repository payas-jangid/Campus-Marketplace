import { Platform } from "react-native";

export interface SelectedPhoto {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  file?: File;
}

export async function appendPhotoToFormData(
  formData: FormData,
  fieldName: string,
  photo: SelectedPhoto,
  index: number,
): Promise<void> {
  const fallbackName =
    photo.fileName ||
    photo.uri.split("/").pop()?.split("?")[0] ||
    `photo-${index + 1}.jpg`;
  const extMatch = /\.(\w+)$/.exec(fallbackName);
  const mimeType =
    photo.mimeType || (extMatch ? `image/${extMatch[1]}` : "image/jpeg");

  if (Platform.OS === "web") {
    if (photo.file) {
      formData.append(fieldName, photo.file, fallbackName);
      return;
    }
    const response = await fetch(photo.uri);
    const blob = await response.blob();
    formData.append(fieldName, blob, fallbackName);
    return;
  }

  formData.append(fieldName, {
    uri: photo.uri,
    name: fallbackName,
    type: mimeType,
  } as any);
}
