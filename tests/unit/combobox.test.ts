import { describe, expect, it } from "vitest";
import { matches } from "@/components/ui/combobox";

describe("combobox matching", () => {
  const curry = { value: "3975", label: "斯蒂芬·库里", keywords: "Stephen Curry" };
  const luka = { value: "3945274", label: "Luka Dončić", keywords: "Luka Doncic" };

  it("finds a Chinese name by its characters or its English name", () => {
    expect(matches(curry, "库里")).toBe(true);
    expect(matches(curry, "curry")).toBe(true);
    expect(matches(curry, "steph cur")).toBe(true);
    expect(matches(curry, "lebron")).toBe(false);
  });

  it("ignores case and accents", () => {
    expect(matches(luka, "DONCIC")).toBe(true);
    expect(matches(luka, "dončić")).toBe(true);
  });
});
