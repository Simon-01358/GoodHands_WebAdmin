"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { teacherRequest } from "./browser-api";
import { TeacherError, validateCreate, type Teacher } from "./contract";
import { authMessage } from "@/features/auth/browser-auth";
const fields = [
  {
    key: "employee_code",
    label: "Employee code",
    required: true,
    type: "text",
    hint: "Unique school identifier; 1–32 letters, digits, dots, underscores or hyphens.",
  },
  { key: "first_name", label: "First name", required: true, type: "text" },
  { key: "last_name", label: "Last name", type: "text" },
  { key: "date_of_birth", label: "Date of birth", type: "date" },
  {
    key: "email",
    label: "Contact email",
    type: "email",
    hint: "Optional profile contact address. Login email is confirmed separately.",
  },
  { key: "phone", label: "Phone", type: "tel" },
];
export function TeacherForm() {
  const { t } = useI18n();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [field, setField] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setError("");
    setField("");
    setBusy(true);
    try {
      const body = validateCreate(Object.fromEntries(new FormData(form)));
      const teacher = await teacherRequest<Teacher>("teachers", {
        method: "POST",
        body,
      });
      router.replace(`//teachers/${teacher.id}?created=1`);
      router.refresh();
    } catch (e) {
      setError(authMessage(e));
      if (e instanceof TeacherError && e.field) {
        setField(e.field);
        form
          .querySelector<HTMLInputElement>(
            `[name="${fields.some((f) => f.key === e.field) ? e.field : "employee_code"}"]`,
          )
          ?.focus();
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <form method="post" onSubmit={submit} className="max-w-3xl">
      <p className="mb-6 text-sm text-muted-foreground">
        {t(
          "Employee code and first name are required. All other fields are optional.",
        )}
      </p>
      {error && (
        <div
          role="alert"
          className="mb-5 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800"
        >
          {t(error)}
        </div>
      )}
      <div className="grid gap-6 sm:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key}>
            <label htmlFor={f.key} className="mb-2 block text-sm font-medium">
              {t(f.label)}
              {f.required ? " *" : t(" (optional)")}
            </label>
            <Input
              id={f.key}
              name={f.key}
              type={f.type}
              required={f.required}
              disabled={busy}
              aria-invalid={field === f.key || undefined}
              aria-describedby={f.hint ? `${f.key}-hint` : undefined}
            />
            {f.hint && (
              <p
                id={`${f.key}-hint`}
                className="mt-2 text-xs leading-5 text-muted-foreground"
              >
                {t(f.hint)}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? t("Saving…") : t("Save teacher profile")}
        </Button>
        <Button asChild variant="outline">
          <Link href="/teachers">{t("Cancel")}</Link>
        </Button>
      </div>
    </form>
  );
}
