import { requireAdmin } from "@/lib/server/goodhands-client";
import { CreateClassroom } from "@/features/classrooms/create-classroom";
import { PageHeading } from "@/components/ui/page-heading";
import { Card } from "@/components/ui/card";
export const metadata = { title: "Create classroom" };
export default async function Page() {
  await requireAdmin();
  return (
    <>
      <PageHeading
        eyebrow="Teaching spaces"
        title="Create classroom"
        description="Add a physical room to the classroom registry."
      />
      <Card>
        <CreateClassroom />
      </Card>
    </>
  );
}
