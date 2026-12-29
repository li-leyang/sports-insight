/**
 * Model ids as people read them, for the AI-generated parts of the site (the pregame prep, the commentators'
 * takes). Pure, unit tested in tests/unit/prep-provider.test.ts.
 */

const NAMES: Record<string, string> = {
  "gemini-helium": "Gemini Helium",
  "claude-opus-5-5": "Claude Opus 5.5",
};

/**
 * A model id as people read it: "gemini-3.5-flash-lite" -> "Gemini 3.5 Flash-Lite", "claude-opus-5-5" -> "Claude
 * Opus 5.5". Unknown ids are shown as they are.
 */
export function modelName(id: string): string {
  if (NAMES[id]) return NAMES[id];
  const gemini = id.match(/^gemini-(.+)$/);
  if (gemini) {
    const words = gemini[1]
      .replace(/flash-lite/g, "flash_lite")
      .split("-")
      .map((w) => (w === "flash_lite" ? "Flash-Lite" : /^[a-z]/.test(w) ? w[0].toUpperCase() + w.slice(1) : w));
    return `Gemini ${words.join(" ")}`;
  }
  const claude = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d))?$/);
  if (claude)
    return `Claude ${claude[1][0].toUpperCase()}${claude[1].slice(1)} ${claude[2]}${claude[3] ? `.${claude[3]}` : ""}`;
  return id;
}
