"use client";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import type { DailyAttendance } from "@/features/attendance/contract";
import { schoolTimestamp } from "@/lib/dates";
import { Badge } from "@/components/ui/badge";

export function AttendanceRecords({
  rows,
  history = false,
}: {
  rows: DailyAttendance[];
  history?: boolean;
}) {
  const { t, locale } = useI18n();
  if (!rows.length)
    return (
      <p className="py-6 text-sm text-muted-foreground">
        {history
          ? t(
              "No recorded days on this page. Missing dates do not prove absence.",
            )
          : t("No currently active teachers in this report.")}
      </p>
    );
  return (
    <>
      <div className="hidden lg:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">
            {history
              ? t("Recorded attendance days")
              : t("Daily attendance records")}
          </caption>
          <thead>
            <tr>
              {[
                history ? "Date" : "Teacher",
                "Arrival / confirmation",
                "Class timestamps",
                "Teaching totals",
                "Class state",
              ].map((label) => (
                <th
                  scope="col"
                  key={label}
                  className="border-b border-border p-3 font-semibold"
                >
                  {t(label)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.teacher_id}:${row.attendance_date}`}
                className="align-top"
              >
                <th
                  scope="row"
                  className="border-b border-border p-3 font-medium"
                >
                  {history ? (
                    row.attendance_date
                  ) : (
                    <Link
                      className="underline underline-offset-4"
                      href={`/teachers/${row.teacher_id}/history?from=${row.attendance_date}&to=${row.attendance_date}`}
                    >
                      {row.full_name}
                    </Link>
                  )}
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {row.employee_code}
                  </span>
                </th>
                <td className="border-b border-border p-3">
                  <Badge>{t(row.arrival_status ?? "No arrival")}</Badge>
                  <span className="mt-2 block">
                    {t("Arrived: ")}
                    {schoolTimestamp(row.arrived_at, locale)}
                  </span>
                  <span className="mt-1 block">
                    {t("Confirmed: ")}
                    {schoolTimestamp(row.confirmed_at, locale)}
                  </span>
                </td>
                <td className="border-b border-border p-3">
                  {t("First start: ")}
                  {schoolTimestamp(row.first_session_started_at, locale)}
                  <span className="mt-1 block">
                    {t("Last end: ")}
                    {schoolTimestamp(row.last_session_ended_at, locale)}
                  </span>
                </td>
                <td className="border-b border-border p-3">
                  {row.sessions_count} {t(" classes")}
                  <span className="mt-1 block">
                    {row.total_room_minutes} {t(" completed minutes")}
                  </span>
                </td>
                <td className="border-b border-border p-3">
                  {row.open_session_id ? (
                    <>
                      <Badge>
                        {row.stale_open
                          ? t("Stale open class")
                          : t("Open class")}
                      </Badge>
                      <Link
                        className="mt-3 block underline underline-offset-4"
                        href={`/teachers/${row.teacher_id}/recovery?from=${row.attendance_date}&to=${row.attendance_date}`}
                      >
                        {t("Review open class recovery")}
                      </Link>
                    </>
                  ) : (
                    "No open class"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul
        className="grid gap-4 lg:hidden"
        aria-label={
          history
            ? t("Recorded attendance days")
            : t("Daily attendance records")
        }
      >
        {rows.map((row) => (
          <li
            key={`${row.teacher_id}:${row.attendance_date}`}
            className="rounded-xl border border-border p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-semibold">
                  {history ? (
                    row.attendance_date
                  ) : (
                    <Link
                      className="underline underline-offset-4"
                      href={`/teachers/${row.teacher_id}/history?from=${row.attendance_date}&to=${row.attendance_date}`}
                    >
                      {row.full_name}
                    </Link>
                  )}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {row.employee_code}
                  {!history && ` · ${row.attendance_date}`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge>{t(row.arrival_status ?? "No arrival")}</Badge>
                {row.open_session_id && (
                  <Badge>
                    {row.stale_open ? t("Stale open class") : t("Open class")}
                  </Badge>
                )}
              </div>
            </div>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-3">
              {[
                ["Arrival", schoolTimestamp(row.arrived_at, locale)],
                ["Confirmed", schoolTimestamp(row.confirmed_at, locale)],
                [
                  "First class started",
                  schoolTimestamp(row.first_session_started_at, locale),
                ],
                [
                  "Last class ended",
                  schoolTimestamp(row.last_session_ended_at, locale),
                ],
                ["Classes", String(row.sessions_count)],
                ["Completed teaching minutes", String(row.total_room_minutes)],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground">{t(label)}</dt>
                  <dd className="mt-1">{value}</dd>
                </div>
              ))}
            </dl>
            {row.open_session_id && (
              <p className="mt-4 text-sm">
                <Link
                  className="underline underline-offset-4"
                  href={`/teachers/${row.teacher_id}/recovery?from=${row.attendance_date}&to=${row.attendance_date}`}
                >
                  {t("Review open class recovery")}
                </Link>
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
