import { requireAdmin } from "@/lib/server/goodhands-client";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
import { TeacherForm } from "@/features/teachers/teacher-form";
export const metadata = { title: "Register teacher" };
export default async function NewTeacher() {
  await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow="Teacher registry"
        title="Register teacher"
        description="Create a teacher profile. You can set up their login separately after saving."
      />
      <Card>
        <TeacherForm />
      </Card>
    </>
  );
}
