"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import { classroomBody, type Classroom } from "./contract";
import { BusinessError } from "@/lib/business-error";
import { browserBusiness } from "@/lib/browser-business";
import { authMessage } from "@/features/auth/browser-auth";
import { useOnline } from "@/features/attendance/use-live-attendance";
import { schoolTimestamp } from "@/lib/dates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
export function ClassroomDetails({ initial }: { initial: Classroom }) {
  const router = useRouter();
  const online = useOnline();
  const [room, setRoom] = useState(initial);
  const [code, setCode] = useState(initial.code);
  const [name, setName] = useState(initial.name ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activityOpen, setActivityOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [inUse, setInUse] = useState(false);
  function saved(next: Classroom) {
    setRoom(next);
    setCode(next.code);
    setName(next.name ?? "");
    router.refresh();
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!online || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const patch: Record<string, string> = {};
      if (code.trim().toUpperCase() !== room.code) patch.code = code;
      if (name.trim() !== (room.name ?? "")) patch.name = name;
      if (!Object.keys(patch).length) {
        setNotice("No changes to save.");
        return;
      }
      const updated = await browserBusiness<Classroom>(
        `admin/classrooms/${room.id}`,
        { method: "PATCH", body: classroomBody(patch, true) },
      );
      saved(updated);
      setNotice("Classroom saved. Recorded room snapshots remain unchanged.");
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function activity(active: boolean) {
    if (!online || busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await browserBusiness<Classroom>(
        `admin/classrooms/${room.id}`,
        { method: "PATCH", body: { active } },
      );
      // Keep genuine unsaved edits, but refresh untouched fields from the
      // returned record so an activity change cannot resurrect stale values.
      if (code.trim().toUpperCase() === room.code) setCode(updated.code);
      if (name.trim() === (room.name ?? "")) setName(updated.name ?? "");
      setRoom(updated);
      setActivityOpen(false);
      setDeleteOpen(false);
      setInUse(false);
      setNotice(
        `Classroom ${active ? "activated" : "deactivated"}. Existing class history is preserved.`,
      );
      router.refresh();
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    if (!online || busy) return;
    setBusy(true);
    setError("");
    setInUse(false);
    try {
      await browserBusiness<null>(`admin/classrooms/${room.id}`, {
        method: "DELETE",
      });
      router.replace("/admin/classrooms");
      router.refresh();
    } catch (e) {
      setError(authMessage(e));
      if (e instanceof BusinessError && e.code === "CLASSROOM_IN_USE")
        setInUse(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Classroom details</h2>
          <Badge>{room.active ? "Active" : "Inactive"}</Badge>
        </div>
        {!online && (
          <p role="status" className="mt-4 text-sm">
            You’re offline. Reconnect to save changes.
          </p>
        )}
        {notice && (
          <p role="status" className="mt-4 text-sm text-primary">
            {notice}
          </p>
        )}
        {error && !activityOpen && !deleteOpen && (
          <p role="alert" className="mt-4 text-sm text-red-700">
            {error}
          </p>
        )}
        <form method="post" onSubmit={save} className="mt-6 grid gap-5">
          <label className="grid gap-2 text-sm">
            Classroom code
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              disabled={busy}
            />
          </label>
          <label className="grid gap-2 text-sm">
            Classroom name (optional)
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
          </label>
          <p className="text-xs leading-5 text-muted-foreground">
            Blank name clears the optional name. Code/name changes affect future
            classes; recorded room codes stay as they were at class start.
          </p>
          <Button type="submit" disabled={busy || !online} className="w-fit">
            {busy ? "Saving…" : "Save changes"}
          </Button>
        </form>
        <p className="mt-6 text-xs text-muted-foreground">
          Last updated {schoolTimestamp(room.updated_at)}
        </p>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">Availability and history</h2>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          Active rooms are available to teachers. Deactivate a room to retire it
          while keeping all class records. Only unused rooms can be permanently
          deleted.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <Dialog.Root
            open={activityOpen}
            onOpenChange={(open) => {
              if (!busy) {
                setActivityOpen(open);
                setError("");
              }
            }}
          >
            <Dialog.Trigger asChild>
              <Button variant="outline" disabled={!online || busy}>
                {room.active ? "Deactivate classroom" : "Activate classroom"}
              </Button>
            </Dialog.Trigger>
            <Modal
              title={
                room.active
                  ? "Deactivate this classroom?"
                  : "Activate this classroom?"
              }
              description={`${room.code}: ${room.active ? "Teachers will no longer be able to choose this room for new classes." : "Teachers can choose this room for new classes."} Recorded classes are preserved.`}
              busy={busy}
            >
              {error && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="mt-6 flex gap-3">
                <Button
                  disabled={busy || !online}
                  onClick={() => void activity(!room.active)}
                >
                  {room.active ? "Confirm deactivation" : "Confirm activation"}
                </Button>
                <Dialog.Close asChild>
                  <Button variant="outline" disabled={busy}>
                    Cancel
                  </Button>
                </Dialog.Close>
              </div>
            </Modal>
          </Dialog.Root>
          <Dialog.Root
            open={deleteOpen}
            onOpenChange={(open) => {
              if (!busy) {
                setDeleteOpen(open);
                setError("");
                setInUse(false);
              }
            }}
          >
            <Dialog.Trigger asChild>
              <Button variant="outline" disabled={!online || busy}>
                Delete classroom
              </Button>
            </Dialog.Trigger>
            <Modal
              title="Delete this classroom?"
              description={`${room.code} will be permanently removed if it has never been used. Existing class records and room snapshots will never be removed.`}
              busy={busy}
            >
              {error && (
                <p role="alert" className="mt-4 text-sm text-red-700">
                  {error}
                </p>
              )}
              <div className="mt-6 flex flex-wrap gap-3">
                {inUse ? (
                  <Button
                    disabled={busy || !online || !room.active}
                    onClick={() => void activity(false)}
                  >
                    {room.active
                      ? "Deactivate instead"
                      : "Already inactive — keep this record"}
                  </Button>
                ) : (
                  <Button disabled={busy || !online} onClick={remove}>
                    Permanently delete
                  </Button>
                )}
                <Dialog.Close asChild>
                  <Button variant="outline" disabled={busy}>
                    Cancel
                  </Button>
                </Dialog.Close>
              </div>
            </Modal>
          </Dialog.Root>
        </div>
        <Button asChild variant="ghost" className="mt-5">
          <Link href="/admin/classrooms">Back to classrooms</Link>
        </Button>
      </Card>
    </div>
  );
}
