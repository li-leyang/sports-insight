"use client";

import { AlertTriangle, CheckCircle2, FileUp, Mail, Plus, RefreshCw, RotateCcw, X } from "lucide-react";
import { useActionState, useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Field, Textarea } from "@/components/ui/field";
import { relativeTime } from "@/lib/relative-time";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import type { MessageKey } from "@/i18n/translator";
import { cn } from "@/lib/cn";
import { addEmail, disconnectGmail, ignoreImport, retryImport, syncGmailNow, type AddEmailState } from "../actions";
import type { GmailLink } from "../api";
import type { ImportLogEntry, ImportStatus } from "../types";
import { dateTimeFormat } from "@/lib/intl";

export type GmailOutcome = "connected" | "denied" | "scope" | "failed";

const OUTCOME_TEXT: Record<GmailOutcome, MessageKey> = {
  connected: "travelImport.gmailConnected",
  denied: "travelImport.gmailDenied",
  scope: "travelImport.gmailScope",
  failed: "travelImport.gmailFailed",
};

/** Kinds of log entries shown at once; the rest (not bookings, dismissed) fold away. */
const SHOWN: ImportStatus[] = ["imported", "unchanged", "needs_review"];

const STATUS_STYLE: Record<ImportStatus, string> = {
  imported: "bg-mint-400/12 text-mint-400",
  unchanged: "bg-white/8 text-white/60",
  needs_review: "bg-gold-400/15 text-gold-400",
  not_travel: "bg-white/6 text-white/50",
  ignored: "bg-white/6 text-white/45",
};

/** "From your email" on Trips: the Gmail link, adding an email by hand, and what each email did. */
export function EmailImports({
  link,
  log,
  outcome,
}: {
  link: GmailLink;
  log: ImportLogEntry[];
  outcome?: GmailOutcome;
}) {
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [showHidden, setShowHidden] = useState(false);
  const [notice, setNotice] = useState(outcome);

  // The outcome of linking arrives in the address once; drop it so a reload doesn't show it again.
  useEffect(() => {
    if (!outcome) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("gmail");
    window.history.replaceState(window.history.state, "", url);
  }, [outcome]);

  const shown = log.filter((e) => SHOWN.includes(e.status));
  const hidden = log.length - shown.length;
  const linked = !!link.email;

  return (
    <Card role="region" aria-labelledby="email-imports-title">
      <CardHeader
        icon={<Mail className="size-4" />}
        title={<span id="email-imports-title">{t("travelImport.title")}</span>}
      />
      {notice && (
        <div
          role="status"
          className={cn(
            "mb-5 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm",
            notice === "connected" ? "bg-mint-400/10 text-mint-400" : "bg-gold-400/12 text-gold-400",
          )}
        >
          {notice === "connected" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          ) : (
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          )}
          <span className="min-w-0 flex-1">{t(OUTCOME_TEXT[notice])}</span>
          <button
            type="button"
            onClick={() => setNotice(undefined)}
            aria-label={t("common.close")}
            className="-m-1 grid size-7 shrink-0 place-items-center rounded-full hover:bg-white/10"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
      <p className="max-w-2xl text-sm text-white/60">{t("travelImport.intro")}</p>

      {link.available && (linked ? <GmailLinked link={link} /> : <GmailConnect />)}

      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
        <span className="text-white/60">{t("travelImport.missing")}</span>
        <Button variant="secondary" size="sm" onClick={() => setAdding(true)}>
          <Plus className="size-4" /> {t("travelImport.addEmail")}
        </Button>
      </div>

      {log.length > 0 && (
        <section className="mt-7 border-t border-white/8 pt-5" aria-labelledby="email-log-title">
          <h3 id="email-log-title" className="mb-3 text-sm font-semibold text-white/70">
            {t("travelImport.log")}
          </h3>
          <ul className="grid grid-cols-1 gap-2">
            {(showHidden ? log : shown).map((entry) => (
              <LogEntry key={entry.id} entry={entry} />
            ))}
          </ul>
          {shown.length === 0 && !showHidden && <p className="text-sm text-white/50">{t("travelImport.noLog")}</p>}
          {hidden > 0 && (
            <p className="mt-3 text-sm text-white/50">
              {t("travelImport.hidden", { n: hidden })}{" "}
              <button
                type="button"
                className="font-semibold text-court-400 hover:underline"
                onClick={() => setShowHidden((v) => !v)}
              >
                {showHidden ? t("travelImport.hideHidden") : t("travelImport.showHidden")}
              </button>
            </p>
          )}
        </section>
      )}

      <Dialog open={adding} onClose={() => setAdding(false)} title={t("travelImport.addEmailTitle")}>
        <AddEmailForm />
      </Dialog>
    </Card>
  );
}

function GmailConnect() {
  const { t, locale } = useI18n();
  return (
    <div className="mt-5 flex flex-col gap-3 rounded-3xl bg-white/[0.04] p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-white/60 sm:max-w-md">{t("travelImport.connectHint")}</p>
      {/* A plain link: it leaves the app for Google's consent page. */}
      <a
        href={`/api/travel/gmail/connect?locale=${locale}`}
        className={cn(buttonStyles({ size: "md" }), "self-start sm:self-auto")}
      >
        <Mail className="size-4" /> {t("travelImport.connect")}
      </a>
    </div>
  );
}

const TICK = 30_000;
const subscribe = (onTick: () => void) => {
  const timer = setInterval(onTick, TICK);
  return () => clearInterval(timer);
};
const clock = () => Math.floor(Date.now() / TICK) * TICK;

function GmailLinked({ link }: { link: GmailLink }) {
  const { t, locale } = useI18n();
  // The server shows the time; the browser says "5 minutes ago" and keeps counting.
  const now = useSyncExternalStore(subscribe, clock, () => undefined);
  const [pending, start] = useTransition();
  const [syncing, setSyncing] = useState(false);
  const broken = link.status === "needs_reconnect";
  const lastSync = link.lastSyncedAt
    ? t("travelImport.lastSync", {
        time:
          (now !== undefined ? relativeTime(link.lastSyncedAt, now, locale) : undefined) ??
          (now !== undefined && now - Date.parse(link.lastSyncedAt) < 45_000
            ? t("common.justNow")
            : dateTimeFormat(intlLocale[locale], { dateStyle: "medium", timeStyle: "short" }).format(
                new Date(link.lastSyncedAt),
              )),
      })
    : t("travelImport.notSyncedYet");

  return (
    <div className="mt-5 rounded-3xl bg-white/[0.04] p-4" aria-busy={pending}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 font-semibold">
            {broken ? (
              <AlertTriangle className="size-4 shrink-0 text-gold-400" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-mint-400" />
            )}
            <span className="truncate">{t("travelImport.connected", { email: link.email! })}</span>
          </p>
          <p className="mt-1 text-sm text-white/55" suppressHydrationWarning>
            {broken ? t("travelImport.needsReconnect", { email: link.email! }) : lastSync}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {broken ? (
            <a href={`/api/travel/gmail/connect?locale=${locale}`} className={buttonStyles({ size: "sm" })}>
              <Mail className="size-4" /> {t("travelImport.reconnect")}
            </a>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={() => {
                setSyncing(true);
                start(() => syncGmailNow().finally(() => setSyncing(false)));
              }}
            >
              <RefreshCw className={cn("size-4", syncing && "animate-spin")} />
              {syncing ? t("travelImport.syncing") : t("travelImport.syncNow")}
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            disabled={pending}
            onClick={() => {
              if (confirm(t("travelImport.confirmDisconnect", { email: link.email! }))) start(() => disconnectGmail());
            }}
          >
            {t("travelImport.disconnect")}
          </Button>
        </div>
      </div>
    </div>
  );
}

const VIA: Record<ImportLogEntry["collector"], MessageKey> = {
  gmail: "travelImport.viaGmail",
  upload: "travelImport.viaUpload",
  paste: "travelImport.viaPaste",
};

function LogEntry({ entry }: { entry: ImportLogEntry }) {
  const { t, locale } = useI18n();
  const [pending, start] = useTransition();
  const when = dateTimeFormat(intlLocale[locale], { month: "short", day: "numeric" }).format(
    new Date(entry.sentAt ?? entry.receivedAt),
  );
  const sender = entry.from?.replace(/\s*<[^>]*>$/, "").replace(/^"|"$/g, "");
  const canDismiss = entry.status === "needs_review" || entry.status === "not_travel";
  const items = entry.items.filter((i) => i.type !== "booking" || entry.items.length === 1);

  return (
    <li
      className={cn("rounded-2xl bg-white/[0.04] px-4 py-3", pending && "opacity-60")}
      aria-busy={pending}
      data-import-status={entry.status}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={cn(
            "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
            STATUS_STYLE[entry.status],
          )}
        >
          {t(`travelImport.status.${entry.status}`)}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm font-medium" title={entry.subject}>
          {entry.subject ?? sender ?? "-"}
        </span>
      </div>
      <p className="mt-1 truncate text-xs text-white/45">
        {[sender, t(VIA[entry.collector]), when].filter(Boolean).join(" · ")}
      </p>
      {(items.length > 0 || entry.status !== "ignored") && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <ul className="flex min-w-0 flex-wrap gap-1.5">
            {items.map((item, i) => (
              <li
                key={i}
                className={cn(
                  "rounded-full bg-white/6 px-2.5 py-0.5 text-xs text-white/70",
                  item.action === "cancelled" && "text-rose-400",
                )}
              >
                {item.label
                  ? t("travelImport.itemLine", { action: t(`travelImport.action.${item.action}`), label: item.label })
                  : t(`travelImport.action.${item.action}`)}
              </li>
            ))}
          </ul>
          {entry.status !== "ignored" && entry.status !== "imported" && (entry.bodyKept || canDismiss) && (
            <span className="flex shrink-0 gap-1">
              {entry.bodyKept && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-3"
                  onClick={() => start(() => retryImport(entry.id))}
                >
                  <RotateCcw className="size-3.5" /> {t("travelImport.retry")}
                </Button>
              )}
              {canDismiss && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 px-3"
                  onClick={() => start(() => ignoreImport(entry.id))}
                >
                  {t("travelImport.ignore")}
                </Button>
              )}
            </span>
          )}
        </div>
      )}
    </li>
  );
}

const RESULT_TEXT = (r: Extract<AddEmailState, { ok: true }>["result"]): MessageKey =>
  r.duplicate
    ? "travelImport.resultDuplicate"
    : r.status === "needs_review"
      ? "travelImport.resultReview"
      : r.status === "not_travel"
        ? "travelImport.resultNotTravel"
        : r.cancelled > 0 && r.added === 0
          ? "travelImport.resultCancelled"
          : r.added > 0
            ? "travelImport.resultAdded"
            : "travelImport.resultUnchanged";

const ERROR_TEXT: Record<NonNullable<Extract<AddEmailState, { ok: false }>["error"]>, MessageKey> = {
  empty: "travelImport.errorEmpty",
  tooLarge: "travelImport.errorTooLarge",
  failed: "travelImport.errorFailed",
};

function AddEmailForm() {
  const { t } = useI18n();
  const [state, run, pending] = useActionState<AddEmailState, FormData>(addEmail, { ok: false });
  const [fileName, setFileName] = useState<string>();
  const good = state.ok && !state.result.duplicate && state.result.status !== "not_travel";
  return (
    <form action={run} className="grid gap-5">
      <p className="text-sm text-white/60">{t("travelImport.addEmailBody")}</p>
      <Field label={t("travelImport.file")}>
        {/* The browser's own file button can't be translated, so it is hidden behind this one. */}
        <span className="relative flex min-w-0 cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] px-4 py-3 transition focus-within:border-court-400/70 hover:bg-white/[0.06]">
          <FileUp className="size-5 shrink-0 text-white/45" aria-hidden />
          <span className={cn(buttonStyles({ variant: "secondary", size: "sm" }), "shrink-0")}>
            {t("travelImport.chooseFile")}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-white/60">{fileName ?? t("travelImport.noFile")}</span>
          <input
            type="file"
            name="file"
            accept=".eml,message/rfc822"
            onChange={(e) => setFileName(e.target.files?.[0]?.name)}
            className="absolute inset-0 cursor-pointer opacity-0"
          />
        </span>
      </Field>
      <Field label={t("travelImport.orPaste")}>
        <Textarea name="text" rows={6} placeholder={t("travelImport.pastePlaceholder")} className="min-h-36 text-sm" />
      </Field>
      {state.ok ? (
        <p role="status" className={cn("text-sm", good ? "text-mint-400" : "text-gold-400")}>
          {t(RESULT_TEXT(state.result))}
        </p>
      ) : (
        state.error && (
          <p role="alert" className="text-sm text-rose-400">
            {t(ERROR_TEXT[state.error])}
          </p>
        )
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("travelImport.adding") : t("travelImport.add")}
      </Button>
    </form>
  );
}
