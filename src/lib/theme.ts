/** The color theme, kept in a cookie for a year. Dark unless she picks light. */
export type Theme = "dark" | "light";
export const THEME_COOKIE = "si-theme";

/** The browser bar's color in each theme: the page's own background. */
export const THEME_COLOR: Record<Theme, string> = { dark: "#05070f", light: "#f3f5fa" };

/**
 * The installed iPhone app's status bar: see-through with white text over the dark page, or the system's own
 * bar with dark text over the light one, where white text wouldn't show. iOS reads it as the app opens.
 */
export const STATUS_BAR_STYLE: Record<Theme, string> = { dark: "black-translucent", light: "default" };

/**
 * Run in the page's head, before anything paints: puts the saved theme on <html>, so a light page never
 * shows dark for a frame, and adds the browser bar's and the iPhone status bar's tags to match. They are
 * not in the metadata: React would add its own copies beside tags that were changed before it loaded.
 * Plain ES5, no imports: it runs before any bundle.
 */
export const THEME_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${THEME_COOKIE}=(light|dark)/);var t=m?m[1]:"dark";document.documentElement.dataset.theme=t;var a=function(n,v){var e=document.createElement("meta");e.name=n;e.content=v;document.head.appendChild(e)};a("theme-color",${JSON.stringify(THEME_COLOR)}[t]);a("apple-mobile-web-app-status-bar-style",${JSON.stringify(STATUS_BAR_STYLE)}[t])}catch(e){}})()`;

/** Switches the page to `theme` at once (no color transitions on the way) and remembers it. */
export function applyTheme(theme: Theme) {
  const root = document.documentElement;
  const still = document.createElement("style");
  still.textContent = "*,*::before,*::after{transition:none!important}";
  document.head.append(still);
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  document
    .querySelector('meta[name="apple-mobile-web-app-status-bar-style"]')
    ?.setAttribute("content", STATUS_BAR_STYLE[theme]);
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
  // Once the new colors have been drawn.
  requestAnimationFrame(() => requestAnimationFrame(() => still.remove()));
}
