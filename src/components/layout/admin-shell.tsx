"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  ArrowUpRight,
  BookOpen,
  Building2,
  CheckCheck,
  ChevronRight,
  HeartHandshake,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
  X,
} from "lucide-react";
import { publicConfig } from "@/lib/config";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const navigation = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/arrivals", label: "Arrivals", icon: CheckCheck },
  { href: "/admin/teachers", label: "Teachers", icon: Users },
  { href: "/admin/classrooms", label: "Classrooms", icon: Building2 },
  { href: "/admin/reports/daily", label: "Reports", icon: BookOpen },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function Brand() {
  return (
    <Link href="/admin" className="flex min-h-11 items-center gap-3 rounded-lg">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white">
        <HeartHandshake size={23} aria-hidden="true" />
      </span>
      <span>
        <span className="block text-lg font-bold tracking-tight">
          {publicConfig.schoolName}
        </span>
        <span className="block text-[11px] font-semibold tracking-[0.15em] text-muted-foreground uppercase">
          School administration
        </span>
      </span>
    </Link>
  );
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={mobile ? "Mobile navigation" : "Main navigation"}
      className="space-y-1.5"
    >
      {navigation.map(({ href, label, icon: Icon }) => {
        const active =
          href === "/admin" ? pathname === href : pathname.startsWith(href);
        const link = (
          <Link
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon size={19} aria-hidden="true" />
            {label}
            {active && (
              <span
                className="ml-auto size-1.5 rounded-full bg-primary"
                aria-hidden="true"
              />
            )}
          </Link>
        );
        return mobile ? (
          <Dialog.Close asChild key={href}>
            {link}
          </Dialog.Close>
        ) : (
          <div key={href}>{link}</div>
        );
      })}
    </nav>
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const current = navigation.find(({ href }) =>
    href === "/admin" ? pathname === href : pathname.startsWith(href),
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-border bg-card px-5 py-7 lg:flex">
        <Brand />
        <p className="mt-12 mb-3 px-3 text-[10px] font-bold tracking-[0.18em] text-muted-foreground uppercase">
          Workspace
        </p>
        <Navigation />
        <div className="mt-auto rounded-xl border border-border bg-background p-4">
          <p className="text-sm font-semibold">A connected school day</p>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Teachers, classrooms and attendance, together in one place.
          </p>
          <Link
            href="/admin/settings"
            className="mt-3 inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary"
          >
            Portal settings <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <p className="mt-5 px-2 text-xs text-muted-foreground">
          GoodHands · Admin portal
        </p>
      </aside>
      <div className="min-w-0">
        <header className="flex min-h-20 items-center justify-between gap-3 border-b border-border bg-card px-5 sm:px-9">
          <div className="flex items-center gap-3">
            <Dialog.Root>
              <Dialog.Trigger asChild>
                <Button
                  variant="ghost"
                  className="px-3 lg:hidden"
                  aria-label="Open navigation"
                >
                  <Menu size={22} />
                </Button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
                <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[min(88vw,320px)] overflow-y-auto bg-card p-6 shadow-xl">
                  <Dialog.Title className="sr-only">
                    Admin navigation
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    Choose a section of the school admin portal.
                  </Dialog.Description>
                  <div className="mb-10 flex items-center justify-between gap-2">
                    <Brand />
                    <Dialog.Close asChild>
                      <Button
                        variant="ghost"
                        className="px-2"
                        aria-label="Close navigation"
                      >
                        <X size={21} />
                      </Button>
                    </Dialog.Close>
                  </div>
                  <Navigation mobile />
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
            <div className="flex items-center gap-2 text-sm">
              <span className="hidden text-muted-foreground sm:inline">
                Workspace
              </span>
              <ChevronRight
                size={14}
                className="hidden text-muted-foreground sm:block"
                aria-hidden="true"
              />
              <span className="font-medium">{current?.label ?? "Admin"}</span>
            </div>
          </div>
          <span className="rounded-full border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground">
            Foundation preview
          </span>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1440px] px-5 py-8 outline-none sm:px-9 sm:py-10"
        >
          {children}
        </main>
        <footer className="mx-5 flex flex-wrap justify-between gap-2 border-t border-border py-5 text-xs text-muted-foreground sm:mx-9">
          <span>{publicConfig.schoolName} administration</span>
          <span>School timezone · {publicConfig.schoolTimezone}</span>
        </footer>
      </div>
    </div>
  );
}
