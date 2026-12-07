import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CheckCheck,
  CircleCheck,
  Clock3,
  LockKeyhole,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeading } from "@/components/ui/page-heading";

export const metadata = { title: "Overview" };

const areas = [
  {
    title: "Arrival approvals",
    description: "Review arrival requests and confirm teachers are at school.",
    href: "/admin/arrivals",
    icon: CheckCheck,
  },
  {
    title: "Teacher registry",
    description:
      "Manage teacher profiles and set up personal login invitations.",
    href: "/admin/teachers",
    icon: Users,
  },
  {
    title: "Classrooms",
    description: "Keep the physical classroom registry up to date.",
    href: "/admin/classrooms",
    icon: Building2,
  },
];

export default function Overview() {
  return (
    <>
      <PageHeading
        eyebrow="Your school, at a glance"
        title="School overview"
        description="A shared workspace for the people and places behind every school day."
      />
      <section className="relative mb-7 overflow-hidden rounded-2xl bg-linear-to-br from-hero via-primary to-[#00769f] px-6 py-8 text-white sm:px-9 sm:py-10">
        <div
          className="pointer-events-none absolute -top-20 -right-16 size-72 rounded-full border-[40px] border-white/5"
          aria-hidden="true"
        />
        <div className="relative max-w-xl">
          <p className="text-xs font-semibold tracking-[0.16em] text-hero-muted uppercase">
            Welcome to Good Hands Laos
          </p>
          <h2 className="mt-3 text-2xl leading-tight font-semibold sm:text-3xl">
            More clarity for your team.
            <br />
            More care for your school.
          </h2>
          <p className="mt-4 max-w-lg text-sm leading-6 text-hero-muted">
            Manage teacher arrivals, classroom records and daily attendance from
            one central workspace.
          </p>
          <Button
            asChild
            variant="outline"
            className="mt-6 border-transparent text-primary"
          >
            <Link href="/admin/teachers">
              Explore teacher management{" "}
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </Button>
        </div>
      </section>
      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Teachers",
            detail: "Registry connection pending",
            icon: Users,
          },
          {
            label: "Pending arrivals",
            detail: "Approval queue connection pending",
            icon: Clock3,
          },
          {
            label: "Classrooms",
            detail: "Classroom connection pending",
            icon: Building2,
          },
        ].map(({ label, detail, icon: Icon }) => (
          <Card key={label}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium text-muted-foreground">
                {label}
              </h2>
              <Icon size={19} className="text-primary" aria-hidden="true" />
            </div>
            <p
              className="mt-5 text-3xl font-semibold"
              aria-label="Not connected"
            >
              —
            </p>
            <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
          </Card>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Your workspace</h2>
            <Badge>Getting started</Badge>
          </div>
          <p className="mb-2 text-sm text-muted-foreground">
            The essentials for everyday school administration.
          </p>
          <div className="divide-y divide-border">
            {areas.map(({ title, description, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                className="group flex min-h-24 items-center gap-4 rounded-lg py-5"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-muted text-primary">
                  <Icon size={21} aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold group-hover:text-primary">
                    {title}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                    {description}
                  </span>
                </span>
                <ArrowRight
                  size={17}
                  className="ml-auto shrink-0 text-muted-foreground group-hover:text-primary"
                  aria-hidden="true"
                />
              </Link>
            ))}
          </div>
        </Card>
        <Card className="bg-accent-soft">
          <span className="mb-5 inline-flex size-11 items-center justify-center rounded-xl bg-card text-primary">
            <LockKeyhole size={21} aria-hidden="true" />
          </span>
          <h2 className="text-lg font-semibold">A secure starting point</h2>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">
            Your workspace is ready. Your admin session is active. School
            management features will be connected in the next phase.
          </p>
          <div className="mt-6 flex items-center gap-2 text-xs font-medium text-primary">
            <CircleCheck size={16} aria-hidden="true" />
            No school records loaded
          </div>
          <Button asChild variant="outline" className="mt-6 w-full">
            <Link href="/admin/settings">
              View portal settings <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </Button>
        </Card>
      </div>
    </>
  );
}
