import { LOGIN_POSTERS } from "../login-video";
import { LoginBackdropVideo } from "./login-backdrop-video";

/**
 * The sign-in page's background: real basketball footage, a drone shot over a public court (royalty-free,
 * docs/credits.md), graded dark and dimmed further by an overlay in the page's own color, so the text over it
 * keeps AA contrast in both themes. The poster is the first paint; the video follows (LoginBackdropVideo).
 * Fixed behind the page, so nothing shifts as it loads.
 */
export function LoginBackdrop() {
  const { portrait, landscape } = LOGIN_POSTERS;
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-ink-950" aria-hidden data-login-backdrop>
      <picture>
        <source media="(orientation: portrait)" srcSet={portrait.src} width={portrait.width} height={portrait.height} />
        <img
          src={landscape[1].src}
          srcSet={landscape.map((p) => `${p.src} ${p.width}w`).join(", ")}
          sizes="100vw"
          width={landscape[1].width}
          height={landscape[1].height}
          alt=""
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 size-full object-cover"
        />
      </picture>
      <LoginBackdropVideo />
      {/*
       * The dimming: the page's background color over the footage, thinner in the middle. Dark theme: the footage
       * shows through; light theme: a pale wash with the court faint behind it.
       */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--color-ink-950)_50%,transparent),color-mix(in_oklab,var(--color-ink-950)_78%,transparent))] [[data-theme=light]_&]:bg-[radial-gradient(ellipse_at_center,color-mix(in_oklab,var(--color-ink-950)_80%,transparent),color-mix(in_oklab,var(--color-ink-950)_90%,transparent))]" />
    </div>
  );
}
