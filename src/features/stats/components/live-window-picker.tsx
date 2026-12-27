"use client";

import { useSearchParams } from "next/navigation";
import { useI18n } from "@/i18n/client";
import type { SeasonPart } from "../api";
import type { StatWindow } from "../model";
import { WindowPicker } from "./window-picker";

/** The window picker for pages whose query also changes in the browser (table filters), so links keep it. */
export function LiveWindowPicker(props: { part: SeasonPart; window: StatWindow; playoffsLabel?: string }) {
  const { t } = useI18n();
  const params = useSearchParams();
  return <WindowPicker {...props} params={Object.fromEntries(params)} t={t} />;
}
