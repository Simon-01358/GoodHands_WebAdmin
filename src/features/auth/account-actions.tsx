"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { passwordValid } from "@/lib/auth-contract";
import { authRequest, authMessage, leaveSession } from "./browser-auth";

export function AccountActions({ email }: { email: string }) {
  const { t } = useI18n();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const current_password = String(data.get("current_password") ?? "");
    const new_password = String(data.get("new_password") ?? "");
    setMessage("");
    if (new_password !== data.get("confirm_password")) {
      setMessage("The new passwords do not match.");
      return;
    }
    if (!passwordValid(new_password)) {
      setMessage(
        "Use 15–128 characters without control characters, at most 512 bytes.",
      );
      return;
    }
    setBusy(true);
    try {
      const session = await authRequest("me");
      if (!session) return;
      await authRequest(
        "password",
        { current_password, new_password },
        session.csrf_token,
      );
      form.reset();
      leaveSession("password-changed");
    } catch (error) {
      setMessage(authMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <p className="text-sm">
        {t("Signed in as ")}
        <strong>{email}</strong>
      </p>
      <form
        method="post"
        onSubmit={change}
        className="mt-6 grid max-w-lg gap-4"
      >
        <h3 className="font-semibold">{t("Change password")}</h3>
        <label className="grid gap-2 text-sm">
          {t("Current password")}
          <Input
            name="current_password"
            type="password"
            autoComplete="current-password"
            required
            disabled={busy}
          />
        </label>
        <label className="grid gap-2 text-sm">
          {t("New password")}
          <Input
            name="new_password"
            type="password"
            autoComplete="new-password"
            required
            disabled={busy}
          />
        </label>
        <label className="grid gap-2 text-sm">
          {t("Confirm new password")}
          <Input
            name="confirm_password"
            type="password"
            autoComplete="new-password"
            required
            disabled={busy}
          />
        </label>
        <p className="text-xs text-muted-foreground">
          {t(
            "Use 15–128 characters, at most 512 bytes, without control characters. Spaces are preserved. Changing your password signs out all sessions.",
          )}
        </p>
        {message && (
          <p role="alert" className="text-sm text-red-700">
            {t(message)}
          </p>
        )}
        <Button type="submit" disabled={busy} className="w-fit">
          {busy ? t("Changing password…") : t("Change password")}
        </Button>
      </form>
    </>
  );
}
