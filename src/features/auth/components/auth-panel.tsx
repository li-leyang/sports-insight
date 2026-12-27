"use client";

import { KeyRound, Mail, MailCheck } from "lucide-react";
import { type ReactNode, useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { PasswordField } from "@/components/ui/password-input";
import { useI18n } from "@/i18n/client";
import type { Translate } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import {
  type AuthState,
  requestPasswordReset,
  sendMagicLink,
  signInWithPassword,
  signUpWithPassword,
} from "../actions";
import { PASSWORD_MAX, PASSWORD_MIN } from "../password";

type Mode = "signIn" | "signUp" | "forgot" | "link";
type Action = (prev: AuthState, form: FormData) => Promise<AuthState>;

/** Why the visitor is back on the sign-in page: an expired link, or an email that was removed from the list. */
export type LoginNotice = "link" | "notAllowed";

/**
 * The sign-in card: password sign-in, account creation, password reset, and a one-time email link.
 * The email typed in one mode carries over to the others. `next` is where to land after signing in.
 */
export function AuthPanel({ next = "", notice }: { next?: string; notice?: LoginNotice }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  // The notice explains how the visitor got here, so it goes away once they move on.
  const [shownNotice, setShownNotice] = useState(notice);
  const go = (m: Mode) => {
    setMode(m);
    setShownNotice(undefined);
  };
  const shared = { email, setEmail, next, notice: shownNotice };

  return (
    <div className="grid gap-6">
      {mode === "signIn" || mode === "signUp" ? (
        <>
          <h2 className="sr-only">{t(mode === "signIn" ? "auth.signIn" : "auth.createAccount")}</h2>
          <div role="tablist" aria-label={t("auth.formTitle")} className="grid grid-cols-2 rounded-full bg-white/5 p-1">
            {(["signIn", "signUp"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                onClick={() => go(m)}
                className={cn(
                  "h-10 rounded-full text-sm font-semibold transition",
                  mode === m ? "bg-white/12 text-white shadow-sm" : "text-white/55 hover:text-white",
                )}
              >
                {t(m === "signIn" ? "auth.signIn" : "auth.createAccount")}
              </button>
            ))}
          </div>
        </>
      ) : (
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">
            {t(mode === "forgot" ? "auth.forgotTitle" : "auth.linkTitle")}
          </h2>
          <p className="mt-1 text-sm text-white/60">{t(mode === "forgot" ? "auth.forgotBody" : "auth.linkBody")}</p>
        </div>
      )}
      {mode === "signIn" && <SignInForm {...shared} onForgot={() => go("forgot")} onLink={() => go("link")} />}
      {mode === "signUp" && <SignUpForm {...shared} />}
      {mode === "forgot" && <EmailOnlyForm {...shared} kind="forgot" onBack={() => go("signIn")} />}
      {mode === "link" && <EmailOnlyForm {...shared} kind="link" onBack={() => go("signIn")} />}
    </div>
  );
}

interface FormProps {
  email: string;
  setEmail: (email: string) => void;
  next: string;
  notice?: LoginNotice;
}

function SignInForm({ onForgot, onLink, ...props }: FormProps & { onForgot: () => void; onLink: () => void }) {
  const { t } = useI18n();
  return (
    <AuthForm
      action={signInWithPassword}
      submit={t("auth.signIn")}
      {...props}
      fields={
        <PasswordField
          name="password"
          label={t("auth.password")}
          required
          autoComplete="current-password"
          showLabel={t("auth.showPassword")}
          action={
            <button type="button" onClick={onForgot} className="text-sm text-sky-400 hover:underline">
              {t("auth.forgot")}
            </button>
          }
        />
      }
      footer={
        <>
          <Divider label={t("auth.or")} />
          <Button type="button" variant="secondary" size="lg" onClick={onLink}>
            <Mail className="size-[18px]" /> {t("auth.useLink")}
          </Button>
        </>
      }
    />
  );
}

function SignUpForm(props: FormProps) {
  const { t } = useI18n();
  return (
    <AuthForm
      action={signUpWithPassword}
      submit={t("auth.createAccount")}
      {...props}
      fields={
        <>
          <PasswordField
            name="password"
            label={t("auth.password")}
            hint={t("auth.passwordHint", { min: PASSWORD_MIN })}
            required
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            showLabel={t("auth.showPassword")}
          />
          <PasswordField
            name="confirm"
            label={t("auth.confirmPassword")}
            required
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            autoComplete="new-password"
            showLabel={t("auth.showPassword")}
          />
        </>
      }
    />
  );
}

function EmailOnlyForm({ kind, onBack, ...props }: FormProps & { kind: "forgot" | "link"; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <AuthForm
      action={kind === "forgot" ? requestPasswordReset : sendMagicLink}
      submit={t(kind === "forgot" ? "auth.sendReset" : "auth.send")}
      {...props}
      footer={
        <Button type="button" variant="ghost" onClick={onBack} className="justify-self-center">
          <KeyRound className="size-4" /> {t("auth.backToPassword")}
        </Button>
      }
    />
  );
}

/** The email field, error line and submit button every mode shares; `fields` go after the email, `footer` after the button. */
function AuthForm({
  action: submitAction,
  submit,
  email,
  setEmail,
  next,
  notice,
  fields,
  footer,
}: FormProps & { action: Action; submit: string; fields?: ReactNode; footer?: ReactNode }) {
  const { locale, t } = useI18n();
  const [state, action, pending] = useActionState<AuthState, FormData>(submitAction, { status: "idle" });
  const [dismissed, setDismissed] = useState<AuthState | undefined>();
  const current = state === dismissed ? ({ status: "idle" } as const) : state;

  if (current.status === "sent") return <Sent state={current} onBack={() => setDismissed(state)} />;

  const message = current.status === "idle" ? notice && t(`auth.notice.${notice}`) : stateMessage(current, t);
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
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </Field>
      {fields}
      {message && (
        <p role="alert" className="text-sm text-rose-400">
          {message}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : submit}
      </Button>
      {footer}
    </form>
  );
}

function stateMessage(state: Exclude<AuthState, { status: "idle" | "sent" }>, t: Translate): string {
  switch (state.status) {
    case "notAllowed":
      return t("auth.notAllowed", { email: state.email });
    case "notConfirmed":
      return t("auth.notConfirmed", { email: state.email });
    case "exists":
      return t("auth.exists", { email: state.email });
    case "invalidCredentials":
      return t("auth.invalidCredentials");
    case "weakPassword":
      return t("auth.weakPassword", { min: PASSWORD_MIN });
    case "mismatch":
      return t("auth.mismatch");
    case "rateLimited":
      return t("auth.rateLimited");
    case "error":
      return t("auth.error");
  }
}

function Sent({ state, onBack }: { state: Extract<AuthState, { status: "sent" }>; onBack: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center" role="status">
      <div className="grid size-16 place-items-center rounded-full bg-mint-400/15 text-mint-400">
        <MailCheck className="size-8" />
      </div>
      <h3 className="text-xl font-semibold">{t(state.kind === "confirm" ? "auth.confirmSent" : "auth.sent")}</h3>
      <p className="text-pretty text-white/60">{t(`auth.sentBody.${state.kind}`, { email: state.email })}</p>
      <Button variant="ghost" onClick={onBack}>
        {t("auth.useAnother")}
      </Button>
    </div>
  );
}

function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-xs tracking-wide text-white/40 uppercase" aria-hidden>
      <span className="h-px flex-1 bg-white/10" />
      {label}
      <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}
