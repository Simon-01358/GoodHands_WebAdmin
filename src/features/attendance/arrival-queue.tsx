"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AuthError } from "@/lib/auth-contract";
import { publicConfig } from "@/lib/config";
import { schoolToday, schoolTimestamp } from "@/lib/dates";
import { authMessage } from "@/features/auth/browser-auth";
import { teacherRequest } from "@/features/teachers/browser-api";
import type { Teacher } from "@/features/teachers/contract";
import { attendanceRequest, publishAttendanceChange } from "./browser-api";
import { useLiveAttendance } from "./use-live-attendance";
import {
  enrichArrivals,
  rejectionBody,
  type Arrival,
  type QueueRow,
  type TeacherName,
  type ArrivalStatus,
} from "./contract";
import { DateControls } from "./date-controls";
export function ArrivalQueue({
  initial,
  date,
  status,
  followToday,
}: {
  initial: QueueRow[];
  date: string;
  status: ArrivalStatus;
  followToday: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const names = useRef(
    new Map<string, TeacherName>(
      initial
        .filter((row) => row.teacher)
        .map((row) => [row.teacher_id, row.teacher!]),
    ),
  );
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (followToday && schoolToday() !== date) {
        router.refresh();
        throw new AuthError(
          409,
          "SCHOOL_DAY_CHANGED",
          "A new school day has started. Refreshing today’s queue.",
        );
      }
      const rows = await attendanceRequest<Arrival[]>(
        `admin/arrivals?date=${date}&status=${status}`,
        { signal },
      );
      return enrichArrivals(rows, async (id) => {
        const cached = names.current.get(id);
        if (cached) return cached;
        const teacher = await teacherRequest<Teacher>(`teachers/${id}`, {
          signal,
        });
        const name = {
          id: teacher.id,
          full_name: teacher.full_name,
          employee_code: teacher.employee_code,
        };
        if (!signal.aborted) {
          if (names.current.size >= 500) names.current.clear();
          names.current.set(id, name);
        }
        return name;
      });
    },
    [date, status, followToday, router],
  );
  const { data, error, refreshing, refresh, online } = useLiveAttendance(
    initial,
    load,
  );
  const [selected, setSelected] = useState<{
    row: QueueRow;
    decision: "confirm" | "reject";
  } | null>(null);
  const [verified, setVerified] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const changed =
    selected &&
    !data.some((row) => row.id === selected.row.id && row.status === "pending");
  function open(row: QueueRow, decision: "confirm" | "reject") {
    setSelected({ row, decision });
    setVerified(false);
    setReason("");
    setActionError("");
  }
  async function decide() {
    if (!selected || changed || !online || error || saving) return;
    if (followToday && schoolToday() !== date) {
      setActionError(
        "The school date changed. Review the refreshed queue before deciding.",
      );
      void refresh();
      return;
    }
    const decision = selected;
    setActionError("");
    let body: unknown;
    try {
      if (decision.decision === "confirm" && !verified) return;
      if (decision.decision === "reject") body = rejectionBody({ reason });
    } catch (e) {
      setActionError(authMessage(e));
      return;
    }
    setSaving(true);
    try {
      const updated = await attendanceRequest<Arrival>(
        `admin/arrivals/${decision.row.id}/${decision.decision}`,
        { mutation: true, body },
      );
      setNotice(
        `Arrival ${updated.status} for ${decision.row.teacher?.full_name ?? "the selected teacher"} at ${schoolTimestamp(updated.confirmed_at ?? updated.rejected_at, locale)}.`,
      );
      setSelected(null);
      publishAttendanceChange();
      router.refresh();
    } catch (e) {
      setActionError(
        e instanceof AuthError && e.status === 409
          ? `${e.message} The queue has been refreshed.`
          : e instanceof AuthError && [400, 403, 404].includes(e.status)
            ? e.message
            : `${authMessage(e)} Check the refreshed queue before retrying; the decision may already have been saved.`,
      );
    } finally {
      await refresh();
      setSaving(false);
    }
  }
  return (
    <>
      <PageHeading
        eyebrow={t("Arrival approvals")}
        title={t("Arrivals")}
        description={t(
          "Review arrival requests and verify each teacher is physically at school before confirming.",
        )}
        action={
          <Button
            variant="outline"
            disabled={!online || refreshing || saving}
            onClick={() => void refresh()}
          >
            {refreshing ? "Refreshing…" : "Refresh queue"}
          </Button>
        }
      />
      <Card className="mb-6">
        <DateControls date={date} status={status} path="/admin/arrivals" />
      </Card>
      {notice && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-border bg-accent-soft p-4 text-sm"
        >
          {t(notice)}
        </p>
      )}
      {!online && (
        <p role="status" className="mb-5 rounded-lg bg-muted p-4 text-sm">
          {t(
            "You’re offline. Decisions are paused. Reconnect and refresh the queue before continuing.",
          )}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {t(error)}{" "}
          {t(
            " Showing the last loaded queue; decisions are paused until it refreshes.",
          )}
        </p>
      )}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm">
        <h2 className="font-semibold">
          {status[0].toUpperCase() + status.slice(1)} {t(" arrivals · ")}
          {data.length}
        </h2>
        <p className="text-xs text-muted-foreground">
          {t("Refreshes every 15 seconds while visible and online")}
        </p>
      </div>
      {!data.length ? (
        <Card className="py-12 text-center">
          <h3 className="text-lg font-semibold">
            {t("No ")}
            {status} {t(" arrivals")}
          </h3>
          <p className="mt-3 text-sm text-muted-foreground">
            {status === "pending"
              ? t("No arrival requests are waiting for approval on this date.")
              : t("Choose another date or status to review other arrivals.")}
          </p>
        </Card>
      ) : (
        <ul className="grid gap-4 xl:grid-cols-2">
          {data.map((row) => (
            <li key={row.id}>
              <Card className="h-full">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-lg font-semibold">
                      {row.teacher?.full_name ??
                        t("Teacher profile unavailable")}
                    </h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {row.teacher?.employee_code ??
                        t("Teacher ID: {0}", { "0": row.teacher_id })}
                    </p>
                  </div>
                  <Badge>{row.status}</Badge>
                </div>
                <dl className="mt-5 grid gap-3 text-sm">
                  <div>
                    <dt className="text-xs text-muted-foreground">
                      {t("Arrival time (")}
                      {publicConfig.schoolTimezone})
                    </dt>
                    <dd className="mt-1">
                      {schoolTimestamp(row.arrived_at, locale)}
                    </dd>
                  </div>
                  {row.status !== "pending" && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("Decision time")}
                      </dt>
                      <dd className="mt-1">
                        {schoolTimestamp(
                          row.confirmed_at ?? row.rejected_at,
                          locale,
                        )}
                      </dd>
                    </div>
                  )}
                  {row.reject_reason && (
                    <div>
                      <dt className="text-xs text-muted-foreground">
                        {t("Rejection reason")}
                      </dt>
                      <dd className="mt-1 whitespace-pre-wrap break-words">
                        {row.reject_reason}
                      </dd>
                    </div>
                  )}
                </dl>
                {!row.teacher && (
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    {t(
                      "Couldn’t load this teacher’s profile. Refresh to retry. Confirmation is disabled until the teacher can be identified.",
                    )}
                  </p>
                )}
                <div className="mt-5 flex flex-wrap gap-3">
                  <Button asChild variant="ghost">
                    <Link prefetch={false} href={`/teachers/${row.teacher_id}`}>
                      {t("View teacher profile")}
                    </Link>
                  </Button>
                  {row.status === "pending" && (
                    <>
                      <Button
                        disabled={
                          !row.teacher ||
                          !online ||
                          !!error ||
                          saving ||
                          refreshing
                        }
                        onClick={() => open(row, "confirm")}
                        aria-label={t("Confirm arrival for {0}", {
                          "0": row.teacher?.full_name ?? row.teacher_id,
                        })}
                      >
                        {t("Confirm arrival")}
                      </Button>
                      <Button
                        variant="outline"
                        disabled={!online || !!error || saving || refreshing}
                        onClick={() => open(row, "reject")}
                        aria-label={t("Reject arrival for {0}", {
                          "0": row.teacher?.full_name ?? row.teacher_id,
                        })}
                      >
                        {t("Reject arrival")}
                      </Button>
                    </>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <Dialog.Root
        open={!!selected}
        onOpenChange={(value) => {
          if (!value && !saving) {
            setSelected(null);
            setActionError("");
          }
        }}
      >
        {selected && (
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
            <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-card p-6 shadow-xl">
              <Dialog.Title className="pr-8 text-xl font-semibold">
                {selected.decision === "confirm"
                  ? t("Confirm arrival")
                  : t("Reject arrival")}
              </Dialog.Title>
              <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
                {selected.row.teacher?.full_name ?? selected.row.teacher_id}{" "}
                {t(" · Arrived ")}
                {schoolTimestamp(selected.row.arrived_at, locale)}.{" "}
                {selected.decision === "confirm"
                  ? t(
                      "Only confirm after verifying this teacher is physically at school.",
                    )
                  : t(
                      "Give a clear reason. The teacher can submit another request later.",
                    )}
              </Dialog.Description>
              <form
                method="post"
                onSubmit={(e) => {
                  e.preventDefault();
                  void decide();
                }}
                className="mt-5 space-y-4"
              >
                {selected.decision === "confirm" ? (
                  <label className="flex items-start gap-3 text-sm leading-6">
                    <input
                      type="checkbox"
                      checked={verified}
                      onChange={(e) => setVerified(e.target.checked)}
                      disabled={saving}
                      className="mt-1 size-5 shrink-0 accent-primary"
                    />
                    {t("I have physically verified this teacher is at school.")}
                  </label>
                ) : (
                  <div className="grid gap-2 text-sm">
                    <label htmlFor="rejection-reason">
                      {t("Rejection reason")}
                    </label>
                    <textarea
                      id="rejection-reason"
                      name="reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      required
                      disabled={saving}
                      rows={4}
                      aria-describedby="reason-hint"
                      className="w-full rounded-lg border border-border bg-card px-3 py-2"
                    />
                    <span
                      id="reason-hint"
                      className="text-xs text-muted-foreground"
                    >
                      {t("Required, 1–1000 characters.")}
                    </span>
                  </div>
                )}
                {changed && (
                  <p role="status" className="text-sm text-muted-foreground">
                    {t(
                      "This arrival is no longer pending in the refreshed queue. Another administrator may have handled it.",
                    )}
                  </p>
                )}
                {actionError && (
                  <p role="alert" className="text-sm text-red-700">
                    {t(actionError)}
                  </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <Button
                    type="submit"
                    disabled={
                      saving ||
                      !!changed ||
                      !online ||
                      !!error ||
                      (selected.decision === "confirm" && !verified)
                    }
                  >
                    {saving
                      ? t("Saving…")
                      : selected.decision === "confirm"
                        ? t("Confirm verified arrival")
                        : t("Reject with reason")}
                  </Button>
                  <Dialog.Close asChild>
                    <Button variant="outline" disabled={saving}>
                      {t("Cancel")}
                    </Button>
                  </Dialog.Close>
                </div>
              </form>
              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  className="absolute top-3 right-3 px-2"
                  aria-label={t("Close dialog")}
                  disabled={saving}
                >
                  <X size={20} />
                </Button>
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </Dialog.Root>
    </>
  );
}
