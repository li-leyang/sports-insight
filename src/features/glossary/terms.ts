/**
 * The basketball glossary: tactics and terms, each with an English and a Simplified Chinese name and
 * explanation. Curated by hand; Chinese names follow mainland broadcast and media usage.
 * `aliases` are other names people search for (abbreviations, slang, the other language's variants).
 */

export const GLOSSARY_CATEGORIES = [
  "offense",
  "defense",
  "moves",
  "positions",
  "stats",
  "rules",
  "league",
  "slang",
] as const;

export type GlossaryCategory = (typeof GLOSSARY_CATEGORIES)[number];

interface GlossaryEntry {
  term: string;
  definition: string;
}

export interface GlossaryTerm {
  /** Stable id, used as the page anchor. */
  id: string;
  category: GlossaryCategory;
  en: GlossaryEntry;
  zh: GlossaryEntry;
  aliases?: string[];
}

export const GLOSSARY: GlossaryTerm[] = [
  // Offense
  {
    id: "pick-and-roll",
    category: "offense",
    en: {
      term: "Pick-and-roll",
      definition:
        "A teammate screens the ball handler's defender, then rolls to the rim while the ball handler drives, passes or shoots. The most common action in the NBA.",
    },
    zh: {
      term: "挡拆",
      definition: "队友为持球人挡住其防守者，随后顺下冲向篮筐，持球人可选择突破、传球或投篮。NBA 最常用的战术配合。",
    },
    aliases: ["P&R", "PnR", "ball screen", "挡拆配合", "持球掩护"],
  },
  {
    id: "pick-and-pop",
    category: "offense",
    en: {
      term: "Pick-and-pop",
      definition:
        "Like a pick-and-roll, but the screener steps out to the three-point line or midrange for a jump shot instead of rolling to the rim.",
    },
    zh: {
      term: "挡拆外弹",
      definition: "与挡拆类似，但掩护人掩护后不顺下，而是拉到三分线或中距离接球投篮。",
    },
    aliases: ["pop", "外弹"],
  },
  {
    id: "short-roll",
    category: "offense",
    en: {
      term: "Short roll",
      definition:
        "The screener rolls only to the free-throw area, catches there and makes a play, often a 4-on-3 after the ball handler is trapped.",
    },
    zh: {
      term: "短顺下",
      definition: "掩护人只顺下到罚球线附近，接球后组织进攻，常在持球人被包夹后形成四打三。",
    },
  },
  {
    id: "slip-screen",
    category: "offense",
    en: {
      term: "Slip screen",
      definition:
        "The screener fakes the screen and cuts to the basket before making contact, often against defenses that switch or trap.",
    },
    zh: {
      term: "溜掩护",
      definition: "掩护人做出掩护姿态，在接触前提前切向篮下，常用来破解换防或包夹。",
    },
    aliases: ["slip", "假掩护顺下"],
  },
  {
    id: "spain-pick-and-roll",
    category: "offense",
    en: {
      term: "Spain pick-and-roll",
      definition:
        "A pick-and-roll where a third player sets a back screen on the roller's defender, then pops out for a three. Named after the Spanish national team.",
    },
    zh: {
      term: "西班牙挡拆",
      definition: "挡拆的同时，第三名球员为顺下者的防守人做背掩护，随后拉出投三分。因西班牙国家队常用而得名。",
    },
    aliases: ["Spain PnR", "stack pick-and-roll"],
  },
  {
    id: "high-pick-and-roll",
    category: "offense",
    en: {
      term: "High pick-and-roll",
      definition: "A pick-and-roll at the top of the key, giving the ball handler room to go either way.",
    },
    zh: { term: "高位挡拆", definition: "在弧顶进行的挡拆，持球人可以向左右两侧突破。" },
    aliases: ["top pick-and-roll", "弧顶挡拆"],
  },
  {
    id: "side-pick-and-roll",
    category: "offense",
    en: {
      term: "Side pick-and-roll",
      definition: "A pick-and-roll on the wing. The sideline acts as an extra defender, so defenses often ICE it.",
    },
    zh: { term: "侧翼挡拆", definition: "在侧翼进行的挡拆。边线相当于多了一名防守人，防守方常用 ICE 防守应对。" },
    aliases: ["wing pick-and-roll", "边路挡拆"],
  },
  {
    id: "drag-screen",
    category: "offense",
    en: {
      term: "Drag screen",
      definition:
        "A ball screen set in transition, before the defense is organized. A double drag uses two screeners in a row.",
    },
    zh: {
      term: "推进挡拆",
      definition: "攻防转换中、防守尚未落位时的持球掩护；两名掩护人先后掩护称为双推进挡拆。",
    },
    aliases: ["drag", "double drag", "early offense"],
  },
  {
    id: "inverted-pick-and-roll",
    category: "offense",
    en: {
      term: "Inverted pick-and-roll",
      definition:
        "A pick-and-roll where a guard screens for a big man with the ball, or a smaller player screens for a bigger one, to force a mismatch.",
    },
    zh: { term: "反向挡拆", definition: "由后卫或小个球员为内线持球人做掩护，借换防制造错位。" },
    aliases: ["inverted PnR", "guard screen", "小打大挡拆"],
  },
  {
    id: "horns",
    category: "offense",
    en: {
      term: "Horns",
      definition:
        "A set with two big men at the elbows and two shooters in the corners, giving the ball handler a screen on either side to start the play.",
    },
    zh: {
      term: "牛角战术",
      definition: "两名内线站在罚球线两侧肘区，两名射手站在底角，持球人可选择任一侧的掩护发起进攻。",
    },
    aliases: ["horns set", "elbow set", "牛角"],
  },
  {
    id: "dribble-handoff",
    category: "offense",
    en: {
      term: "Dribble handoff",
      definition:
        "The ball handler dribbles toward a teammate and hands him the ball while screening the teammate's defender.",
    },
    zh: { term: "手递手", definition: "持球人运球靠近队友，把球直接交到队友手中，同时挡住队友的防守人。" },
    aliases: ["DHO", "handoff", "hand-off", "手递手传球"],
  },
  {
    id: "give-and-go",
    category: "offense",
    en: {
      term: "Give-and-go",
      definition: "A player passes, cuts straight to the basket and gets the ball back for a layup.",
    },
    zh: { term: "传切配合", definition: "传球后立即切向篮下，再接队友回传上篮。" },
    aliases: ["give and go", "传切"],
  },
  {
    id: "backdoor-cut",
    category: "offense",
    en: {
      term: "Backdoor cut",
      definition: "A cut behind a defender who is overplaying the pass, toward the basket for a bounce pass or lob.",
    },
    zh: { term: "背切", definition: "进攻球员趁防守人贴身封堵传球路线，从其身后切向篮下接击地传球或高吊球。" },
    aliases: ["backdoor", "反跑", "空切"],
  },
  {
    id: "isolation",
    category: "offense",
    en: {
      term: "Isolation",
      definition: "Teammates clear one side of the floor so a scorer can attack one defender one-on-one.",
    },
    zh: { term: "单打", definition: "队友拉开一侧空间，让得分手一对一进攻。" },
    aliases: ["iso", "clear out", "清空单打", "一打一"],
  },
  {
    id: "post-up",
    category: "offense",
    en: {
      term: "Post-up",
      definition:
        "A player catches near the basket with his back to the defender, then scores with moves such as hooks, spins and fadeaways.",
    },
    zh: { term: "背身单打", definition: "球员在篮下附近背对防守人接球，用勾手、转身、后仰等动作得分。" },
    aliases: ["post", "low post", "低位单打", "背打"],
  },
  {
    id: "drive-and-kick",
    category: "offense",
    en: {
      term: "Drive-and-kick",
      definition: "A player drives to draw help defenders, then passes out to an open shooter on the perimeter.",
    },
    zh: { term: "突分", definition: "持球突破吸引协防，再把球分给外线的空位射手。" },
    aliases: ["kick out", "突破分球"],
  },
  {
    id: "mismatch",
    category: "offense",
    en: {
      term: "Mismatch",
      definition:
        "A matchup where one player has a clear size or speed advantage, often created by a switch. Offenses hunt mismatches on purpose.",
    },
    zh: { term: "错位", definition: "一方在身高或速度上占明显优势的对位，常由换防造成；进攻方会刻意寻找错位。" },
    aliases: ["hunting a mismatch", "错位单打", "打错位"],
  },
  {
    id: "pin-down",
    category: "offense",
    en: {
      term: "Pin-down",
      definition: "A screen set facing the baseline, so a shooter can come up from the block and catch on the wing.",
    },
    zh: { term: "下掩护", definition: "面向底线方向做的掩护，让射手从低位上提到侧翼接球。" },
    aliases: ["down screen"],
  },
  {
    id: "stagger-screen",
    category: "offense",
    en: {
      term: "Stagger screen",
      definition: "Two screens set one after another for the same player, usually to free a shooter.",
    },
    zh: { term: "交错掩护", definition: "两名队友先后为同一名无球队员掩护，通常用来为射手创造投篮机会。" },
    aliases: ["staggers", "连续掩护"],
  },
  {
    id: "flare-screen",
    category: "offense",
    en: {
      term: "Flare screen",
      definition: "A screen that lets a player drift away from the ball, toward the wing or corner, for a jump shot.",
    },
    zh: { term: "侧掩护", definition: "为无球队员掩护，使其向远离球的方向（侧翼或底角）移动接球投篮。" },
    aliases: ["flare", "外切掩护"],
  },
  {
    id: "back-screen",
    category: "offense",
    en: {
      term: "Back screen",
      definition: "A screen set behind a defender, so the cutter can run toward the basket.",
    },
    zh: { term: "背掩护", definition: "在防守人身后做的掩护，让队友切向篮下。" },
  },
  {
    id: "ucla-cut",
    category: "offense",
    en: {
      term: "UCLA cut",
      definition:
        "After passing to the wing, the player at the top cuts to the basket off a back screen at the high post. Named after John Wooden's UCLA teams.",
    },
    zh: {
      term: "UCLA 切入",
      definition: "弧顶球员传球到侧翼后，借高位背掩护切向篮下。源自约翰·伍登执教的 UCLA 大学队。",
    },
    aliases: ["UCLA screen"],
  },
  {
    id: "zipper-cut",
    category: "offense",
    en: {
      term: "Zipper cut",
      definition:
        "A player cuts straight up from the low block to the top of the key off a screen to receive the ball.",
    },
    zh: { term: "拉链切", definition: "球员借掩护从低位沿直线上提到弧顶接球。" },
    aliases: ["zipper", "zip cut"],
  },
  {
    id: "floppy",
    category: "offense",
    en: {
      term: "Floppy",
      definition:
        "A shooter starts under the basket and picks a side: a single screen on one side or a double screen on the other.",
    },
    zh: { term: "Floppy 战术", definition: "射手从篮下出发，自行选择从一侧单掩护或另一侧双掩护绕出接球投篮。" },
    aliases: ["floppy action", "底线绕掩护"],
  },
  {
    id: "hammer",
    category: "offense",
    en: {
      term: "Hammer",
      definition:
        "While the ball is driven along the baseline, a weak-side screen frees a shooter in the opposite corner for a pass across the floor. A Spurs staple.",
    },
    zh: {
      term: "锤子战术",
      definition: "持球人沿底线突破时，弱侧队友为另一侧底角的射手掩护，射手接横传投三分。马刺的经典战术。",
    },
    aliases: ["hammer action", "hammer screen"],
  },
  {
    id: "chicago-action",
    category: "offense",
    en: {
      term: "Chicago action",
      definition:
        "A pin-down that flows straight into a dribble handoff, so the shooter comes off two actions at full speed.",
    },
    zh: { term: "芝加哥战术", definition: "下掩护后紧接手递手，让射手借两次掩护高速接球。" },
    aliases: ["Chicago"],
  },
  {
    id: "elevator-doors",
    category: "offense",
    en: {
      term: "Elevator doors",
      definition:
        "Two screeners stand side by side, let a shooter run between them, then close together like elevator doors to block his defender.",
    },
    zh: {
      term: "电梯门战术",
      definition: "两名掩护人并排站立，射手从中间穿过后两人立即合拢，像电梯门一样挡住防守人。",
    },
    aliases: ["elevator screen", "电梯门"],
  },
  {
    id: "ghost-screen",
    category: "offense",
    en: {
      term: "Ghost screen",
      definition:
        "The screener jogs up as if to screen, then pops away without contact, confusing defenses that plan to switch.",
    },
    zh: { term: "虚掩护", definition: "掩护人做出要掩护的样子，接触前突然拉出，扰乱准备换防的防守。" },
    aliases: ["ghost", "幽灵掩护"],
  },
  {
    id: "motion-offense",
    category: "offense",
    en: {
      term: "Motion offense",
      definition:
        "An offense of constant passing, cutting and screening based on reading the defense, instead of fixed plays.",
    },
    zh: { term: "动态进攻", definition: "依靠持续传球、切入和掩护，根据防守做选择的进攻体系，而不是固定战术。" },
    aliases: ["motion", "传导球体系"],
  },
  {
    id: "triangle-offense",
    category: "offense",
    en: {
      term: "Triangle offense",
      definition:
        "A reading system built on a sideline triangle of three players, made famous by Phil Jackson and Tex Winter with the Bulls and Lakers.",
    },
    zh: {
      term: "三角进攻",
      definition:
        "以边线三名球员构成三角站位为基础、读防守进攻的体系，因菲尔·杰克逊和泰克斯·温特执教的公牛和湖人而闻名。",
    },
    aliases: ["triangle", "triple-post offense", "三角战术"],
  },
  {
    id: "princeton-offense",
    category: "offense",
    en: {
      term: "Princeton offense",
      definition: "A motion offense built on backdoor cuts, constant passing and a playmaking center at the high post.",
    },
    zh: { term: "普林斯顿体系", definition: "以背切、持续传导球和高位策应中锋为核心的动态进攻体系。" },
    aliases: ["Princeton", "普林斯顿进攻"],
  },
  {
    id: "five-out",
    category: "offense",
    en: {
      term: "Five-out",
      definition: "All five players start outside the three-point line, opening the lane for drives and cuts.",
    },
    zh: { term: "五外站位", definition: "五名球员都站在三分线外，为突破和切入拉开空间。" },
    aliases: ["5-out", "five out", "五外"],
  },
  {
    id: "pace-and-space",
    category: "offense",
    en: {
      term: "Pace and space",
      definition:
        "Playing fast with shooters spread around the arc, so drives and threes come early in the shot clock. The Suns' Seven Seconds or Less was an early version.",
    },
    zh: {
      term: "快速空间型打法",
      definition: "高节奏推进、外线布满射手，在进攻时间早段就寻求突破和三分。太阳队的“7 秒进攻”是早期代表。",
    },
    aliases: ["seven seconds or less", "7秒进攻", "空间型打法"],
  },
  {
    id: "transition",
    category: "offense",
    en: {
      term: "Transition",
      definition: "Attacking after a rebound or turnover before the defense is set. A fast break is the quickest form.",
    },
    zh: { term: "转换进攻", definition: "抢到篮板或断球后，趁对手防守尚未落位发动的进攻；快攻是其中最快的一种。" },
    aliases: ["fast break", "快攻", "攻防转换"],
  },
  {
    id: "after-timeout-play",
    category: "offense",
    en: {
      term: "ATO play",
      definition: "A play drawn up during a timeout. Writers often judge a coach's game management by them.",
    },
    zh: { term: "暂停后战术", definition: "教练在暂停时布置的战术，常被用来评价教练的临场指挥。" },
    aliases: ["ATO", "after timeout"],
  },
  {
    id: "inbounds-play",
    category: "offense",
    en: {
      term: "Inbounds play",
      definition: "A set play to inbound the ball: BLOB from the baseline, SLOB from the sideline.",
    },
    zh: { term: "发界外球战术", definition: "发界外球的固定战术：BLOB 为底线发球，SLOB 为边线发球。" },
    aliases: ["BLOB", "SLOB", "底线发球", "边线发球"],
  },

  // Defense
  {
    id: "man-to-man",
    category: "defense",
    en: { term: "Man-to-man", definition: "Each defender guards one opponent. The default defense in the NBA." },
    zh: { term: "人盯人", definition: "每名防守球员负责盯防一名对手，是 NBA 最基本的防守方式。" },
    aliases: ["man defense", "人盯人防守"],
  },
  {
    id: "zone-defense",
    category: "defense",
    en: {
      term: "Zone defense",
      definition:
        "Each defender guards an area instead of a player. Limited in the NBA by the defensive three-second rule.",
    },
    zh: { term: "区域联防", definition: "防守球员负责一片区域而非某个人；在 NBA 中受防守三秒规则限制。" },
    aliases: ["zone", "联防"],
  },
  {
    id: "two-three-zone",
    category: "defense",
    en: {
      term: "2-3 zone",
      definition:
        "Two defenders up top and three along the baseline. It protects the paint but can give up open threes.",
    },
    zh: { term: "2-3 联防", definition: "两人在外线、三人沿底线站位，保护禁区但容易放空三分。" },
    aliases: ["two-three zone"],
  },
  {
    id: "one-three-one-zone",
    category: "defense",
    en: {
      term: "1-3-1 zone",
      definition:
        "One defender at the top, three across the middle and one on the baseline, built to trap on the wings.",
    },
    zh: { term: "1-3-1 联防", definition: "一人在弧顶、三人横排中路、一人在底线的联防，擅长在两侧包夹。" },
  },
  {
    id: "box-and-one",
    category: "defense",
    en: {
      term: "Box-and-one",
      definition: "Four players form a box zone while one chases the opponent's best scorer man-to-man.",
    },
    zh: { term: "盒子加一", definition: "四人组成方形区域联防，另一人专门盯防对方头号得分手。" },
    aliases: ["box and one", "box-and-1"],
  },
  {
    id: "switch",
    category: "defense",
    en: {
      term: "Switch",
      definition:
        "Two defenders trade assignments when a screen is set. Teams that switch everything need players who can guard several positions.",
    },
    zh: { term: "换防", definition: "对方掩护时，两名防守人交换防守对象；全换防体系需要能防守多个位置的球员。" },
    aliases: ["switching", "switch everything", "全换防"],
  },
  {
    id: "scram-switch",
    category: "defense",
    en: {
      term: "Scram switch",
      definition: "A quick second switch after a mismatch, so a small defender stuck on a big man can trade back.",
    },
    zh: { term: "二次换防", definition: "换防造成错位后再迅速换一次，把被大个子单打的小个防守人换出来。" },
    aliases: ["scram"],
  },
  {
    id: "drop-coverage",
    category: "defense",
    en: {
      term: "Drop coverage",
      definition:
        "Against a pick-and-roll, the big man sinks back toward the rim to stop drives and rolls, giving up midrange shots.",
    },
    zh: { term: "下沉防守", definition: "防挡拆时内线防守人后撤到篮下附近，阻止突破和顺下，代价是让出中距离投篮。" },
    aliases: ["drop", "沉退"],
  },
  {
    id: "at-the-level",
    category: "defense",
    en: {
      term: "At the level",
      definition:
        "Against a pick-and-roll, the big man steps up to the height of the screen to take away pull-up shots, then recovers.",
    },
    zh: { term: "上提防守", definition: "防挡拆时内线防守人上提到掩护位置，封堵持球人借掩护直接出手，随后回防。" },
    aliases: ["up to touch", "level"],
  },
  {
    id: "hedge",
    category: "defense",
    en: {
      term: "Hedge",
      definition: "The screener's defender jumps out to slow the ball handler, then recovers to his own man.",
    },
    zh: { term: "延误", definition: "掩护人的防守者上前扑出，阻滞持球人，随后迅速回防自己的对位球员。" },
    aliases: ["show", "hard hedge", "扑出", "高位扑防"],
  },
  {
    id: "blitz",
    category: "defense",
    en: {
      term: "Blitz",
      definition: "Both defenders jump the ball handler on a pick-and-roll to get the ball out of his hands.",
    },
    zh: { term: "包夹挡拆", definition: "防挡拆时两名防守人同时扑向持球人，逼他出球。" },
    aliases: ["trap the pick-and-roll", "夹击"],
  },
  {
    id: "ice",
    category: "defense",
    en: {
      term: "ICE",
      definition:
        "Against a side pick-and-roll, defenders stop the ball handler from using the screen and push him toward the sideline and baseline.",
    },
    zh: { term: "ICE 防守", definition: "防侧翼挡拆时，不让持球人借掩护向中路突破，把他逼向边线和底线。" },
    aliases: ["down", "blue", "push", "压边"],
  },
  {
    id: "help-defense",
    category: "defense",
    en: {
      term: "Help defense",
      definition:
        "A defender leaves his man to stop a drive or cover an open player; teammates then rotate to cover the gap.",
    },
    zh: { term: "协防", definition: "防守人离开自己的对位去堵截突破或补防空位球员，其余队友随之轮转补位。" },
    aliases: ["help side", "rotation", "轮转", "补防"],
  },
  {
    id: "low-man",
    category: "defense",
    en: {
      term: "Low man",
      definition: "The weak-side defender nearest the baseline, responsible for tagging the roller on a pick-and-roll.",
    },
    zh: { term: "弱侧底线协防人", definition: "弱侧离底线最近的防守人，负责在挡拆时碰撞、阻滞顺下的掩护人。" },
    aliases: ["tag", "low"],
  },
  {
    id: "closeout",
    category: "defense",
    en: {
      term: "Closeout",
      definition:
        "Running at a shooter who has just caught the ball and arriving under control, to contest without getting beaten off the dribble.",
    },
    zh: { term: "扑防", definition: "冲向刚接球的射手，在可控的状态下干扰投篮，同时防止被突破。" },
    aliases: ["close out", "扑三分"],
  },
  {
    id: "double-team",
    category: "defense",
    en: {
      term: "Double-team",
      definition: "Two defenders guard one ball handler, usually a star in the post or a hot scorer.",
    },
    zh: { term: "包夹", definition: "两名防守人同时防守一名持球人，通常针对低位核心或手感火热的得分手。" },
    aliases: ["double", "trap", "双人包夹"],
  },
  {
    id: "front-the-post",
    category: "defense",
    en: {
      term: "Fronting the post",
      definition: "The defender plays between the post player and the ball to deny the entry pass.",
    },
    zh: { term: "绕前防守", definition: "防守人站在低位进攻球员与球之间，阻止对方传球入内。" },
    aliases: ["front", "fronting", "绕前"],
  },
  {
    id: "deny",
    category: "defense",
    en: { term: "Denial", definition: "Overplaying the passing lane so a player can't catch the ball." },
    zh: { term: "封堵接球", definition: "贴近传球路线防守，让对手接不到球。" },
    aliases: ["deny", "ball denial", "断绝传球"],
  },
  {
    id: "full-court-press",
    category: "defense",
    en: {
      term: "Full-court press",
      definition: "Pressuring the ball from the inbound pass, often with traps, to force turnovers or burn shot clock.",
    },
    zh: { term: "全场紧逼", definition: "从发球开始在全场施压，常配合包夹，以制造失误或消耗进攻时间。" },
    aliases: ["press", "zone press", "紧逼"],
  },
  {
    id: "rim-protection",
    category: "defense",
    en: {
      term: "Rim protection",
      definition: "Defending the basket by blocking or altering shots. The rim protector is usually the center.",
    },
    zh: { term: "护框", definition: "通过封盖或干扰投篮保护篮筐；护框者通常是中锋。" },
    aliases: ["rim protector", "护筐"],
  },
  {
    id: "hack-a-shaq",
    category: "defense",
    en: {
      term: "Hack-a-Shaq",
      definition:
        "Fouling a poor free-throw shooter on purpose so he must earn points at the line. In the last two minutes of each quarter, an off-ball foul gives one free throw plus the ball.",
    },
    zh: {
      term: "砍鲨战术",
      definition: "故意对罚球差的球员犯规，逼他靠罚球得分。每节最后 2 分钟内的无球犯规，判罚一球并由对方保留球权。",
    },
    aliases: ["hack-a", "intentional foul", "砍人战术"],
  },

  // Moves and skills
  {
    id: "crossover",
    category: "moves",
    en: {
      term: "Crossover",
      definition: "Dribbling from one hand to the other in front of the body to change direction past a defender.",
    },
    zh: { term: "体前变向", definition: "在身前把球从一只手换到另一只手，借此变向摆脱防守人。" },
    aliases: ["cross", "crossover dribble", "变向"],
  },
  {
    id: "hesitation",
    category: "moves",
    en: {
      term: "Hesitation",
      definition:
        "A brief pause or change of pace on the dribble that freezes the defender before accelerating past him.",
    },
    zh: { term: "节奏变化", definition: "运球中短暂停顿或变速，让防守人愣住后再加速突破。" },
    aliases: ["hesi", "hesitation dribble", "犹豫步", "变速"],
  },
  {
    id: "step-back",
    category: "moves",
    en: {
      term: "Step-back",
      definition: "Stepping back away from the defender just before shooting, to create space.",
    },
    zh: { term: "后撤步", definition: "投篮前向后撤一步，拉开与防守人的距离。" },
    aliases: ["stepback", "step back", "后撤步三分"],
  },
  {
    id: "euro-step",
    category: "moves",
    en: {
      term: "Euro step",
      definition: "A layup approach of two steps in different directions, to get around a defender.",
    },
    zh: { term: "欧洲步", definition: "上篮时向两个不同方向迈步，绕过防守人。" },
    aliases: ["eurostep"],
  },
  {
    id: "floater",
    category: "moves",
    en: {
      term: "Floater",
      definition: "A soft, high-arcing shot released early in the lane, over taller shot blockers.",
    },
    zh: { term: "抛投", definition: "在禁区内提早出手的高弧度轻柔投篮，用来越过高个子的封盖。" },
    aliases: ["teardrop", "runner", "抛射"],
  },
  {
    id: "fadeaway",
    category: "moves",
    en: { term: "Fadeaway", definition: "A jump shot taken while leaning back, away from the defender." },
    zh: { term: "后仰跳投", definition: "身体向后、远离防守人的跳投。" },
    aliases: ["fadeaway jumper", "后仰"],
  },
  {
    id: "hook-shot",
    category: "moves",
    en: {
      term: "Hook shot",
      definition:
        "A one-handed shot with the arm sweeping over the head, body sideways to the basket. Kareem Abdul-Jabbar's sky hook is the most famous.",
    },
    zh: { term: "勾手", definition: "侧身对篮、手臂从头顶划弧单手出手的投篮；贾巴尔的天勾最为著名。" },
    aliases: ["hook", "sky hook", "天勾"],
  },
  {
    id: "dream-shake",
    category: "moves",
    en: {
      term: "Dream Shake",
      definition: "Hakeem Olajuwon's series of post fakes, pivots and spins that leaves the defender guessing.",
    },
    zh: {
      term: "梦幻脚步",
      definition: "奥拉朱旺标志性的低位组合动作，用连续的假动作、中枢脚变化和转身让防守人无从判断。",
    },
    aliases: ["梦幻舞步"],
  },
  {
    id: "spin-move",
    category: "moves",
    en: {
      term: "Spin move",
      definition: "A full turn with the ball to get past a defender, on a drive or in the post.",
    },
    zh: { term: "转身", definition: "持球时整体转身摆脱防守人，可用于突破或低位进攻。" },
    aliases: ["spin", "转身过人"],
  },
  {
    id: "jab-step",
    category: "moves",
    en: {
      term: "Jab step",
      definition: "A short, quick step at the defender to read his reaction before driving or shooting.",
    },
    zh: { term: "试探步", definition: "向防守人快速迈出一小步，看他的反应后再决定突破或投篮。" },
    aliases: ["jab"],
  },
  {
    id: "pump-fake",
    category: "moves",
    en: { term: "Pump fake", definition: "Faking a shot to get the defender to jump or close out too hard." },
    zh: { term: "投篮假动作", definition: "假装投篮，诱使防守人起跳或扑防过猛。" },
    aliases: ["shot fake", "up-fake", "假投"],
  },
  {
    id: "catch-and-shoot",
    category: "moves",
    en: { term: "Catch-and-shoot", definition: "Shooting straight off a pass, without dribbling." },
    zh: { term: "接球投篮", definition: "接到传球后不运球直接出手。" },
    aliases: ["spot-up", "接球就投", "定点投篮"],
  },
  {
    id: "pull-up",
    category: "moves",
    en: { term: "Pull-up", definition: "A jump shot off the dribble, stopping suddenly to rise and shoot." },
    zh: { term: "急停跳投", definition: "运球中突然急停起跳投篮。" },
    aliases: ["pull-up jumper", "pull up", "急停"],
  },
  {
    id: "alley-oop",
    category: "moves",
    en: {
      term: "Alley-oop",
      definition: "A pass thrown near the rim that a teammate catches in the air and dunks or lays in.",
    },
    zh: { term: "空中接力", definition: "把球传到篮筐附近，队友在空中接球后直接扣篮或放篮。" },
    aliases: ["lob", "oop", "空接"],
  },
  {
    id: "putback",
    category: "moves",
    en: { term: "Putback", definition: "Scoring straight off an offensive rebound, by tip, layup or dunk." },
    zh: { term: "补篮", definition: "抢到进攻篮板后直接补进，可以是点拨、上篮或扣篮。" },
    aliases: ["put-back", "tip-in", "补扣", "点补"],
  },
  {
    id: "bank-shot",
    category: "moves",
    en: { term: "Bank shot", definition: "A shot that hits the backboard before going in." },
    zh: { term: "擦板球", definition: "球先碰篮板再进筐的投篮。" },
    aliases: ["off the glass", "打板", "擦板"],
  },
  {
    id: "box-out",
    category: "moves",
    en: {
      term: "Box out",
      definition: "Putting your body between an opponent and the basket to win the rebound.",
    },
    zh: { term: "卡位", definition: "用身体挡在对手与篮筐之间，争取篮板球。" },
    aliases: ["block out", "boxing out", "抢位"],
  },
  {
    id: "chase-down-block",
    category: "moves",
    en: {
      term: "Chase-down block",
      definition: "A block from behind after running down a player on a fast break. LeBron James made it famous.",
    },
    zh: { term: "追身封盖", definition: "快攻中从后方追上对手完成的封盖，因勒布朗·詹姆斯而闻名。" },
    aliases: ["chase-down", "追帽"],
  },
  {
    id: "posterize",
    category: "moves",
    en: { term: "Posterize", definition: "Dunking over or through a defender who tries to block it." },
    zh: { term: "隔扣", definition: "在试图封盖的防守人头顶扣篮。" },
    aliases: ["poster dunk", "poster", "暴扣"],
  },

  // Positions and roles
  {
    id: "point-guard",
    category: "positions",
    en: {
      term: "Point guard",
      definition: "The 1. Usually the main ball handler, who runs the offense and sets up teammates.",
    },
    zh: { term: "控球后卫", definition: "1 号位，通常是主要持球人，负责组织进攻、串联队友。" },
    aliases: ["PG", "1", "the one", "1号位", "控卫"],
  },
  {
    id: "shooting-guard",
    category: "positions",
    en: { term: "Shooting guard", definition: "The 2. A perimeter scorer, often one of the team's best shooters." },
    zh: { term: "得分后卫", definition: "2 号位，外线得分手，通常是队内投射最好的球员之一。" },
    aliases: ["SG", "2", "the two", "2号位", "分卫"],
  },
  {
    id: "small-forward",
    category: "positions",
    en: {
      term: "Small forward",
      definition: "The 3. A versatile wing who scores, defends on the perimeter and rebounds.",
    },
    zh: { term: "小前锋", definition: "3 号位，攻守全面的侧翼，能得分、防外线，也能抢篮板。" },
    aliases: ["SF", "3", "the three", "3号位"],
  },
  {
    id: "power-forward",
    category: "positions",
    en: {
      term: "Power forward",
      definition:
        "The 4. Traditionally a physical rebounder near the basket; today often a shooter or a second playmaker.",
    },
    zh: { term: "大前锋", definition: "4 号位，传统上在篮下拼抢篮板；如今常是能投三分或能组织的球员。" },
    aliases: ["PF", "4", "the four", "4号位"],
  },
  {
    id: "center",
    category: "positions",
    en: {
      term: "Center",
      definition: "The 5. Usually the tallest player, anchoring the rebounding and rim protection.",
    },
    zh: { term: "中锋", definition: "5 号位，通常是场上最高的球员，负责篮板和护框。" },
    aliases: ["C", "5", "the five", "5号位", "big man", "内线"],
  },
  {
    id: "combo-guard",
    category: "positions",
    en: { term: "Combo guard", definition: "A guard who can play both point guard and shooting guard." },
    zh: { term: "组合后卫", definition: "能同时胜任控球后卫和得分后卫的球员。" },
  },
  {
    id: "wing",
    category: "positions",
    en: {
      term: "Wing",
      definition:
        "A shooting guard or small forward. A swingman can play both. Also the area of the floor on either side of the top of the key.",
    },
    zh: { term: "侧翼", definition: "得分后卫和小前锋的统称，能打两个位置的称为锋卫摇摆人；也指弧顶两侧的场地区域。" },
    aliases: ["wings", "swingman", "锋卫摇摆人", "摇摆人"],
  },
  {
    id: "stretch-big",
    category: "positions",
    en: {
      term: "Stretch big",
      definition:
        "A power forward (stretch four) or center (stretch five) who shoots threes, pulling his defender away from the rim.",
    },
    zh: { term: "空间型内线", definition: "能投三分的大前锋或中锋，把对位的内线防守人拉离篮下。" },
    aliases: ["stretch four", "stretch five", "stretch 4", "stretch 5", "空间型四号位", "空间型五号位"],
  },
  {
    id: "point-forward",
    category: "positions",
    en: {
      term: "Point forward",
      definition: "A forward who handles the ball and runs the offense like a point guard.",
    },
    zh: { term: "控球前锋", definition: "像控球后卫一样持球组织进攻的前锋。" },
  },
  {
    id: "three-and-d",
    category: "positions",
    en: {
      term: "3-and-D",
      definition: "A role player who shoots threes and guards the other team's best perimeter players.",
    },
    zh: { term: "3D 球员", definition: "能投三分并能防守对方外线核心的角色球员。" },
    aliases: ["3&D", "three and D", "3D"],
  },
  {
    id: "rim-runner",
    category: "positions",
    en: { term: "Rim runner", definition: "A big man who sets screens, sprints to the rim and finishes lobs." },
    zh: { term: "顺下型内线", definition: "专注掩护、快速顺下并完成空接的内线球员。" },
    aliases: ["roll man", "lob threat", "空接型中锋"],
  },
  {
    id: "small-ball",
    category: "positions",
    en: {
      term: "Small ball",
      definition:
        "A lineup without a traditional center, trading size for speed, shooting and switching. The Warriors' Death Lineup is the best-known example.",
    },
    zh: {
      term: "小球阵容",
      definition: "不用传统中锋的阵容，以身高换取速度、投射和换防能力。勇士的“死亡五小”最为著名。",
    },
    aliases: ["small-ball", "death lineup", "死亡五小", "小球"],
  },
  {
    id: "sixth-man",
    category: "positions",
    en: {
      term: "Sixth man",
      definition: "The first player off the bench, often a scorer. The best wins Sixth Man of the Year.",
    },
    zh: { term: "第六人", definition: "替补席上第一个登场的球员，通常是得分手；联盟每年评选最佳第六人。" },
    aliases: ["6th man", "bench scorer", "替补得分手"],
  },
  {
    id: "role-player",
    category: "positions",
    en: {
      term: "Role player",
      definition:
        "A player valued for a specific job, such as defending, rebounding or shooting, rather than as a star.",
    },
    zh: { term: "角色球员", definition: "以防守、篮板或投射等特定职能见长、而非明星的球员。" },
    aliases: ["glue guy", "蓝领"],
  },
  {
    id: "two-way-player",
    category: "positions",
    en: {
      term: "Two-way player",
      definition: "A player who is strong on both offense and defense. Not to be confused with a two-way contract.",
    },
    zh: { term: "攻守兼备球员", definition: "进攻和防守都出色的球员；与“双向合同”不是一回事。" },
    aliases: ["two-way star", "攻守兼备"],
  },

  // Stats and analytics
  {
    id: "possession",
    category: "stats",
    en: {
      term: "Possession",
      definition:
        "One team's turn with the ball, ending in a score, a defensive rebound or a turnover. Advanced stats are counted per 100 possessions.",
    },
    zh: {
      term: "回合",
      definition: "一方持球进攻的一次机会，以得分、对手抢到防守篮板或失误结束；高阶数据多按每 100 回合计算。",
    },
    aliases: ["possessions", "进攻回合"],
  },
  {
    id: "pace",
    category: "stats",
    en: { term: "Pace", definition: "Possessions per 48 minutes: how fast a team plays." },
    zh: { term: "比赛节奏", definition: "每 48 分钟的回合数，衡量球队打得快慢。" },
    aliases: ["回合数", "节奏"],
  },
  {
    id: "offensive-rating",
    category: "stats",
    en: { term: "Offensive rating", definition: "Points scored per 100 possessions." },
    zh: { term: "进攻效率", definition: "每 100 回合的得分。" },
    aliases: ["ORtg", "OffRtg", "进攻效率值"],
  },
  {
    id: "defensive-rating",
    category: "stats",
    en: { term: "Defensive rating", definition: "Points allowed per 100 possessions. Lower is better." },
    zh: { term: "防守效率", definition: "每 100 回合的失分，越低越好。" },
    aliases: ["DRtg", "DefRtg", "防守效率值"],
  },
  {
    id: "net-rating",
    category: "stats",
    en: {
      term: "Net rating",
      definition:
        "Offensive rating minus defensive rating: how many points per 100 possessions a team or lineup wins by.",
    },
    zh: { term: "净效率", definition: "进攻效率减去防守效率，即每 100 回合比对手多得的分数。" },
    aliases: ["NetRtg", "净胜分效率"],
  },
  {
    id: "true-shooting",
    category: "stats",
    en: {
      term: "True shooting percentage",
      definition: "Scoring efficiency that counts threes and free throws: points ÷ (2 × (FGA + 0.44 × FTA)).",
    },
    zh: { term: "真实命中率", definition: "把三分和罚球都计入的得分效率：得分 ÷ (2 × (出手数 + 0.44 × 罚球数))。" },
    aliases: ["TS%", "TS", "true shooting"],
  },
  {
    id: "effective-fg",
    category: "stats",
    en: {
      term: "Effective field-goal percentage",
      definition: "Field-goal percentage that weights threes by 1.5: (FGM + 0.5 × 3PM) ÷ FGA.",
    },
    zh: { term: "有效命中率", definition: "把三分球按 1.5 倍计算的命中率：(命中数 + 0.5 × 三分命中数) ÷ 出手数。" },
    aliases: ["eFG%", "eFG", "effective field goal"],
  },
  {
    id: "usage-rate",
    category: "stats",
    en: {
      term: "Usage rate",
      definition:
        "The share of team possessions a player ends with a shot, free throws or a turnover while he's on the floor.",
    },
    zh: { term: "球权使用率", definition: "球员在场时，由他以投篮、罚球或失误结束的球队回合所占比例。" },
    aliases: ["USG%", "usage", "使用率"],
  },
  {
    id: "per",
    category: "stats",
    en: {
      term: "PER",
      definition:
        "Player Efficiency Rating: John Hollinger's per-minute summary of a player's box-score production, scaled so the league average is 15.",
    },
    zh: { term: "球员效率值", definition: "霍林格设计的每分钟综合效率指标，汇总技术统计，联盟平均值固定为 15。" },
    aliases: ["player efficiency rating", "效率值"],
  },
  {
    id: "plus-minus",
    category: "stats",
    en: { term: "Plus-minus", definition: "The team's point differential while a player is on the floor." },
    zh: { term: "正负值", definition: "球员在场期间球队的得失分差。" },
    aliases: ["+/-", "plus/minus"],
  },
  {
    id: "on-off",
    category: "stats",
    en: { term: "On/off", definition: "How a team performs with a player on the floor compared with when he sits." },
    zh: { term: "在场/不在场数据", definition: "比较球员在场与不在场时球队表现的差别。" },
    aliases: ["on-off", "on/off splits", "在场影响"],
  },
  {
    id: "box-plus-minus",
    category: "stats",
    en: {
      term: "Box Plus/Minus",
      definition:
        "An estimate, from box-score stats, of how many points per 100 possessions a player adds over a league-average player.",
    },
    zh: { term: "BPM 正负值", definition: "根据技术统计估算球员每 100 回合比联盟平均球员多贡献的分数。" },
    aliases: ["BPM", "box plus-minus"],
  },
  {
    id: "vorp",
    category: "stats",
    en: {
      term: "VORP",
      definition:
        "Value Over Replacement Player: Box Plus/Minus turned into total value above a replacement-level player.",
    },
    zh: { term: "替补球员价值", definition: "把 BPM 换算为比替补级球员高出的总价值。" },
    aliases: ["value over replacement player", "替代价值"],
  },
  {
    id: "win-shares",
    category: "stats",
    en: { term: "Win shares", definition: "An estimate of how many of the team's wins a player produced." },
    zh: { term: "胜利贡献值", definition: "估算球员为球队贡献了多少场胜利。" },
    aliases: ["WS", "胜利贡献"],
  },
  {
    id: "rebound-rate",
    category: "stats",
    en: {
      term: "Rebound rate",
      definition: "The share of available rebounds a player grabs while he's on the floor.",
    },
    zh: { term: "篮板率", definition: "球员在场时抢到的篮板占全部可争篮板的比例。" },
    aliases: ["REB%", "rebounding percentage", "TRB%"],
  },
  {
    id: "assist-to-turnover",
    category: "stats",
    en: {
      term: "Assist-to-turnover ratio",
      definition: "Assists divided by turnovers: a quick read on how well a ball handler takes care of the ball.",
    },
    zh: { term: "助攻失误比", definition: "助攻数除以失误数，用来衡量持球人控球是否稳定。" },
    aliases: ["AST/TO", "A/TO"],
  },
  {
    id: "double-double",
    category: "stats",
    en: {
      term: "Double-double",
      definition: "Ten or more in two of points, rebounds, assists, steals and blocks in one game.",
    },
    zh: { term: "两双", definition: "单场在得分、篮板、助攻、抢断、盖帽中有两项达到两位数。" },
    aliases: ["double double", "dub-dub"],
  },
  {
    id: "triple-double",
    category: "stats",
    en: {
      term: "Triple-double",
      definition: "Ten or more in three of those categories in one game. Russell Westbrook holds the career record.",
    },
    zh: { term: "三双", definition: "单场有三项数据达到两位数；拉塞尔·威斯布鲁克保持生涯三双记录。" },
    aliases: ["triple double", "trip-dub"],
  },
  {
    id: "points-in-the-paint",
    category: "stats",
    en: { term: "Points in the paint", definition: "Points scored inside the painted lane." },
    zh: { term: "内线得分", definition: "在三秒区内取得的得分。" },
    aliases: ["paint points", "禁区得分"],
  },
  {
    id: "second-chance-points",
    category: "stats",
    en: { term: "Second-chance points", definition: "Points scored after an offensive rebound." },
    zh: { term: "二次进攻得分", definition: "抢到进攻篮板后取得的得分。" },
  },
  {
    id: "fast-break-points",
    category: "stats",
    en: { term: "Fast-break points", definition: "Points scored on fast breaks." },
    zh: { term: "快攻得分", definition: "快攻中取得的得分。" },
  },
  {
    id: "clutch-time",
    category: "stats",
    en: {
      term: "Clutch time",
      definition:
        "In NBA stats, the last five minutes of the fourth quarter or overtime with the score within five points.",
    },
    zh: { term: "关键时刻", definition: "NBA 官方统计中，第四节或加时赛最后 5 分钟、分差在 5 分以内的时段。" },
    aliases: ["clutch", "crunch time"],
  },

  // Rules and officiating
  {
    id: "shot-clock",
    category: "rules",
    en: {
      term: "Shot clock",
      definition:
        "A team has 24 seconds to shoot. It resets to 14 after an offensive rebound off the rim, and after some fouls and kicked balls.",
    },
    zh: {
      term: "进攻时间",
      definition: "每次进攻须在 24 秒内出手；投篮碰框后进攻方抢到篮板，以及部分犯规和脚踢球后，重置为 14 秒。",
    },
    aliases: ["24-second clock", "24 seconds", "24秒", "进攻计时"],
  },
  {
    id: "eight-second-violation",
    category: "rules",
    en: {
      term: "Eight-second violation",
      definition: "The offense must bring the ball past half court within 8 seconds.",
    },
    zh: { term: "8 秒违例", definition: "进攻方须在 8 秒内把球推过半场。" },
    aliases: ["8 seconds", "8秒"],
  },
  {
    id: "backcourt-violation",
    category: "rules",
    en: {
      term: "Backcourt violation",
      definition: "Once the offense has the ball in the frontcourt, it can't take it back over the half-court line.",
    },
    zh: { term: "回场违例", definition: "进攻方把球带过半场后，不能再让球回到后场。" },
    aliases: ["over and back", "回场"],
  },
  {
    id: "three-seconds",
    category: "rules",
    en: {
      term: "Three seconds",
      definition: "An offensive player can't stay in the lane for more than three seconds.",
    },
    zh: { term: "3 秒违例", definition: "进攻球员不能在三秒区内停留超过 3 秒。" },
    aliases: ["3 seconds", "offensive three seconds", "三秒", "进攻三秒"],
  },
  {
    id: "defensive-three-seconds",
    category: "rules",
    en: {
      term: "Defensive three seconds",
      definition:
        "A defender can't stay in the lane for more than three seconds unless he is closely guarding an opponent. It is called as a technical foul.",
    },
    zh: {
      term: "防守三秒",
      definition: "防守球员若没有紧逼某个进攻球员，不能在三秒区内停留超过 3 秒，违者判技术犯规。",
    },
    aliases: ["defensive 3 seconds", "illegal defense"],
  },
  {
    id: "traveling",
    category: "rules",
    en: {
      term: "Traveling",
      definition: "Moving the pivot foot, or taking more than two steps, while holding the ball.",
    },
    zh: { term: "走步", definition: "持球时移动中枢脚，或迈步超过两步。" },
    aliases: ["travel", "walk", "走步违例"],
  },
  {
    id: "gather-step",
    category: "rules",
    en: {
      term: "Gather step",
      definition: "The step a player takes while gathering the ball. It doesn't count toward the two steps allowed.",
    },
    zh: { term: "收球步", definition: "收球时迈出的那一步，不计入允许的两步之内。" },
    aliases: ["zero step", "零步", "gather"],
  },
  {
    id: "double-dribble",
    category: "rules",
    en: {
      term: "Double dribble",
      definition: "Dribbling again after picking up the ball, or dribbling with both hands at once.",
    },
    zh: { term: "两次运球", definition: "停止运球后再次运球，或双手同时运球。" },
    aliases: ["二运"],
  },
  {
    id: "goaltending",
    category: "rules",
    en: {
      term: "Goaltending",
      definition:
        "Touching a shot on its way down, or while it is above the rim. If a defender does it, the basket counts; touching the ball or rim on the rim is basket interference.",
    },
    zh: {
      term: "干扰球",
      definition: "在投篮下落途中或球在篮筐上方时触球；防守方违例则进球有效。球在篮筐上时触碰球或篮筐属于干扰篮筐。",
    },
    aliases: ["goaltend", "basket interference", "干扰篮筐", "干扰投篮"],
  },
  {
    id: "charge",
    category: "rules",
    en: {
      term: "Charge",
      definition:
        "An offensive foul for running into a defender who set his position first, outside the restricted area.",
    },
    zh: { term: "带球撞人", definition: "进攻球员撞上已在合理冲撞区外先站稳位置的防守人，判进攻犯规。" },
    aliases: ["charging", "offensive foul", "进攻犯规", "造犯规"],
  },
  {
    id: "blocking-foul",
    category: "rules",
    en: {
      term: "Blocking foul",
      definition: "A defensive foul for impeding a player without legal guarding position.",
    },
    zh: { term: "阻挡犯规", definition: "防守人未站稳合法防守位置而阻碍对手，判防守犯规。" },
    aliases: ["block", "blocking", "阻挡"],
  },
  {
    id: "restricted-area",
    category: "rules",
    en: {
      term: "Restricted area",
      definition: "The arc 4 feet from the basket. A defender standing inside it can't draw a charge.",
    },
    zh: { term: "合理冲撞区", definition: "篮筐下方半径 4 英尺的弧线区域，防守人站在其中不能造成带球撞人。" },
    aliases: ["restricted arc", "no-charge zone", "冲撞区"],
  },
  {
    id: "flagrant-foul",
    category: "rules",
    en: {
      term: "Flagrant foul",
      definition:
        "Unnecessary contact (Flagrant 1) or unnecessary and excessive contact (Flagrant 2). Two free throws and the ball; a Flagrant 2 also means ejection.",
    },
    zh: {
      term: "恶意犯规",
      definition:
        "不必要的身体接触为一级恶意犯规，不必要且过分的为二级恶意犯规；罚两球并获得球权，二级恶意犯规还将被驱逐出场。",
    },
    aliases: ["flagrant 1", "flagrant 2", "flagrant", "一级恶意犯规", "二级恶意犯规"],
  },
  {
    id: "technical-foul",
    category: "rules",
    en: {
      term: "Technical foul",
      definition:
        "A foul for unsportsmanlike conduct or certain violations, giving the other team one free throw. Two in a game mean ejection.",
    },
    zh: {
      term: "技术犯规",
      definition: "因违反体育道德或特定违例被判的犯规，对方罚一球；单场两次技术犯规将被驱逐出场。",
    },
    aliases: ["T", "tech", "技犯"],
  },
  {
    id: "clear-path-foul",
    category: "rules",
    en: {
      term: "Clear-path foul",
      definition:
        "A foul on a player in transition with no defender between him and the basket. Two free throws and the ball.",
    },
    zh: { term: "快攻犯规", definition: "对身前已无防守人的快攻球员犯规，罚两球并获得球权。" },
    aliases: ["clear path"],
  },
  {
    id: "take-foul",
    category: "rules",
    en: {
      term: "Take foul",
      definition: "A deliberate foul to stop a fast break. Since 2022 it gives one free throw plus possession.",
    },
    zh: { term: "战术犯规", definition: "为阻止快攻而故意犯规；自 2022 年起判罚一球并由对方保留球权。" },
    aliases: ["transition take foul", "战术性犯规"],
  },
  {
    id: "and-one",
    category: "rules",
    en: {
      term: "And-one",
      definition: "Making a basket while being fouled, plus one free throw. On a three, it's a four-point play.",
    },
    zh: { term: "2+1", definition: "被犯规的同时投篮命中，并获得一次加罚；三分球则为 3+1。" },
    aliases: ["and 1", "and-1", "three-point play", "four-point play", "加罚", "3+1"],
  },
  {
    id: "bonus",
    category: "rules",
    en: {
      term: "Bonus",
      definition:
        "After a team's fifth foul in a quarter (or second in the last two minutes), every defensive foul sends the other team to the line.",
    },
    zh: {
      term: "全队犯规罚球",
      definition: "单节全队犯规达到 5 次后（或最后 2 分钟内第 2 次），之后的每次防守犯规都判罚球。",
    },
    aliases: ["penalty", "in the bonus", "全队犯规"],
  },
  {
    id: "foul-out",
    category: "rules",
    en: { term: "Foul out", definition: "A player is disqualified after his sixth personal foul." },
    zh: { term: "犯满离场", definition: "球员个人犯规达到 6 次后被罚下场。" },
    aliases: ["fouled out", "six fouls", "六犯"],
  },
  {
    id: "coachs-challenge",
    category: "rules",
    en: {
      term: "Coach's challenge",
      definition:
        "A coach can use a timeout to challenge a call on video replay, and gets a second challenge if the first succeeds.",
    },
    zh: { term: "教练挑战", definition: "主教练可用一次暂停对判罚发起录像回放挑战，首次挑战成功可再获得一次。" },
    aliases: ["challenge", "replay"],
  },
  {
    id: "timeout",
    category: "rules",
    en: {
      term: "Timeout",
      definition:
        "Each team has seven per game, with no more than four in the fourth quarter and two in the last three minutes.",
    },
    zh: { term: "暂停", definition: "每队每场 7 次暂停，第四节最多用 4 次，最后 3 分钟内最多 2 次。" },
  },
  {
    id: "jump-ball",
    category: "rules",
    en: {
      term: "Jump ball",
      definition: "Two players jump for a ball tossed by the referee, to start the game or overtime.",
    },
    zh: { term: "跳球", definition: "裁判抛球后两名球员起跳争球，用于开场或加时赛开始。" },
    aliases: ["tip-off", "开球"],
  },
  {
    id: "overtime",
    category: "rules",
    en: { term: "Overtime", definition: "A five-minute period played when the score is tied after regulation." },
    zh: { term: "加时赛", definition: "常规时间结束时比分打平，进行 5 分钟的加时赛。" },
    aliases: ["OT", "加时"],
  },
  {
    id: "buzzer-beater",
    category: "rules",
    en: {
      term: "Buzzer-beater",
      definition:
        "A shot released before time expires that goes in after the buzzer. A game-winning one is a 绝杀 in Chinese.",
    },
    zh: { term: "压哨球", definition: "在时间耗尽前出手、在终场或节末哨响后入网的投篮；决定胜负的压哨球称为“绝杀”。" },
    aliases: ["buzzer beater", "game-winner", "绝杀", "压哨"],
  },

  // League and contracts
  {
    id: "salary-cap",
    category: "league",
    en: {
      term: "Salary cap",
      definition: "The payroll limit for signing free agents. The NBA cap is soft: exceptions let teams go over it.",
    },
    zh: { term: "工资帽", definition: "球队签约自由球员时的薪资总额上限；NBA 是软工资帽，可借助各类特例超出。" },
    aliases: ["cap", "cap space", "薪资空间"],
  },
  {
    id: "luxury-tax",
    category: "league",
    en: {
      term: "Luxury tax",
      definition:
        "A tax on payroll above the tax line. The rate rises the further over a team is, and for repeat taxpayers.",
    },
    zh: { term: "奢侈税", definition: "球队薪资超过奢侈税线后要缴的税，超得越多、连续缴税年份越多，税率越高。" },
    aliases: ["tax", "tax line", "奢侈税线"],
  },
  {
    id: "apron",
    category: "league",
    en: {
      term: "Apron",
      definition:
        "Payroll levels above the tax line. Teams over the first apron, and even more over the second, lose trade and signing tools.",
    },
    zh: {
      term: "土豪线",
      definition: "高于奢侈税线的薪资门槛；超过第一土豪线、尤其是第二土豪线的球队，交易和签约手段会受到严格限制。",
    },
    aliases: ["first apron", "second apron", "第一土豪线", "第二土豪线"],
  },
  {
    id: "mid-level-exception",
    category: "league",
    en: {
      term: "Mid-level exception",
      definition: "An exception that lets a team over the cap sign a free agent, up to a set amount.",
    },
    zh: { term: "中产特例", definition: "允许超过工资帽的球队签下自由球员的特例，金额有固定上限。" },
    aliases: ["MLE", "mid-level", "中产"],
  },
  {
    id: "bird-rights",
    category: "league",
    en: {
      term: "Bird rights",
      definition:
        "A team can go over the cap to re-sign its own free agent after three seasons with the team. Named after Larry Bird.",
    },
    zh: { term: "鸟权", definition: "球员为同一球队效力满三个赛季后，球队可超过工资帽与其续约。以拉里·伯德命名。" },
    aliases: ["Larry Bird exception", "Bird exception", "早鸟权"],
  },
  {
    id: "max-contract",
    category: "league",
    en: {
      term: "Max contract",
      definition:
        "The most a player can earn: 25%, 30% or 35% of the cap depending on experience. A supermax lets eligible stars get 35% from their own team earlier.",
    },
    zh: {
      term: "顶薪合同",
      definition:
        "球员可拿到的最高薪资，按球龄为工资帽的 25%、30% 或 35%；超级顶薪让符合条件的球星提前从母队拿到 35%。",
    },
    aliases: ["max", "supermax", "超级顶薪", "顶薪"],
  },
  {
    id: "rookie-scale",
    category: "league",
    en: {
      term: "Rookie scale contract",
      definition:
        "First-round picks sign set four-year deals (two guaranteed years plus two team options), paid by draft slot.",
    },
    zh: { term: "新秀合同", definition: "首轮新秀按顺位签订薪资固定的四年合同（两年保障，外加两年球队选项）。" },
    aliases: ["rookie contract", "rookie scale", "新秀合同"],
  },
  {
    id: "two-way-contract",
    category: "league",
    en: {
      term: "Two-way contract",
      definition:
        "A contract for a player who splits time between the NBA team and its G League affiliate, with a limit on NBA games.",
    },
    zh: { term: "双向合同", definition: "球员在 NBA 球队与其发展联盟附属球队之间往返，NBA 出场次数有限制。" },
    aliases: ["two-way", "TW", "双向"],
  },
  {
    id: "ten-day-contract",
    category: "league",
    en: {
      term: "10-day contract",
      definition: "A short contract teams can sign from early January, often to cover injuries or try out a player.",
    },
    zh: { term: "10 天短合同", definition: "每年 1 月初起可签的短期合同，多用于填补伤病空缺或考察球员。" },
    aliases: ["10-day", "ten-day", "短合同"],
  },
  {
    id: "restricted-free-agent",
    category: "league",
    en: {
      term: "Restricted free agent",
      definition: "A free agent whose team can match any offer sheet from another team and keep him.",
    },
    zh: { term: "受限自由球员", definition: "其他球队给出报价后，原球队有权匹配报价将其留下的自由球员。" },
    aliases: ["RFA", "offer sheet", "报价单", "受限自由球员"],
  },
  {
    id: "sign-and-trade",
    category: "league",
    en: {
      term: "Sign-and-trade",
      definition: "A team re-signs its own free agent and trades him straight to another team.",
    },
    zh: { term: "先签后换", definition: "球队与自家自由球员续约后，立即把他交易到另一支球队。" },
  },
  {
    id: "trade-exception",
    category: "league",
    en: {
      term: "Trade exception",
      definition:
        "Room created by trading away more salary than a team takes back, usable for a year to absorb a player in another trade.",
    },
    zh: { term: "交易特例", definition: "交易中送出的薪资多于换回的薪资时形成的额度，一年内可用于在交易中吸收球员。" },
    aliases: ["TPE", "traded player exception"],
  },
  {
    id: "trade-deadline",
    category: "league",
    en: { term: "Trade deadline", definition: "The last day of the season for trades, usually in early February." },
    zh: { term: "交易截止日", definition: "赛季中可以进行交易的最后期限，通常在 2 月初。" },
    aliases: ["deadline", "交易期限"],
  },
  {
    id: "buyout",
    category: "league",
    en: {
      term: "Buyout",
      definition:
        "A player and team agree to end his contract for less than he is owed, and he becomes a free agent. Contenders shop the buyout market after the trade deadline.",
    },
    zh: {
      term: "买断",
      definition:
        "球员与球队协商以低于剩余合同的金额解约，球员随即成为自由球员；交易截止日后，争冠球队常在买断市场补强。",
    },
    aliases: ["buyout market", "买断市场"],
  },
  {
    id: "waive",
    category: "league",
    en: {
      term: "Waive",
      definition:
        "Releasing a player. Other teams have 48 hours to claim him; if no one does, his remaining salary still counts for his old team.",
    },
    zh: { term: "裁掉", definition: "球队裁掉球员后，其他球队有 48 小时认领；若无人认领，剩余薪资仍计入原球队。" },
    aliases: ["waived", "waivers", "released", "裁员"],
  },
  {
    id: "draft-lottery",
    category: "league",
    en: {
      term: "Draft lottery",
      definition:
        "A drawing among the 14 non-playoff teams for the top four picks. The three worst teams have the best odds, 14% each.",
    },
    zh: { term: "选秀抽签", definition: "未进季后赛的 14 支球队抽签决定前四顺位，战绩最差的三队概率最高，各为 14%。" },
    aliases: ["lottery", "乐透", "乐透区"],
  },
  {
    id: "tanking",
    category: "league",
    en: { term: "Tanking", definition: "Losing on purpose, or not trying to win, to improve draft lottery odds." },
    zh: { term: "摆烂", definition: "为提高选秀抽签概率而有意输球或不求胜。" },
    aliases: ["tank", "摆烂"],
  },
  {
    id: "play-in",
    category: "league",
    en: {
      term: "Play-In Tournament",
      definition: "The teams seeded 7 to 10 in each conference play for the last two playoff spots.",
    },
    zh: { term: "附加赛", definition: "每个分区排名第 7 至第 10 的球队争夺最后两个季后赛席位。" },
    aliases: ["play-in", "季后赛附加赛"],
  },
  {
    id: "nba-cup",
    category: "league",
    en: {
      term: "NBA Cup",
      definition: "The in-season tournament held in November and December. The final doesn't count in the standings.",
    },
    zh: { term: "NBA 杯", definition: "每年 11 月至 12 月举行的季中赛事，决赛成绩不计入常规赛战绩。" },
    aliases: ["In-Season Tournament", "Emirates NBA Cup", "季中锦标赛"],
  },
  {
    id: "load-management",
    category: "league",
    en: {
      term: "Load management",
      definition:
        "Resting healthy players to manage workload and prevent injury. The 65-game minimum for awards limits it.",
    },
    zh: { term: "负荷管理", definition: "让健康球员轮休以控制负荷、预防伤病；评奖需打满 65 场的规定对此有所限制。" },
    aliases: ["rest", "轮休"],
  },
  {
    id: "g-league",
    category: "league",
    en: {
      term: "G League",
      definition: "The NBA's official minor league, where teams develop young players and two-way players spend time.",
    },
    zh: { term: "发展联盟", definition: "NBA 官方的下级联赛，球队在此培养年轻球员，双向合同球员也在此效力。" },
    aliases: ["NBA G League", "D-League", "NBDL"],
  },

  // Slang
  {
    id: "swish",
    category: "slang",
    en: { term: "Swish", definition: "A shot that goes in without touching the rim." },
    zh: { term: "空心入网", definition: "不碰篮筐直接入网的投篮。" },
    aliases: ["nothing but net", "空心"],
  },
  {
    id: "splash",
    category: "slang",
    en: {
      term: "Splash",
      definition: "A clean made three. The Splash Brothers were Stephen Curry and Klay Thompson.",
    },
    zh: { term: "水花", definition: "干净利落的三分命中；“水花兄弟”指斯蒂芬·库里和克莱·汤普森。" },
    aliases: ["Splash Brothers", "水花兄弟"],
  },
  {
    id: "brick",
    category: "slang",
    en: { term: "Brick", definition: "A badly missed shot that clanks off the rim or backboard." },
    zh: { term: "打铁", definition: "投篮严重偏出，砸在篮筐或篮板上弹出。" },
    aliases: ["clank", "铁"],
  },
  {
    id: "air-ball",
    category: "slang",
    en: { term: "Air ball", definition: "A shot that misses the rim, net and backboard completely." },
    zh: { term: "三不沾", definition: "投篮完全没碰到篮筐、篮网和篮板。" },
    aliases: ["airball"],
  },
  {
    id: "heat-check",
    category: "slang",
    en: {
      term: "Heat check",
      definition: "A tough shot taken by a player who has hit several in a row, to see if he's still hot.",
    },
    zh: { term: "手感测试", definition: "球员连续命中后出手的高难度投篮，看看手感是否依然火热。" },
    aliases: ["heat-check shot", "试手感"],
  },
  {
    id: "hot-hand",
    category: "slang",
    en: { term: "Hot hand", definition: "A player on a shooting streak, who seems unable to miss." },
    zh: { term: "手感火热", definition: "球员连续命中、仿佛投什么进什么的状态。" },
    aliases: ["on fire", "heating up", "手热", "开火"],
  },
  {
    id: "dagger",
    category: "slang",
    en: { term: "Dagger", definition: "A late basket that effectively decides the game." },
    zh: { term: "致命一击", definition: "比赛末段基本锁定胜局的进球。" },
    aliases: ["dagger three", "杀死比赛"],
  },
  {
    id: "run",
    category: "slang",
    en: { term: "Run", definition: "A stretch where one team heavily outscores the other, such as a 10-0 run." },
    zh: { term: "攻击波", definition: "一方连续大比分压制对手的时段，例如打出一波 10-0。" },
    aliases: ["scoring run", "10-0 run", "一波流"],
  },
  {
    id: "garbage-time",
    category: "slang",
    en: {
      term: "Garbage time",
      definition: "The end of a lopsided game, when the result is settled and the benches play.",
    },
    zh: { term: "垃圾时间", definition: "比赛胜负已定、双方替补上场的最后阶段。" },
  },
  {
    id: "ankle-breaker",
    category: "slang",
    en: { term: "Ankle breaker", definition: "A crossover or step-back so sharp that the defender stumbles or falls." },
    zh: { term: "晃倒", definition: "变向或后撤步犀利到让防守人踉跄甚至摔倒。" },
    aliases: ["broke his ankles", "ankles", "脚踝终结者"],
  },
  {
    id: "dime",
    category: "slang",
    en: { term: "Dime", definition: "Slang for an assist, especially a great one." },
    zh: { term: "妙传", definition: "助攻的俚语，尤指精彩的传球。" },
    aliases: ["dimes", "assist", "助攻"],
  },
  {
    id: "bucket",
    category: "slang",
    en: {
      term: "Bucket",
      definition: "A made basket. A player who scores easily is called a bucket or a walking bucket.",
    },
    zh: {
      term: "得分机器",
      definition: "“bucket”指一次进球；能轻松得分的球员被称为“bucket”或“walking bucket”，即得分机器。",
    },
    aliases: ["walking bucket", "bucket getter", "得分手"],
  },
  {
    id: "logo-three",
    category: "slang",
    en: {
      term: "Logo three",
      definition:
        "A three-pointer taken from near the half-court logo, far behind the line. Also called shooting from downtown.",
    },
    zh: { term: "Logo 三分", definition: "在中圈 Logo 附近、远离三分线出手的超远三分。" },
    aliases: ["logo shot", "downtown", "deep three", "超远三分"],
  },
];
