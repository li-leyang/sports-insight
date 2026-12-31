"use client";

import { ChevronLeft, ChevronRight, Pause, Play as PlayIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { BOARD, COURT, THREE_POINT_BREAK_Y } from "../plays/court";
import { PLAYS } from "../plays";
import { advance, frameAt, isDefense, PLAYER_RADIUS, type Clock, type Mark } from "../plays/motion";
import type { Point } from "../plays/types";
import { boardGrid, courtBox } from "./board-layout";

const SPEEDS = [0.5, 1, 2] as const;

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
function subscribeReducedMotion(onChange: () => void) {
  const query = window.matchMedia(reducedMotionQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
/** The device asks for less motion: the board then never plays on its own, and steps change without tweens. */
function useReducedMotion() {
  return useSyncExternalStore(
    subscribeReducedMotion,
    () => window.matchMedia(reducedMotionQuery).matches,
    () => true,
  );
}

/**
 * A glossary term's animated tactic diagram (plays/): a coaching board that loops through the play's steps, with
 * play and pause, step back and forward, speed, and every step's caption as text. Loaded only when a term's
 * diagram is opened (glossary-view.tsx).
 */
export function TacticBoard({ termId }: { termId: string }) {
  const play = PLAYS[termId];
  const { locale, t } = useI18n();
  const reduced = useReducedMotion();
  const [wantsToPlay, setWantsToPlay] = useState(true);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(1);
  const [clock, setClock] = useState<Clock>({ step: 0, progress: 1, held: 0, finishing: false });
  const total = play.steps.length;
  const playing = wantsToPlay && !reduced;
  const running = !reduced && (playing || clock.finishing);

  useEffect(() => {
    if (!running) return;
    let last: number | undefined;
    let frame = requestAnimationFrame(function tick(now) {
      // A tab in the background pauses requestAnimationFrame: don't jump ahead when it comes back.
      const elapsed = last === undefined ? 0 : Math.min(now - last, 100);
      last = now;
      setClock((c) => advance(c, elapsed * speed, total, playing));
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running, playing, speed, total]);

  /** Shows a step: the next one plays its moves; any other is shown as it ends. */
  const goTo = (step: number) => {
    const target = (step + total) % total;
    const animate = !reduced && target === (clock.step + 1) % total;
    setClock({ step: target, progress: animate ? 0 : 1, held: 0, finishing: animate });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === "ArrowRight") goTo(clock.step + 1);
    else if (e.key === "ArrowLeft") goTo(clock.step - 1);
    else if (e.key === "Home") goTo(0);
    else if (e.key === "End") goTo(total - 1);
    else if ((e.key === " " || e.key === "k") && e.target === e.currentTarget && !reduced) setWantsToPlay((p) => !p);
    else return;
    e.preventDefault();
  };

  const frame = frameAt(play, clock.step, clock.progress);
  const current = play.steps[clock.step];
  const hasDefense = current.players.some((p) => isDefense(p.id));

  return (
    <figure
      aria-label={play.summary[locale]}
      tabIndex={0}
      onKeyDown={onKeyDown}
      className={cn(boardGrid, "rounded-2xl outline-offset-4")}
      data-board={termId}
    >
      <div className="grid content-start gap-3">
        <div className={cn(courtBox, "overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/[0.08]")}>
          <svg
            viewBox={`${BOARD.x} ${BOARD.y} ${BOARD.width} ${BOARD.height}`}
            className="block size-full text-white"
            data-court
            aria-hidden
          >
            <Court />
            {frame.marks.map((mark) => (
              <MarkPath key={mark.key} mark={mark} />
            ))}
            {frame.players
              .filter((p) => isDefense(p.id))
              .map((p) => (
                <Defender key={p.id} id={p.id} at={p.at} />
              ))}
            {frame.players
              .filter((p) => !isDefense(p.id))
              .map((p) => (
                <Attacker key={p.id} id={p.id} at={p.at} />
              ))}
            <Ball at={frame.ball} />
          </svg>
        </div>
        <Legend hasDefense={hasDefense} />
      </div>

      <div className="grid content-start gap-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <div className="flex items-center gap-1">
            <ControlButton label={t("glossary.play.previous")} onClick={() => goTo(clock.step - 1)}>
              <ChevronLeft className="size-5" />
            </ControlButton>
            {!reduced && (
              <ControlButton
                label={playing ? t("glossary.play.pause") : t("glossary.play.play")}
                onClick={() => setWantsToPlay(!playing)}
                primary
              >
                {playing ? <Pause className="size-5" /> : <PlayIcon className="size-5 translate-x-px" />}
              </ControlButton>
            )}
            <ControlButton label={t("glossary.play.next")} onClick={() => goTo(clock.step + 1)}>
              <ChevronRight className="size-5" />
            </ControlButton>
          </div>
          {!reduced && (
            <div
              role="group"
              aria-label={t("glossary.play.speed")}
              className="flex items-center rounded-full bg-white/[0.06] p-0.5"
            >
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={speed === s}
                  aria-label={t("glossary.play.speedValue", { n: s })}
                  onClick={() => setSpeed(s)}
                  className={cn(
                    "h-10 min-w-11 rounded-full px-2 text-sm font-semibold tabular transition",
                    speed === s ? "bg-white text-ink-950" : "text-white/65 hover:text-white",
                  )}
                >
                  {s}×
                </button>
              ))}
            </div>
          )}
        </div>
        {reduced && <p className="text-xs text-white/50">{t("glossary.play.reducedMotion")}</p>}

        <p className="-mb-1 px-2.5 text-xs font-semibold tracking-wide text-white/55 tabular" data-step-indicator>
          {t("glossary.play.step", { n: clock.step + 1, total })}
        </p>
        <ol aria-label={t("glossary.play.steps")} className="grid gap-1">
          {play.steps.map((step, i) => (
            <li key={i}>
              <button
                type="button"
                aria-current={i === clock.step ? "step" : undefined}
                aria-label={`${t("glossary.play.goToStep", { n: i + 1 })}: ${step.caption[locale]}`}
                onClick={() => goTo(i)}
                className={cn(
                  "flex min-h-11 w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm text-pretty transition",
                  i === clock.step
                    ? "bg-court-400/12 text-white"
                    : "text-white/55 hover:bg-white/[0.04] hover:text-white/80",
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    "mt-px grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold tabular",
                    i === clock.step ? "bg-court-400 text-night" : "bg-white/10 text-white/60",
                  )}
                >
                  {i + 1}
                </span>
                <span lang={locale === "zh" ? "zh-CN" : "en"} data-caption={i === clock.step ? "current" : undefined}>
                  {step.caption[locale]}
                </span>
              </button>
            </li>
          ))}
        </ol>
        {/* Read out when she steps through; not every two seconds while it plays. */}
        <p className="sr-only" aria-live={playing ? "off" : "polite"}>
          {t("glossary.play.step", { n: clock.step + 1, total })}: {current.caption[locale]}
        </p>
        <p className="text-xs text-pretty text-white/50">
          <span className="font-semibold text-white/60">{t("glossary.play.assumptions")}</span>{" "}
          <span lang={locale === "zh" ? "zh-CN" : "en"}>{play.assumptions[locale]}</span>
        </p>
      </div>
    </figure>
  );
}

function ControlButton({
  label,
  onClick,
  primary = false,
  children,
}: {
  label: string;
  onClick: () => void;
  primary?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        "grid size-11 place-items-center rounded-full transition",
        primary
          ? "bg-white text-ink-950 hover:bg-white/85"
          : "bg-white/[0.06] text-white/75 hover:bg-white/10 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

/** Court lines to scale (court.ts), the basket at the top. */
function Court() {
  const { halfWidth, length, rim, backboard, lane, freeThrowCircle: ft, threePoint, restrictedArea: ra } = COURT;
  const corner = threePoint.corner;
  const center = COURT.centerCircle;
  return (
    <g fill="none" stroke="currentColor" strokeWidth={0.2} strokeOpacity={0.32}>
      <rect x={-halfWidth} y={0} width={halfWidth * 2} height={length} fill="currentColor" fillOpacity={0.025} />
      <rect
        x={-lane.halfWidth}
        y={0}
        width={lane.halfWidth * 2}
        height={lane.length}
        fill="currentColor"
        fillOpacity={0.04}
      />
      {/* The free-throw circle: solid outside the lane, dashed inside it. */}
      <path d={`M ${-ft} ${lane.length} A ${ft} ${ft} 0 0 0 ${ft} ${lane.length}`} />
      <path d={`M ${-ft} ${lane.length} A ${ft} ${ft} 0 0 1 ${ft} ${lane.length}`} strokeDasharray="1 0.8" />
      <path
        d={`M ${-corner} 0 L ${-corner} ${THREE_POINT_BREAK_Y} A ${threePoint.radius} ${threePoint.radius} 0 0 0 ${corner} ${THREE_POINT_BREAK_Y} L ${corner} 0`}
      />
      <path d={`M ${-ra} ${backboard.y} L ${-ra} ${rim.y} A ${ra} ${ra} 0 0 0 ${ra} ${rim.y} L ${ra} ${backboard.y}`} />
      <path d={`M ${-center} ${length} A ${center} ${center} 0 0 1 ${center} ${length}`} />
      <path d={`M -2 ${length} A 2 2 0 0 1 2 ${length}`} />
      <line
        x1={-backboard.halfWidth}
        y1={backboard.y}
        x2={backboard.halfWidth}
        y2={backboard.y}
        strokeWidth={0.3}
        strokeOpacity={0.6}
      />
      <line x1={0} y1={backboard.y} x2={0} y2={rim.y - rim.radius} strokeOpacity={0.6} />
      <circle
        cx={rim.x}
        cy={rim.y}
        r={rim.radius}
        stroke="var(--color-court-400)"
        strokeOpacity={0.9}
        strokeWidth={0.22}
      />
    </g>
  );
}

const polyline = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x.toFixed(2)} ${y.toFixed(2)}`).join(" ");

/** A filled arrowhead with its tip on the line's last point. */
function arrowhead(points: readonly Point[]): string {
  const [x, y] = points[points.length - 1];
  const [px, py] = points[points.length - 2];
  const d = Math.hypot(x - px, y - py) || 1;
  const [ux, uy] = [(x - px) / d, (y - py) / d];
  const back: Point = [x - ux * 1.1, y - uy * 1.1];
  return `M ${x} ${y} L ${back[0] - uy * 0.5} ${back[1] + ux * 0.5} L ${back[0] + uy * 0.5} ${back[1] - ux * 0.5} Z`;
}

function MarkPath({ mark }: { mark: Mark }) {
  const color = mark.defense ? "var(--color-sky-400)" : "var(--color-court-400)";
  const line = {
    stroke: color,
    strokeWidth: 0.3,
    fill: "none",
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const;
  if (mark.kind === "screen") {
    return (
      <g opacity={mark.opacity}>
        {mark.points.length > 1 && <path d={polyline(mark.points)} {...line} />}
        <path d={polyline(mark.stem!)} {...line} />
        <path d={polyline(mark.bar!)} {...line} strokeWidth={0.45} />
      </g>
    );
  }
  return (
    <g>
      <path d={polyline(mark.points)} {...line} strokeDasharray={mark.kind === "pass" ? "0.9 0.7" : undefined} />
      <path d={arrowhead(mark.points)} fill={color} />
    </g>
  );
}

function Attacker({ id, at }: { id: string; at: Point }) {
  return (
    <g transform={`translate(${at[0].toFixed(3)} ${at[1].toFixed(3)})`} data-player={id}>
      <circle r={PLAYER_RADIUS} fill="var(--color-card)" stroke="var(--color-court-400)" strokeWidth={0.32} />
      <text textAnchor="middle" dy="0.36em" fontSize={1.75} fontWeight={700} fill="currentColor">
        {id}
      </text>
    </g>
  );
}

function Defender({ id, at }: { id: string; at: Point }) {
  const s = 1.05;
  return (
    <g transform={`translate(${at[0].toFixed(3)} ${at[1].toFixed(3)})`} data-player={id}>
      <path
        d={`M ${-s} ${-s} L ${s} ${s} M ${s} ${-s} L ${-s} ${s}`}
        stroke="var(--color-sky-400)"
        strokeWidth={0.42}
        strokeLinecap="round"
      />
      <text x={1.2} y={1.85} fontSize={1.15} fontWeight={700} fill="var(--color-sky-400)">
        {id.slice(1)}
      </text>
    </g>
  );
}

/** The ball: orange with dark seams, on its holder's shoulder. */
function Ball({ at }: { at: Point }) {
  const r = 0.8;
  return (
    <g transform={`translate(${at[0].toFixed(3)} ${at[1].toFixed(3)})`} data-ball>
      <circle r={r} fill="var(--color-court-400)" stroke="var(--color-night)" strokeWidth={0.12} />
      <path
        d={`M ${-r} 0 L ${r} 0 M 0 ${-r} L 0 ${r} M ${-r * 0.55} ${-r * 0.8} Q ${-r * 0.1} 0 ${-r * 0.55} ${r * 0.8} M ${r * 0.55} ${-r * 0.8} Q ${r * 0.1} 0 ${r * 0.55} ${r * 0.8}`}
        stroke="var(--color-night)"
        strokeWidth={0.1}
        fill="none"
      />
    </g>
  );
}

/** What each mark means, drawn the way the board draws it. */
function Legend({ hasDefense }: { hasDefense: boolean }) {
  const { t } = useI18n();
  const items: { key: string; label: string; icon: React.ReactNode }[] = [
    {
      key: "offense",
      label: t("glossary.play.legend.offense"),
      icon: (
        <g transform="translate(3 0)">
          <circle r={2.2} fill="var(--color-card)" stroke="var(--color-court-400)" strokeWidth={0.45} />
          <text textAnchor="middle" dy="0.36em" fontSize={2.6} fontWeight={700} fill="currentColor">
            1
          </text>
        </g>
      ),
    },
    ...(hasDefense
      ? [
          {
            key: "defense",
            label: t("glossary.play.legend.defense"),
            icon: (
              <path
                d="M 1.4 -1.6 L 4.6 1.6 M 4.6 -1.6 L 1.4 1.6"
                stroke="var(--color-sky-400)"
                strokeWidth={0.6}
                strokeLinecap="round"
              />
            ),
          },
        ]
      : []),
    {
      key: "ball",
      label: t("glossary.play.legend.ball"),
      icon: <circle cx={3} r={1.5} fill="var(--color-court-400)" stroke="var(--color-night)" strokeWidth={0.2} />,
    },
    {
      key: "dribble",
      label: t("glossary.play.legend.dribble"),
      icon: (
        <LegendLine>
          <path d="M 0 0 L 1 -0.9 L 2 0.9 L 3 -0.9 L 4 0.9 L 5 0 L 6.4 0" />
        </LegendLine>
      ),
    },
    {
      key: "pass",
      label: t("glossary.play.legend.pass"),
      icon: (
        <LegendLine>
          <path d="M 0 0 L 6.4 0" strokeDasharray="1.1 0.9" />
        </LegendLine>
      ),
    },
    {
      key: "cut",
      label: t("glossary.play.legend.cut"),
      icon: (
        <LegendLine>
          <path d="M 0 0 L 6.4 0" />
        </LegendLine>
      ),
    },
    {
      key: "screen",
      label: t("glossary.play.legend.screen"),
      icon: (
        <path
          d="M 0.5 0 L 5.5 0 M 5.5 -1.9 L 5.5 1.9"
          stroke="var(--color-court-400)"
          strokeWidth={0.5}
          strokeLinecap="round"
          fill="none"
        />
      ),
    },
  ];
  return (
    <ul aria-label={t("glossary.play.legend.label")} className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-white/60">
      {items.map((item) => (
        <li key={item.key} className="flex items-center gap-1">
          <svg viewBox="-0.5 -2.75 8.5 5.5" className="h-3.5 w-[22px] shrink-0 overflow-visible text-white" aria-hidden>
            {item.icon}
          </svg>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

/** A legend line with the board's arrowhead at its end. */
function LegendLine({ children }: { children: React.ReactNode }) {
  return (
    <g stroke="var(--color-court-400)" strokeWidth={0.45} fill="none" strokeLinecap="round" strokeLinejoin="round">
      {children}
      <path d="M 8 0 L 6.2 -1 L 6.2 1 Z" fill="var(--color-court-400)" stroke="none" />
    </g>
  );
}
