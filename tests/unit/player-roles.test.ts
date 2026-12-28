import { describe, expect, it } from "vitest";
import { labeledRoles, playerRole, ROLES } from "@/features/players/roles";
import { en } from "@/i18n/messages/en";
import { zh } from "@/i18n/messages/zh";

describe("player roles", () => {
  it("labels players by hand, by ESPN id", () => {
    expect(playerRole("3975")).toBe("shootingStar"); // Stephen Curry
    expect(playerRole("3112335")).toBe("hub"); // Nikola Jokic
    expect(playerRole("3032977")).toBe("interiorBig"); // Giannis Antetokounmpo
    expect(playerRole("3213")).toBe("stretchBig"); // Al Horford
    expect(playerRole("4066648")).toBe("stretchForward"); // Rui Hachimura
    expect(playerRole("3032976")).toBe("rimRunner"); // Rudy Gobert
    expect(playerRole("0")).toBeUndefined();
  });

  it("uses every role, each with a name and a description in both languages", () => {
    const used = new Set(Object.values(labeledRoles()).map((p) => p.role));
    expect([...used].sort()).toEqual([...ROLES].sort());
    for (const messages of [en, zh])
      for (const role of ROLES) {
        expect(messages.player.profile.roles[role].name).not.toBe("");
        expect(messages.player.profile.roles[role].desc).not.toBe("");
      }
  });
});
