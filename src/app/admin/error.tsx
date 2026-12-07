"use client";
import { Button } from "@/components/ui/button";

export default function AdminError({ reset }: { reset: () => void }) {
  return (
    <section
      role="alert"
      className="rounded-xl border border-border bg-card p-8"
    >
      <h1 className="text-2xl font-semibold">This page couldn’t load</h1>
      <p className="my-4 text-muted-foreground">
        Try again. If the problem continues, contact your school administrator.
      </p>
      <Button onClick={reset}>Try again</Button>
    </section>
  );
}
