"use client";

import { Mic2, Plus, Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/field";
import { useI18n } from "@/i18n/client";
import { saveStyleAction } from "../actions";
import {
  EXAMPLE_ANSWER_MAX,
  EXAMPLE_FIELD_MAX,
  STYLE_DESCRIPTION_MAX,
  STYLE_EXAMPLES_MAX,
  styleSchema,
  type InterviewStyle,
  type StyleExample,
} from "../inputs";

const blank = (): StyleExample => ({ context: "", question: "", answer: "" });

/**
 * Her interview style, in Profile: how she interviews in her own words, and examples from her past interviews
 * (the situation, her question, and the answer if she has it). Every post-game prompt carries them in a fixed
 * slot. Kept in her account only: none of it is ever in the site's code.
 */
export function StyleEditor({ initial, notReady }: { initial: InterviewStyle; notReady?: boolean }) {
  const { t } = useI18n();
  const [style, setStyle] = useState<InterviewStyle>(initial);
  const [saved, setSaved] = useState<InterviewStyle>(initial);
  const [status, setStatus] = useState<"idle" | "saved" | "failed" | "invalid">("idle");
  const [saving, startSaving] = useTransition();
  const dirty = JSON.stringify(style) !== JSON.stringify(saved);

  const setExample = (i: number, patch: Partial<StyleExample>) =>
    setStyle((s) => ({ ...s, examples: s.examples.map((e, j) => (j === i ? { ...e, ...patch } : e)) }));

  const save = () => {
    // Examples left without a question are dropped, not refused.
    const cleaned = { ...style, examples: style.examples.filter((e) => e.question.trim()) };
    const parsed = styleSchema.safeParse(cleaned);
    if (!parsed.success) {
      setStatus("invalid");
      return;
    }
    startSaving(async () => {
      const result = await saveStyleAction(parsed.data);
      if (result.ok) {
        setStyle(result.value);
        setSaved(result.value);
        setStatus("saved");
      } else setStatus(result.error === "invalid" ? "invalid" : "failed");
    });
  };

  return (
    <Card>
      <CardHeader icon={<Mic2 className="size-4" />} title={t("postgame.style.title")} />
      <p className="-mt-2 mb-5 text-sm text-white/55">{t("postgame.style.hint")}</p>
      {notReady ? (
        <p className="text-sm wrap-anywhere text-amber-300">{t("postgame.notReadyBody")}</p>
      ) : (
        <form
          className="grid grid-cols-1 gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Field label={t("postgame.style.description")}>
            <Textarea
              value={style.description}
              maxLength={STYLE_DESCRIPTION_MAX}
              onChange={(e) => setStyle((s) => ({ ...s, description: e.target.value }))}
              placeholder={t("postgame.style.descriptionPlaceholder")}
              rows={4}
            />
          </Field>
          <div className="grid grid-cols-1 gap-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-sm font-medium text-white/70">
                {t("postgame.style.examples", { n: style.examples.length, max: STYLE_EXAMPLES_MAX })}
              </h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={style.examples.length >= STYLE_EXAMPLES_MAX}
                onClick={() => setStyle((s) => ({ ...s, examples: [...s.examples, blank()] }))}
              >
                <Plus className="size-4" />
                {t("postgame.style.add")}
              </Button>
            </div>
            {style.examples.length === 0 && <p className="text-sm text-white/45">{t("postgame.style.none")}</p>}
            <ol className="grid grid-cols-1 gap-3">
              {style.examples.map((e, i) => (
                <li key={i} className="grid grid-cols-1 gap-3 rounded-2xl bg-white/[0.04] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold tracking-wide text-white/50 uppercase">
                      {t("postgame.style.example", { n: i + 1 })}
                    </span>
                    <button
                      type="button"
                      onClick={() => setStyle((s) => ({ ...s, examples: s.examples.filter((_, j) => j !== i) }))}
                      aria-label={t("postgame.style.remove", { n: i + 1 })}
                      className="grid size-10 place-items-center rounded-full text-white/50 transition hover:bg-rose-400/15 hover:text-rose-400"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                  <Field label={t("postgame.style.context")}>
                    <Input
                      value={e.context}
                      maxLength={EXAMPLE_FIELD_MAX}
                      onChange={(ev) => setExample(i, { context: ev.target.value })}
                      placeholder={t("postgame.style.contextPlaceholder")}
                    />
                  </Field>
                  <Field label={t("postgame.style.question")}>
                    <Textarea
                      value={e.question}
                      maxLength={EXAMPLE_FIELD_MAX}
                      lang="en"
                      rows={2}
                      onChange={(ev) => setExample(i, { question: ev.target.value })}
                      className="min-h-16"
                    />
                  </Field>
                  <Field label={t("postgame.style.answer")} hint={t("postgame.style.optional")}>
                    <Textarea
                      value={e.answer}
                      maxLength={EXAMPLE_ANSWER_MAX}
                      lang="en"
                      rows={2}
                      onChange={(ev) => setExample(i, { answer: ev.target.value })}
                      className="min-h-16"
                    />
                  </Field>
                </li>
              ))}
            </ol>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={saving || !dirty}>
              {saving ? t("postgame.style.saving") : t("postgame.style.save")}
            </Button>
            <span aria-live="polite" className="text-sm">
              {status === "saved" && !dirty && <span className="text-mint-400">{t("postgame.style.saved")}</span>}
              {status === "failed" && <span className="text-rose-400">{t("postgame.style.failed")}</span>}
              {status === "invalid" && <span className="text-rose-400">{t("postgame.style.invalid")}</span>}
            </span>
          </div>
        </form>
      )}
    </Card>
  );
}
