import { describe, expect, it } from "vitest";
import { safeNextPath } from "@/i18n/paths";

describe("safeNextPath", () => {
  it.each([
    ["/en/teams/2", "/en/teams/2"],
    ["/zh/calendar?month=2027-01", "/zh/calendar?month=2027-01"],
    ["", "/en"],
    [undefined, "/en"],
    ["https://evil.example/x", "/en"],
    ["//evil.example/x", "/en"],
    ["/\\evil.example", "/en"],
    ["/en/login", "/en"],
    ["/zh/auth/callback?code=1", "/en"],
    ["teams/2", "/en"],
  ])("%s -> %s", (next, expected) => {
    expect(safeNextPath(next, "en")).toBe(expected);
  });
});
