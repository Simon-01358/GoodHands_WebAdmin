"use client";
import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "./button";
export function Modal({
  title,
  description,
  children,
  busy = false,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
  busy?: boolean;
}) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
      <Dialog.Content className="fixed top-1/2 left-1/2 z-50 max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-card p-6 shadow-xl">
        <Dialog.Title className="pr-8 text-xl font-semibold">
          {title}
        </Dialog.Title>
        <Dialog.Description className="mt-3 text-sm leading-6 text-muted-foreground">
          {description}
        </Dialog.Description>
        {children}
        <Dialog.Close asChild>
          <Button
            variant="ghost"
            className="absolute top-3 right-3 px-2"
            aria-label="Close dialog"
            disabled={busy}
          >
            <X size={20} />
          </Button>
        </Dialog.Close>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
