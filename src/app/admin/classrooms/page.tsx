import { Building2 } from "lucide-react";
import { FeaturePlaceholder } from "@/components/feature-placeholder";

export const metadata = { title: "Classrooms" };
export default function Page() {
  return (
    <FeaturePlaceholder
      title="Classrooms"
      description="Maintain the physical rooms available for teaching."
      icon={Building2}
      capabilities={[
        "Create and edit classrooms",
        "Filter active and inactive rooms",
        "Activate or deactivate rooms",
        "Delete unused classrooms",
      ]}
    />
  );
}
