import Link from "next/link";
import { notFound } from "next/navigation";
import { readTeachers } from "@/lib/server/teachers";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { AuthError } from "@/lib/auth-contract";
import { uuidPattern, type Teacher } from "@/features/teachers/contract";
import { TeacherControls } from "@/features/teachers/teacher-controls";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export const metadata = { title: "Teacher profile" };
export default async function TeacherDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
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
  const created = (await searchParams).created === "1";
  return (
    <>
      <PageHeading
        eyebrow="Teacher registry"
        title={teacher.full_name}
        description={`Employee code · ${teacher.employee_code}`}
        action={
          <Button asChild variant="outline">
            <Link href="/admin/teachers">Back to teachers</Link>
          </Button>
        }
      />
      {created && (
        <p
          role="status"
          className="mb-6 rounded-lg border border-border bg-accent-soft p-4 text-sm"
        >
          Teacher profile saved. You can set up login below or return to the
          registry.
        </p>
      )}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <h2 className="text-lg font-semibold">Profile details</h2>
          <Button asChild variant="outline" className="mt-5">
            <Link href={`/admin/teachers/${teacher.id}/recovery`}>
              Recover open class
            </Link>
          </Button>
          <Button asChild variant="outline" className="mt-5 ml-2">
            <Link href={`/admin/teachers/${teacher.id}/history`}>
              Attendance history
            </Link>
          </Button>
          <dl className="mt-4 divide-y divide-border">
            {[
              { label: "Employee code", value: teacher.employee_code },
              { label: "First name", value: teacher.first_name },
              { label: "Last name", value: teacher.last_name },
              { label: "Date of birth", value: teacher.date_of_birth },
              { label: "Contact email", value: teacher.email },
              { label: "Phone", value: teacher.phone },
            ].map((f) => (
              <div
                className="grid gap-1 py-4 text-sm sm:grid-cols-2"
                key={f.label}
              >
                <dt className="text-muted-foreground">{f.label}</dt>
                <dd className="break-words">{f.value ?? "Not provided"}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            Profile editing and teacher deletion are not available in this
            release. Activity changes preserve attendance history.
          </p>
        </Card>
        <TeacherControls key={teacher.id} initialTeacher={teacher} />
      </div>
    </>
  );
}
