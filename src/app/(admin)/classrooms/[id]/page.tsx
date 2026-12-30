import { getI18n } from "@/lib/i18n/server";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AuthError } from "@/lib/auth-contract";
import { requireAdmin } from "@/lib/server/goodhands-client";
import { readClassroom } from "@/lib/server/classrooms";
import { ClassroomDetails } from "@/features/classrooms/classroom-details";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
export const metadata = { title: "Classroom details" };
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { t } = await getI18n();
  await requireAdmin();
  let room;
  try {
    room = await readClassroom((await params).id);
  } catch (e) {
    if (e instanceof AuthError && e.status === 404) notFound();
    throw e;
  }
  return (
    <>
      <PageHeading
        eyebrow={t("Teaching spaces")}
        title={room.code}
        description={room.name ?? t("Classroom registry record")}
        action={
          <Button asChild variant="outline">
            <Link href="/classrooms">Back to classrooms</Link>
          </Button>
        }
      />
      <ClassroomDetails key={room.id} initial={room} />
    </>
  );
}
