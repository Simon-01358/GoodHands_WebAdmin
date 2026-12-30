"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { classroomBody, type Classroom } from "./contract";
import { BusinessError } from "@/lib/business-error";
import { browserBusiness } from "@/lib/browser-business";
import { authMessage } from "@/features/auth/browser-auth";
import { useOnline } from "@/features/attendance/use-live-attendance";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
export function CreateClassroom() {
  const { t } = useI18n();
  const router = useRouter();
  const online = useOnline();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!online || busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    setField("");
    try {
      const body = classroomBody(Object.fromEntries(new FormData(form)));
      const room = await browserBusiness<Classroom>("admin/classrooms", {
        method: "POST",
        body,
      });
      router.replace(`//classrooms/${room.id}`);
      router.refresh();
    } catch (error) {
      setError(authMessage(error));
      if (error instanceof BusinessError) {
        setField(error.field ?? "");
        form
          .querySelector<HTMLInputElement>(
            `[name="${error.field === "name" ? "name" : "code"}"]`,
          )
          ?.focus();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="grid max-w-xl gap-5">
      {!online && (
        <p role="status">{t("You’re offline. Reconnect to save.")}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {t(error)}
        </p>
      )}
      <label className="grid gap-2 text-sm">
        {t("Classroom code")}
        <Input
          name="code"
          required
          disabled={busy}
          aria-invalid={field === "code" || undefined}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        {t("Unique code, 1–32 letters, digits, dots, underscores or hyphens.")}
      </p>
      <label className="grid gap-2 text-sm">
        {t("Classroom name (optional)")}
        <Input
          name="name"
          disabled={busy}
          aria-invalid={field === "name" || undefined}
        />
      </label>
      <p className="text-xs text-muted-foreground">
        {t("Up to 100 characters. New classrooms start active.")}
      </p>
      <div className="mt-2 flex gap-3">
        <Button type="submit" disabled={busy || !online}>
          {busy ? t("Creating…") : t("Save classroom")}
        </Button>
        <Button asChild variant="outline">
          <Link href="/classrooms">{t("Cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
