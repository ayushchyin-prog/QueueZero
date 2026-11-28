import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

let accessTokenMemory: string | null = localStorage.getItem('sc_access_token');

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
  if (token) localStorage.setItem('sc_access_token', token);
  else localStorage.removeItem('sc_access_token');
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

apiClient.interceptors.request.use((config) => {
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  return config;
});

let refreshPromise: Promise<string | null> | null = null;

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (
      error.response?.status === 401 &&
      !original._retry &&
      !original.url?.includes('/auth/login') &&
      !original.url?.includes('/auth/refresh')
    ) {
      original._retry = true;
      try {
        if (!refreshPromise) {
          const refreshToken = localStorage.getItem('sc_refresh_token');
          refreshPromise = axios
            .post(
              `${API_BASE_URL}/auth/refresh`,
              refreshToken ? { refreshToken } : {},
              { withCredentials: true }
            )
            .then((res) => {
              const nextAccess = res.data?.data?.accessToken as string | undefined;
              const nextRefresh = res.data?.data?.refreshToken as string | undefined;
              if (nextAccess) setAccessToken(nextAccess);
              if (nextRefresh) localStorage.setItem('sc_refresh_token', nextRefresh);
              return nextAccess ?? null;
            })
            .catch(() => {
              setAccessToken(null);
              localStorage.removeItem('sc_refresh_token');
              return null;
            })
            .finally(() => {
              refreshPromise = null;
            });
        }
        const token = await refreshPromise;
        if (token) {
          original.headers.Authorization = `Bearer ${token}`;
          return apiClient(original);
        }
      } catch {
        // ignore
      }
    }
    return Promise.reject(error);
  }
);

export function getErrorMessage(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const msg = err.response?.data?.message;
    if (typeof msg === 'string' && msg.trim().length > 0) return msg;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
