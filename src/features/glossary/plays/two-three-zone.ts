import type { Play, PlayerSpot } from "./types";

/*
 * The offense holds a 1-3-1 so that only the ball and the zone move: 1 at the top, 2 and 3 on the wings, 5 at the
 * high post (free-throw line), 4 in the right corner.
 */
const offense = (holder: "1" | "2" | "4"): PlayerSpot[] => [
  { id: "1", at: [0, 31], ...(holder === "1" ? { ball: true as const } : {}) },
  { id: "2", at: [19, 22], ...(holder === "2" ? { ball: true as const } : {}) },
  { id: "3", at: [-19, 22] },
  { id: "4", at: [22.5, 3], ...(holder === "4" ? { ball: true as const } : {}) },
  { id: "5", at: [0, 18] },
];

/** The zone's three shapes: the ball at the top, on the right wing and in the right corner. */
const zone = {
  top: [
    { id: "x1", at: [-5, 24] },
    { id: "x2", at: [5, 24] },
    { id: "x3", at: [-9, 9] },
    { id: "x4", at: [9, 9] },
    { id: "x5", at: [0, 10] },
  ],
  wing: [
    { id: "x1", at: [3.5, 20.5] },
    { id: "x2", at: [15.5, 19.5] },
    { id: "x3", at: [-3.5, 8] },
    { id: "x4", at: [13, 7] },
    { id: "x5", at: [4, 10.5] },
  ],
  corner: [
    { id: "x1", at: [6, 18.5] },
    { id: "x2", at: [14, 15.5] },
    { id: "x3", at: [0.5, 6.5] },
    { id: "x4", at: [19.5, 5.5] },
    { id: "x5", at: [8.5, 8.5] },
  ],
} satisfies Record<string, PlayerSpot[]>;

const shift = [
  { type: "cut", player: "x1" },
  { type: "cut", player: "x2" },
  { type: "cut", player: "x3" },
  { type: "cut", player: "x4" },
  { type: "cut", player: "x5" },
] as const;

/** The 2-3 zone shifting as the ball goes top, wing, corner and back. */
export const twoThreeZone: Play = {
  termId: "two-three-zone",
  summary: {
    en: "2-3 zone: two guards up top and three defenders along the baseline. As the ball goes from the top to the right wing and into the corner, the whole zone slides toward it, the guard and forward on that side take the ball and the rest shift to the paint; when the ball comes back out, the zone slides back.",
    zh: "2-3 联防：两名后卫在上、三名防守人沿底线站位。球从弧顶传到右侧 45 度、再到底角时，整个联防向球的一侧移动：这一侧的后卫和前锋上前防持球人，其余人向禁区收缩；球传回外线时，联防再移回原位。",
  },
  assumptions: {
    en: "The common textbook rules: the guard on the ball side takes the wing, the forward takes the corner, the center slides to the ball-side block and the weak-side forward covers the rim. Some teams have the forward come out to the wing instead. The offense stands still in a 1-3-1 so only the zone moves.",
    zh: "按最常见的教科书规则：强侧后卫防 45 度，前锋出防底角，中锋平移到强侧低位，弱侧前锋保护篮下。也有球队让前锋出防 45 度。进攻方站成 1-3-1 不动，只看联防的移动。",
  },
  steps: [
    {
      caption: {
        en: "Setup: the zone's base vs a 1-3-1. x1 and x2 up top split the ball; x3, x5 and x4 guard the paint.",
        zh: "落位：联防对 1-3-1 的基本站位。x1、x2 在上分守弧顶；x3、x5、x4 守住禁区。",
      },
      players: [...offense("1"), ...zone.top],
      actions: [],
    },
    {
      caption: {
        en: "Ball to the right wing: x2 goes out to it, x1 drops to the high post, x5 slides ball side, x3 covers the rim.",
        zh: "球到右侧 45 度：x2 出防，x1 下沉守罚球线，x5 向强侧平移，x3 补到篮下。",
      },
      players: [...offense("2"), ...zone.wing],
      actions: [{ type: "pass", from: "1", to: "2" }, ...shift],
    },
    {
      caption: {
        en: "Ball to the corner: x4 runs out at 4, x5 takes the ball-side block, x3 the rim; x2 sinks to deny the wing.",
        zh: "球到底角：x4 扑向 4 号，x5 守强侧低位，x3 守篮下；x2 下沉封堵 45 度。",
      },
      players: [...offense("4"), ...zone.corner],
      actions: [{ type: "pass", from: "2", to: "4" }, ...shift],
    },
    {
      caption: {
        en: "Ball back to the wing: the zone slides back to its wing shape.",
        zh: "球回传 45 度：联防退回对 45 度的站位。",
      },
      players: [...offense("2"), ...zone.wing],
      actions: [{ type: "pass", from: "4", to: "2" }, ...shift],
    },
    {
      caption: {
        en: "Ball back to the top: the zone resets to its base, ready to slide the other way.",
        zh: "球回到弧顶：联防恢复基本站位，随时可以向另一侧移动。",
      },
      players: [...offense("1"), ...zone.top],
      actions: [{ type: "pass", from: "2", to: "1" }, ...shift],
    },
  ],
};
