import { getI18n } from "@/lib/i18n/server";
import { I18nProvider, LanguageSwitcher } from "@/lib/i18n/provider";
import type { Metadata } from "next";
import "@/lib/server/env";
import { publicConfig } from "@/lib/config";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${publicConfig.schoolName} Admin`,
    template: `%s | ${publicConfig.schoolName} Admin`,
  },
  description:
    "School administration, teacher arrivals and classroom management.",
  robots: { index: false, follow: false },
  icons: {
    icon: {
      url: "/admin/branding/tab-icon.svg",
      type: "image/svg+xml",
      sizes: "any",
    },
    apple: "/admin/branding/good-hands-laos.jpg",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const { locale, t } = await getI18n();
  return (
    <html lang={locale}>
      <body>
        <I18nProvider initialLocale={locale}>
          <LanguageSwitcher />
          <a className="skip-link" href="#main-content">
            {t("Skip to content")}
          </a>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
