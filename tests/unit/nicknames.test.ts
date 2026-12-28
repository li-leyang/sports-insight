import { describe, expect, it } from "vitest";
import allTime from "../../data/players-all-time.json";
import data from "../../data/nicknames.json";
import teams from "../../data/teams.json";
import { nicknames, regionalNames, searchNicknames } from "@/features/nicknames";

describe("nicknames", () => {
  it("are keyed by the ESPN id of the team or player they name", () => {
    const players = new Map(allTime.players.map((p) => [p.id, p.en]));
    for (const [id, n] of Object.entries(data.players)) expect(players.get(id), n.name).toBe(n.name);
    const short = new Map(Object.entries(teams).map(([id, t]) => [id, t.enShort]));
    for (const [id, n] of Object.entries(data.teams)) expect(n.name.endsWith(` ${short.get(id)}`), n.name).toBe(true);
  });

  it("are written cleanly: none empty, repeated or marked unsure", () => {
    const all: { name: string; en: string[]; zh: string[]; zhAlt?: string[] }[] = [
      ...Object.values(data.teams),
      ...Object.values(data.players),
    ];
    for (const n of all) {
      expect(n.en.length + n.zh.length + (n.zhAlt?.length ?? 0), n.name).toBeGreaterThan(0);
      for (const list of [n.en, n.zh, n.zhAlt ?? []]) {
        expect(new Set(list).size, n.name).toBe(list.length);
        for (const nick of list) expect(nick, n.name).toMatch(/^[^?？—]+$/);
      }
    }
  });

  it("are shown in the reader's language and searched in both", () => {
    expect(nicknames("player", "3032977", "zh")).toEqual(["字母哥"]);
    expect(nicknames("player", "3032977", "en")).toEqual(["Greek Freak"]);
    expect(nicknames("team", "2", "zh")).toEqual(["绿军", "我凯"]);
    expect(regionalNames("2")).toEqual(["塞尔提克"]);
    expect(nicknames("team", "20", "zh")).toEqual([]);
    expect(regionalNames("13")).toEqual([]);
    expect(searchNicknames("team", "16")).toEqual(["哈士奇（调侃）", "狼队", "灰狼", "木狼"]);
    expect(nicknames("player", "1", "en")).toEqual([]);
    expect(searchNicknames("player", "3032977")).toEqual(["Greek Freak", "字母哥"]);
  });
});
