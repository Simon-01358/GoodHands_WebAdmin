"use client";
import { useI18n } from "@/lib/i18n/provider";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { publicConfig } from "@/lib/config";
import { arrivalStatuses, type ArrivalStatus } from "./contract";
export function DateControls({
  date,
  status,
  path,
}: {
  date: string;
  status?: ArrivalStatus;
  path: string;
}) {
  const { t } = useI18n();
  const routePath = path.replace(/^\/admin(?=\/|$)/, "") || "/";
  return (
    <form method="get" action={path} className="flex flex-wrap items-end gap-3">
      <label className="grid gap-2 text-sm">
        {t("School date")}
        <Input type="date" name="date" defaultValue={date} required />
      </label>
      {status && (
        <label className="grid gap-2 text-sm">
          {t("Arrival status")}
          <select
            name="status"
            defaultValue={status}
            className="min-h-11 rounded-lg border border-border bg-card px-3"
          >
            {arrivalStatuses.map((s) => (
              <option key={s} value={s}>
                {t(s[0].toUpperCase() + s.slice(1))}
              </option>
            ))}
          </select>
        </label>
      )}
      <Button type="submit" variant="outline">
        {t("Apply filters")}
      </Button>
      <Button asChild variant="ghost">
        <Link href={routePath + (status ? `?status=${status}` : "")}>
          {t("Today")}
        </Link>
      </Button>
      <p className="pb-3 text-xs text-muted-foreground">
        {publicConfig.schoolTimezone}
      </p>
    </form>
  );
}
