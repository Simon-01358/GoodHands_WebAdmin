import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main id="main-content" className="mx-auto max-w-xl px-6 py-24">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-3 text-3xl font-semibold">Page not found</h1>
      <p className="my-6 text-muted-foreground">
        This address doesn’t match a page in the admin portal.
      </p>
      <Button asChild>
        <Link href="/admin">Back to overview</Link>
      </Button>
    </main>
  );
}
