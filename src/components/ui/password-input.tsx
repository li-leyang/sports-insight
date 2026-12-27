"use client";

import { Eye, EyeOff } from "lucide-react";
import { type InputHTMLAttributes, type ReactNode, useId, useState } from "react";
import { cn } from "@/lib/cn";
import { Input } from "./field";

/**
 * A labelled password box with a button to show what was typed, which helps on phone keyboards.
 * The button sits outside the <label> so it doesn't become part of the field's name. `action` goes
 * on the label row, e.g. a "Forgot password?" link.
 */
export function PasswordField({
  label,
  hint,
  action,
  showLabel,
  className,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "id"> & {
  label: ReactNode;
  hint?: ReactNode;
  action?: ReactNode;
  /** Name of the show/hide button; `aria-pressed` tells whether the password is showing. */
  showLabel: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  return (
    <div className={cn("grid gap-2", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium text-white/70">
          {label}
          {hint && <span className="ml-1 font-normal text-white/40">({hint})</span>}
        </label>
        {action}
      </div>
      <span className="relative block">
        <Input id={id} type={visible ? "text" : "password"} className="pr-13" {...props} />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={showLabel}
          aria-pressed={visible}
          className="absolute top-1/2 right-1 grid size-10 -translate-y-1/2 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
        >
          {visible ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
        </button>
      </span>
    </div>
  );
}
