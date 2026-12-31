import { describe, expect, it } from "vitest";
import { assertLocalSupabase, isLocalSupabaseUrl } from "../e2e/local-only";

describe("end-to-end tests touch only a local Supabase", () => {
  it.each(["http://127.0.0.1:54321", "http://localhost:24321", "https://localhost", "http://127.0.0.1:27321/"])(
    "allows %s",
    (url) => {
      expect(isLocalSupabaseUrl(url)).toBe(true);
      expect(() => assertLocalSupabase(url)).not.toThrow();
    },
  );

  it.each([
    "https://abcdefghijklmnop.supabase.co",
    "https://localhost.supabase.co",
    "https://127.0.0.1.example.com",
    "http://localhost@evil.example.com",
    "http://10.0.0.5:54321",
    "not a url",
    "",
    undefined,
  ])("refuses %s", (url) => {
    expect(isLocalSupabaseUrl(url)).toBe(false);
    expect(() => assertLocalSupabase(url)).toThrow(/only run against a local Supabase/);
  });

  it("names the host it refused, never a key", () => {
    expect(() => assertLocalSupabase("https://abcdefghijklmnop.supabase.co/rest/v1?apikey=secret")).toThrow(
      /^Refusing to prepare test accounts on abcdefghijklmnop\.supabase\.co:/,
    );
  });
});
