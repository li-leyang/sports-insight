"use client";

import { ChevronDown } from "lucide-react";
import { createContext, type ReactNode, useContext, useId, useState } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/cn";
import { FOLDED_COOKIE, writeFolded } from "@/lib/folded-cookie";

interface FoldState {
  folded: boolean;
  toggle: () => void;
  bodyId: string;
  title: string;
}

const Fold = createContext<FoldState | undefined>(undefined);

const savedValue = () =>
  document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${FOLDED_COOKIE}=`))
    ?.slice(FOLDED_COOKIE.length + 1);

/**
 * A card that folds to its header and a line: `FoldButton` in the header folds and unfolds it, `FoldBody` is what
 * folding hides, `FoldSummary` the line it shows instead. Remembered in a cookie (src/lib/folded.ts), so the
 * server renders it as she left it and nothing moves on load. Outside one, the pieces show the body and no button.
 */
export function FoldProvider({
  id,
  folded: initial,
  title,
  children,
}: {
  /** The card's id in the cookie. */
  id: string;
  /** As the server read it from the cookie. */
  folded: boolean;
  /** The card's title, for the button's label. */
  title: string;
  children: ReactNode;
}) {
  const [folded, setFolded] = useState(initial);
  const bodyId = useId();
  const toggle = () => {
    const next = !folded;
    setFolded(next);
    document.cookie = `${FOLDED_COOKIE}=${writeFolded(savedValue(), id, next)}; path=/; max-age=31536000; samesite=lax`;
  };
  return <Fold value={{ folded, toggle, bodyId, title }}>{children}</Fold>;
}

/** Folds and unfolds the card: 44 pixels to tap on phones, without making the header any taller. */
export function FoldButton() {
  const fold = useContext(Fold);
  const { t } = useI18n();
  if (!fold) return null;
  return (
    <button
      type="button"
      aria-expanded={!fold.folded}
      aria-controls={fold.bodyId}
      aria-label={t(fold.folded ? "common.expandCard" : "common.collapseCard", { title: fold.title })}
      title={t(fold.folded ? "common.expand" : "common.collapse")}
      onClick={fold.toggle}
      className="-my-3 -mr-3 flex size-11 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/[0.06] hover:text-white sm:-my-2 sm:-mr-2 sm:size-9"
    >
      <ChevronDown className={cn("size-5 transition-transform", !fold.folded && "rotate-180")} aria-hidden />
    </button>
  );
}

/**
 * What folding hides; `secondary` for a second piece of it, besides the body the button names. A secondary piece
 * sits in a header's flex row (a stamp), so its box may shrink: a truncated stamp inside never widens the page.
 */
export function FoldBody({
  children,
  className,
  secondary = false,
}: {
  children: ReactNode;
  className?: string;
  secondary?: boolean;
}) {
  const fold = useContext(Fold);
  if (!fold) return className ? <div className={className}>{children}</div> : children;
  return (
    <div
      id={secondary ? undefined : fold.bodyId}
      hidden={fold.folded}
      className={secondary ? cn("max-w-full min-w-0", className) : className}
    >
      {children}
    </div>
  );
}

/** The one line a folded card shows under its header ("nothing new" without one): always one, so it is as tall. */
export function FoldSummary({ children }: { children?: ReactNode }) {
  const fold = useContext(Fold);
  const { t } = useI18n();
  if (!fold?.folded) return null;
  // Contained, so a long line truncates instead of widening the card.
  return <p className="-mt-1 truncate text-sm text-white/55 [contain:inline-size]">{children || t("fold.nothing")}</p>;
}
