"use client";
import { useI18n } from "@/lib/i18n/provider";

import { Button } from "@/components/ui/button";
export default function AppError({ reset }: { reset: () => void }) {
  const { t } = useI18n();
  return (
    <main id="main-content" className="mx-auto max-w-xl px-6 py-20">
      <h1 className="text-2xl font-semibold">
        {t("The school service is unavailable")}
      </h1>
      <p role="alert" className="my-5 text-muted-foreground">
        {t(
          "We couldn’t verify your session. Check that the backend is running and try again.",
        )}
      </p>
      <Button onClick={reset}>{t("Try again")}</Button>
    </main>
  );
}
