import { getI18n } from "@/lib/i18n/server";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
export async function InvalidFilters({
  title,
  message,
  path,
}: {
  title: string;
  message: string;
  path: string;
}) {
  const { t } = await getI18n();
  const routePath = path.replace(/^\/admin(?=\/|$)/, "") || "/";
  return (
    <>
      <PageHeading
        eyebrow={t("School administration")}
        title={t(title)}
        description={t("Review your filters and try again.")}
      />
      <Card>
        <p role="alert">{t(message)}</p>
        <Button asChild className="mt-4">
          <Link href={routePath}>{t("Reset filters")}</Link>
        </Button>
      </Card>
    </>
  );
}
export function searchParameters(
  values: Record<string, string | string[] | undefined>,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value !== undefined) params.set(key, value);
  }
  return params;
}
