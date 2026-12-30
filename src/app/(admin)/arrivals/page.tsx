import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readArrivals } from "@/lib/server/attendance";
import { AuthError } from "@/lib/auth-contract";
import { schoolToday } from "@/lib/dates";
import { attendanceQuery } from "@/features/attendance/contract";
import { ArrivalQueue } from "@/features/attendance/arrival-queue";
import {
  InvalidFilters,
  searchParameters,
} from "@/features/attendance/invalid-filters";
export const metadata = { title: "Arrivals" };
export default async function Arrivals({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getI18n();
  await requireAdmin();
  let query: ReturnType<typeof attendanceQuery>;
  try {
    query = attendanceQuery(searchParameters(await searchParams), true);
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    return (
      <InvalidFilters
        title={t("Arrivals")}
        message={e.message}
        path="/admin/arrivals"
      />
    );
  }
  const date = query.date ?? schoolToday();
  const initial = await readArrivals(
    new URLSearchParams({ date, status: query.status }),
  );
  return (
    <ArrivalQueue
      key={date + query.status}
      initial={initial}
      date={date}
      status={query.status}
      followToday={!query.date}
    />
  );
}
