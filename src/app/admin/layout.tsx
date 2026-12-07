import { AdminShell } from "@/components/layout/admin-shell";

// Foundation preview only: these routes render no protected data and perform no API calls.
// Add request-scoped Go session checks here AND at data access in F1.
export const dynamic = "force-dynamic";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AdminShell>{children}</AdminShell>;
}
