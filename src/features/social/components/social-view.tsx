"use client";

import { ArrowUpRight, Pencil } from "lucide-react";
import { useActionState, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { formatCompact } from "@/lib/format";
import { saveSocialAccount, type SocialFormState } from "../actions";
import { accountUrl, platforms, type PlatformInfo, type SocialAccount } from "../platforms";

export function SocialView({ accounts }: { accounts: SocialAccount[] }) {
  const { locale, t } = useI18n();
  const [editing, setEditing] = useState<PlatformInfo | null>(null);
  const close = useCallback(() => setEditing(null), []);
  const byPlatform = new Map(accounts.map((a) => [a.platform, a]));
  const total = accounts.reduce((sum, a) => sum + (a.followers ?? 0), 0);

  return (
    <div className="grid gap-6">
      {total > 0 && (
        <div className="rounded-[var(--radius-card)] glass p-6">
          <div className="text-sm text-white/55">{t("social.total")}</div>
          <div className="mt-1 text-gradient text-5xl font-bold tabular">{formatCompact(total, locale)}</div>
        </div>
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {platforms.map((p) => {
          const account = byPlatform.get(p.id);
          const url = accountUrl(p, account);
          return (
            <li
              key={p.id}
              // White on the platform's colors in either theme.
              data-theme="dark"
              className="relative overflow-hidden rounded-[var(--radius-card)] p-6 shadow-xl"
              style={{ background: p.gradient }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white/80">{p.name[locale]}</div>
                  <div className="mt-1 truncate text-2xl font-bold">{account?.handle ?? t("social.notSetUp")}</div>
                </div>
                <span className="shrink-0 rounded-2xl bg-white/20 px-3 py-2 text-sm font-black backdrop-blur">
                  {p.mark}
                </span>
              </div>
              <div className="mt-6 flex items-end justify-between gap-3">
                <div>
                  {account?.followers !== undefined && (
                    <>
                      <div className="text-4xl font-bold tabular">{formatCompact(account.followers, locale)}</div>
                      <div className="text-sm text-white/75">{t("social.followers")}</div>
                    </>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(p)}
                    aria-label={t("social.editAccount", { platform: p.name[locale] })}
                    className="grid size-11 place-items-center rounded-full bg-black/25 backdrop-blur hover:bg-black/40"
                  >
                    <Pencil className="size-4" />
                  </button>
                  {url ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-11 items-center gap-1.5 rounded-full bg-white px-5 font-semibold text-ink-950 hover:bg-white/90"
                    >
                      {t("social.open")} <ArrowUpRight className="size-4" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditing(p)}
                      className="flex h-11 items-center rounded-full bg-white px-5 font-semibold text-ink-950 hover:bg-white/90"
                    >
                      {t("social.setUp")}
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <Dialog
        open={editing !== null}
        onClose={close}
        title={editing ? t("social.editAccount", { platform: editing.name[locale] }) : ""}
      >
        {editing && <AccountForm platform={editing} account={byPlatform.get(editing.id)} onDone={close} />}
      </Dialog>
    </div>
  );
}

function AccountForm({
  platform,
  account,
  onDone,
}: {
  platform: PlatformInfo;
  account?: SocialAccount;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<SocialFormState, FormData>(saveSocialAccount, { ok: false });
  useEffect(() => {
    if (state.ok) onDone();
  }, [state, onDone]);
  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="platform" value={platform.id} />
      <Field label={t("social.handle")}>
        <Input
          name="handle"
          maxLength={100}
          defaultValue={account?.handle}
          placeholder={t("social.handlePlaceholder")}
        />
      </Field>
      <Field label={t("social.profileUrl")} hint={t("common.optional")}>
        <Input
          name="profile_url"
          type="url"
          inputMode="url"
          maxLength={500}
          defaultValue={account?.profileUrl}
          placeholder="https://"
        />
      </Field>
      <Field label={t("social.followers")} hint={t("common.optional")}>
        <Input
          name="followers"
          inputMode="numeric"
          maxLength={15}
          defaultValue={account?.followers?.toString()}
          placeholder="12000"
        />
      </Field>
      {state.error && (
        <p role="alert" className="text-sm text-rose-400">
          {t("common.somethingWrongBody")}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t("common.loading") : t("common.save")}
      </Button>
    </form>
  );
}
