"use client";
import { useI18n } from "@/lib/i18n/provider";

import Link from "next/link";
import { SignOut } from "@/features/auth/sign-out";
import Image from "next/image";
import { usePathname } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import {
  BookOpen,
  Building2,
  BookOpenCheck,
  CheckCheck,
  ChevronRight,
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
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/arrivals", label: "Arrivals", icon: CheckCheck },
  { href: "/teachers", label: "Teachers", icon: Users },
  { href: "/classrooms", label: "Classrooms", icon: Building2 },
  { href: "/subjects", label: "Subjects", icon: BookOpenCheck },
  { href: "/reports/daily", label: "Reports", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];

function Brand() {
  const { t } = useI18n();
  return (
    <Link
      href="/"
      className="flex shrink-0 flex-col items-center gap-3 rounded-lg px-3 py-1"
    >
      <Image
        src="/admin/branding/good-hands-laos.jpg"
        alt={t("Good Hands Laos")}
        width={342}
        height={331}
        loading="eager"
        sizes="(max-width: 639px) 132px, 148px"
        className="h-auto w-[132px] sm:w-[148px]"
      />
      <span className="text-center text-[10px] font-semibold tracking-[0.17em] text-muted-foreground uppercase">
        {t("School administration")}
      </span>
      <span
        className="flex h-1 w-20 overflow-hidden rounded-full"
        aria-hidden="true"
      >
        <span className="flex-1 bg-primary" />
        <span className="flex-1 bg-accent" />
        <span className="flex-1 bg-brand-green" />
        <span className="flex-1 bg-brand-yellow" />
        <span className="flex-1 bg-brand-red" />
      </span>
    </Link>
  );
}

function Navigation({ mobile = false }: { mobile?: boolean }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const routePath = pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
  return (
    <nav
      aria-label={mobile ? t("Mobile navigation") : t("Main navigation")}
      className="shrink-0 space-y-1.5"
    >
      {navigation.map(({ href, label, icon: Icon }) => {
        const active =
          href === "/" ? routePath === href : routePath.startsWith(href);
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
            {t(label)}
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

export function AdminShell({
  children,
  adminEmail,
}: {
  children: React.ReactNode;
  adminEmail: string;
}) {
  const { t } = useI18n();
  const pathname = usePathname();
  const routePath = pathname.replace(/^\/admin(?=\/|$)/, "") || "/";
  const current = navigation.find(({ href }) =>
    href === "/" ? routePath === href : routePath.startsWith(href),
  );
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col overflow-y-auto border-r border-border bg-card px-5 py-7 lg:flex">
        <Brand />
        <p className="mt-8 mb-3 px-3 text-[10px] font-bold tracking-[0.18em] text-muted-foreground uppercase">
          {t("Workspace")}
        </p>
        <Navigation />
        <p className="mt-auto shrink-0 px-2 pt-6 text-xs text-muted-foreground">
          {t("Good Hands Laos · Admin portal")}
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
                  aria-label={t("Open navigation")}
                >
                  <Menu size={22} />
                </Button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-40 bg-black/35" />
                <Dialog.Content className="fixed inset-y-0 left-0 z-50 w-[min(88vw,320px)] overflow-y-auto bg-card p-6 shadow-xl">
                  <Dialog.Title className="sr-only">
                    {t("Admin navigation")}
                  </Dialog.Title>
                  <Dialog.Description className="sr-only">
                    {t("Choose a section of the school admin portal.")}
                  </Dialog.Description>
                  <div className="mb-7 flex items-start justify-between gap-2">
                    <Brand />
                    <Dialog.Close asChild>
                      <Button
                        variant="ghost"
                        className="px-2"
                        aria-label={t("Close navigation")}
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
                {t("Workspace")}
              </span>
              <ChevronRight
                size={14}
                className="hidden text-muted-foreground sm:block"
                aria-hidden="true"
              />
              <span className="font-medium">
                {t(current?.label ?? "Admin")}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden max-w-48 truncate text-xs text-muted-foreground sm:block">
              {adminEmail}
            </span>
            <SignOut />
          </div>
        </header>
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto max-w-[1440px] px-5 py-8 outline-none sm:px-9 sm:py-10"
        >
          {children}
        </main>
        <footer className="mx-5 flex flex-wrap justify-between gap-2 border-t border-border py-5 text-xs text-muted-foreground sm:mx-9">
          <span>
            {publicConfig.schoolName} {t(" administration")}
          </span>
          <span>
            {t("School timezone · ")}
            {publicConfig.schoolTimezone}
          </span>
        </footer>
      </div>
    </div>
  );
}
