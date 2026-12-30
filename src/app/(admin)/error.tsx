"use client";
import { useI18n } from "@/lib/i18n/provider";

import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { reset: () => void }) {
  const { t } = useI18n();
  return (
    <section
      role="alert"
      className="rounded-xl border border-border bg-card p-8"
    >
      <h1 className="text-2xl font-semibold">{t("This page couldn’t load")}</h1>
      <p className="my-4 text-muted-foreground">
        {t(
          "Try again. If the problem continues, contact your school administrator.",
        )}
      </p>
      <Button onClick={reset}>{t("Try again")}</Button>
    </section>
  );
}
