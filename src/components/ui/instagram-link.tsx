import { cn } from "@/lib/cn";

/** Instagram's glyph; lucide has no brand icons. */
function InstagramGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={className}
    >
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

/** A pill linking to an Instagram account: "@username", opening Instagram in a new tab. */
export function InstagramLink({ handle, label, className }: { handle: string; label: string; className?: string }) {
  return (
    <a
      href={`https://www.instagram.com/${encodeURIComponent(handle)}/`}
      target="_blank"
      rel="noreferrer"
      title={label}
      className={cn("inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3 py-1 hover:bg-black/45", className)}
    >
      <InstagramGlyph className="size-4" />
      <span className="sr-only">{label}: </span>@{handle}
    </a>
  );
}
