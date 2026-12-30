"use client";
import { useI18n } from "@/lib/i18n/provider";

import Link from "next/link";
import { useCallback } from "react";

import { browserBusiness } from "@/lib/browser-business";
import { useLiveAttendance } from "@/features/attendance/use-live-attendance";
import type { DailyAttendance } from "@/features/attendance/contract";
import type { historyQuery } from "@/features/recovery/contract";
import { AttendanceRecords } from "./attendance-records";
import { publicConfig } from "@/lib/config";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TeacherPeriodReport } from "./teacher-period-report";

export function TeacherHistory({
  id,
  initial,
  query,
  name,
  code,
}: {
  id: string;
  initial: DailyAttendance[];
  query: ReturnType<typeof historyQuery>;
  name: string;
  code: string;
}) {
  const { t } = useI18n();
  const serialized = new URLSearchParams({
    from: query.from,
    to: query.to,
    limit: String(query.limit),
    offset: String(query.offset),
  }).toString();
  const load = useCallback(
    (signal: AbortSignal) =>
      browserBusiness<DailyAttendance[]>(
        `attendance/teachers/${id}?${serialized}`,
        { signal },
      ),
    [id, serialized],
  );
  const { data, error, refreshing, refresh, online } = useLiveAttendance(
    initial,
    load,
  );
  const path = `/admin/teachers/${id}/history`;
  const routePath = `/teachers/${id}/history`;
  const page = (offset: number) =>
    routePath +
    "?" +
    new URLSearchParams({
      ...query,
      limit: String(query.limit),
      offset: String(offset),
    });
  return (
    <>
      <Card className="mb-6">
        <form
          method="get"
          action={path}
          className="flex flex-wrap items-end gap-3"
        >
          <label className="grid gap-2 text-sm">
            {t("From")}
            <Input name="from" type="date" defaultValue={query.from} required />
          </label>
          <label className="grid gap-2 text-sm">
            {t("To")}
            <Input name="to" type="date" defaultValue={query.to} required />
          </label>
          <label className="grid gap-2 text-sm">
            {t("Rows per page")}
            <select
              name="limit"
              defaultValue={query.limit}
              className="min-h-11 rounded-lg border border-border bg-card px-3"
            >
              {[...new Set([10, 25, 50, 100, query.limit])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option value={n} key={n}>
                    {n}
                  </option>
                ))}
            </select>
          </label>
          <Button type="submit" variant="outline">
            {t("Find attendance records")}
          </Button>
          <Button
            variant="ghost"
            disabled={!online || refreshing}
            onClick={() => void refresh()}
          >
            {refreshing ? t("Refreshing…") : t("Refresh records")}
          </Button>
        </form>
        <p className="mt-4 text-xs leading-5 text-muted-foreground">
          {t(
            "Select up to 366 days. Only days with recorded arrivals appear; missing dates do not prove absence. Inactive teachers’ history remains available.",
          )}
        </p>
      </Card>
      {!online && (
        <p role="status" className="mb-5">
          {t("You’re offline. Showing the last loaded records.")}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-5 text-sm text-red-700">
          {t(error)} {t(" Showing the last loaded records; refresh to retry.")}
        </p>
      )}
      <Card>
        <p className="mb-5 text-sm text-muted-foreground">
          {t("Times use ")}
          {publicConfig.schoolTimezone}
          {t(
            ". Completed teaching minutes are returned by Go and exclude ongoing class time. Class counts include open classes. A dash means no recorded timestamp.",
          )}
        </p>
        <AttendanceRecords rows={data} history />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">
            {data.length} {t(" recorded days on this page.")}
          </p>
          <nav
            aria-label={t("Teacher history pagination")}
            className="flex gap-2"
          >
            {query.offset > 0 ? (
              <Button asChild variant="outline">
                <Link href={page(Math.max(0, query.offset - query.limit))}>
                  {t("Previous")}
                </Link>
              </Button>
            ) : (
              <Button disabled variant="outline">
                {t("Previous")}
              </Button>
            )}
            {data.length === query.limit ? (
              <Button asChild variant="outline">
                <Link href={page(query.offset + query.limit)}>{t("Next")}</Link>
              </Button>
            ) : (
              <Button disabled variant="outline">
                {t("Next")}
              </Button>
            )}
          </nav>
        </div>
      </Card>
      <TeacherPeriodReport
        key={`${id}:${query.from}:${query.to}`}
        id={id}
        name={name}
        code={code}
        from={query.from}
        to={query.to}
      />
    </>
  );
}
