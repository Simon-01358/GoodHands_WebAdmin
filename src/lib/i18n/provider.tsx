"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { createTranslator, languageCookie, type Locale } from "./messages";

type LanguageContext = {
  locale: Locale;
  t: ReturnType<typeof createTranslator>;
  setLocale: (locale: Locale) => void;
};
const Context = createContext<LanguageContext | null>(null);

export function I18nProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, updateLocale] = useState(initialLocale);
  const router = useRouter();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const context = useMemo(
    () => ({
      locale,
      t: createTranslator(locale),
      setLocale(next: Locale) {
        updateLocale(next);
        document.cookie =
          languageCookie +
          "=" +
          next +
          "; Path=/; Max-Age=31536000; SameSite=Lax" +
          (window.location.protocol === "https:" ? "; Secure" : "");
        router.refresh();
      },
    }),
    [locale, router],
  );
  return <Context.Provider value={context}>{children}</Context.Provider>;
}
export function useI18n() {
  const context = useContext(Context);
  if (!context) throw new Error("Language provider is required");
  return context;
}
export function LanguageSwitcher() {
  const { locale, setLocale, t } = useI18n();
  return (
    <nav className="language-switcher" aria-label={t("Language preferences")}>
      <label htmlFor="goodhands-language">{t("Language")}</label>
      <select
        id="goodhands-language"
        value={locale}
        onChange={(event) =>
          setLocale(event.target.value === "lo" ? "lo" : "en")
        }
      >
        <option value="en" lang="en">
          English
        </option>
        <option value="lo" lang="lo">
          ພາສາລາວ
        </option>
      </select>
    </nav>
  );
}
