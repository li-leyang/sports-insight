import { describe, expect, it } from "vitest";
import espnLoader from "@/lib/images/espn-loader";

describe("image loader", () => {
  it("asks ESPN's resizer for the width next/image wants", () => {
    expect(espnLoader({ src: "https://a.espncdn.com/i/headshots/nba/players/full/3945274.png", width: 96 })).toBe(
      "https://a.espncdn.com/combiner/i?img=%2Fi%2Fheadshots%2Fnba%2Fplayers%2Ffull%2F3945274.png&w=96",
    );
    expect(espnLoader({ src: "https://a.espncdn.com/i/teamlogos/nba/500/okc.png?x=1", width: 48 })).toBe(
      "https://a.espncdn.com/combiner/i?img=%2Fi%2Fteamlogos%2Fnba%2F500%2Fokc.png&w=48",
    );
  });

  it("leaves anything else as it is", () => {
    expect(espnLoader({ src: "https://example.com/a.png", width: 96 })).toBe("https://example.com/a.png");
    const resized = "https://a.espncdn.com/combiner/i?img=/i/x.png&w=10";
    expect(espnLoader({ src: resized, width: 96 })).toBe(resized);
  });
});
