import { getI18n } from "@/lib/i18n/server";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readSubjects } from "@/lib/server/subjects";
import { SubjectManager } from "@/features/subjects/subject-manager";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
export const metadata = { title: "Subjects" };
export default async function Subjects() {
  const { t } = await getI18n();
  await requireAdmin();
  const items = await readSubjects(
    new URLSearchParams({ active: "all", limit: "100", offset: "0" }),
  );
  return (
    <>
      <PageHeading
        eyebrow={t("Curriculum")}
        title={t("Subjects")}
        description={t(
          "Manage active subjects teachers can choose when they start a class.",
        )}
      />
      <Card>
        <SubjectManager items={items} />
      </Card>
    </>
  );
}
