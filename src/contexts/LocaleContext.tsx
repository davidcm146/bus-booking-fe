"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { getLocale, setStoredLocale, type Locale } from "@/lib/api/client";
import { getSession, updateMyLanguage } from "@/lib/auth/authService";
import { translations, type TranslationKey } from "@/lib/i18n/translations";

interface LocaleContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: TranslationKey, params?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);

export function LocaleProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("vi");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const l = getLocale();
      setLocaleState(l);
      document.documentElement.lang = l;
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    setStoredLocale(next);
    document.documentElement.lang = next;
    // Persist to the account when logged in; the response carries a fresh
    // token whose language claim matches. Ignore failure: the choice still
    // applies locally and re-syncs on the next change or login.
    const session = getSession();
    if (session?.token) {
      updateMyLanguage(next, session.token).catch(() => {});
    }
  }, []);

  const t = useCallback(
    (key: TranslationKey, params?: Record<string, string | number>): string => {
      const dict = translations[locale] || translations.vi;
      let text = (dict as Record<string, string>)[key] ?? (translations.vi as Record<string, string>)[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          text = text.replace(new RegExp(`\\{${k}\\}`, "g"), String(v));
        }
      }
      return text;
    },
    [locale]
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return (
    <LocaleContext.Provider value={value}>
      {children}
    </LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
}
