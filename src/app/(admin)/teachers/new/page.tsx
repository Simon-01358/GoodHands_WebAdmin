import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { TeacherForm } from "@/features/teachers/teacher-form";
export const metadata = { title: "Register teacher" };
export default async function NewTeacher() {
  const { t } = await getI18n();
  await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow={t("Teacher registry")}
        title={t("Register teacher")}
        description={t(
          "Create a teacher profile. You can set up their login separately after saving.",
        )}
      />
      <Card>
        <TeacherForm />
      </Card>
    </>
  );
}
