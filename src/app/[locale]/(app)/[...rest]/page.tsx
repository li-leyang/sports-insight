import { notFound } from "next/navigation";

// This route only ever renders the not-found page, so there is nothing to validate for instant navigation.
export const instant = false;

/** Sends unknown paths to the localized not-found page instead of Next's unstyled default. */
export default function CatchAll() {
  notFound();
}
