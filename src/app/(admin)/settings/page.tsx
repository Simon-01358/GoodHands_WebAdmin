import { getI18n } from "@/lib/i18n/server";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { publicConfig } from "@/lib/config";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { AccountActions } from "@/features/auth/account-actions";

export const metadata = { title: "Settings" };
export default async function Settings() {
  const { t, locale } = await getI18n();
  const admin = await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow={t("Portal preferences")}
        title={t("Settings")}
        description={t(
          "The display settings for your school’s admin workspace.",
        )}
      />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <h2 className="text-lg font-semibold">{t("School workspace")}</h2>
          <dl className="mt-5 divide-y divide-border">
            {[
              { label: "School name", value: publicConfig.schoolName },
              {
                label: "Interface language",
                value: locale === "lo" ? "ພາສາລາວ" : "English",
              },
              { label: "School timezone", value: publicConfig.schoolTimezone },
            ].map(({ label, value }) => (
              <div
                key={label}
                className="grid gap-2 py-4 text-sm sm:grid-cols-2"
              >
                <dt className="text-muted-foreground">{t(label)}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            {t(
              "Display settings are managed during portal setup. The school timezone must match the attendance service.",
            )}
          </p>
        </Card>
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">{t("Admin account")}</h2>
            <Badge>{t("Active session")}</Badge>
          </div>
          <div className="mt-5">
            <AccountActions email={admin.admin.email} />
          </div>
        </Card>
      </div>
    </>
  );
}
