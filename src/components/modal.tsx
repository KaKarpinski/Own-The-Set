"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A native modal <dialog>, open while mounted: focus is trapped, Escape and a click on the
 * backdrop call onClose. "sheet" slides up from the bottom on phones; "full" fills the screen.
 */
export function Modal({
  label,
  variant,
  onClose,
  children,
}: {
  label: string;
  variant: "sheet" | "full";
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={label}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn(
        "max-w-none border-input bg-card p-0 text-foreground backdrop:bg-black/70",
        variant === "sheet"
          ? "mx-0 mt-auto mb-0 max-h-[92dvh] w-full rounded-t-card border-t sm:m-auto sm:max-w-md sm:rounded-card sm:border"
          : "m-0 h-dvh max-h-none w-full sm:m-auto sm:h-[88dvh] sm:max-w-lg sm:rounded-card sm:border",
      )}
    >
      {children}
    </dialog>
  );
}
