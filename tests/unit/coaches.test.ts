import * as OpenCC from "opencc-js";
import { describe, expect, it } from "vitest";
import coachData from "../../data/team-coaches.json";
import { coachFile, coachingStaff, coachName } from "@/features/teams/coaches";

const teams = Object.values(coachFile.parse(coachData).teams);
const toSimplified = OpenCC.Converter({ from: "t", to: "cn" });

describe("coaching staff data", () => {
  it("has a head coach and assistants for all 30 teams, every one with a Chinese name", () => {
    expect(teams).toHaveLength(30);
    for (const team of teams) {
      expect(team.assistants.length).toBeGreaterThan(0);
      for (const coach of [team.headCoach, ...team.assistants]) {
        expect(coach.zh, coach.name).toBeTruthy();
        // Simplified characters, joined with "·", no stray spaces or ASCII dots.
        expect(toSimplified(coach.zh!), coach.name).toBe(coach.zh);
        expect(coach.zh, coach.name).toMatch(
          /^[\p{Script=Han}A-Z]+(?:·[\p{Script=Han}A-Z]+)*(?:-[\p{Script=Han}]+)?$/u,
        );
      }
    }
  });
});

describe("coachingStaff", () => {
  it("takes ESPN's head coach and adds the Chinese name, matching through accents and initials", () => {
    const gsw = coachingStaff("9", { id: "425", name: "Steve Kerr", experience: 12 });
    expect(gsw.head).toEqual({
      name: "Steve Kerr",
      zh: "史蒂夫·科尔",
      experience: 12,
      headshot: undefined,
      interim: false,
    });
    expect(gsw.assistants[0]).toMatchObject({ name: "Frank Vogel", role: "associate" });
    expect(coachName(gsw.head!, "zh")).toBe("史蒂夫·科尔");
    expect(coachName(gsw.head!, "en")).toBe("Steve Kerr");

    expect(coachingStaff("8", { id: "1", name: "J.B. Bickerstaff" }).head?.zh).toBe("J·B·比克斯塔夫");
    expect(coachingStaff("17", { id: "2", name: "Jordi Fernandez" }).head?.zh).toBeTruthy();
  });

  it("keeps a newly hired head coach from ESPN even before the next sync", () => {
    const staff = coachingStaff("9", { id: "999", name: "Someone New", experience: 0 });
    expect(staff.head).toMatchObject({ name: "Someone New", interim: false });
    expect(staff.head?.zh).toBeUndefined();
    expect(coachName(staff.head!, "zh")).toBe("Someone New");
    expect(staff.assistants.length).toBeGreaterThan(0);
  });
});
