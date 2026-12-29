# Teacher class reports and hourly pay

Updated 2026-12-22. Implemented in the admin and Go repositories; deployed acceptance remains pending.

## Using the report

Open Teachers → teacher profile → Attendance history. Apply an inclusive date
range of up to 366 days, scroll past the daily records and pagination, then
select **Load period summary**. The summary covers the entire date range,
independently of the table's page size or offset.

The report lists every class with its date, historical classroom code, optional
subject, start/end timestamps, state, and credited teaching time. Missing subjects
are explicitly shown as not recorded. A subject breakdown shows class counts,
credited time and open classes. Period totals identify the teacher and employee
code, recorded days, classes, completed minutes, hours and decimal hours.

The role summary counts each class row separately for this teacher and period:
Teacher and Assistant each show their own class count and credited hours/minutes.
Historical classes without a role appear under Role not recorded. Counts include
open classes with an explicit open count; their credited time remains zero.

Enter an hourly rate and currency/unit for this report only. They stay in
component memory and are not persisted or sent to Go. Estimated pay is credited
minutes × rate ÷ 60, using integer decimal arithmetic and final half-up rounding
to two decimal places. Displayed decimal hours are not used to calculate pay.
This estimate does not record a payment or approve payroll.

## API contract

Go: `GET /api/v1/attendance/teachers/{id}/classes?from=YYYY-MM-DD&to=YYYY-MM-DD`.
Admin gateway: `GET /admin/api/backend/v1/attendance/teachers/{id}/classes` with
required `from` and `to` filters. Other/duplicate query parameters are rejected.
Go independently authorizes the admin; frontend requests use only the dedicated
admin session through the allowlisted gateway. Responses use no-store. Inactive
teachers remain included.

The response contains `teacher_id`, `employee_code`, `full_name`, `from`, `to`,
`generated_at`, `recorded_days`, `total_room_minutes`, and `classes`. Each class
has SessionResponse fields plus `arrival_status` and integer `credited_minutes`.
Classes are ordered by school date, start time and UUID. An existing teacher with
no records gets an empty class array and zero totals; unknown/malformed UUIDs
return 404.

One SQL statement reads identity, attendance-view totals and classes from the same
snapshot. Reports are bounded to 10,000 classes; larger reports return 400 asking
for a shorter range, never a truncated total. No migration or new grant is needed.

## Time and rounding rules

The existing daily view remains authoritative: completed classes on confirmed
arrival days contribute durations, then the daily sum is rounded to integer
minutes by PostgreSQL. Open classes and unconfirmed days add zero. The new query
allocates that rounding chronologically using differences between successive
rounded cumulative durations. Class and subject totals therefore sum exactly to
the existing daily and period totals. Individually rounding each class could
change historical credited time and is not used.

Classes retain their attendance date, including overnight classes. Classroom codes
retain historical snapshots. Subjects are optional free text, not a course registry.
Missing dates do not prove absence. Reload the displayed snapshot before calculating
pay, review open classes and apply the school's payment rules.

## Deployment

Deploy Go first, then the admin frontend. Preserve `/admin/*` Worker routing and
existing cookie/Origin settings. Until Go has the endpoint, the report fails
explicitly without falling back to a partial aggregate. No teacher frontend
change is required for this report.
