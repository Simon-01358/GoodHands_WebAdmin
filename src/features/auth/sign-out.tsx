"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authRequest, authMessage, leaveSession } from "./browser-auth";
export function SignOut() {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    setBusy(true);
    setError("");
    try {
      const session = await authRequest("me");
      if (session) {
        await authRequest("logout", undefined, session.csrf_token);
        leaveSession("signed-out");
      }
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <Button variant="outline" disabled={busy} onClick={signOut}>
        {busy ? t("Signing out…") : t("Sign out")}
      </Button>
      {error && (
        <p role="alert" className="mt-2 max-w-xs text-xs text-red-700">
          {t(error)}
        </p>
      )}
    </div>
  );
}
