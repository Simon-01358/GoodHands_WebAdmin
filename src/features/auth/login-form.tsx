"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { authRequest, authMessage } from "./browser-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const subscribe = () => () => {};

export function LoginForm() {
  const { t } = useI18n();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const params = useSearchParams();
  const reason = params.get("reason");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await authRequest("login", {
        email: form.get("email"),
        password: form.get("password"),
      });
      window.location.replace("/admin");
    } catch (error) {
      setError(authMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      id="main-content"
      className="grid min-h-dvh place-items-center bg-background px-5 py-10"
    >
      <section className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-sm sm:p-9">
        <div className="mb-8 flex justify-center">
          <Image
            src="/admin/branding/good-hands-laos.jpg"
            alt={t("Good Hands Laos")}
            width={342}
            height={331}
            className="h-auto w-36"
            loading="eager"
          />
        </div>
        <p className="text-center text-xs font-bold tracking-[0.16em] text-primary uppercase">
          {t("Admin portal")}
        </p>
        <h1 className="mt-2 text-center text-2xl font-semibold">
          {t("Sign in to your account")}
        </h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">
          {t("Use the email and password provided by your administrator.")}
        </p>
        {reason === "password-changed" && (
          <p role="status" className="mt-4 text-sm text-primary">
            {t("Password changed. Sign in with your new password.")}
          </p>
        )}
        {reason === "expired" && (
          <p role="status" className="mt-4 text-sm text-muted-foreground">
            {t("Please sign in to continue.")}
          </p>
        )}
        {reason === "signed-out" && (
          <p role="status" className="mt-4 text-sm text-primary">
            {t("You have signed out.")}
          </p>
        )}
        <noscript>
          <p className="mt-4 text-sm">
            {t("Enable JavaScript to sign in securely.")}
          </p>
        </noscript>
        <form method="post" onSubmit={submit} className="mt-8 space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium">
              {t("Email")}
            </label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              maxLength={254}
              required
              disabled={busy}
            />
          </div>
          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium"
            >
              {t("Password")}
            </label>
            <Input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              maxLength={512}
              required
              disabled={busy}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {t(error)}
            </p>
          )}
          <Button type="submit" disabled={busy || !hydrated} className="w-full">
            {busy ? t("Signing in…") : t("Sign in")}
          </Button>
        </form>
        <p className="mt-6 text-center text-xs leading-5 text-muted-foreground">
          {t("Forgot your password? Contact your school administrator.")}
        </p>
      </section>
    </main>
  );
}
