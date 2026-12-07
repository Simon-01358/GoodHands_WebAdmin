import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { publicConfig } from "@/lib/config";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { AccountActions } from "@/features/auth/account-actions";

export const metadata = { title: "Settings" };
export default async function Settings() {
  const admin = await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow="Portal preferences"
        title="Settings"
        description="The display settings for your school’s admin workspace."
      />
      <div className="grid max-w-4xl gap-6">
        <Card>
          <h2 className="text-lg font-semibold">School workspace</h2>
          <dl className="mt-5 divide-y divide-border">
            {[
              { label: "School name", value: publicConfig.schoolName },
              { label: "Interface language", value: "English" },
              { label: "School timezone", value: publicConfig.schoolTimezone },
            ].map(({ label, value }) => (
              <div
                key={label}
                className="grid gap-2 py-4 text-sm sm:grid-cols-2"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Display settings are managed during portal setup. The school
            timezone must match the attendance service.
          </p>
        </Card>
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-semibold">Admin account</h2>
            <Badge>Active session</Badge>
          </div>
          <div className="mt-5">
            <AccountActions email={admin.admin.email} />
          </div>
        </Card>
      </div>
    </>
  );
}
