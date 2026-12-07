import Link from "next/link";
import { readTeachers } from "@/lib/server/teachers";
import { teacherQuery, type Teacher } from "@/features/teachers/contract";
import { AuthError } from "@/lib/auth-contract";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { requireAdmin } from "@/lib/server/goodhands-client";
export const metadata = { title: "Teachers" };
export default async function TeachersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdmin();
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw))
    if (value !== undefined) {
      if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
      else params.set(key, value);
    }
  let query: ReturnType<typeof teacherQuery>;
  try {
    query = teacherQuery(params);
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    return (
      <>
        <PageHeading
          eyebrow="Teacher registry"
          title="Teachers"
          description="Manage teacher profiles and their access."
        />
        <Card>
          <p role="alert">{error.message}</p>
          <Button asChild className="mt-4">
            <Link href="/admin/teachers">Reset filters</Link>
          </Button>
        </Card>
      </>
    );
  }
  const teachers = (await readTeachers("list", { query: params })) as Teacher[];
  const pageUrl = (offset: number) =>
    `/admin/teachers?${new URLSearchParams({ active: query.active, limit: String(query.limit), offset: String(offset) })}`;
  return (
    <>
      <PageHeading
        eyebrow="Teacher registry"
        title="Teachers"
        description="Register teachers, review their profiles and manage login access."
        action={
          <Button asChild>
            <Link href="/admin/teachers/new">Register teacher</Link>
          </Button>
        }
      />
      <Card>
        <form method="get" className="mb-6 flex flex-wrap items-end gap-4">
          <label className="grid gap-2 text-sm">
            Teacher activity
            <select
              name="active"
              defaultValue={query.active}
              className="min-h-11 rounded-lg border border-border bg-card px-3"
            >
              <option value="all">All teachers</option>
              <option value="true">Active teachers</option>
            </select>
          </label>
          <label className="grid gap-2 text-sm">
            Rows per page
            <select
              name="limit"
              defaultValue={query.limit}
              className="min-h-11 rounded-lg border border-border bg-card px-3"
            >
              {Array.from(new Set([10, 25, 50, 100, query.limit]))
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
            </select>
          </label>
          <Button type="submit" variant="outline">
            Apply filters
          </Button>
        </form>
        {teachers.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Teacher profiles, ordered by employee code
              </caption>
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  {[
                    "Employee code",
                    "Teacher",
                    "Contact email",
                    "Activity",
                    "Profile",
                  ].map((h) => (
                    <th scope="col" className="px-3 py-3 font-medium" key={h}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {teachers.map((teacher) => (
                  <tr key={teacher.id}>
                    <td className="px-3 py-4 font-medium">
                      {teacher.employee_code}
                    </td>
                    <td className="px-3 py-4">{teacher.full_name}</td>
                    <td className="px-3 py-4">{teacher.email ?? "—"}</td>
                    <td className="px-3 py-4">
                      <Badge>{teacher.active ? "Active" : "Inactive"}</Badge>
                    </td>
                    <td className="px-3 py-4">
                      <Link
                        prefetch={false}
                        href={`/admin/teachers/${teacher.id}`}
                        className="inline-flex min-h-11 items-center font-semibold text-primary"
                        aria-label={`View profile for ${teacher.full_name}`}
                      >
                        View profile
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-12 text-center">
            <h2 className="text-lg font-semibold">
              {query.offset
                ? "No teachers on this page"
                : "No teachers to show"}
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {query.offset
                ? "Go back to the previous page or reset the filters."
                : "Register a teacher to start building the registry."}
            </p>
          </div>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-5">
          <p className="text-xs text-muted-foreground">
            {teachers.length
              ? `Rows ${query.offset + 1}–${query.offset + teachers.length}`
              : "No rows on this page"}
            . Use Next to check for more teachers.
          </p>
          <nav aria-label="Teacher pagination" className="flex gap-2">
            {query.offset > 0 ? (
              <Button asChild variant="outline">
                <Link href={pageUrl(Math.max(0, query.offset - query.limit))}>
                  Previous
                </Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                Previous
              </Button>
            )}
            {teachers.length === query.limit ? (
              <Button asChild variant="outline">
                <Link href={pageUrl(query.offset + query.limit)}>Next</Link>
              </Button>
            ) : (
              <Button variant="outline" disabled>
                Next
              </Button>
            )}
          </nav>
        </div>
      </Card>
    </>
  );
}
