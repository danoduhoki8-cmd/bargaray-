const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '';

export const API_BASE_URL = rawBaseUrl.trim().replace(/\/+$/, '');

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return API_BASE_URL ? `${API_BASE_URL}${normalizedPath}` : normalizedPath;
}
