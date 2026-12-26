"use client";

import { CloudOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { useI18n } from "@/i18n/client";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const { t } = useI18n();
  return (
    <Card className="mx-auto mt-10 max-w-lg">
      <EmptyState
        icon={<CloudOff />}
        title={t("common.somethingWrong")}
        body={t("common.somethingWrongBody")}
        action={<Button onClick={retry}>{t("common.tryAgain")}</Button>}
      />
    </Card>
  );
}
