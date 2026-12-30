import { getI18n } from "@/lib/i18n/server";
import Link from "next/link";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readClassrooms } from "@/lib/server/classrooms";
import { AuthError } from "@/lib/auth-contract";
import { classroomQuery } from "@/features/classrooms/contract";
import {
  searchParameters,
  InvalidFilters,
} from "@/features/attendance/invalid-filters";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
export const metadata = { title: "Classrooms" };
export default async function Classrooms({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { t } = await getI18n();
  await requireAdmin();
  const params = searchParameters(await searchParams);
  let query: ReturnType<typeof classroomQuery>;
  try {
    query = classroomQuery(params);
  } catch (e) {
    if (!(e instanceof AuthError)) throw e;
    return (
      <InvalidFilters
        title={t("Classrooms")}
        message={e.message}
        path="/admin/classrooms"
      />
    );
  }
  const rooms = await readClassrooms(params);
  const page = (offset: number) =>
    `/classrooms?${new URLSearchParams({ active: query.active, limit: String(query.limit), offset: String(offset) })}`;
  return (
    <>
      <PageHeading
        eyebrow={t("Teaching spaces")}
        title={t("Classrooms")}
        description={t(
          "Manage physical teaching rooms. Retire rooms with class history by deactivating them.",
        )}
        action={
          <Button asChild>
            <Link href="/classrooms/new">Create classroom</Link>
          </Button>
        }
      />
      <Card>
        <form method="get" className="mb-6 flex flex-wrap items-end gap-3">
          <label className="grid gap-2 text-sm">
            {t("Classroom activity")}
            <select
              name="active"
              defaultValue={query.active}
              className="min-h-11 rounded-lg border border-border bg-card px-3"
            >
              <option value="all">{t("All classrooms")}</option>
              <option value="true">{t("Active classrooms")}</option>
              <option value="false">{t("Inactive classrooms")}</option>
            </select>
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
          <Button variant="outline" type="submit">
            {t("Apply filters")}
          </Button>
        </form>
        {rooms.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {rooms.map((room) => (
              <li key={room.id} className="rounded-xl border border-border p-5">
                <div className="flex items-start justify-between gap-3">
                  <h2 className="text-xl font-semibold break-all">
                    {room.code}
                  </h2>
                  <Badge>{room.active ? t("Active") : t("Inactive")}</Badge>
                </div>
                <p className="mt-3 min-h-6 text-sm text-muted-foreground break-words">
                  {room.name ?? t("No room name")}
                </p>
                <Link
                  href={`/classrooms/${room.id}`}
                  prefetch={false}
                  className="mt-4 inline-flex min-h-11 items-center font-semibold text-primary"
                  aria-label={t("View classroom {0}", { "0": room.code })}
                >
                  {t("View classroom")}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="py-10 text-center">
            <h2 className="text-lg font-semibold">
              {t("No classrooms on this page")}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("Change filters, go back a page or create a classroom.")}
            </p>
          </div>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">
            {rooms.length
              ? t("Rows {0}–{1}", {
                  "0": query.offset + 1,
                  "1": query.offset + rooms.length,
                })
              : t("No rows")}
            {t(". Use Next to check for more classrooms.")}
          </p>
          <nav aria-label={t("Classroom pagination")} className="flex gap-2">
            {query.offset > 0 ? (
              <Button asChild variant="outline">
                <Link href={page(Math.max(0, query.offset - query.limit))}>
                  {t("Previous")}
                </Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                {t("Previous")}
              </Button>
            )}
            {rooms.length === query.limit ? (
              <Button asChild variant="outline">
                <Link href={page(query.offset + query.limit)}>{t("Next")}</Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                {t("Next")}
              </Button>
            )}
          </nav>
        </div>
      </Card>
    </>
  );
}
