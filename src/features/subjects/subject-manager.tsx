"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { browserBusiness } from "@/lib/browser-business";
import { authMessage } from "@/features/auth/browser-auth";
import { useOnline } from "@/features/attendance/use-live-attendance";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Subject } from "./contract";
export function SubjectManager({ items }: { items: Subject[] }) {
  const router = useRouter(),
    online = useOnline();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function run(work: () => Promise<unknown>) {
    if (busy || !online) return false;
    setBusy(true);
    setError("");
    try {
      await work();
      router.refresh();
      return true;
    } catch (e) {
      setError(authMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    const data = new FormData(f);
    const created = await run(() =>
      browserBusiness("admin/subjects", {
        method: "POST",
        body: {
          code: data.get("code"),
          name: data.get("name"),
        },
      }),
    );
    if (created) f.reset();
  }
  return (
    <div className="grid gap-6">
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {!online && (
        <p role="status">You’re offline. Reconnect to manage subjects.</p>
      )}
      <form
        onSubmit={create}
        className="grid max-w-2xl gap-4 rounded-xl border border-border p-5 sm:grid-cols-[1fr_2fr_auto] sm:items-end"
      >
        <label className="grid gap-2 text-sm">
          Code
          <Input
            name="code"
            required
            maxLength={32}
            disabled={busy || !online}
          />
        </label>
        <label className="grid gap-2 text-sm">
          Subject name
          <Input
            name="name"
            required
            maxLength={100}
            disabled={busy || !online}
          />
        </label>
        <Button type="submit" disabled={busy || !online}>
          Add subject
        </Button>
      </form>
      {items.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="p-3">Code</th>
                <th className="p-3">Name</th>
                <th className="p-3">Status</th>
                <th className="p-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <SubjectRow
                  key={s.id}
                  subject={s}
                  busy={busy || !online}
                  run={run}
                />
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No subjects yet. Add a subject above.</p>
      )}
    </div>
  );
}
function SubjectRow({
  subject: s,
  busy,
  run,
}: {
  subject: Subject;
  busy: boolean;
  run: (f: () => Promise<unknown>) => Promise<boolean>;
}) {
  const [code, setCode] = useState(s.code),
    [name, setName] = useState(s.name);
  return (
    <tr className="border-b border-border">
      <td className="p-3">
        <Input
          aria-label={`${s.code} code`}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          disabled={busy}
        />
      </td>
      <td className="p-3">
        <Input
          aria-label={`${s.code} name`}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={busy}
        />
      </td>
      <td className="p-3">{s.active ? "Active" : "Inactive"}</td>
      <td className="flex flex-wrap gap-2 p-3">
        <Button
          className="min-h-9 px-3"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(() =>
              browserBusiness(`admin/subjects/${s.id}`, {
                method: "PATCH",
                body: { code, name },
              }),
            )
          }
        >
          Save
        </Button>
        <Button
          className="min-h-9 px-3"
          variant="outline"
          disabled={busy}
          onClick={() =>
            void run(() =>
              browserBusiness(`admin/subjects/${s.id}`, {
                method: "PATCH",
                body: { active: !s.active },
              }),
            )
          }
        >
          {s.active ? "Deactivate" : "Activate"}
        </Button>
        <Button
          className="min-h-9 border border-red-700 px-3 text-red-700"
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                `Delete ${s.code}? Referenced subjects cannot be deleted.`,
              )
            )
              void run(() =>
                browserBusiness(`admin/subjects/${s.id}`, { method: "DELETE" }),
              );
          }}
        >
          Delete
        </Button>
      </td>
    </tr>
  );
}
