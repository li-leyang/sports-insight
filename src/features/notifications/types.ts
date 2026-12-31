/** Where a notification comes from; each source has its own icon in the bell's list. */
export type NotificationSource = "trending" | "weather";

/** One item in the notifications bell, whatever its source. */
export interface NotificationItem {
  /** Unique and stable across visits and devices, prefixed by its source (e.g. "trending:douyin:123"). */
  key: string;
  source: NotificationSource;
  title: string;
  /** The small line above the title, e.g. "New on Douyin". */
  detail?: string;
  /** A color for the dot before the detail line (a platform's brand color). */
  accent?: string;
  /** A line under the title: why it matters (a weather alert's effect on travel). */
  body?: string;
  /** Where tapping it goes. */
  href: string;
  /** How urgent: severe items sort first and take the red icon, warnings the gold one. */
  level?: "severe" | "warning";
}
