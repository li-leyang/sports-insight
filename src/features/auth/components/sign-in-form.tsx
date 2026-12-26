"use client";

import { MailCheck } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { sendMagicLink, type SignInState } from "../actions";

/**
 * Email magic-link form. `next` is where to land after sign-in; `initialError` explains why the visitor
 * is back here (an expired link, or an email that was removed from the list).
 */
export function SignInForm({ next = "", initialError }: { next?: string; initialError?: "link" | "notAllowed" }) {
  const { locale, t } = useI18n();
  const [state, action, pending] = useActionState<SignInState, FormData>(sendMagicLink, { status: "idle" });
  const [dismissed, setDismissed] = useState<SignInState | undefined>();
  const current = state === dismissed ? ({ status: "idle" } as const) : state;

  if (current.status === "sent") {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
        <div className="grid size-16 place-items-center rounded-full bg-mint-400/15 text-mint-400">
          <MailCheck className="size-8" />
        </div>
        <h3 className="text-xl font-semibold">{t("auth.sent")}</h3>
        <p className="text-white/60">{t("auth.sentBody", { email: current.email })}</p>
        <Button variant="ghost" onClick={() => setDismissed(state)}>
          {t("auth.useAnother")}
        </Button>
      </div>
    );
  }

  const message =
    current.status === "notAllowed"
      ? t("auth.notAllowed", { email: current.email })
      : current.status === "rateLimited"
        ? t("auth.rateLimited")
        : current.status === "error"
          ? t("auth.error")
          : current.status === "idle" && initialError === "link"
            ? t("auth.linkError")
            : current.status === "idle" && initialError === "notAllowed"
              ? t("auth.removed")
              : undefined;

  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="next" value={next} />
      <Field label={t("auth.email")}>
        <Input
          type="email"
          name="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder={t("auth.emailPlaceholder")}
        />
      </Field>
      {message && (
        <p role="alert" className="text-sm text-rose-400">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : t("auth.send")}
      </Button>
    </form>
  );
}
