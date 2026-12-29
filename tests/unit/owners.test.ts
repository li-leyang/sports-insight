import * as OpenCC from "opencc-js";
import { describe, expect, it } from "vitest";
import ownerData from "../../data/team-owners.json";
import { ownerFile, ownerName, teamOwnership } from "@/features/teams/owners";

const teams = Object.values(ownerFile.parse(ownerData).teams);
const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });

describe("team owner data", () => {
  it("has owners for all 30 teams, every name with a Simplified Chinese form", () => {
    expect(teams).toHaveLength(30);
    for (const team of teams) {
      for (const o of team.owners) {
        for (const who of o.via ? [o, o.via] : [o]) {
          expect(who.zh, who.name).toBeTruthy();
          expect(toSimplified(who.zh!), who.name).toBe(who.zh);
          expect(who.zh, who.name).toMatch(/^[\p{Script=Han}A-Z0-9]+(?:·[\p{Script=Han}A-Z]+)*$/u);
        }
      }
    }
  });
});

describe("teamOwnership", () => {
  it("lists a team's owners with stakes and the company they hold it through", () => {
    const knicks = teamOwnership("18");
    expect(knicks?.owners[0]).toMatchObject({ name: "James L. Dolan", note: "executiveChairman" });
    expect(knicks?.owners[0].via?.name).toBe("Madison Square Garden Sports");
    expect(teamOwnership("6")?.owners.map((o) => o.note)).toEqual(["69%", "27%", "4%"]);
  });

  it("reads the name in the reader's language", () => {
    const [dolan] = teamOwnership("18")!.owners;
    expect(ownerName(dolan, "zh")).toBe("詹姆斯·多兰");
    expect(ownerName(dolan, "en")).toBe("James L. Dolan");
    expect(ownerName({ name: "New Owner" }, "zh")).toBe("New Owner");
  });

  it("knows no ownership for an unknown team", () => {
    expect(teamOwnership("999")).toBeUndefined();
  });
});
