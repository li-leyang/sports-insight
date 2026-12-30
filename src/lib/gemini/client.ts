/**
 * Gemini API adapter. The only module that creates a Gemini client.
 * The key is read from the `GEMINI_API_KEY` environment variable and nowhere else.
 */
import "server-only";

import { GoogleGenAI } from "@google/genai";

/**
 * A client using the server's key, or undefined without one. `GEMINI_BASE_URL` lets the end-to-end tests point
 * it at a local stand-in for the API. `apiVersion` picks the API version (the SDK's default is v1; some models,
 * like Gemini Transcribe, are on v1beta only).
 */
export function geminiClient({ apiVersion }: { apiVersion?: string } = {}): GoogleGenAI | undefined {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return undefined;
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      ...(process.env.GEMINI_BASE_URL ? { baseUrl: process.env.GEMINI_BASE_URL } : {}),
      // No automatic retries: a run has a fixed time budget, and the free tier's "busy" and "out of quota"
      // answers are handled by trying the next model instead of waiting.
      retryOptions: { attempts: 1 },
    },
  });
}

export { ApiError, FinishReason, ThinkingLevel, type GoogleGenAI } from "@google/genai";
