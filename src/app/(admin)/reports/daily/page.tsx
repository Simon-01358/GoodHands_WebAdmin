import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readDaily } from "@/lib/server/attendance";
import { AuthError } from "@/lib/auth-contract";
import { schoolToday } from "@/lib/dates";
import { attendanceQuery } from "@/features/attendance/contract";
import { DailyReport } from "@/features/reports/daily-report";
import {
  InvalidFilters,
  searchParameters,
} from "@/features/attendance/invalid-filters";
export const metadata = { title: "Daily attendance" };
export default async function DailyAttendancePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getI18n();
  await requireAdmin();
  let query: ReturnType<typeof attendanceQuery>;
  try {
    query = attendanceQuery(searchParameters(await searchParams));
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    return (
      <InvalidFilters
        title={t("Daily attendance")}
        message={e.message}
        path="/admin/reports/daily"
      />
    );
  }
  const date = query.date ?? schoolToday();
  const initial = await readDaily(new URLSearchParams({ date }));
  return (
    <DailyReport
      key={date}
      initial={initial}
      date={date}
      followToday={!query.date}
    />
  );
}
