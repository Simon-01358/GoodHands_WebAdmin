"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { authRequest, authMessage, leaveSession } from "./browser-auth";
export function SignOut() {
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
        {busy ? "Signing out…" : "Sign out"}
      </Button>
      {error && (
        <p role="alert" className="mt-2 max-w-xs text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
