export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export type Locale = "vi" | "en";
export const LOCALE_KEY = "bus-booking:locale";

function getCookieLocale(): Locale | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(new RegExp(`(^|;\\s*)(${LOCALE_KEY}|locale)=([^;]+)`));
  const val = match?.[3]?.slice(0, 2).toLowerCase();
  return val === "en" || val === "vi" ? val : null;
}

// The user's chosen locale wins; fall back to cookie, browser, then vi.
export function getLocale(): Locale {
  if (typeof window === "undefined") return "vi";
  const stored = localStorage.getItem(LOCALE_KEY);
  if (stored === "vi" || stored === "en") return stored;
  const cookieLocale = getCookieLocale();
  if (cookieLocale) return cookieLocale;
  return navigator.language.slice(0, 2).toLowerCase() === "en" ? "en" : "vi";
}

export function setStoredLocale(locale: Locale) {
  if (typeof window !== "undefined") {
    localStorage.setItem(LOCALE_KEY, locale);
    document.cookie = `${LOCALE_KEY}=${locale}; path=/; max-age=31536000; SameSite=Lax`;
  }
}

// Two-letter locale for the backend i18n middleware (reads Accept-Language).
export function apiLocale(): string {
  return getLocale();
}

export function languageHeaders(): Record<string, string> {
  return { "Accept-Language": apiLocale() };
}

// GET a backend envelope ({success, data, error}) and unwrap data or throw.
export async function apiGet<T>(path: string, token?: string): Promise<T> {
  return (await apiGetEnvelope<T>(path, token)).data;
}

export async function apiGetEnvelope<T>(path: string, token?: string): Promise<{
  data: T;
  meta?: { total: number; page: number; limit: number };
}> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...languageHeaders(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    const err = new Error(json.error?.message ?? "Request failed");
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return json;
}

// POST a backend envelope ({success, data, error}) with JSON body and unwrap data or throw.
export async function apiPost<T>(path: string, body: unknown, token?: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...languageHeaders(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.success) {
    const err = new Error(json.error?.message ?? "Request failed");
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  return json.data as T;
}
