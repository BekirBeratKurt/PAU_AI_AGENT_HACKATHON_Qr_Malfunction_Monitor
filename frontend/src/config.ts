import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Varsayılan bağlantı ayarları.
 * Arkadaşın backend'i HTTPS tüneline açınca uygulama içindeki "Bağlantı Ayarı"
 * penceresinden veya buradaki sabitlerden canlı moda geçebilirsin.
 */
export const DEFAULT_USE_MOCK = true;
export const DEFAULT_API_BASE_URL = '';

const SETTINGS_STORAGE_KEY = 'kampus_qr_connection_settings_v1';

export interface ConnectionSettings {
  useMock: boolean;
  apiBaseUrl: string;
}

let cachedSettings: ConnectionSettings = {
  useMock: DEFAULT_USE_MOCK,
  apiBaseUrl: DEFAULT_API_BASE_URL,
};

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export async function loadConnectionSettings(): Promise<ConnectionSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return cachedSettings;
    }
    const parsed = JSON.parse(raw) as Partial<ConnectionSettings>;
    cachedSettings = {
      useMock: typeof parsed.useMock === 'boolean' ? parsed.useMock : DEFAULT_USE_MOCK,
      apiBaseUrl: typeof parsed.apiBaseUrl === 'string' ? normalizeBaseUrl(parsed.apiBaseUrl) : DEFAULT_API_BASE_URL,
    };
    return cachedSettings;
  } catch {
    return cachedSettings;
  }
}

export async function saveConnectionSettings(next: ConnectionSettings): Promise<ConnectionSettings> {
  cachedSettings = {
    useMock: next.useMock,
    apiBaseUrl: normalizeBaseUrl(next.apiBaseUrl),
  };
  await AsyncStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(cachedSettings));
  return cachedSettings;
}

export function getCachedConnectionSettings(): ConnectionSettings {
  return cachedSettings;
}

export function resolveImageUrl(path: string | null | undefined): string | null {
  if (!path) {
    return null;
  }
  if (
    path.startsWith('http://') ||
    path.startsWith('https://') ||
    path.startsWith('file://') ||
    path.startsWith('data:') ||
    path.startsWith('mock://')
  ) {
    return path;
  }
  const base = normalizeBaseUrl(cachedSettings.apiBaseUrl);
  if (!base) {
    return path;
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${base}${normalizedPath}`;
}
