import { schoolTimestamp } from "@/lib/dates";
import { publicConfig } from "@/lib/config";
import {
  roleSummary,
  subjectTotals,
  teachingTime,
  type ClassReport,
} from "./class-report";

export function ClassBreakdown({ report }: { report: ClassReport }) {
  const roles = roleSummary(report.classes);
  return (
    <>
      <h3 className="mt-6 text-lg font-semibold">Every class in this period</h3>
      <p className="mt-2 text-sm text-muted-foreground">
        Times use {publicConfig.schoolTimezone}. Classroom codes show the name
        recorded when the class started.
      </p>
      {!report.classes.length ? (
        <p className="mt-4 text-sm">No classes recorded in this period.</p>
      ) : (
        <>
          <div
            className="mt-4 overflow-x-auto"
            role="region"
            aria-label="Class details"
            tabIndex={0}
          >
            <table className="w-full text-left text-sm">
              <caption className="sr-only">
                Teacher classes in selected period
              </caption>
              <thead>
                <tr>
                  {[
                    "Date",
                    "Classroom",
                    "Subject",
                    "Role",
                    "Started",
                    "Ended",
                    "State",
                    "Credited time",
                  ].map((label) => (
                    <th
                      className="border-b border-border p-3"
                      scope="col"
                      key={label}
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.classes.map((row) => (
                  <tr key={row.id} className="align-top">
                    <th
                      className="border-b border-border p-3 whitespace-nowrap"
                      scope="row"
                    >
                      {row.attendance_date}
                    </th>
                    <td className="border-b border-border p-3 break-words">
                      {row.room}
                    </td>
                    <td className="border-b border-border p-3 break-words">
                      {row.subject || "Not recorded"}
                    </td>
                    <td className="border-b border-border p-3">
                      {row.class_role === "teacher"
                        ? "Teacher"
                        : row.class_role === "assistant"
                          ? "Assistant"
                          : "Role not recorded"}
                    </td>
                    <td className="border-b border-border p-3">
                      {schoolTimestamp(row.started_at)}
                    </td>
                    <td className="border-b border-border p-3">
                      {schoolTimestamp(row.ended_at)}
                    </td>
                    <td className="border-b border-border p-3">
                      {row.ended_at
                        ? row.arrival_status === "confirmed"
                          ? "Completed"
                          : "Unconfirmed arrival — not credited"
                        : "Open — excluded"}
                    </td>
                    <td className="border-b border-border p-3 whitespace-nowrap">
                      {teachingTime(row.credited_minutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={7} scope="row" className="p-3">
                    Total credited teaching time
                  </th>
                  <td className="p-3 font-semibold whitespace-nowrap">
                    {teachingTime(report.total_room_minutes)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <h3 className="mt-6 text-lg font-semibold">
            Classes and hours by role
          </h3>
          <p className="mt-2 text-sm text-muted-foreground">
            For this teacher and selected period. Class counts include open
            classes; hours include credited completed time only.
          </p>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {(["teacher", "assistant", null] as const).map((role) => (
              <div
                key={role ?? "unknown"}
                className="rounded-lg border border-border p-4"
              >
                <dt className="font-medium">
                  {role === "teacher"
                    ? "Teacher"
                    : role === "assistant"
                      ? "Assistant"
                      : "Role not recorded"}
                </dt>
                <dd className="mt-2 text-sm">
                  {roles[role ?? "unknown"].classes}{" "}
                  {roles[role ?? "unknown"].classes === 1 ? "class" : "classes"}{" "}
                  · {teachingTime(roles[role ?? "unknown"].minutes)} credited
                  {roles[role ?? "unknown"].open > 0 &&
                    ` · ${roles[role ?? "unknown"].open} open`}
                </dd>
              </div>
            ))}
          </dl>
          <h3 className="mt-6 text-lg font-semibold">Summary by subject</h3>
          <dl className="mt-3 grid gap-3 sm:grid-cols-2">
            {subjectTotals(report.classes).map((group) => (
              <div
                className="rounded-lg border border-border p-4"
                key={
                  group.subject === null
                    ? "missing"
                    : `subject:${group.subject}`
                }
              >
                <dt className="font-medium break-words">
                  {group.subject || "Subject not recorded"}
                </dt>
                <dd className="mt-2 text-sm">
                  {group.classes} classes · {teachingTime(group.minutes)}{" "}
                  credited{group.open ? ` · ${group.open} open` : ""}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Credited time includes completed classes on confirmed arrival days. The
        backend allocates daily minute rounding across classes so class and
        subject totals match attendance totals. Open classes contribute no
        credited time. A subject is the teacher’s recorded text.
      </p>
    </>
  );
}
