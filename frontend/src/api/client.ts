import { create } from "axios";
import { useAuth } from "@clerk/expo";
import { API_BASE_URL } from "@/services/api";

export const api = create({
  baseURL: `${API_BASE_URL}/api`,
  headers: {
    "ngrok-skip-browser-warning": "true",
  },
});

export const useApiClient = () => {
  const { getToken } = useAuth();

  const getAuthClient = async () => {
    const token = await getToken();

    return create({
      baseURL: `${API_BASE_URL}/api`,
      headers: {
        Authorization: `Bearer ${token}`,
        "ngrok-skip-browser-warning": "true",
      },
    });
  };

  return { getAuthClient };
};
