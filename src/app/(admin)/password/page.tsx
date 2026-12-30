import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { AccountActions } from "@/features/auth/account-actions";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
export const metadata = { title: "Change password" };
export default async function PasswordPage() {
  const { t } = await getI18n();
  const session = await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow={t("Admin account")}
        title={t("Change password")}
        description={t("Choose a new password for your admin account.")}
      />
      <Card>
        <AccountActions email={session.admin.email} />
      </Card>
    </>
  );
}
