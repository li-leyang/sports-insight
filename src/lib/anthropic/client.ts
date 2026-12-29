/**
 * Anthropic (Claude) API adapter. The only module that creates a Claude client.
 * The key is read from the `ANTHROPIC_API_KEY` environment variable and nowhere else; without it the features
 * that use Claude show that they aren't set up instead of failing.
 */
import "server-only";

import Anthropic from "@anthropic-ai/sdk";

/** The most capable current Opus. */
export const PREP_MODEL = "claude-opus-5-5";

/** Whether a Claude API key is set on this server. */
export function isClaudeConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY);
}

/**
 * A client using the server's key, or undefined without one. `ANTHROPIC_BASE_URL` (read by the SDK) lets the
 * end-to-end tests point it at a local stand-in for the API.
 */
export function claudeClient(): Anthropic | undefined {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return undefined;
  // One retry: a run has a fixed time budget, and the SDK's default of two can spend much of it waiting.
  return new Anthropic({ apiKey, maxRetries: 1 });
}

export { Anthropic };
