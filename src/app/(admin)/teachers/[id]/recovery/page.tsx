import { getI18n } from "@/lib/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readTeachers } from "@/lib/server/teachers";
import { readHistory } from "@/lib/server/recovery";
import { AuthError } from "@/lib/auth-contract";
import { schoolToday } from "@/lib/dates";
import type { Teacher } from "@/features/teachers/contract";
import { uuidPattern } from "@/features/teachers/contract";
import { historyQuery } from "@/features/recovery/contract";
import { TeacherRecovery } from "@/features/recovery/teacher-recovery";
import {
  searchParameters,
  InvalidFilters,
} from "@/features/attendance/invalid-filters";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
export const metadata = { title: "Class recovery" };
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getI18n();
  await requireAdmin();
  const { id } = await params;
  if (!uuidPattern.test(id)) notFound();
  let teacher: Teacher;
  try {
    teacher = (await readTeachers("get", { id })) as Teacher;
  } catch (e) {
    if (e instanceof AuthError && e.status === 404) notFound();
    throw e;
  }
  const input = searchParameters(await searchParams);
  if (!input.size) {
    const to = schoolToday();
    const previous = new Date(to + "T00:00:00Z");
    previous.setUTCDate(previous.getUTCDate() - 30);
    input.set("from", previous.toISOString().slice(0, 10));
    input.set("to", to);
  }
  let query: ReturnType<typeof historyQuery>;
  try {
    query = historyQuery(input);
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    return (
      <InvalidFilters
        title={t("Class recovery")}
        message={e.message}
        path={`/admin/teachers/${id}/recovery`}
      />
    );
  }
  const initial = await readHistory(id, input);
  return (
    <>
      <PageHeading
        eyebrow={t("Teacher class recovery")}
        title={t("Class recovery")}
        description={t(
          "{0} · {1} · {2}. Close a class only after verifying that recovery is needed.",
          {
            "0": teacher.full_name,
            "1": teacher.employee_code,
            "2": teacher.active ? "Active" : "Inactive",
          },
        )}
        action={
          <Button asChild variant="outline">
            <Link href={`/teachers/${id}`}>Back to teacher</Link>
          </Button>
        }
      />
      <TeacherRecovery
        key={input.toString()}
        id={id}
        initial={initial}
        query={query}
      />
    </>
  );
}
