import { SessionBoundary } from "@/features/auth/session-boundary";
import { AdminShell } from "@/components/layout/admin-shell";
import { requireAdmin } from "@/lib/server/goodhands-client";
export const dynamic = "force-dynamic";
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requireAdmin();
  return (
    <SessionBoundary>
      <AdminShell adminEmail={admin.admin.email}>{children}</AdminShell>
    </SessionBoundary>
  );
}
