"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { publicConfig } from "@/lib/config";
import { AuthError } from "@/lib/auth-contract";
import { schoolToday } from "@/lib/dates";
import { DateControls } from "@/features/attendance/date-controls";
import { attendanceRequest } from "@/features/attendance/browser-api";
import { useLiveAttendance } from "@/features/attendance/use-live-attendance";
import type { DailyAttendance } from "@/features/attendance/contract";
import { AttendanceRecords } from "./attendance-records";
export function DailyReport({
  initial,
  date,
  followToday,
}: {
  initial: DailyAttendance[];
  date: string;
  followToday: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const load = useCallback(
    (signal: AbortSignal) => {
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
  const { data, error, online, refreshing, refresh } = useLiveAttendance(
    initial,
    load,
  );
  return (
    <>
      <PageHeading
        eyebrow={t("Attendance reports")}
        title={t("Daily attendance")}
        description={t(
          "The currently active roster is shown, including for past dates. Inactive teachers remain available through teacher history.",
        )}
      />
      <Card className="mb-6">
        <DateControls date={date} path="/admin/reports/daily" />
        <p className="mt-4 text-sm text-muted-foreground">
          {t("Times use ")}
          {publicConfig.schoolTimezone}
          {t(
            ". Completed minutes come from Go and exclude ongoing class time. Class counts include open classes. A dash means no recorded timestamp.",
          )}
        </p>
        <Button
          className="mt-4"
          variant="outline"
          disabled={!online || refreshing}
          onClick={() => void refresh()}
        >
          {refreshing ? t("Refreshing…") : t("Refresh report")}
        </Button>
      </Card>
      {!online && (
        <p role="status" className="mb-5">
          {t("You’re offline. Showing the last loaded report.")}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-5 text-red-700">
          {t(error)} {t(" Showing the last loaded report; refresh to retry.")}
        </p>
      )}
      <p className="mb-4 text-sm text-muted-foreground">
        {data.length} {t(" currently active teachers · ")}
        {date}
      </p>
      <AttendanceRecords rows={data} />
    </>
  );
}
