"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { useI18n } from "@/i18n/client";

/**
 * Modal sheet built on the native <dialog> element (focus trap, Esc to close and
 * screen reader support come for free). Slides up from the bottom on phones.
 */
export function Dialog({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const { t } = useI18n();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      // Named by its title, so screen readers announce what it is for.
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto rounded-t-[2rem] border border-white/10 bg-ink-900 p-0 text-white shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm sm:m-auto sm:max-w-lg sm:rounded-[2rem]"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/5 bg-ink-900/95 px-6 py-4 backdrop-blur">
        <h2 id={titleId} className="text-lg font-semibold">
          {title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t("common.close")}
          className="grid size-10 place-items-center rounded-full text-white/60 hover:bg-white/10"
        >
          <X className="size-5" />
        </button>
      </div>
      <div className="p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{open && children}</div>
    </dialog>
  );
}
