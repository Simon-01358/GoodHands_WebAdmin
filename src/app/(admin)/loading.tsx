import { getI18n } from "@/lib/i18n/server";
export default async function Loading() {
  const { t } = await getI18n();
  return (
    <div role="status" aria-live="polite" className="space-y-5">
      <span className="sr-only">{t("Loading page…")}</span>
      <div className="h-10 w-56 animate-pulse rounded-lg bg-muted" />
      <div className="h-52 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
