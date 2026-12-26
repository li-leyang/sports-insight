"use client";

import { Check } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { PasswordField } from "@/components/ui/password-input";
import { useI18n } from "@/i18n/client";
import { type PasswordState, updatePassword } from "../actions";
import { PASSWORD_MAX, PASSWORD_MIN } from "../password";

/**
 * New password and its confirmation, for the signed-in user. After a reset link (`then="home"`) it goes
 * to the home page once saved; on Profile it stays and says it's saved.
 */
export function PasswordForm({ then }: { then: "home" | "stay" }) {
  const { locale, t } = useI18n();
  const [state, action, pending] = useActionState<PasswordState, FormData>(updatePassword, { status: "idle" });
  const message =
    state.status === "weakPassword"
      ? t("auth.weakPassword", { min: PASSWORD_MIN })
      : state.status === "mismatch"
        ? t("auth.mismatch")
        : state.status === "samePassword"
          ? t("auth.samePassword")
          : state.status === "signedOut"
            ? t("auth.resetSignedOut")
            : state.status === "rateLimited"
              ? t("auth.rateLimited")
              : state.status === "error"
                ? t("auth.error")
                : undefined;
  const fieldProps = {
    required: true,
    minLength: PASSWORD_MIN,
    maxLength: PASSWORD_MAX,
    autoComplete: "new-password",
    showLabel: t("auth.showPassword"),
  };

  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="then" value={then} />
      <div className="grid gap-5 sm:grid-cols-2">
        <PasswordField
          name="password"
          label={t("auth.newPassword")}
          hint={t("auth.passwordHint", { min: PASSWORD_MIN })}
          {...fieldProps}
          className={then === "home" ? "sm:col-span-2" : undefined}
        />
        <PasswordField
          name="confirm"
          label={t("auth.confirmPassword")}
          {...fieldProps}
          className={then === "home" ? "sm:col-span-2" : undefined}
        />
      </div>
      {message && (
        <p role="alert" className="text-sm text-rose-400">
          {message}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" size="lg" disabled={pending} className={then === "home" ? "w-full" : undefined}>
          {pending ? t("common.loading") : t("auth.savePassword")}
        </Button>
        {state.status === "saved" && (
          <span role="status" key={state.at} className="flex items-center gap-1.5 text-sm text-mint-400">
            <Check className="size-4" /> {t("auth.passwordSaved")}
          </span>
        )}
      </div>
    </form>
  );
}
