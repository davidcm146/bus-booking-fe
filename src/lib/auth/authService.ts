import type { AuthSession, LogInInput, SignUpInput, User } from "@/types/auth";
import { apiGet, apiLocale, languageHeaders, setStoredLocale, type Locale } from "@/lib/api/client";

export const DEMO_OPERATOR_PHONE = "+84900000010";
// Demo credential for the seeded operator user (not a real secret).
export const DEMO_OPERATOR_PASSWORD = "Password123!";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
const SESSION_KEY = "bus-booking:session";

export interface BackendUser {
  id: number;
  fullName?: string;
  name?: string;
  email?: string;
  phone?: string;
  role: string;
  language?: string;
}

// Backend flattens UserResponse + token: {id, fullName, email, phone, role, ...token}.
// fullName may be "" for phone-only accounts; phone may be "" for Google accounts.
export function toUser(data: BackendUser): User {
  const displayName = data.fullName || data.name || data.phone || data.email || "";
  if (data.role === "operator") {
    return {
      id: String(data.id),
      name: displayName,
      email: data.email ?? "",
      role: "operator",
      operatorId: "operator-1",
    } as const;
  }
  return {
    id: String(data.id),
    name: displayName,
    email: data.email ?? "",
    role: "customer",
    operatorId: null,
  } as const;
}

function mapUser(data: BackendUser): User {
  return toUser(data);
}

// Build a multipart/form-data body from field map (backend uses form binding).
function buildFormData(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

async function postAuth(path: string, fields: Record<string, string>): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/v1/auth${path}`, {
    method: "POST",
    headers: languageHeaders(),
    body: buildFormData(fields),
  });

  const json = await res.json();
  if (!res.ok || !json.success) {
    const msg = json.error?.message ?? "Request failed";
    throw new Error(msg);
  }

  const data = json.data;
  const user = mapUser(data);
  const session: AuthSession = { user, token: data.token };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  if (data.language === "vi" || data.language === "en") {
    setStoredLocale(data.language);
  }
  return session;
}

export async function signUp(input: SignUpInput): Promise<AuthSession> {
  return postAuth("/signup", { phone: input.phone, password: input.password, language: apiLocale() });
}

export async function logIn(input: LogInInput): Promise<AuthSession> {
  return postAuth("/login", { phone: input.phone, password: input.password });
}

const GOOGLE_STATE_KEY = "bus-booking:google-state";

export function loginWithGoogle() {
  const state = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  sessionStorage.setItem(GOOGLE_STATE_KEY, state);
  window.location.href = `${API_BASE}/api/v1/auth/google?state=${state}`;
}

export async function handleGoogleCallback(code: string, state: string | null): Promise<AuthSession> {
  // Only finish a sign-in that this tab started.
  if (!state || state !== sessionStorage.getItem(GOOGLE_STATE_KEY)) {
    throw new Error("Google sign-in could not be verified. Please try again.");
  }
  const res = await fetch(
    `${API_BASE}/api/v1/auth/google/callback?code=${encodeURIComponent(code)}`,
    { headers: languageHeaders() },
  );
  const json = await res.json();
  if (!res.ok || !json.success) {
    const msg = json.error?.message ?? "Google login failed";
    throw new Error(msg);
  }
  const data = json.data;
  const user = mapUser(data);
  const session: AuthSession = { user, token: data.token };
  sessionStorage.removeItem(GOOGLE_STATE_KEY);
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  if (data.language === "vi" || data.language === "en") {
    setStoredLocale(data.language);
  }
  return session;
}

export function getSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.token) return null;
    return parsed as AuthSession;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window !== "undefined") localStorage.removeItem(SESSION_KEY);
}

// Revalidate the stored token against GET /api/v1/auth/me.
export async function fetchMe(token: string): Promise<User> {
  const data = await apiGet<BackendUser>("/api/v1/auth/me", token);
  return toUser(data);
}

export function saveSession(session: AuthSession) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

// PUT /auth/me — persists the preferred language; the backend returns a fresh
// token carrying the new claim, which replaces the stored session token.
export async function updateMyLanguage(language: Locale, token: string): Promise<AuthSession> {
  const res = await fetch(`${API_BASE}/api/v1/auth/me`, {
    method: "PUT",
    headers: { ...languageHeaders(), Authorization: `Bearer ${token}` },
    body: buildFormData({ language }),
  });
  const json = await res.json();
  if (!res.ok || !json.success) {
    const msg = json.error?.message ?? "Request failed";
    throw new Error(msg);
  }
  const data = json.data;
  const session: AuthSession = { user: mapUser(data), token: data.token };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}
