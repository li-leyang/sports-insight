import { Compass } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { localePath } from "@/i18n/paths";
import { getLocale, getT } from "@/i18n/server";

export default async function NotFound() {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <EmptyState
        icon={<Compass />}
        title={t("common.notFound")}
        action={<ButtonLink href={localePath(locale)}>{t("common.goHome")}</ButtonLink>}
      />
    </Card>
  );
}
