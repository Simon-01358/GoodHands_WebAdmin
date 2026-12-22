# Teacher period reports and hourly pay

Updated 2026-12-22.

## Implemented in the admin frontend

Open Teachers → teacher profile → Attendance history, choose an inclusive date
range of up to 366 days, apply the filters, and select Load period summary.
The summary fetches all history pages using the existing authorized gateway;
table pagination does not restrict the totals. Failed, duplicate, out-of-range,
wrong-teacher or out-of-order responses cannot produce partial period totals.

The report identifies the teacher and employee code, selected period, recorded
attendance days, class count including open classes, completed minutes, hours
and minutes, decimal hours, open-class review count, and the load timestamp.
Minutes are summed from Go's daily totals. Open class time is excluded and
missing days are not inferred to be absent.

The admin enters an hourly rate and currency/unit for this report only. Neither
is persisted or sent to Go. The estimate is completed minutes × rate ÷ 60.
Decimal arithmetic rounds only the final amount to two decimal places, half up;
displayed decimal hours are not used in the calculation. This is an estimate,
not a recorded payment or a payroll approval. Reload the snapshot and review
open classes and the school's payment rules before using the amount.

## Backend extension still required

The existing [report contract](API_GUIDE.md#teacher-history) returns daily
aggregates. It does not list each completed session, its classroom or subject.
The existing ClassSession DTO appearing in mutation/current-state responses
does not provide an admin session-list endpoint. No such endpoint is assumed
or silently proxied by this frontend.

To deliver a class-by-class report, add a separate admin-authorized report API
in the Go repository. Finalize that API contract there before implementation:

- Teacher identity and inclusive school-date range; include inactive teachers.
- Backend-calculated full-period totals independent of session pagination.
- Each class's UUID, attendance date, historical classroom code, optional
  subject, start and end timestamps, status and authoritative credited minutes.
- Explain the existing confirmed-day credit rules, integer-minute rounding,
  overnight attribution and admin recovery closures. Do not infer teaching
  time from first-start to last-end or recalculate different totals in the UI.
- Consistent snapshot/cursor semantics, bounded pagination, stable ordering,
  and explicit completeness, so a changing report cannot overstate totals.
- Admin role/session checks on every read, existing Origin/cookie contracts,
  private/no-store responses, strict request and response validation.

Subject is currently optional free text, not a course registry. Show a missing
subject explicitly and do not invent course IDs, course rates or grouping
rules. Course-specific hourly rates, saved rates, payment persistence, taxes,
deductions, overtime and payroll approval need separate agreed contracts.

Once Go provides the class-list report, add its exact path to the same-origin
gateway allowlist and show the session table and optional subject breakdown
under each teacher's summary. The current feature does not claim that these
class/course details are available.
