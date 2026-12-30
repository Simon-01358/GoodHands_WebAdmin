"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Users, Clock3, CheckCheck, BookOpen, ArrowRight } from "lucide-react";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AuthError } from "@/lib/auth-contract";
import { schoolToday, schoolTimestamp } from "@/lib/dates";
import { attendanceRequest } from "./browser-api";
import { useLiveAttendance } from "./use-live-attendance";
import { attendanceSummary, type DailyAttendance } from "./contract";
import { CloseClass } from "@/features/recovery/close-class";
import { DateControls } from "./date-controls";
export function Dashboard({
  initial,
  date,
  followToday,
}: {
  initial: DailyAttendance[];
  date: string;
  followToday: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();
  const [recoveryNotice, setRecoveryNotice] = useState("");
  const load = useCallback(
    async (signal: AbortSignal) => {
      if (followToday && schoolToday() !== date) {
        router.refresh();
        throw new AuthError(
          409,
          "SCHOOL_DAY_CHANGED",
          "A new school day has started. Refreshing today’s view.",
        );
      }
      return attendanceRequest<DailyAttendance[]>(
        `attendance/daily?date=${date}`,
        { signal },
      );
    },
    [date, followToday, router],
  );
  const { data, error, refreshing, refresh, online } = useLiveAttendance(
    initial,
    load,
  );
  const summary = attendanceSummary(data);
  const queue = `/arrivals?date=${date}&status=pending`;
  return (
    <>
      <PageHeading
        eyebrow={t("Your school, at a glance")}
        title={t("School overview")}
        description={t(
          "Live attendance for the selected school date, using the currently active teacher roster.",
        )}
        action={
          <Button
            variant="outline"
            disabled={!online || refreshing}
            onClick={() => void refresh()}
          >
            {refreshing ? "Refreshing…" : "Refresh overview"}
          </Button>
        }
      />
      <Card className="mb-6">
        <DateControls date={date} path="/admin" />
      </Card>
      {!online && (
        <p role="status" className="mb-5 rounded-lg bg-muted p-4 text-sm">
          {t(
            "You’re offline. Showing the last loaded attendance. Reconnect to refresh.",
          )}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {t(error)} {t(" The figures below may be out of date.")}
        </p>
      )}
      <section className="mb-7 rounded-2xl bg-linear-to-br from-hero via-primary to-[#00769f] p-6 text-white sm:p-8">
        <p className="text-xs font-semibold tracking-[0.14em] text-hero-muted uppercase">
          {t("Good Hands Laos · ")}
          {date}
        </p>
        <h2 className="mt-3 text-2xl font-semibold">
          {t("A clear view of your school day")}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-hero-muted">
          {t(
            "Review arrival requests, verify teachers are at school, and keep teaching activity visible.",
          )}
        </p>
        <Button
          asChild
          variant="outline"
          className="mt-5 border-transparent text-primary"
        >
          <Link href={queue}>
            {t("Review pending arrivals ")}
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </Button>
      </section>
      <div className="mb-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Active teachers", value: summary.teachers, icon: Users },
          { label: "Pending arrivals", value: summary.pending, icon: Clock3 },
          {
            label: "Confirmed arrivals",
            value: summary.confirmed,
            icon: CheckCheck,
          },
          { label: "Open classes", value: summary.open, icon: BookOpen },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label}>
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-muted-foreground">
                {t(label)}
              </h2>
              <Icon size={19} className="text-primary" aria-hidden="true" />
            </div>
            <p
              className="mt-5 text-3xl font-semibold"
              data-testid={`summary-${label.toLowerCase().replaceAll(" ", "-")}`}
            >
              {value}
            </p>
          </Card>
        ))}
      </div>
      {summary.stale > 0 && (
        <Card className="mb-6 border-amber-300 bg-amber-50">
          <h2 className="font-semibold text-amber-950">
            {summary.stale} {t(" stale open")}{" "}
            {summary.stale === 1 ? t("class") : t("classes")}
          </h2>
          <p className="mt-2 text-sm text-amber-950">
            {t(
              "These classes have been open for more than eight hours. They stay open until explicitly closed; review the teacher’s records for recovery.",
            )}
          </p>
        </Card>
      )}
      {recoveryNotice && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-border bg-accent-soft p-4 text-sm"
        >
          {recoveryNotice}
        </p>
      )}
      {data.some((row) => row.open_session_id) && (
        <Card className="mb-6">
          <h2 className="text-lg font-semibold">
            {t("Open classes on this report")}
          </h2>
          <ul className="mt-4 divide-y divide-border">
            {data
              .filter((row) => row.open_session_id)
              .map((row) => (
                <li
                  key={row.open_session_id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div>
                    <p className="font-semibold">{row.full_name}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {t("Recorded date ")}
                      {row.attendance_date} ·{" "}
                      {row.stale_open ? t("Stale") : t("Open")}
                    </p>
                  </div>
                  <CloseClass
                    row={row}
                    onRefresh={refresh}
                    onResult={setRecoveryNotice}
                  />
                </li>
              ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">
            {t(
              "For inactive teachers or older classes, open the teacher profile and choose Recover open class.",
            )}
          </p>
        </Card>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">
              {t("Attendance snapshot")}
            </h2>
            <Badge>{date}</Badge>
          </div>
          {!data.length ? (
            <p className="py-8 text-sm text-muted-foreground">
              {t("No active teachers to report. Register a teacher to begin.")}
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {data.slice(0, 6).map((row) => (
                <li
                  key={row.teacher_id}
                  className="flex flex-wrap items-center justify-between gap-3 py-4"
                >
                  <div className="min-w-0">
                    <Link
                      href={`/teachers/${row.teacher_id}`}
                      className="inline-flex min-h-11 items-center font-semibold text-primary"
                    >
                      {row.full_name}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {row.employee_code} {t(" · Arrived")}{" "}
                      {schoolTimestamp(row.arrived_at, locale)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{t(row.arrival_status ?? "No arrival")}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {row.total_room_minutes} {t(" min")}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            {t(
              "Showing up to six teachers. Reports use the roster active now, including for past dates. Completed teaching minutes exclude open classes.",
            )}
          </p>
          <Button asChild variant="outline" className="mt-5">
            <Link href={`/reports/daily?date=${date}`}>
              {t("Daily report")}
            </Link>
          </Button>
        </Card>
        <Card className="bg-accent-soft">
          <h2 className="text-lg font-semibold">{t("Selected-date totals")}</h2>
          <dl className="mt-5 space-y-5">
            {[
              { label: "No arrival recorded", value: summary.noArrival },
              { label: "Rejected arrivals", value: summary.rejected },
              { label: "Completed teaching minutes", value: summary.minutes },
            ].map((item) => (
              <div
                key={item.label}
                className="flex items-start justify-between gap-4 text-sm"
              >
                <dt className="text-muted-foreground">{t(item.label)}</dt>
                <dd className="font-semibold">{item.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-6 text-xs leading-5 text-muted-foreground">
            {t(
              "Totals come from the school attendance report. The screen refreshes every 15 seconds while visible and online.",
            )}
          </p>
          <Button asChild variant="outline" className="mt-6 w-full">
            <Link href="/teachers">{t("Manage teachers")}</Link>
          </Button>
        </Card>
      </div>
    </>
  );
}
