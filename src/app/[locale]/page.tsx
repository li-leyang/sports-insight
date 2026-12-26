import { PageHeader } from "@/components/ui/page-header";
import { getT } from "@/i18n/server";

export default async function TodayPage() {
  const t = await getT();
  return <PageHeader title={t("nav.today")} />;
}
