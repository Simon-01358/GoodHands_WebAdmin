import { CheckCheck } from "lucide-react";
import { FeaturePlaceholder } from "@/components/feature-placeholder";

export const metadata = { title: "Arrivals" };
export default function Page() {
  return (
    <FeaturePlaceholder
      title="Arrivals"
      description="Review arrival requests and verify teachers are physically at school."
      icon={CheckCheck}
      capabilities={[
        "School-date and status filters",
        "Confirm verified arrivals",
        "Reject with a reason",
        "Refresh after competing decisions",
      ]}
    />
  );
}
