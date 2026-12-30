"use client";
import { useI18n } from "@/lib/i18n/provider";

import { useEffect, useState, useRef } from "react";
import { usePathname, useSearchParams, useRouter } from "next/navigation";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { authMessage } from "@/features/auth/browser-auth";
import { teacherRequest } from "./browser-api";
import {
  validateInvitation,
  type Teacher,
  type Invitation,
  type LoginStatus,
} from "./contract";
import { publicConfig } from "@/lib/config";

function Modal({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  const { t } = useI18n();
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
      <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-card p-6 shadow-xl">
        <Dialog.Title className="pr-8 text-xl font-semibold">
          {t(title)}
        </Dialog.Title>
        <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
          {t(description)}
        </Dialog.Description>
        {children}
        <Dialog.Close asChild>
          <Button
            className="absolute top-3 right-3 px-2"
            variant="ghost"
            aria-label={t("Close dialog")}
          >
            <X size={20} />
          </Button>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
export function TeacherControls({
  initialTeacher,
}: {
  initialTeacher: Teacher;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [teacher, setTeacher] = useState(initialTeacher);
  const [status, setStatus] = useState<LoginStatus | null>(null);
  const [statusError, setStatusError] = useState("");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [activityOpen, setActivityOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState(initialTeacher.email ?? "");
  const [confirmed, setConfirmed] = useState(false);
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [copied, setCopied] = useState(false);
  const generation = useRef(0);
  const pathname = usePathname();
  const search = useSearchParams();
  const location = pathname + "?" + search.toString();
  useEffect(() => {
    const controller = new AbortController();
    teacherRequest<{ status: LoginStatus }>(
      `admin/teachers/${teacher.id}/login-status`,
      { signal: controller.signal },
    )
      .then((data) => {
        setStatus(data.status);
        if (data.status === "pending" || data.status === "expired")
          setConfirmed(false);
        setStatusError("");
      })
      .catch((e) => {
        if (!controller.signal.aborted) setStatusError(authMessage(e));
      });
    return () => controller.abort();
  }, [teacher.id, teacher.active, reload]);
  // Store invitation only in a dialog attached to this exact navigation. Unmount,
  // closing, history navigation and activity mutations all discard the link.
  const [dialogLocation, setDialogLocation] = useState(location);
  useEffect(() => {
    function discard() {
      generation.current++;
      setInvitation(null);
      setInviteOpen(false);
    }
    window.addEventListener("pagehide", discard);
    return () => {
      window.removeEventListener("pagehide", discard);
      discard();
    };
  }, [location]);

  const visibleInvite = inviteOpen && dialogLocation === location;
  function closeInvite(open: boolean) {
    setInviteOpen(open);
    if (!open) {
      generation.current++;
      setInvitation(null);
      setConfirmed(false);
      setCopied(false);
      setError("");
    }
  }
  async function activity() {
    setBusy(true);
    setError("");
    try {
      const updated = await teacherRequest<Teacher>(`teachers/${teacher.id}`, {
        method: "PATCH",
        body: { active: !teacher.active },
      });
      setTeacher(updated);
      setStatus(null);
      setInvitation(null);
      setNotice(
        `Teacher ${updated.active ? "activated" : "deactivated"}. Existing login sessions remain revoked.`,
      );
      setActivityOpen(false);
      router.refresh();
      setReload((n) => n + 1);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function issue() {
    const currentGeneration = generation.current;
    setBusy(true);
    setError("");
    try {
      const body = validateInvitation({ login_email: email });
      const link = await teacherRequest<Invitation>(
        `admin/teachers/${teacher.id}/invitations`,
        { method: "POST", body },
      );
      if (currentGeneration === generation.current) setInvitation(link);
      setStatus("pending");
      setReload((n) => n + 1);
    } catch (e) {
      setError(authMessage(e));
      setReload((n) => n + 1);
    } finally {
      setBusy(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(invitation!.setup_url);
      setCopied(true);
    } catch {
      setCopied(false);
      setError(
        "Copy is unavailable. Select the setup link and copy it manually.",
      );
    }
  }
  return (
    <div className="space-y-6">
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-border bg-accent-soft p-4 text-sm"
        >
          {t(notice)}
        </p>
      )}
      <Card>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("Teacher activity")}</h2>
          <Badge>{teacher.active ? t("Active") : t("Inactive")}</Badge>
        </div>
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {t(
            "Deactivation prevents teacher login and revokes existing sessions. Open classes and attendance history are preserved. Reactivation permits a new login.",
          )}
        </p>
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
            <Button variant="outline" className="mt-5">
              {teacher.active ? t("Deactivate teacher") : t("Activate teacher")}
            </Button>
          </Dialog.Trigger>
          <Modal
            title={
              teacher.active
                ? t("Deactivate this teacher?")
                : t("Activate this teacher?")
            }
            description={t(
              "This activity change revokes existing teacher sessions. Attendance history and open classes are preserved; open classes may need admin recovery later.",
            )}
          >
            {error && (
              <p role="alert" className="mt-4 text-sm text-red-700">
                {t(error)}
              </p>
            )}
            <div className="mt-6 flex gap-3">
              <Button disabled={busy} onClick={activity}>
                {busy
                  ? t("Saving…")
                  : teacher.active
                    ? t("Confirm deactivation")
                    : t("Confirm activation")}
              </Button>
              <Dialog.Close asChild>
                <Button variant="outline" disabled={busy}>
                  {t("Cancel")}
                </Button>
              </Dialog.Close>
            </div>
          </Modal>
        </Dialog.Root>
      </Card>
      <Card>
        <h2 className="text-lg font-semibold">{t("Teacher login")}</h2>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <span className="text-sm">{t("Login status")}</span>
          <Badge>{status ?? t("Loading…")}</Badge>
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setReload((n) => n + 1)}
          >
            {t("Refresh status")}
          </Button>
        </div>
        {statusError && (
          <p role="alert" className="mt-3 text-sm text-red-700">
            {t(statusError)}
          </p>
        )}
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          {status === "configured"
            ? t(
                "Login credentials already exist. Contact the operator for password or email recovery.",
              )
            : status === "pending"
              ? t(
                  "An invitation is pending. A replacement will invalidate its earlier setup link.",
                )
              : status === "expired"
                ? t(
                    "The previous invitation expired. Issue a replacement for the verified teacher.",
                  )
                : t(
                    "A profile can be saved without login credentials. Issue a private invitation when the teacher is ready.",
                  )}
        </p>
        {!teacher.active && (
          <p className="mt-3 text-sm text-muted-foreground">
            {t("Activate this teacher before setting up login.")}
          </p>
        )}
        <Dialog.Root open={visibleInvite} onOpenChange={closeInvite}>
          <Dialog.Trigger asChild>
            <Button
              className="mt-5"
              disabled={
                !teacher.active ||
                !status ||
                status === "configured" ||
                !!statusError ||
                busy
              }
              onClick={() => {
                setDialogLocation(location);
                setConfirmed(false);
                setError("");
                setInvitation(null);
              }}
            >
              {status === "pending" || status === "expired"
                ? t("Replace invitation")
                : t("Set up login")}
            </Button>
          </Dialog.Trigger>
          <Modal
            title={
              invitation
                ? t("Share the setup link privately")
                : status === "pending" || status === "expired"
                  ? t("Replace teacher invitation")
                  : t("Set up teacher login")
            }
            description={
              invitation
                ? t(
                    "This link is shown once. Privately give it to the verified teacher. Anyone holding it can claim the login.",
                  )
                : t(
                    "Confirm the intended login email. It is separate from the optional profile contact email. No email is sent automatically.",
                  )
            }
          >
            {invitation ? (
              <div className="mt-5 space-y-4">
                <label className="grid gap-2 text-sm">
                  {t("Setup link")}
                  <Input
                    readOnly
                    value={invitation.setup_url}
                    onFocus={(e) => e.currentTarget.select()}
                  />
                </label>
                <p className="text-xs text-muted-foreground">
                  {t("Expires")}{" "}
                  {new Intl.DateTimeFormat("en", {
                    timeZone: publicConfig.schoolTimezone,
                    dateStyle: "medium",
                    timeStyle: "short",
                  }).format(new Date(invitation.expires_at))}{" "}
                  ({publicConfig.schoolTimezone})
                </p>
                <Button variant="outline" onClick={copy}>
                  {copied ? t("Copied") : t("Copy setup link")}
                </Button>
                {copied && (
                  <p role="status" className="text-xs text-primary">
                    {t("Link copied. Share it privately with the teacher.")}
                  </p>
                )}
                <p className="text-xs leading-5 text-muted-foreground">
                  {t(
                    "Closing this dialog discards the link. Issue a replacement if it is lost. The previous link becomes invalid when replaced.",
                  )}
                </p>
                <Dialog.Close asChild>
                  <Button>{t("Done")}</Button>
                </Dialog.Close>
              </div>
            ) : (
              <form
                method="post"
                className="mt-5 space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (confirmed) void issue();
                }}
              >
                <label className="grid gap-2 text-sm">
                  {t("Login email")}
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setConfirmed(false);
                    }}
                    required
                    maxLength={254}
                    disabled={busy}
                  />
                </label>
                {status === "pending" && (
                  <p className="rounded-lg bg-muted p-3 text-sm">
                    {t(
                      "Replacing this invitation invalidates the previous setup link.",
                    )}
                  </p>
                )}
                <label className="flex items-start gap-3 text-sm leading-6">
                  <input
                    className="mt-1 size-5 shrink-0 accent-primary"
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    disabled={busy}
                  />
                  {t("I verified the teacher and confirm this login email")}
                  {status === "pending"
                    ? t(", including replacement of the earlier link")
                    : ""}
                  .
                </label>
                <Button type="submit" disabled={busy || !confirmed}>
                  {busy
                    ? t("Issuing…")
                    : status === "pending" || status === "expired"
                      ? t("Issue replacement")
                      : t("Issue invitation")}
                </Button>
              </form>
            )}
            {error && (
              <p role="alert" className="mt-4 text-sm text-red-700">
                {t(error)}
              </p>
            )}
          </Modal>
        </Dialog.Root>
      </Card>
    </div>
  );
}
