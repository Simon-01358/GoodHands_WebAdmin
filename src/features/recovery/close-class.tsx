"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useRouter } from "next/navigation";
import { AuthError } from "@/lib/auth-contract";
import { browserBusiness } from "@/lib/browser-business";
import { authMessage } from "@/features/auth/browser-auth";
import {
  rejectionBody,
  type DailyAttendance,
} from "@/features/attendance/contract";
import { publishAttendanceChange } from "@/features/attendance/browser-api";
import { useOnline } from "@/features/attendance/use-live-attendance";
import { schoolTimestamp } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import type { ClassSession } from "./contract";
export function CloseClass({
  row,
  onRefresh,
  onResult,
}: {
  row: DailyAttendance;
  onRefresh?: () => void | Promise<unknown>;
  onResult?: (message: string) => void;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [closed, setClosed] = useState<ClassSession | null>(null);
  const [blocked, setBlocked] = useState(false);
  async function submit() {
    if (!row.open_session_id || busy || !online || blocked) return;
    setError("");
    let body;
    try {
      body = rejectionBody({ reason });
    } catch (e) {
      setError(authMessage(e));
      return;
    }
    setBusy(true);
    try {
      const session = await browserBusiness<ClassSession>(
        `admin/sessions/${row.open_session_id}/end`,
        { method: "POST", body },
      );
      if (session.teacher_id !== row.teacher_id)
        throw new AuthError(
          502,
          "UPSTREAM_INVALID",
          "The class response did not match this teacher. Refresh the records.",
        );
      onResult?.(
        `Closed class in ${session.room} (recorded room code) at ${schoolTimestamp(session.ended_at, locale)}. Original start: ${schoolTimestamp(session.started_at, locale)}.`,
      );
      setClosed(session);
      setOpen(false);
      publishAttendanceChange();
      router.refresh();
    } catch (e) {
      const message =
        e instanceof AuthError && [400, 403, 404, 409].includes(e.status)
          ? e.message
          : `${authMessage(e)} The closure may already have been saved. Refresh records before trying again.`;
      setError(message);
      onResult?.(message);
      if (e instanceof AuthError && [404, 409].includes(e.status))
        setBlocked(true);
    } finally {
      await onRefresh?.();
      setBusy(false);
    }
  }
  if (closed)
    return (
      <p role="status" className="mt-2 text-sm text-primary">
        {t("Closed class in ")}
        {closed.room} {t(" (recorded room code) at")}{" "}
        {schoolTimestamp(closed.ended_at, locale)}
        {t(". Original start:")} {schoolTimestamp(closed.started_at, locale)}.
      </p>
    );
  if (!row.open_session_id) return null;
  return (
    <Dialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!busy) {
          setOpen(value);
          if (value) {
            setReason("");
            setError("");
            setBlocked(false);
          }
        }
      }}
    >
      <Dialog.Trigger asChild>
        <Button variant="outline" disabled={!online || busy}>
          {t("Close open class")}
        </Button>
      </Dialog.Trigger>
      <Modal
        title={t("Close this open class?")}
        description={t(
          "{0} · recorded attendance date {1}. The class will end at the server’s current time. This does not backdate the closure or reactivate the teacher.",
          { "0": row.full_name, "1": row.attendance_date },
        )}
        busy={busy}
      >
        <p className="mt-3 break-all text-xs text-muted-foreground">
          {t("Class ID: ")}
          {row.open_session_id}
        </p>
        <form
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
          className="mt-5 grid gap-4"
        >
          <label
            htmlFor={`close-reason-${row.open_session_id}`}
            className="text-sm"
          >
            {t("Closure reason")}
          </label>
          <textarea
            id={`close-reason-${row.open_session_id}`}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            required
            disabled={busy}
            rows={4}
            className="w-full rounded-lg border border-border bg-card px-3 py-2"
          />
          <p className="text-xs text-muted-foreground">
            {t(
              "Required, 1–1000 characters. The reason and admin identity are recorded by the backend.",
            )}
          </p>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {t(error)}
            </p>
          )}
          {!online && (
            <p role="status" className="text-sm">
              {t("Reconnect before closing a class.")}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button type="submit" disabled={busy || !online || blocked}>
              {busy ? t("Closing…") : t("Confirm class closure")}
            </Button>
            <Dialog.Close asChild>
              <Button variant="outline" disabled={busy}>
                {t("Cancel")}
              </Button>
            </Dialog.Close>
          </div>
        </form>
      </Modal>
    </Dialog.Root>
  );
}
