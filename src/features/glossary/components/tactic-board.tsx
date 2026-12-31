"use client";

import { ChevronLeft, ChevronRight, Pause, Play as PlayIcon } from "lucide-react";
import { Fragment, useEffect, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { BOARD, COURT, THREE_POINT_BREAK_Y } from "../plays/court";
import { PLAYS } from "../plays";
import {
  advance,
  frameAt,
  isDefense,
  PLAYER_RADIUS,
  type Clock,
  type FigurePose,
  type Frame,
  type Mark,
} from "../plays/motion";
import type { PlayAction, Point } from "../plays/types";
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

type BoardStyle = "figures" | "board";
const STYLE_KEY = "si-play-style";
const STYLE_EVENT = "si-play-style";
function subscribeStyle(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(STYLE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(STYLE_EVENT, onChange);
  };
}
const readStyle = (): BoardStyle => {
  try {
    return window.localStorage.getItem(STYLE_KEY) === "board" ? "board" : "figures";
  } catch {
    return "figures";
  }
};
/**
 * Players drawn as figures (the default) or the coaching board's circles and X marks: her choice, remembered on
 * this device for every diagram.
 */
function useBoardStyle(): [BoardStyle, (style: BoardStyle) => void] {
  const style = useSyncExternalStore(subscribeStyle, readStyle, () => "figures" as const);
  const set = (next: BoardStyle) => {
    try {
      window.localStorage.setItem(STYLE_KEY, next);
    } catch {
      // Private mode without storage: the choice holds until the page is left.
    }
    window.dispatchEvent(new Event(STYLE_EVENT));
  };
  return [style, set];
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
  const [style, setStyle] = useBoardStyle();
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
  // The marks this play draws, over all its steps so the legend stays put while it runs.
  const marks = new Set(play.steps.flatMap((s) => s.actions.map((a) => a.type)));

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
            data-style={style}
            aria-hidden
          >
            <Court />
            {style === "figures" ? <FigureLayer frame={frame} /> : <BoardLayer frame={frame} />}
          </svg>
        </div>
        <Legend hasDefense={hasDefense} marks={marks} style={style} />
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
              className="flex items-center rounded-full bg-white/[0.06]"
            >
              {SPEEDS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={speed === s}
                  aria-label={t("glossary.play.speedValue", { n: s })}
                  onClick={() => setSpeed(s)}
                  className={cn(
                    "h-11 min-w-11 rounded-full px-2 text-sm font-semibold tabular transition",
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

        <div className="flex items-center justify-between gap-3">
          <p className="px-2.5 text-xs font-semibold tracking-wide text-white/55 tabular" data-step-indicator>
            {t("glossary.play.step", { n: clock.step + 1, total })}
          </p>
          <div
            role="group"
            aria-label={t("glossary.play.style.label")}
            className="flex items-center rounded-full bg-white/[0.06]"
          >
            {(["figures", "board"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={style === s}
                onClick={() => setStyle(s)}
                className={cn(
                  "h-11 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap transition",
                  style === s ? "bg-white text-ink-950" : "text-white/65 hover:text-white",
                )}
              >
                {t(`glossary.play.style.${s}`)}
              </button>
            ))}
          </div>
        </div>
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
        <p className="sr-only">
          {t(style === "figures" ? "glossary.play.style.figuresNote" : "glossary.play.style.boardNote")}
        </p>
        <p className="text-xs text-pretty text-white/50">
          <span className="font-semibold text-white/60">{t("glossary.play.assumptions")}</span>{" "}
          <span lang={locale === "zh" ? "zh-CN" : "en"}>{play.assumptions[locale]}</span>
        </p>
      </div>
    </figure>
  );
}

/** The coaching board: circles for offense, X marks for defense, the ball on the holder's hip. */
function BoardLayer({ frame }: { frame: Frame }) {
  return (
    <>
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
    </>
  );
}

/** Players as figures seen from above; the arrows faint, so the players lead. */
function FigureLayer({ frame }: { frame: Frame }) {
  const holder = frame.players.reduce((best, p) =>
    !isDefense(p.id) &&
    Math.hypot(p.at[0] - frame.ballInHand[0], p.at[1] - frame.ballInHand[1]) <
      Math.hypot(best.at[0] - frame.ballInHand[0], best.at[1] - frame.ballInHand[1])
      ? p
      : best,
  );
  const holding = Math.hypot(holder.at[0] - frame.ballInHand[0], holder.at[1] - frame.ballInHand[1]) < 2;
  return (
    <>
      <g opacity={0.4}>
        {frame.marks.map((mark) => (
          <MarkPath key={mark.key} mark={mark} />
        ))}
      </g>
      {frame.pulses.map((p) => (
        <circle
          key={p.key}
          cx={p.at[0]}
          cy={p.at[1]}
          r={p.radius}
          fill="none"
          stroke="var(--color-court-400)"
          strokeWidth={0.25}
          opacity={p.opacity}
        />
      ))}
      {[...frame.players]
        .sort((a, b) => Number(!isDefense(a.id)) - Number(!isDefense(b.id)))
        .map((p) => (
          <PlayerFigure key={p.id} pose={p} holding={holding && p.id === holder.id} />
        ))}
      <g
        transform={`translate(${frame.ballInHand[0].toFixed(3)} ${frame.ballInHand[1].toFixed(3)}) scale(${frame.ballScale.toFixed(3)})`}
        data-ball
      >
        <circle r={0.62} fill="var(--color-court-400)" stroke="var(--color-night)" strokeWidth={0.1} />
        <path d="M -0.62 0 L 0.62 0 M 0 -0.62 L 0 0.62" stroke="var(--color-night)" strokeWidth={0.08} />
      </g>
    </>
  );
}

/** A figure's measurements in feet, in its own frame (facing up): a little wider than a player, to read. */
const FIGURE = {
  shoulders: { rx: 2.05, ry: 1.25 },
  head: { y: -0.85, r: 0.55 },
  foot: { x: 2.25 },
  arm: { from: 1.6, to: [2.65, -1.3] as const },
};

/** Hair seen from above: one dark tone in both themes, so heads read on the orange and blue jerseys. */
const HEAD = "#2b211c";

/**
 * A player from above: shoulders as a rounded oval with the jersey number on the back, the head toward where he
 * faces. Offense wears solid orange; defense an outlined, tinted blue jersey, so the two differ without color.
 * Planted players (a screener, the defender on the ball) show their feet wide; the defender on the ball has his
 * arms out.
 */
function PlayerFigure({ pose, holding }: { pose: FigurePose; holding: boolean }) {
  const defense = isDefense(pose.id);
  const color = defense ? "var(--color-sky-400)" : "var(--color-court-400)";
  const number = defense ? pose.id.slice(1) : pose.id;
  const { shoulders, head, foot, arm } = FIGURE;
  const r = (pose.facing * Math.PI) / 180;
  // The number sits on the back, behind the head, but stays upright to be read.
  const back: Point = [-Math.sin(r) * 0.4, Math.cos(r) * 0.4];
  return (
    <g transform={`translate(${pose.at[0].toFixed(3)} ${pose.at[1].toFixed(3)})`} data-player={pose.id}>
      <g transform={`rotate(${pose.facing.toFixed(2)})`}>
        {pose.wide &&
          [-1, 1].map((side) => (
            <rect
              key={side}
              x={side * foot.x - 0.33}
              y={-0.25}
              width={0.66}
              height={1.1}
              rx={0.33}
              fill={color}
              opacity={0.6}
            />
          ))}
        {pose.arms &&
          [-1, 1].map((side) => (
            <g key={side}>
              <path
                d={`M ${side * arm.from} -0.25 L ${side * arm.to[0]} ${arm.to[1]}`}
                stroke={color}
                strokeWidth={0.45}
                strokeLinecap="round"
              />
              <circle cx={side * arm.to[0]} cy={arm.to[1]} r={0.32} fill={color} />
            </g>
          ))}
        {holding && <path d="M 1.45 -0.3 L 1.25 -1.05" stroke={color} strokeWidth={0.5} strokeLinecap="round" />}
        <ellipse
          rx={shoulders.rx}
          ry={shoulders.ry}
          fill={defense ? "var(--color-card)" : color}
          stroke={color}
          strokeWidth={defense ? 0.36 : 0.15}
        />
        {defense && <ellipse rx={shoulders.rx} ry={shoulders.ry} fill={color} opacity={0.22} />}
        <circle cy={head.y} r={head.r} fill={HEAD} stroke={color} strokeWidth={0.14} />
      </g>
      <text
        x={back[0]}
        y={back[1]}
        textAnchor="middle"
        dy="0.36em"
        fontSize={1.4}
        fontWeight={800}
        fill={defense ? "currentColor" : "var(--color-night)"}
      >
        {number}
      </text>
    </g>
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
function Legend({
  hasDefense,
  marks,
  style,
}: {
  hasDefense: boolean;
  marks: ReadonlySet<PlayAction["type"]>;
  style: BoardStyle;
}) {
  const { t } = useI18n();
  const items: { key: string; label: string; icon: React.ReactNode }[] = [
    {
      key: "offense",
      label: t("glossary.play.legend.offense"),
      icon:
        style === "figures" ? (
          <LegendFigure defense={false} />
        ) : (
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
            icon:
              style === "figures" ? (
                <LegendFigure defense />
              ) : (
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
  const shown = items.filter((item) => !isMark(item.key) || marks.has(item.key));
  return (
    <ul aria-label={t("glossary.play.legend.label")} className="flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-white/60">
      {shown.map((item, i) => (
        <Fragment key={item.key}>
          {/* Who is on the floor on one line, the marks on the next, so a long legend never leaves one item alone. */}
          {isMark(item.key) && !isMark(shown[i - 1].key) && <li aria-hidden className="basis-full" />}
          <li className="flex items-center gap-1">
            <svg
              viewBox="-0.5 -2.75 8.5 5.5"
              className="h-3.5 w-[22px] shrink-0 overflow-visible text-white"
              aria-hidden
            >
              {item.icon}
            </svg>
            {item.label}
          </li>
        </Fragment>
      ))}
    </ul>
  );
}

const MARKS: readonly string[] = ["dribble", "pass", "cut", "screen"] satisfies PlayAction["type"][];

function isMark(key: string): key is PlayAction["type"] {
  return MARKS.includes(key);
}

/** A figure for the legend: solid orange for offense, outlined blue for defense. */
function LegendFigure({ defense }: { defense: boolean }) {
  const color = defense ? "var(--color-sky-400)" : "var(--color-court-400)";
  return (
    <g transform="translate(3.5 0.3)">
      <ellipse
        rx={3.2}
        ry={1.9}
        fill={defense ? "var(--color-card)" : color}
        stroke={color}
        strokeWidth={defense ? 0.55 : 0.2}
      />
      {defense && <ellipse rx={3.2} ry={1.9} fill={color} opacity={0.16} />}
      <circle cy={-0.6} r={1.1} fill={HEAD} />
    </g>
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
