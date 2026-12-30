"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { authRequest, authMessage, leaveSession } from "./browser-auth";
import { Button } from "@/components/ui/button";

export function SessionBoundary({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const [verified, setVerified] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    let timer: ReturnType<typeof setTimeout>;
    async function verify() {
      try {
        await authRequest("me");
        if (mounted) {
          setVerified(pathname);
          setError("");
          clearTimeout(timer);
          timer = setTimeout(() => leaveSession(), 30 * 60 * 1000);
        }
      } catch (e) {
        if (mounted) setError(authMessage(e));
      }
    }
    function focus() {
      if (document.visibilityState === "visible") void verify();
    }
    void verify();
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => {
      mounted = false;
      clearTimeout(timer);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [pathname, attempt]);
  // Hide private content until this navigation has a verified session. No periodic
  // heartbeat: background polling would keep idle sessions alive indefinitely.
  if (error)
    return (
      <main id="main-content" className="p-8">
        <h1 className="text-xl font-semibold">
          {t("Session check unavailable")}
        </h1>
        <p role="alert" className="my-4">
          {t(error)}
        </p>
        <Button onClick={() => setAttempt((n) => n + 1)}>
          {t("Try again")}
        </Button>
      </main>
    );
  if (verified !== pathname)
    return (
      <main id="main-content" className="p-8">
        <h1 className="text-xl font-semibold">{t("Checking your session")}</h1>
        <p role="status" className="mt-3">
          {t("Please wait…")}
        </p>
      </main>
    );
  return children;
}
