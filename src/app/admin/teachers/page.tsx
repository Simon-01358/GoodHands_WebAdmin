import { Users } from "lucide-react";
import { FeaturePlaceholder } from "@/components/feature-placeholder";

export const metadata = { title: "Teachers" };
export default function Page() {
  return (
    <FeaturePlaceholder
      title="Teachers"
      description="Manage teacher profiles and help teachers set up their login."
      icon={Users}
      capabilities={[
        "Paginated teacher registry",
        "Create and view teacher profiles",
        "Activate or deactivate teachers",
        "Issue or replace login invitations",
      ]}
    />
  );
}
