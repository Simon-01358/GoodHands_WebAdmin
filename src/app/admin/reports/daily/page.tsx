import { BookOpen } from "lucide-react";
import { FeaturePlaceholder } from "@/components/feature-placeholder";

export const metadata = { title: "Attendance reports" };
export default function Page() {
  return (
    <FeaturePlaceholder
      title="Attendance reports"
      description="Review daily attendance and recorded teaching activity."
      icon={BookOpen}
      capabilities={[
        "School-date attendance report",
        "Teacher history with date ranges",
        "Backend teaching-time totals",
        "Open-class recovery with a reason",
      ]}
    />
  );
}
