import {
  parseDaily,
  type DailyAttendance,
} from "@/features/attendance/contract";

/** Read every page before publishing a total. A partial page is never a report. */
export async function loadPeriod(
  id: string,
  from: string,
  to: string,
  read: (offset: number) => Promise<DailyAttendance[]>,
) {
  const rows: DailyAttendance[] = [];
  const dates = new Set<string>();
  let previous = "";
  for (let offset = 0; offset < 400; offset += 100) {
    const page = await read(offset);
    if (!Array.isArray(page) || page.length > 100)
      throw new Error("Invalid report page. Please reload the report.");
    for (const value of page) {
      const row = parseDaily(value);
      if (
        row.teacher_id !== id ||
        row.attendance_date < from ||
        row.attendance_date > to ||
        row.attendance_date < previous ||
        dates.has(row.attendance_date)
      )
        throw new Error(
          "Report records changed or were invalid. Reload the report.",
        );
      dates.add(row.attendance_date);
      previous = row.attendance_date;
      rows.push(row);
    }
    if (rows.length > 366)
      throw new Error("Too many report days. Please reload the report.");
    if (page.length < 100) return rows;
  }
  throw new Error("The complete report could not be loaded. Please retry.");
}

export function summarizePeriod(rows: DailyAttendance[]) {
  const minutes = rows.reduce((sum, row) => sum + row.total_room_minutes, 0);
  const classes = rows.reduce((sum, row) => sum + row.sessions_count, 0);
  const open = rows.filter((row) => row.open_session_id !== null).length;
  return {
    days: rows.length,
    classes,
    open,
    minutes,
    hours: Math.floor(minutes / 60),
    remainder: minutes % 60,
    decimalHours: (minutes / 60).toFixed(4),
  };
}

/** Round the final amount to two decimals; never calculate from displayed hours. */
export function estimatePay(minutes: number, rate: string): string | null {
  if (
    !Number.isSafeInteger(minutes) ||
    minutes < 0 ||
    !/^\d{1,9}(?:\.\d{1,2})?$/.test(rate)
  )
    return null;
  const [whole, fraction = ""] = rate.split(".");
  const hundredths = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  const amount = (BigInt(minutes) * hundredths + 30n) / 60n;
  return `${amount / 100n}.${String(amount % 100n).padStart(2, "0")}`;
}
