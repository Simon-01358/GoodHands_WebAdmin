import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { CreateClassroom } from "@/features/classrooms/create-classroom";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
export const metadata = { title: "Create classroom" };
export default async function Page() {
  const { t } = await getI18n();
  await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow={t("Teaching spaces")}
        title={t("Create classroom")}
        description={t("Add a physical room to the classroom registry.")}
      />
      <Card>
        <CreateClassroom />
      </Card>
    </>
  );
}
