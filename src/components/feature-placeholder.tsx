"use client";
import { useI18n } from "@/lib/i18n/provider";
import type { LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";

export function FeaturePlaceholder({
  title,
  description,
  icon: Icon,
  capabilities,
}: {
  title: string;
  description: string;
  icon: LucideIcon;
  capabilities: string[];
}) {
  const { t } = useI18n();
  return (
    <>
      <PageHeading
        eyebrow={t("School administration")}
        title={t(title)}
        description={t(description)}
      />
      <Card className="max-w-4xl">
        <div className="flex flex-wrap items-center gap-4">
          <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-primary">
            <Icon size={24} aria-hidden="true" />
          </span>
          <Badge>{t("Planned feature")}</Badge>
        </div>
        <h2 className="mt-6 text-xl font-semibold">
          {t("Ready for the next step")}
        </h2>
        <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
          {t(
            "This section is planned for the next implementation milestones. No school records are being requested or changed.",
          )}
        </p>
        <ul className="mt-6 grid gap-3 border-t border-border pt-6 text-sm sm:grid-cols-2">
          {capabilities.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span
                className="mt-2 size-1.5 shrink-0 rounded-full bg-primary"
                aria-hidden="true"
              />
              {item}
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
