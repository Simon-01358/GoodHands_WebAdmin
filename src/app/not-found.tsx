import { getI18n } from "@/lib/i18n/server";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main id="main-content" className="mx-auto max-w-xl px-6 py-24">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-3 text-3xl font-semibold">{t("Page not found")}</h1>
      <p className="my-6 text-muted-foreground">
        {t("This address doesn’t match a page in the admin portal.")}
      </p>
      <Button asChild>
        <Link href="/">{t("Back to overview")}</Link>
      </Button>
    </main>
  );
}
