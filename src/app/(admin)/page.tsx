import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readDaily } from "@/lib/server/attendance";
import { AuthError } from "@/lib/auth-contract";
import { schoolToday } from "@/lib/dates";
import { attendanceQuery } from "@/features/attendance/contract";
import { Dashboard } from "@/features/attendance/dashboard";
import {
  InvalidFilters,
  searchParameters,
} from "@/features/attendance/invalid-filters";
export const metadata = { title: "Overview" };
export default async function Overview({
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
        title={t("School overview")}
        message={e.message}
        path="/admin"
      />
    );
  }
  const date = query.date ?? schoolToday();
  const initial = await readDaily(new URLSearchParams({ date }));
  return (
    <Dashboard
      key={date}
      initial={initial}
      date={date}
      followToday={!query.date}
    />
  );
}
