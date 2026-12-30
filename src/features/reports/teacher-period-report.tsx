"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useEffect, useRef, useState } from "react";
import { browserBusiness } from "@/lib/browser-business";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { estimatePay } from "./period-summary";
import { parseClassReport, type ClassReport } from "./class-report";
import { ClassBreakdown } from "./class-breakdown";

export function TeacherPeriodReport({
  id,
  name,
  code,
  from,
  to,
}: {
  id: string;
  name: string;
  code: string;
  from: string;
  to: string;
}) {
  const { t } = useI18n();
  const [report, setReport] = useState<ClassReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadedAt, setLoadedAt] = useState("");
  const [rate, setRate] = useState("");
  const [currency, setCurrency] = useState("LAK");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function load() {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setReport(null);
    setError("");
    try {
      const query = new URLSearchParams({ from, to });
      const value = await browserBusiness<unknown>(
        `attendance/teachers/${id}/classes?${query}`,
        {
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(15000),
          ]),
        },
      );
      const all = parseClassReport(value, id, from, to);
      if (!controller.signal.aborted) {
        setReport(all);
        setLoadedAt(all.generated_at);
      }
    } catch {
      if (!controller.signal.aborted)
        setError(
          "The full class report could not be loaded. Check your connection and that the updated backend is deployed; no partial totals are shown. If the period has over 10,000 classes, choose a shorter date range.",
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const summary =
    report === null
      ? null
      : {
          days: report.recorded_days,
          classes: report.classes.length,
          open: report.classes.filter((row) => row.ended_at === null).length,
          minutes: report.total_room_minutes,
          hours: Math.floor(report.total_room_minutes / 60),
          remainder: report.total_room_minutes % 60,
          decimalHours: (report.total_room_minutes / 60).toFixed(4),
        };
  const amount = summary ? estimatePay(summary.minutes, rate) : null;
  return (
    <Card className="mt-6">
      <h2 className="text-xl font-semibold">{t("Teacher period summary")}</h2>
      <p className="mt-2 text-sm">
        {name} · {code}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        {from} {t(" to ")}
        {to}
        {t(", inclusive")}
      </p>
      <p className="mt-3 text-sm text-muted-foreground">
        {t(
          "Load every class in the selected range to review teaching time for hourly pay. Pagination above does not limit this summary.",
        )}
      </p>
      <Button className="mt-4" disabled={busy} onClick={() => void load()}>
        {busy
          ? t("Loading full period…")
          : summary
            ? t("Reload period summary")
            : t("Load period summary")}
      </Button>
      {error && (
        <p role="alert" className="mt-4 text-sm text-red-700">
          {t(error)}
        </p>
      )}
      {summary && report && (
        <div className="mt-5" aria-live="polite">
          <ClassBreakdown report={report} />
          <h3 className="mt-6 mb-4 text-lg font-semibold">
            {t("Period totals for hourly pay")}
          </h3>
          <dl className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[
              [
                "Completed teaching time",
                t("{0} h {1} min", {
                  "0": summary.hours,
                  "1": summary.remainder,
                }),
              ],
              ["Completed teaching hours (decimal)", summary.decimalHours],
              ["Classes recorded (includes open)", String(summary.classes)],
              ["Recorded attendance days", String(summary.days)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg border border-border p-4">
                <dt className="text-sm text-muted-foreground">{t(label)}</dt>
                <dd className="mt-2 text-xl font-semibold break-words">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 text-sm">
            {summary.minutes} {t(" completed minutes. Hourly pay calculation:")}{" "}
            {summary.minutes}{" "}
            {t(
              " ÷ 60 × hourly rate. Use minutes for the calculation; decimal hours are rounded for display.",
            )}
          </p>
          <fieldset className="mt-5 rounded-lg border border-border p-4">
            <legend className="px-2 font-semibold">
              {t("Hourly pay estimate")}
            </legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="grid gap-2 text-sm">
                {t("Hourly rate")}
                <Input
                  value={rate}
                  onChange={(event) => setRate(event.target.value)}
                  inputMode="decimal"
                  maxLength={12}
                  placeholder={t("For example, 50000")}
                  aria-invalid={rate !== "" && amount === null}
                />
              </label>
              <label className="grid gap-2 text-sm">
                {t("Currency or unit")}
                <Input
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                  maxLength={20}
                />
              </label>
            </div>
            {rate !== "" && amount === null && (
              <p className="mt-3 text-sm text-red-700">
                {t(
                  "Enter a nonnegative rate with up to 9 digits and 2 decimal places, using a dot and no commas.",
                )}
              </p>
            )}
            <p className="mt-4 font-semibold" aria-live="polite">
              {t("Estimated teaching pay:")}{" "}
              {amount !== null && currency.trim()
                ? `${amount} ${currency.trim()}`
                : t("Enter a rate and currency")}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">
              {t(
                "Rate is entered for this report only and is not saved. The estimate uses completed minutes and rounds the final amount to 2 decimal places. Confirm the school’s payment rules and rounding before paying.",
              )}
            </p>
          </fieldset>
          {summary.open > 0 && (
            <p className="mt-3 text-sm font-medium text-red-700" role="status">
              {t("Review required: ")}
              {summary.open} {t(" open")}{" "}
              {summary.open === 1 ? t("class") : t("classes")}{" "}
              {t(
                " in this period. Their ongoing time contributes zero completed minutes.",
              )}
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            {t("Snapshot loaded at ")}
            {loadedAt}
            {t(
              ". Reload before calculating pay. Completed minutes use the backend’s confirmed-day totals. Missing dates do not prove absence. This is a teaching-time summary; the school’s hourly rates and payment rules determine pay.",
            )}
          </p>
        </div>
      )}
    </Card>
  );
}
