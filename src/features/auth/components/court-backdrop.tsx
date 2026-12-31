import {
  ballTransform,
  buildTimeline,
  COURT,
  LOOP_SECONDS,
  playerTransform,
  poseAt,
  STILL_AT,
  timelineCss,
  trailCss,
  trails,
} from "../court-backdrop";
import { PauseWhenHidden } from "./pause-when-hidden";

const timeline = buildTimeline();
const passes = trails(timeline);

/**
 * How the backdrop moves, built once. The court turns a quarter turn on a portrait screen so it fills a phone
 * lengthwise. With reduced motion nothing moves: the lines are drawn and everyone stands where the transform
 * attributes put them, mid-play. Hidden tabs pause (PauseWhenHidden).
 */
const CSS = `
.cb{container-type:size}
.cb svg{position:absolute;left:50%;top:50%;width:100cqw;height:100cqh;transform:translate(-50%,-50%)}
@container (aspect-ratio < 1){.cb svg{width:100cqh;height:100cqw;transform:translate(-50%,-50%) rotate(90deg)}}
.cb[data-paused] *{animation-play-state:paused!important}
.cb-court{opacity:.6}
[data-theme="light"] .cb-court{opacity:.45}
.cb-dim{position:absolute;inset:0;--dim-mid:55%;--dim-edge:80%;background:radial-gradient(ellipse at center,color-mix(in oklab,var(--color-ink-950) var(--dim-mid),transparent),color-mix(in oklab,var(--color-ink-950) var(--dim-edge),transparent))}
[data-theme="light"] .cb-dim{--dim-mid:75%;--dim-edge:88%}
@media (prefers-reduced-motion: no-preference){
.cb-line{animation:cb-draw 2.4s cubic-bezier(.3,.6,.2,1) both}
.cb-player,.cb-ball,.cb-trail{animation:${LOOP_SECONDS}s ease-in-out infinite both}
.cb-trail{animation-timing-function:linear}
.cb-bounce{animation:cb-bounce .5s ease-in-out infinite alternate}
${timeline.players.map((_, i) => `.cb-p${i}{animation-name:cb-p${i}}`).join("")}
.cb-ball{animation-name:cb-ball}
${passes.map((_, i) => `.cb-t${i}{animation-name:cb-t${i}}`).join("")}
}
@keyframes cb-draw{from{stroke-dasharray:1 1;stroke-dashoffset:1}to{stroke-dasharray:1 1;stroke-dashoffset:0}}
@keyframes cb-bounce{from{transform:scale(1)}to{transform:scale(.82)}}
${timelineCss(timeline)}
${passes.map(trailCss).join("")}
`;

/**
 * The sign-in page's background: a full court seen from above where two made-up teams, orange and blue, trade
 * baskets with a pick and roll (court-backdrop.ts). Faint, and dimmed under an overlay, so the text over it keeps
 * its contrast. No video and no animation code: SVG and CSS keyframes, drawn on the server.
 */
export function CourtBackdrop() {
  const still = STILL_AT;
  return (
    <PauseWhenHidden className="cb pointer-events-none fixed inset-0 -z-10 overflow-hidden" data-court-backdrop>
      <style>{CSS}</style>
      <svg
        viewBox={`-3 -3 ${COURT.length + 6} ${COURT.width + 6}`}
        preserveAspectRatio="xMidYMid slice"
        className="cb-court text-white"
        aria-hidden
        focusable="false"
      >
        <CourtLines />
        <g fill="none" stroke="var(--color-court-400)" strokeWidth={0.3} strokeLinecap="round" opacity={0.7}>
          {passes.map((p, i) => (
            <path
              key={i}
              className={`cb-trail cb-t${i}`}
              d={`M ${p.from[0]} ${p.from[1]} L ${p.to[0]} ${p.to[1]}`}
              pathLength={1}
              // The still picture shows the first pass on its way.
              opacity={i === 0 ? 1 : 0}
              strokeDasharray={i === 0 ? "1 1" : undefined}
              strokeDashoffset={i === 0 ? 0.5 : undefined}
            />
          ))}
        </g>
        {timeline.players.map((frames, i) => (
          <g key={i} className={`cb-player cb-p${i}`} transform={svgTransform(playerTransform(poseAt(frames, still)))}>
            <Figure team={i < 5 ? "orange" : "blue"} />
          </g>
        ))}
        <g className="cb-ball" transform={svgTransform(ballTransform(poseAt(timeline.ball, still)))}>
          <g className="cb-bounce">
            <circle r={0.62} fill="var(--color-court-400)" stroke="var(--color-night)" strokeWidth={0.1} />
            <path d="M -0.62 0 L 0.62 0 M 0 -0.62 L 0 0.62" stroke="var(--color-night)" strokeWidth={0.08} />
          </g>
        </g>
      </svg>
      {/*
       * The dimming: the page's own background color over the court, a little thinner toward the middle. It keeps
       * the faintest text on the page (60% white) at 4.5:1 or more even over an orange jersey, in both themes.
       */}
      <div className="cb-dim" />
    </PauseWhenHidden>
  );
}

/** A CSS transform for the SVG attribute, which takes plain numbers. */
const svgTransform = (css: string) => css.replace(/px|deg/g, "").replace(/,/g, " ");

/** A player from above, facing up: shoulders, head, and on the orange team a solid jersey, on the blue an outline. */
function Figure({ team }: { team: "orange" | "blue" }) {
  const color = team === "orange" ? "var(--color-court-400)" : "var(--color-sky-400)";
  return (
    <>
      <ellipse
        rx={1.6}
        ry={0.95}
        fill={team === "orange" ? color : "var(--color-ink-950)"}
        stroke={color}
        strokeWidth={team === "orange" ? 0.15 : 0.35}
      />
      <circle cy={-0.62} r={0.45} fill="#2b211c" stroke={color} strokeWidth={0.14} />
    </>
  );
}

/** One end of the court: the lane, the free-throw circle, the three-point line, the restricted area, the rim. */
function CourtEnd() {
  const rim = 5.25;
  const corner = 22;
  const arc = 23.75;
  const breakX = rim + Math.sqrt(arc ** 2 - corner ** 2);
  const mid = COURT.width / 2;
  return (
    <>
      <path className="cb-line" pathLength={1} d={`M 0 ${mid - 8} H 19 V ${mid + 8} H 0`} />
      <path className="cb-line" pathLength={1} d={`M 19 ${mid - 6} A 6 6 0 0 1 19 ${mid + 6}`} />
      <path
        className="cb-line"
        pathLength={1}
        d={`M 0 ${mid - corner} H ${breakX} A ${arc} ${arc} 0 0 1 ${breakX} ${mid + corner} H 0`}
      />
      <path className="cb-line" pathLength={1} d={`M 4 ${mid - 4} H ${rim} A 4 4 0 0 1 ${rim} ${mid + 4} H 4`} />
      <path d={`M 4 ${mid - 3} V ${mid + 3}`} strokeOpacity={0.9} strokeWidth={0.3} />
      <circle cx={rim} cy={mid} r={0.75} stroke="var(--color-court-400)" strokeOpacity={0.9} />
    </>
  );
}

/** The full court's lines in the theme's text color, faint. */
function CourtLines() {
  const { length, width } = COURT;
  return (
    <g fill="none" stroke="currentColor" strokeWidth={0.22} strokeOpacity={0.45}>
      <path className="cb-line" pathLength={1} d={`M 0 0 H ${length} V ${width} H 0 Z`} />
      <path className="cb-line" pathLength={1} d={`M ${length / 2} 0 V ${width}`} />
      <path
        className="cb-line"
        pathLength={1}
        d={`M ${length / 2} ${width / 2 - 6} A 6 6 0 0 1 ${length / 2} ${width / 2 + 6} A 6 6 0 0 1 ${length / 2} ${width / 2 - 6}`}
      />
      <CourtEnd />
      <g transform={`rotate(180 ${length / 2} ${width / 2})`}>
        <CourtEnd />
      </g>
    </g>
  );
}
