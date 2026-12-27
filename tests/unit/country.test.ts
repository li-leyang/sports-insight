import { describe, expect, it } from "vitest";
import { countryName, flagEmoji, playerCountry } from "@/features/players/country";

describe("player countries", () => {
  it("uses the country a player represents, even with several passports", () => {
    expect(playerCountry("3112335")).toBe("RS"); // Nikola Jokić
    expect(playerCountry("3032977")).toBe("GR"); // Giannis Antetokounmpo
    expect(playerCountry("3059318")).toBe("US"); // Joel Embiid
  });

  it("falls back to ESPN's citizenship by name", () => {
    expect(playerCountry("999999999", "Serbia")).toBe("RS");
    expect(playerCountry("999999999", "USA")).toBe("US");
    expect(playerCountry("999999999", "Türkiye")).toBe("TR");
    expect(playerCountry("999999999", "Dominican Republic")).toBe("DO");
    expect(playerCountry("999999999", "Atlantis")).toBeUndefined();
    expect(playerCountry("999999999")).toBeUndefined();
  });

  it("shows a flag and the name in the page language", () => {
    expect(flagEmoji("RS")).toBe("🇷🇸");
    expect(countryName("RS", "zh-CN")).toBe("塞尔维亚");
    expect(countryName("US", "en-US")).toBe("United States");
  });
});
