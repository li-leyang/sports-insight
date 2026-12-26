import { LockKeyhole, PlugZap } from "lucide-react";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";
import { getCurrentUser, type CurrentUser } from "@/lib/auth";

/** Renders `children(user)` for a signed-in user, otherwise a friendly sign-in prompt. */
export async function RequireUser({ children }: { children: (user: CurrentUser) => ReactNode }) {
  const [user, t, locale] = await Promise.all([getCurrentUser(), getT(), getLocale()]);
  if (user) return children(user);
  return (
    <Card>
      {user === undefined ? (
        <EmptyState icon={<PlugZap />} title={t("auth.notConfigured")} body={t("auth.notConfiguredBody")} />
      ) : (
        <EmptyState
          icon={<LockKeyhole />}
          title={t("auth.signInToSee")}
          action={<ButtonLink href={localePath(locale, "/login")}>{t("auth.signIn")}</ButtonLink>}
        />
      )}
    </Card>
  );
}
