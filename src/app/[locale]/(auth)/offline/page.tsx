import { WifiOff } from "lucide-react";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { RetryWhenOnline } from "@/features/pwa/components/retry-when-online";
import { SavedOfflineList } from "@/features/pwa/components/saved-offline-list";
import { getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getT())("pwa.offlineTitle"), robots: { index: false } };
}

/**
 * What the installed app shows for a page it can't reach. The service worker keeps a copy from install time and
 * answers with it at the address she opened, so trying again (or coming back online) loads that page.
 */
export default async function OfflinePage() {
  const t = await getT();
  return (
    <div>
      <Card className="mx-auto w-full max-w-md">
        <EmptyState
          icon={<WifiOff />}
          title={t("pwa.offlineTitle")}
          body={t("pwa.offlineBody")}
          action={<RetryWhenOnline label={t("common.tryAgain")} />}
        />
      </Card>
      {/* What she saved for offline, a tap away. */}
      <SavedOfflineList />
    </div>
  );
}
