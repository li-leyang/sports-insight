/** The color theme, kept in a cookie for a year. Dark unless she picks light. */
export type Theme = "dark" | "light";
export const THEME_COOKIE = "si-theme";

/** The browser bar's color in each theme: the page's own background. */
export const THEME_COLOR: Record<Theme, string> = { dark: "#05070f", light: "#f3f5fa" };

/**
 * Run in the page's head, before anything paints: puts the saved theme on <html>, so a light page never
 * shows dark for a frame. Plain ES5, no imports: it runs before any bundle.
 */
export const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);var t=m?m[1]:"dark";var d=document.documentElement;d.dataset.theme=t;var c=${JSON.stringify(THEME_COLOR)}[t];var s=function(){var e=document.querySelector('meta[name="theme-color"]');if(e)e.setAttribute("content",c)};s();document.addEventListener("DOMContentLoaded",s)}catch(e){}})()`;

/** Switches the page to `theme` at once (no color transitions on the way) and remembers it. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const still = document.createElement("style");
  still.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.append(still);
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  // Once the new colors have been drawn.
  requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
}
