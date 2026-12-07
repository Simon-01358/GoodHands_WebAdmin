import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/server/goodhands-client";
import { LoginForm } from "@/features/auth/login-form";
export const metadata = { title: "Admin sign in" };
export const dynamic = "force-dynamic";
export default async function LoginPage() {
  if (await currentAdmin()) redirect("/admin");
  return (
    <Suspense fallback={<p>Loading sign in…</p>}>
      <LoginForm />
    </Suspense>
  );
}
