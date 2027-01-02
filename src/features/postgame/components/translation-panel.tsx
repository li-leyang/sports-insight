"use client";

import { Check, ClipboardType, Clock, Copy, Languages, LoaderCircle, Mic, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import { Textarea } from "@/components/ui/field";
import { useOffline } from "@/features/pwa/offline-status";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { modelName } from "@/lib/ai/model-name";
import { nextPacificMidnight } from "@/lib/gemini/quota";
import { RECORDING_BITS_PER_SECOND, RECORDING_MAX_SECONDS, SOURCE_MAX } from "../inputs";
import type { TranslateEvent } from "../translate";
import type { PostgameError, TranslationView, Usage } from "../types";
import { resetLabel, timeOf } from "./labels";
import { UsageLines } from "./usage-lines";

/** The formats browsers record in, best first: Opus (Chrome, Firefox, Edge), then AAC (Safari). */
const RECORDING_TYPES = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4;codecs=mp4a.40.2", "audio/mp4"];

/** A copy button: `label` names it for screen readers, `shown` is its visible word ("Copy" unless given). */
function CopyText({ text, label, shown }: { text: string; label: string; shown?: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      aria-label={label}
      disabled={!text}
      onClick={() => navigator.clipboard.writeText(text).then(() => setCopied(true))}
      className="flex h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium text-white/60 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
    >
      {copied ? <Check className="size-4 text-mint-400" /> : <Copy className="size-4" />}
      <span aria-live="polite">{copied ? t("postgame.copied") : (shown ?? t("postgame.copy"))}</span>
    </button>
  );
}

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

interface Speaker {
  id: string;
  name: string;
}

/**
 * The answer, after the interview: paste the transcript or record it here (transcribed to English she can edit),
 * then a full Chinese translation that keeps the player's tone, paragraph by paragraph beside the English,
 * streaming in, each paragraph and the whole copyable. What she has left of each is under its button. When the
 * free quota turns a translation away, the answer is kept, to translate later in one tap.
 */
export function TranslationPanel({
  gameId,
  speakers,
  defaultSpeaker,
  earlier,
  usage,
  onRun,
}: {
  gameId: string;
  speakers: Speaker[];
  defaultSpeaker?: string;
  earlier: TranslationView[];
  usage?: Usage;
  /** A run of hers finished (or was turned away): what she has left changed. */
  onRun?: () => void;
}) {
  const { t, locale } = useI18n();
  // Recording and translating go to the server: offline, the earlier translations still show.
  const { offline } = useOffline();
  const [pending, setPending] = useState(() => earlier.filter((e) => e.status === "pending"));
  const [pendingId, setPendingId] = useState<string>();
  const [source, setSource] = useState("");
  const [input, setInput] = useState<"paste" | "audio">("paste");
  const [speaker, setSpeaker] = useState(defaultSpeaker ?? "");
  const [transcribeModel, setTranscribeModel] = useState<string>();
  const [phase, setPhase] = useState<"idle" | "recording" | "transcribing" | "translating">("idle");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState<{ code: PostgameError; retryAt?: string; kept?: boolean }>();
  const latest = earlier.find((e) => e.status === "done");
  const [rows, setRows] = useState<{ en: string; zh: string }[]>(latest?.paragraphs ?? []);
  const [model, setModel] = useState<string | undefined>(latest?.model);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [lastDefault, setLastDefault] = useState(defaultSpeaker);
  // PR's pick changed: the answer is his unless she chose someone else.
  if (defaultSpeaker !== lastDefault) {
    setLastDefault(defaultSpeaker);
    if (!speaker) setSpeaker(defaultSpeaker ?? "");
  }

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  async function record() {
    setError(undefined);
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: true },
      });
    } catch {
      setError({ code: "mic_denied" });
      return;
    }
    const mimeType = RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
    const rec = new MediaRecorder(stream, {
      ...(mimeType && { mimeType }),
      audioBitsPerSecond: RECORDING_BITS_PER_SECOND,
    });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (timer.current) clearInterval(timer.current);
      void upload(new Blob(chunks, { type: rec.mimeType || mimeType || "audio/webm" }));
    };
    recorder.current = rec;
    rec.start(1000);
    const started = Date.now();
    setSeconds(0);
    setPhase("recording");
    timer.current = setInterval(() => {
      const s = (Date.now() - started) / 1000;
      setSeconds(s);
      // The cap: at 32 kbps, 5 minutes is about 1.2 MB, well under what one request may carry.
      if (s >= RECORDING_MAX_SECONDS && rec.state === "recording") rec.stop();
    }, 250);
  }

  async function upload(blob: Blob) {
    setPhase("transcribing");
    try {
      const res = await fetch(`/api/games/${gameId}/postgame/transcribe`, {
        method: "POST",
        headers: { "content-type": blob.type.split(";")[0] },
        body: blob,
      });
      const body = (await res.json().catch(() => ({}))) as {
        text?: string;
        model?: string;
        error?: PostgameError;
        retryAt?: string;
      };
      if (!res.ok || !body.text) {
        setError({ code: body.error ?? "api", retryAt: body.retryAt });
        return;
      }
      setSource(body.text);
      setInput("audio");
      setTranscribeModel(body.model);
    } catch {
      setError({ code: "api" });
    } finally {
      setPhase("idle");
      onRun?.();
    }
  }

  /** The answer was kept to translate later: it joins the list of those waiting. */
  function kept(id: string | undefined, text: string) {
    if (!id) return false;
    setPending((old) =>
      old.some((p) => p.id === id)
        ? old
        : [
            {
              id,
              playerId: speaker || undefined,
              input,
              status: "pending",
              source: text,
              paragraphs: [],
              createdAt: new Date().toISOString(),
            },
            ...old,
          ],
    );
    return true;
  }

  async function translate(from?: TranslationView) {
    const text = from?.source ?? source;
    const keptId = from?.id ?? pendingId;
    if (from) {
      setSource(from.source);
      setInput(from.input);
      if (from.playerId) setSpeaker(from.playerId);
    }
    setError(undefined);
    setPhase("translating");
    setRows([]);
    setModel(undefined);
    try {
      const res = await fetch(`/api/games/${gameId}/postgame/translate`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          source: text,
          input: from?.input ?? input,
          ...((from?.playerId ?? speaker) && { playerId: from?.playerId ?? speaker }),
          ...(!from && input === "audio" && transcribeModel && { transcribeModel }),
          ...(keptId && { pendingId: keptId }),
        }),
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: PostgameError;
          retryAt?: string;
          pendingId?: string;
        };
        setError({ code: body.error ?? "api", retryAt: body.retryAt, kept: kept(body.pendingId, text) });
        setRows([]);
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const event = JSON.parse(line) as TranslateEvent;
          if (event.type === "paragraphs") setRows(event.en.map((en) => ({ en, zh: "" })));
          else if (event.type === "text")
            setRows((old) => old.map((r, i) => (i === event.n ? { ...r, zh: event.zh } : r)));
          else if (event.type === "reset")
            setRows((old) => old.map((r, i) => (i >= event.from && i < event.to ? { ...r, zh: "" } : r)));
          else if (event.type === "done") {
            setModel(event.model);
            setPending((old) => old.filter((p) => p.id !== keptId));
            setPendingId(undefined);
          } else if (event.type === "error") {
            setError({ code: event.code, retryAt: event.retryAt, kept: kept(event.pendingId, text) });
            if (event.pendingId) setPendingId(event.pendingId);
          }
        }
      }
    } catch {
      setError({ code: "api" });
    } finally {
      setPhase("idle");
      onRun?.();
    }
  }

  const errorText = (e: NonNullable<typeof error>) =>
    e.code === "quota_daily"
      ? t("postgame.errors.quota_daily", {
          time: resetLabel(e.retryAt ?? nextPacificMidnight(Date.now()).toISOString(), locale),
        })
      : t(`postgame.errors.${e.code}`, { time: timeOf(e.retryAt, locale) });

  const whole = rows
    .map((r) => r.zh)
    .filter(Boolean)
    .join("\n\n");
  const busy = phase !== "idle";
  return (
    <Card>
      <CardHeader icon={<Languages className="size-4" />} title={t("postgame.translate.title")} />
      <div className="grid grid-cols-1 gap-4">
        <p className="text-sm text-white/60">{t("postgame.translate.hint")}</p>
        {pending.length > 0 && (
          <section aria-labelledby="postgame-pending" className="grid grid-cols-1 gap-2">
            <h3 id="postgame-pending" className="flex items-center gap-1.5 text-sm font-semibold text-gold-400">
              <Clock className="size-4" aria-hidden />
              {t("postgame.translate.pending", { n: pending.length })}
            </h3>
            <ul className="grid grid-cols-1 gap-1.5">
              {pending.map((p) => (
                <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-gold-400/[0.08] py-2 pr-2 pl-4">
                  <p lang="en" className="line-clamp-2 min-w-0 flex-1 text-sm text-white/75">
                    {p.source}
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={busy || offline}
                    onClick={() => void translate(p)}
                    className="h-11 shrink-0"
                  >
                    <Languages className="size-4" />
                    {t("postgame.translate.now")}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <label className="grid grid-cols-1 gap-1.5">
          <span className="flex items-center gap-1.5 text-sm font-medium text-white/75">
            <ClipboardType className="size-4 text-white/45" aria-hidden />
            {input === "audio" ? t("postgame.translate.transcriptLabel") : t("postgame.translate.pasteLabel")}
          </span>
          <Textarea
            value={source}
            onChange={(e) => {
              setSource(e.target.value);
              setPendingId(undefined);
            }}
            maxLength={SOURCE_MAX}
            rows={6}
            lang="en"
            placeholder={t("postgame.translate.placeholder")}
            className="min-h-36 text-base leading-relaxed"
          />
          {input === "audio" && transcribeModel && (
            <span className="text-xs text-white/45">
              {t("postgame.translate.transcribedBy", { model: modelName(transcribeModel) })}
            </span>
          )}
        </label>
        <div className="grid grid-cols-1 gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            {phase === "recording" ? (
              <Button type="button" variant="danger" onClick={() => recorder.current?.stop()} className="min-w-40">
                <Square className="size-4 fill-current" />
                {t("postgame.translate.stop", { time: mmss(seconds), max: mmss(RECORDING_MAX_SECONDS) })}
              </Button>
            ) : (
              <Button type="button" variant="secondary" disabled={busy || offline} onClick={record}>
                {phase === "transcribing" ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Mic className="size-4" />
                )}
                {phase === "transcribing" ? t("postgame.translate.transcribing") : t("postgame.translate.record")}
              </Button>
            )}
            <span className="text-sm text-white/45">{t("postgame.translate.orRecord")}</span>
          </div>
          <UsageLines kind="transcribe" quota={usage?.transcribe} className="text-xs" />
        </div>
        {speakers.length > 0 && (
          <label className="flex h-11 w-fit max-w-full min-w-0 items-center gap-2 rounded-full bg-white/[0.06] pr-1 pl-4 text-sm text-white/60">
            <span className="shrink-0">{t("postgame.translate.speaker")}</span>
            <select
              value={speaker}
              onChange={(e) => setSpeaker(e.target.value)}
              className="h-9 min-w-0 rounded-full bg-transparent pr-2 font-medium text-white outline-none"
            >
              <option value="">{t("postgame.translate.anyone")}</option>
              {speakers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="grid grid-cols-1 gap-1.5">
          <Button
            type="button"
            size="lg"
            disabled={busy || offline || !source.trim()}
            onClick={() => void translate()}
            className="w-full sm:w-fit"
          >
            {phase === "translating" ? (
              <LoaderCircle className="size-5 animate-spin" />
            ) : (
              <Languages className="size-5" />
            )}
            {phase === "translating" ? t("postgame.translate.translating") : t("postgame.translate.go")}
          </Button>
          <UsageLines kind="translate" quota={usage?.translate} className="text-xs" />
        </div>
        {error && (
          <div role="alert" className="grid gap-1 rounded-2xl bg-amber-300/10 px-4 py-3 text-sm text-amber-300">
            <p>{errorText(error)}</p>
            {error.kept && <p className="text-white/70">{t("postgame.translate.kept")}</p>}
          </div>
        )}

        {rows.length > 0 && (
          <section aria-label={t("postgame.translate.result")} className="grid grid-cols-1 gap-2 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-white/80">
                {t("postgame.translate.result")}
                {model && <span className="ml-2 font-normal text-white/45">{modelName(model)}</span>}
              </h3>
              <CopyText text={whole} label={t("postgame.translate.copyAll")} shown={t("postgame.translate.copyAll")} />
            </div>
            <ol className="grid grid-cols-1 gap-2">
              {rows.map((r, i) => (
                <li key={i} className="grid grid-cols-1 gap-2 rounded-2xl bg-white/[0.04] p-3 md:grid-cols-2 md:gap-4">
                  <p lang="en" className="text-sm leading-relaxed text-white/55 md:order-1">
                    {r.en}
                  </p>
                  <div className="grid grid-cols-1 gap-1 md:order-2">
                    <p lang="zh-CN" className={cn("text-base leading-relaxed", !r.zh && "text-white/35")}>
                      {r.zh || (phase === "translating" ? t("postgame.translate.waiting") : "")}
                    </p>
                    <div className="-mr-1 -mb-1 flex justify-end">
                      <CopyText text={r.zh} label={t("postgame.translate.copyParagraph", { n: i + 1 })} />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </Card>
  );
}
