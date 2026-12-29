"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { plainText } from "../sections";

/** Copies a section as plain text (no Markdown marks), ready to paste into a script or a chat. */
export function CopyButton({ markdown, label }: { markdown: string; label: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      className="h-8 shrink-0 px-3"
      aria-label={t("prep.copyLabel", { section: label })}
      disabled={!markdown.trim()}
      onClick={() => navigator.clipboard.writeText(plainText(markdown)).then(() => setCopied(true))}
    >
      {copied ? <Check className="size-4 text-mint-400" /> : <Copy className="size-4" />}
      <span aria-live="polite">{copied ? t("prep.copied") : t("prep.copy")}</span>
    </Button>
  );
}
