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

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
