"use client";

import { MailCheck } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { sendMagicLink, type SignInState } from "../actions";

export function SignInForm() {
  const { locale, t } = useI18n();
  const [state, action, pending] = useActionState<SignInState, FormData>(sendMagicLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
        <div className="grid size-16 place-items-center rounded-full bg-mint-400/15 text-mint-400">
          <MailCheck className="size-8" />
        </div>
        <h2 className="text-xl font-semibold">{t("auth.sent")}</h2>
        <p className="text-white/60">{t("auth.sentBody", { email: state.email })}</p>
      </div>
    );
  }

  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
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
      {state.status === "error" && (
        <p role="alert" className="text-sm text-rose-400">
          {t("auth.error")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : t("auth.send")}
      </Button>
    </form>
  );
}
