import type { Locale } from "@/i18n/config";
import type { LegalDocument } from "./types";

/** The terms of use: short and plain. */
export const termsOfUse: Record<Locale, LegalDocument> = {
  en: {
    intro: "These terms apply when you use NBA Journalist Insight. By using the site you agree to them.",
    sections: [
      {
        id: "invite",
        title: "Invite only",
        blocks: [
          "The site is for invited journalists only. Your access is personal: don't share your sign-in.",
          "Access can be removed at any time, for example when an invite ends.",
        ],
      },
      {
        id: "content",
        title: "Your content",
        blocks: [
          "You are responsible for what you enter or import (events, trips, notes, emails) and for having the right to use it.",
          "Your content stays yours. The site uses it only to run the service for you, as described in the [Privacy Policy](/en/privacy).",
          "Don't use the site to break the law, to reach other people's data, or to overload or attack it.",
        ],
      },
      {
        id: "accuracy",
        title: "Check before you publish",
        blocks: [
          "Stats, schedules, scores, salaries and weather come from public sources and may be late, incomplete or wrong.",
          "Text written with AI (such as pregame prep) can be wrong, out of date, or invent facts and quotes. Check every fact before you use it on air or in print. You are responsible for what you publish.",
          "Flights and hotels read from emails may be misread. Check them against the airline or hotel.",
        ],
      },
      {
        id: "as-is",
        title: "Provided as is",
        blocks: [
          "The site is provided free and as is, with no warranty of any kind. It may be unavailable, change, lose data or shut down.",
          "To the extent the law allows, the person running the site is not liable for any loss from using it or relying on it.",
        ],
      },
      {
        id: "changes",
        title: "Changes",
        blocks: [
          "These terms may change. The new version is posted on this page with a new date, and using the site after that means you accept it.",
          "Questions: contact the person who invited you.",
        ],
      },
    ],
  },
  zh: {
    intro: "使用 NBA Journalist Insight 即表示你同意以下条款。",
    sections: [
      {
        id: "invite",
        title: "仅限受邀者",
        blocks: [
          "本站只供受邀记者使用。你的访问权限仅限本人，请勿与他人共享登录。",
          "访问权限可能随时被收回，例如邀请到期时。",
        ],
      },
      {
        id: "content",
        title: "你的内容",
        blocks: [
          "你对自己填写或导入的内容（日程、行程、备注、邮件）负责，并须有权使用这些内容。",
          "你的内容归你所有。本站只用它为你提供服务，详见[隐私政策](/zh/privacy)。",
          "请勿利用本站从事违法活动、获取他人数据，或使本站过载、对其发起攻击。",
        ],
      },
      {
        id: "accuracy",
        title: "发布前请核实",
        blocks: [
          "数据、赛程、比分、薪资和天气来自公开来源，可能滞后、不完整或有误。",
          "AI 生成的文字（例如赛前直播稿）可能出错、过时，甚至编造事实和引语。在播出或刊发前，请核实每一个事实。你对自己发布的内容负责。",
          "从邮件中读出的航班和酒店可能有误，请以航空公司或酒店的信息为准。",
        ],
      },
      {
        id: "as-is",
        title: "按现状提供",
        blocks: [
          "本站免费、按现状提供，不作任何形式的保证。本站可能无法访问、发生变化、丢失数据或停止运营。",
          "在法律允许的范围内，本站运营者不对因使用或依赖本站而产生的任何损失承担责任。",
        ],
      },
      {
        id: "changes",
        title: "条款变更",
        blocks: [
          "本条款可能会变更。新版本会发布在本页并更新日期，此后继续使用本站即表示你接受新条款。",
          "如有疑问，请联系邀请你的人。",
        ],
      },
    ],
  },
};
