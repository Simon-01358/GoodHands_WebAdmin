"use client";
import { useI18n } from "@/lib/i18n/provider";

import Link from "next/link";
import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { browserBusiness } from "@/lib/browser-business";
import { useLiveAttendance } from "@/features/attendance/use-live-attendance";
import type { DailyAttendance } from "@/features/attendance/contract";
import type { historyQuery } from "./contract";
import { CloseClass } from "./close-class";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
export function TeacherRecovery({
  id,
  initial,
  query,
}: {
  id: string;
  initial: DailyAttendance[];
  query: ReturnType<typeof historyQuery>;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [notice, setNotice] = useState("");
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
  const open = data.filter((row) => row.open_session_id);
  const path = `/admin/teachers/${id}/recovery`;
  const routePath = `/teachers/${id}/recovery`;
  const page = (offset: number) =>
    routePath +
    "?" +
    new URLSearchParams({
      ...query,
      limit: String(query.limit),
      offset: String(offset),
    });
  async function updated() {
    await refresh();
    router.refresh();
  }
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
            {t("Find recorded classes")}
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
          {t("You’re offline. Class closure is paused.")}
        </p>
      )}
      {error && (
        <p role="alert" className="mb-5 text-sm text-red-700">
          {t(error)} {t(" Refresh records before retrying a closure.")}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mb-5 rounded-lg border border-border bg-accent-soft p-4 text-sm"
        >
          {t(notice)}
        </p>
      )}
      <Card>
        <h2 className="text-lg font-semibold">
          {t("Open classes in these records")}
        </h2>
        {open.length ? (
          <ul className="mt-5 space-y-4">
            {open.map((row) => (
              <li
                key={row.open_session_id}
                className="rounded-xl border border-border p-5"
              >
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <p className="font-semibold">
                    {t("Attendance date ")}
                    {row.attendance_date}
                  </p>
                  <Badge>
                    {row.stale_open ? t("Stale open class") : t("Open class")}
                  </Badge>
                </div>
                {!error && (
                  <CloseClass
                    row={row}
                    onRefresh={updated}
                    onResult={setNotice}
                  />
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-sm text-muted-foreground">
            {t(
              "No open classes were found on this page of recorded days. Check another date range or page if the class started earlier.",
            )}
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">
            {data.length} {t(" recorded days on this page.")}
          </p>
          <nav
            aria-label={t("Recovery history pagination")}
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
    </>
  );
}
