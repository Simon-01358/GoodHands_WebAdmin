import Link from "next/link";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";
import { Button } from "@/components/ui/button";
export function InvalidFilters({
  title,
  message,
  path,
}: {
  title: string;
  message: string;
  path: string;
}) {
  return (
    <>
      <PageHeading
        eyebrow="School attendance"
        title={title}
        description="Review attendance using a school date and supported filters."
      />
      <Card>
        <p role="alert">{message}</p>
        <Button asChild className="mt-4">
          <Link href={path}>Reset filters</Link>
        </Button>
      </Card>
    </>
  );
}
export function searchParameters(
  values: Record<string, string | string[] | undefined>,
) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) value.forEach((v) => params.append(key, v));
    else if (value !== undefined) params.set(key, value);
  }
  return params;
}
