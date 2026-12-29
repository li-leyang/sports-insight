/**
 * Anthropic (Claude) API adapter. The only module that creates a Claude client.
 * The key is read from the `ANTHROPIC_API_KEY` environment variable and nowhere else.
 */
import "server-only";

import Anthropic from "@anthropic-ai/sdk";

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
