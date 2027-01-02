"use client";

import { Bell, BellOff, BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { isIosBrowser } from "@/features/pwa/install";
import { intlLocale } from "@/i18n/config";
import { useI18n } from "@/i18n/client";
import { localePath } from "@/i18n/paths";
import { cn } from "@/lib/cn";
import {
  disablePush,
  enablePush,
  type PushSettingsInput,
  savePushSettings,
  sendTestPush,
  type TestResult,
} from "../actions";
import type { PushState } from "../api";
import { applicationServerKey, deviceName, type PushSupport, pushSupport } from "../support";
import { dateTimeFormat } from "@/lib/intl";

type Status = { support: PushSupport; endpoint?: string } | undefined;

/** What this browser can do, and this device's subscription if it has one. */
async function readStatus(publicKey?: string): Promise<Status> {
  const standalone =
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const support = pushSupport({
    configured: Boolean(publicKey),
    ios: isIosBrowser(navigator.userAgent, navigator.maxTouchPoints),
    standalone,
    hasServiceWorker: "serviceWorker" in navigator,
    hasPushManager: "PushManager" in window,
    hasNotification: "Notification" in window,
    permission: "Notification" in window ? Notification.permission : undefined,
  });
  if (support !== "ready") return { support };
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  return { support, endpoint: subscription?.endpoint };
}

/** Turns notifications on for this device: asks for permission, subscribes, saves the subscription. */
async function subscribe(publicKey: string, locale: string): Promise<string | "denied"> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const registration = await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: applicationServerKey(publicKey),
    }));
  const json = subscription.toJSON();
  await enablePush({
    subscription: { endpoint: subscription.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth },
    locale,
    device: deviceName(navigator.userAgent, navigator.maxTouchPoints),
  });
  return subscription.endpoint;
}

async function unsubscribe(): Promise<void> {
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await disablePush(endpoint);
}

function useDevice(publicKey?: string) {
  const { locale } = useI18n();
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState<string>();
  const [busy, start] = useTransition();
  useEffect(() => {
    let live = true;
    readStatus(publicKey)
      .then((s) => live && setStatus(s))
      .catch(() => live && setStatus({ support: "unsupported" }));
    return () => {
      live = false;
    };
  }, [publicKey]);
  const turnOn = () =>
    start(async () => {
      setError(undefined);
      try {
        const result = await subscribe(publicKey!, locale);
        setStatus(result === "denied" ? { support: "denied" } : { support: "ready", endpoint: result });
      } catch (e) {
        console.error("Push: turning on failed", e);
        setError("failed");
      }
    });
  const turnOff = () =>
    start(async () => {
      setError(undefined);
      try {
        await unsubscribe();
        setStatus({ support: "ready" });
      } catch (e) {
        console.error("Push: turning off failed", e);
        setError("failed");
      }
    });
  return { status, error, busy, turnOn, turnOff };
}

const TEST_MESSAGES: Record<TestResult, string> = {
  sent: "push.testSent",
  none: "push.testNone",
  failed: "push.testFailed",
  tooSoon: "push.testTooSoon",
  notSetUp: "push.notSetUp",
};

function TestButton({ endpoint }: { endpoint?: string }) {
  const { t } = useI18n();
  const [result, setResult] = useState<TestResult>();
  const [busy, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={busy}
        onClick={() => start(async () => setResult(await sendTestPush(endpoint)))}
      >
        {t("push.test")}
      </Button>
      <span aria-live="polite" className="text-sm text-white/55">
        {result && t(TEST_MESSAGES[result] as "push.testSent")}
      </span>
    </span>
  );
}

/** Why notifications can't be turned on here, or nothing when they can. */
function Explanation({ support }: { support: PushSupport }) {
  const { t } = useI18n();
  if (support === "ready") return null;
  return <p className="text-sm text-white/60">{t(`push.${support}`)}</p>;
}

/**
 * On Today: one card to turn notifications on or off for this device, send a test and open the settings.
 * Hidden where the site has no keys or the browser can't do it at all.
 */
export function PushCard({ state }: { state: PushState }) {
  const { locale, t } = useI18n();
  const { status, error, busy, turnOn, turnOff } = useDevice(state.publicKey);
  if (!status || status.support === "notSetUp" || status.support === "unsupported") return null;
  const on = Boolean(status.endpoint);
  return (
    <section aria-label={t("push.title")} className="grid gap-3 rounded-[var(--radius-card)] glass p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold tracking-wide text-white/60 uppercase">
          {on ? <BellRing className="size-4 text-court-300" /> : <Bell className="size-4" />}
          {t("push.title")}
        </h2>
        <Link
          href={`${localePath(locale, "/profile")}#notifications`}
          className="text-sm font-medium text-court-300 hover:text-court-400"
        >
          {t("push.manage")}
        </Link>
      </div>
      {status.support === "ready" ? (
        <>
          <p className="text-sm text-white/60">
            {on ? t("push.on") : t("push.pitch", { time: state.settings.morningAt })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {on ? (
              <>
                <Button type="button" variant="ghost" size="sm" onClick={turnOff} disabled={busy}>
                  <BellOff className="size-4" /> {t("push.disable")}
                </Button>
                <TestButton endpoint={status.endpoint} />
              </>
            ) : (
              <Button type="button" size="sm" onClick={turnOn} disabled={busy}>
                <Bell className="size-4" /> {t("push.enable")}
              </Button>
            )}
          </div>
        </>
      ) : (
        <Explanation support={status.support} />
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {t("push.failed")}
        </p>
      )}
    </section>
  );
}

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
  hint: string;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span className="grid gap-0.5">
        <span className="font-medium">{label}</span>
        <span className="text-sm text-white/50">{hint}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition",
          checked ? "bg-court-500" : "bg-white/15",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute top-0.5 left-0.5 size-6 rounded-full bg-snow shadow transition-transform",
            checked && "translate-x-5",
          )}
        />
      </button>
    </label>
  );
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <Input
        type="time"
        value={value}
        step={300}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="tabular"
      />
    </Field>
  );
}

/** In the profile: this device on or off, a test, what to push, the morning time and quiet hours. */
export function PushSettingsCard({ state }: { state: PushState }) {
  const { locale, t } = useI18n();
  const { status, error, busy, turnOn, turnOff } = useDevice(state.publicKey);
  const [settings, setSettings] = useState<PushSettingsInput>(() => ({
    morning: state.settings.morning,
    moves: state.settings.moves,
    injuries: state.settings.injuries,
    scoops: state.settings.scoops,
    morningAt: state.settings.morningAt,
    quietStart: state.settings.quietStart,
    quietEnd: state.settings.quietEnd,
  }));
  const [saved, setSaved] = useState(false);
  const [saving, startSave] = useTransition();
  const change = (next: Partial<PushSettingsInput>) => {
    const value = { ...settings, ...next };
    setSettings(value);
    setSaved(false);
    startSave(async () => {
      await savePushSettings(value);
      setSaved(true);
    });
  };
  const on = Boolean(status?.endpoint);
  const zone = dateTimeFormat(intlLocale[locale], { timeZoneName: "long" })
    .formatToParts(new Date())
    .find((p) => p.type === "timeZoneName")?.value;

  return (
    <Card id="notifications" className="scroll-mt-24" role="region" aria-label={t("push.settings")}>
      <CardHeader
        title={t("push.settings")}
        icon={<Bell className="size-4" />}
        action={
          <span aria-live="polite" className="text-sm text-white/50">
            {saved && !saving ? t("push.saved") : ""}
          </span>
        }
      />
      <div className="grid gap-5">
        <div className="grid gap-3 rounded-2xl bg-white/[0.04] p-4">
          {status && status.support === "ready" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="flex items-center gap-2 font-medium">
                {on ? <BellRing className="size-4 text-court-300" /> : <BellOff className="size-4 text-white/50" />}
                {on ? t("push.on") : t("push.off")}
              </span>
              <span className="flex flex-wrap items-center gap-2">
                {on && <TestButton endpoint={status.endpoint} />}
                {on ? (
                  <Button type="button" variant="ghost" size="sm" onClick={turnOff} disabled={busy}>
                    {t("push.disable")}
                  </Button>
                ) : (
                  <Button type="button" size="sm" onClick={turnOn} disabled={busy}>
                    <Bell className="size-4" /> {t("push.enable")}
                  </Button>
                )}
              </span>
            </div>
          ) : (
            status && <Explanation support={status.support} />
          )}
          {error && (
            <p role="alert" className="text-sm text-rose-400">
              {t("push.failed")}
            </p>
          )}
          {state.devices.length > 0 && (
            <p className="text-sm text-white/50">
              {t("push.devices", {
                list: state.devices
                  .map((d) => {
                    const name = d.device ?? "-";
                    return d.endpoint === status?.endpoint ? t("push.thisDevice", { name }) : name;
                  })
                  .join(" · "),
              })}
            </p>
          )}
        </div>

        <div>
          <h3 className="mb-1 text-xs font-semibold tracking-wide text-white/45 uppercase">{t("push.what")}</h3>
          <div className="divide-y divide-white/[0.06]">
            <Toggle
              label={t("push.morning")}
              hint={t("push.morningHint")}
              checked={settings.morning}
              onChange={(morning) => change({ morning })}
            />
            <Toggle
              label={t("push.moves")}
              hint={t("push.movesHint")}
              checked={settings.moves}
              onChange={(moves) => change({ moves })}
            />
            <Toggle
              label={t("push.injuries")}
              hint={t("push.injuriesHint")}
              checked={settings.injuries}
              onChange={(injuries) => change({ injuries })}
            />
            <Toggle
              label={t("push.scoops")}
              hint={t("push.scoopsHint")}
              checked={settings.scoops}
              onChange={(scoops) => change({ scoops })}
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <TimeField
            label={t("push.morningAt")}
            value={settings.morningAt}
            onChange={(morningAt) => change({ morningAt })}
          />
          <TimeField
            label={`${t("push.quiet")} · ${t("push.from")}`}
            value={settings.quietStart}
            onChange={(quietStart) => change({ quietStart })}
          />
          <TimeField
            label={`${t("push.quiet")} · ${t("push.to")}`}
            value={settings.quietEnd}
            onChange={(quietEnd) => change({ quietEnd })}
          />
        </div>
        <p className="-mt-2 text-sm text-white/50">
          {/* Chinese sentences run on without a space. */}
          {[t("push.quietHint"), zone && t("push.timeZone", { zone })].filter(Boolean).join(locale === "zh" ? "" : " ")}
        </p>
      </div>
    </Card>
  );
}
