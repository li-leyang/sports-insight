import type { Locale } from "@/i18n/config";
import { GOOGLE_USER_DATA_POLICY, type LegalDocument } from "./types";

/**
 * The privacy policy. It describes what the code does, so change it with the code: the Gmail reading
 * (src/features/travel-import/gmail, parse/brands.ts), what is stored (supabase/migrations), how long email
 * bodies are kept (EMAIL_BODY_DAYS, migration 0014) and which services see data.
 */
export const privacyPolicy: Record<Locale, LegalDocument> = {
  en: {
    intro:
      "NBA Journalist Insight is a small, invite-only tool for NBA journalists: game prep, a calendar and travel plans. " +
      "This policy explains what the site stores about you, why, who else handles it, and how to have it removed.",
    sections: [
      {
        id: "who",
        title: "Who runs the site",
        blocks: [
          "The site is run by an individual for a small group of invited journalists. It is not a commercial service.",
          "Only email addresses on the invite list can create an account or sign in.",
          "For any question or request about your data, contact the person who invited you.",
        ],
      },
      {
        id: "collect",
        title: "What the site collects",
        blocks: [
          {
            list: [
              "Your account: your email address, and your password if you set one (stored only as a hash by Supabase Auth). Supabase also keeps the usual sign-in records, such as when you last signed in.",
              "What you enter: your profile (display name, phone, home city, airline and hotel loyalty numbers and status, settings such as the temperature unit and holidays), calendar events, the games you cover, the teams on your calendar, the travel days you move and the calendar clashes you choose to keep, your trips, flights and hotels, and the social accounts you add.",
              "Pregame preps you ask for: the options and notes you give, the text written for you, its sources, and when you ran it (to apply a fair-use limit).",
              "Post-game interviews you work on: the team you interview, the players you tick, the players you sent to PR and when, and PR's picks (one on each team in a close game), your sideline notes (with the game clock and score when you wrote them), the questions written for you (the 2 newest for each player and team), the questions you pick to ask (with the moment and score they were written at, kept when their set is replaced), the answers you paste or record and their transcripts and translations (an answer waiting to be translated included), your interview style and its examples, when each was written (to apply a fair-use limit), and when the game ended and the interview was finished. Recordings are sent to be transcribed and not kept.",
              "Which notifications you have read, so their dots stay gone on every device; each is deleted after 30 days.",
              "Booking emails you add yourself, by uploading an .eml file or pasting the text.",
              "Your Gmail booking emails, only if you choose Connect Gmail (see below).",
              "Small settings in your browser: cookies for your sign-in session, language, theme and time zone, and local storage for things like prompts you dismissed. There are no analytics, tracking or advertising cookies.",
              "Pages saved for offline use, in your browser only: the pages of the games you save (or your next covered game, saved by itself) and pages you opened recently, so they open with no connection. They are kept for at most 3 games and 7 days, never include sign-in, and are deleted when you sign out or another account signs in.",
            ],
          },
        ],
      },
      {
        id: "gmail",
        title: "Gmail (Connect Gmail)",
        blocks: [
          "Connecting Gmail is optional. It lets the site add your flight and hotel bookings to your trips without you forwarding each email.",
          "The site asks Google only for read-only access (the gmail.readonly scope). It cannot send, delete, label or change any email.",
          "What it reads:",
          {
            list: [
              "Your Gmail address, to show which account is connected.",
              "For each new email since the last check, only its sender and labels (not its subject or content), to see whether it comes from a supported airline or hotel: American Airlines, Delta, United, Southwest, Alaska Airlines, JetBlue, Marriott, Hilton, Hyatt and IHG.",
              "The full content of emails from those senders only, skipping spam, trash, drafts and sent mail. The first time, it searches the last year for emails from those senders (at most 300). Every other email is never downloaded or stored.",
            ],
          },
          "What it stores:",
          {
            list: [
              "The flights and hotels read from those emails, added to your trips.",
              "For each email it downloaded: the sender, subject, date and Gmail message id, the email's HTML and text (attachments are not kept) and any booking markup in it. The HTML and text are kept for 90 days, so an email can be read again after a fix, and then deleted automatically. The sender, subject, date and what the email did stay in your email log on the Trips page.",
              "Google's refresh token for your account, encrypted (AES-256-GCM) with a key that exists only in the site's server settings, never in the database. The database table holding it cannot be reached through the site's public API.",
              "When the account was last checked, and a bookmark (Gmail's history id) so the next check reads only newer mail.",
            ],
          },
          "Emails are read by the site's own code. No AI service and no person reads them.",
        ],
      },
      {
        id: "use",
        title: "How your data is used",
        blocks: [
          "Your data is used only to run the site for you: to show you your own trips, calendar, games, weather and settings.",
          "The site never sells it, never uses it for advertising or to build profiles of you, and never uses it to train AI models. (For what Google may do with a pregame prep sent to Gemini's free tier, see below.)",
          "Each person's data can be read only by that person, enforced by the database's row-level security.",
        ],
      },
      {
        id: "sharing",
        title: "Who else handles it",
        blocks: [
          "Your data is not shared with anyone except these services, which run the site on its behalf:",
          {
            list: [
              "Supabase, which holds the database and runs sign-in (in the United States).",
              "Vercel, which hosts the site and runs its server code (in the United States).",
              "Google, which provides the Gmail API if you connect Gmail.",
              "An AI provider, only when you start a pregame prep yourself: Google's Gemini API (the default) or Anthropic's Claude (if the site is set up to use it). What is sent is the game, its tip-off time in your time zone, public stats, rosters, injuries and transactions from the site, and the options and notes you type for that prep. Once it is written, the prep's text and the site's data are sent to Google's Gemini API again to check its facts, and the claims the site's data can't settle (which may include your notes) go to Gemini with Grounding with Google Search. Your Gmail data, booking emails, trips, calendar and profile are never sent to an AI provider.",
              "Google's Gemini API also writes your post-game interview questions and translations, only from the post-game page you open. What is sent is the game's live score, box score and plays from ESPN, the players you tick, your sideline notes and your interview style for the questions, and the answer you paste or record (the recording itself, to transcribe it) for a translation.",
              "Gemini is used on Google's free tier. Under [Google's terms for the free tier](https://aistudio.google.com/docs/terms#data-use-unpaid), Google may use what is sent, your notes and the answers you translate included, to improve its products, and human reviewers may read it. The prep form and the post-game page say so; don't put sensitive, confidential or personal information in them.",
              "Public data sources such as ESPN, Open-Meteo and the US National Weather Service. The server fetches public sports data and weather from them. For weather it sends place names and coordinates (for example your home city or an arena), with nothing that identifies you.",
            ],
          },
          "Data may also be disclosed if the law requires it.",
        ],
      },
      {
        id: "google",
        title: "Google API Services User Data Policy",
        blocks: [
          `The app's use and transfer of information received from Google APIs to any other app will adhere to the [Google API Services User Data Policy](${GOOGLE_USER_DATA_POLICY}), including the Limited Use requirements.`,
          "In particular, for data from your Gmail:",
          {
            list: [
              "It is used only to find your flight and hotel bookings and show them in your trips, a feature you can see and turn off.",
              "It is not transferred to anyone else, except as needed to provide that feature (the hosting services above), to comply with the law, or with your consent.",
              "It is not used for advertising of any kind, including retargeting or personalized ads, is not sold, and is not used to train AI models.",
              "No person reads it, unless you ask for help with a specific email and agree to it being read, or it is needed for security (such as investigating abuse) or to comply with the law.",
            ],
          },
        ],
      },
      {
        id: "retention",
        title: "How long data is kept, and deleting it",
        blocks: [
          {
            list: [
              "Your account data is kept while you have an account.",
              "Disconnect (on the Trips page) revokes the site's access at Google and deletes the stored token and connection right away; no more email is read. Flights, hotels and the email log already imported stay until you delete them. You can also remove the site's access in your [Google Account](https://myaccount.google.com/connections), after which it can no longer read your mail.",
              "You can delete any trip, flight or hotel on the Trips page at any time; deleting a trip deletes its flights and hotels.",
              "The HTML and text of imported emails are deleted automatically 90 days after they were read.",
              "To delete your account, ask the person who invited you. Deleting it deletes everything stored with it: profile, calendar, games, trips, flights, hotels, social accounts, pregame preps, post-game interviews, imported emails and the Gmail connection. They can also delete just your email log, or remove your address from the invite list.",
            ],
          },
        ],
      },
      {
        id: "security",
        title: "Security",
        blocks: [
          "The site is served only over HTTPS. Access to your data is limited to your own account by the database, and the Gmail token is encrypted as described above. No system is perfectly secure, but the site is built to keep what it stores to the minimum it needs.",
        ],
      },
      {
        id: "changes",
        title: "Changes to this policy",
        blocks: [
          "If this policy changes, the new version is posted on this page with a new date. A change that uses your data in a new way will be announced before it applies.",
          "See also the [Terms of Use](/en/terms).",
        ],
      },
    ],
  },
  zh: {
    intro:
      "NBA Journalist Insight 是一个面向 NBA 记者、仅限受邀者使用的小工具，提供赛前功课、日程和行程管理。" +
      "本政策说明本站会保存你的哪些数据、用途、还有谁会接触这些数据，以及如何删除。",
    sections: [
      {
        id: "who",
        title: "谁在运营本站",
        blocks: [
          "本站由个人运营，只供少数受邀记者使用，不是商业服务。",
          "只有邀请名单上的邮箱才能注册或登录。",
          "关于你的数据的任何问题或请求，请联系邀请你的人。",
        ],
      },
      {
        id: "collect",
        title: "本站收集的数据",
        blocks: [
          {
            list: [
              "账号：你的邮箱地址；如果你设置了密码，Supabase Auth 只保存它的哈希值。Supabase 还会保留常规的登录记录，例如上次登录时间。",
              "你填写的内容：个人资料（显示名称、电话、所在城市、航空公司和酒店会员号及等级，以及温度单位、节假日等设置）、日程事件、你要报道的比赛、日程中的球队、你的行程、航班和酒店，以及你添加的社交账号。",
              "你生成的赛前直播稿：你给出的选项和一手补充信息、为你写出的稿件及其信源，以及生成时间（用于合理使用限额）。",
              "你准备的赛后采访：你采访的球队、你勾选的球员、发给 PR 的球员名单及发送时间、PR 指定的球员（比分接近时每队一名）、场边笔记（附写下时的比赛时间和比分）、为你写出的问题（每名球员和每支球队保留最新 2 组）、你选中要问的问题（附写出时的比赛时间和比分，问题组被替换后仍保留）、你粘贴或录下的回答及其文字稿和译文（包括等待翻译的回答）、你的采访风格及示例、每次生成的时间（用于合理使用限额），以及比赛结束和采访完成的时间。录音只用于转写，不会保存。",
              "你自己添加的预订邮件（上传 .eml 文件或粘贴文本）。",
              "你的 Gmail 预订邮件，仅当你选择“连接 Gmail”时（见下文）。",
              "浏览器中的少量设置：用于登录会话、语言、主题和时区的 Cookie，以及用于记住你关闭过的提示等内容的本地存储。本站没有任何统计、追踪或广告 Cookie。",
              "为离线使用保存的页面，只存在你的浏览器里：你保存的比赛（或自动保存的你下一场报道的比赛）的页面，以及你最近打开过的页面，这样没有网络时也能打开。最多保留 3 场比赛、7 天，从不包含登录信息，退出登录或换账号登录时会被删除。",
            ],
          },
        ],
      },
      {
        id: "gmail",
        title: "Gmail（连接 Gmail）",
        blocks: [
          "连接 Gmail 是可选的。它让本站自动把你的航班和酒店预订加入行程，无需逐封转发邮件。",
          "本站只向 Google 申请只读权限（gmail.readonly 范围），无法发送、删除、标记或修改任何邮件。",
          "本站读取的内容：",
          {
            list: [
              "你的 Gmail 地址，用来显示已连接的账号。",
              "自上次检查以来的每封新邮件，只读取发件人和标签（不读取主题或正文），用来判断它是否来自支持的航空公司或酒店：美国航空、达美、美联航、西南航空、阿拉斯加航空、捷蓝航空、万豪、希尔顿、凯悦和洲际（IHG）。",
              "只下载这些发件人邮件的完整内容，并跳过垃圾邮件、已删除邮件、草稿和已发送邮件。首次连接时，会搜索过去一年内来自这些发件人的邮件（最多 300 封）。其他邮件一律不会被下载或保存。",
            ],
          },
          "本站保存的内容：",
          {
            list: [
              "从这些邮件中读出的航班和酒店，加入你的行程。",
              "每封已下载邮件的发件人、主题、日期和 Gmail 邮件 ID，邮件的 HTML 和文本（不保存附件），以及其中的预订标记。HTML 和文本保留 90 天，以便修复读取问题后重新读取，之后自动删除。发件人、主题、日期和这封邮件的处理结果会保留在“行程”页的邮件记录中。",
              "Google 为你的账号签发的刷新令牌，经 AES-256-GCM 加密；密钥只存在于本站服务器的设置中，从不存入数据库。保存它的数据表无法通过本站的公开 API 访问。",
              "上次检查的时间，以及一个书签（Gmail 的 history id），让下次检查只读取更新的邮件。",
            ],
          },
          "邮件由本站自己的代码读取，不经过任何 AI 服务，也没有任何人阅读。",
        ],
      },
      {
        id: "use",
        title: "数据的用途",
        blocks: [
          "你的数据只用于为你提供本站服务：向你本人展示你的行程、日程、比赛、天气和设置。",
          "本站绝不出售你的数据，绝不将其用于广告或建立你的个人画像，也绝不用它训练 AI 模型。（发送到 Gemini 免费层的赛前直播稿，Google 可能如何使用，见下文。）",
          "每个人的数据只有本人能读取，由数据库的行级安全策略（row-level security）保证。",
        ],
      },
      {
        id: "sharing",
        title: "还有谁会处理这些数据",
        blocks: [
          "除以下代本站运行服务的机构外，你的数据不会与任何人共享：",
          {
            list: [
              "Supabase：存放数据库并提供登录服务（位于美国）。",
              "Vercel：托管本站并运行服务器代码（位于美国）。",
              "Google：在你连接 Gmail 时提供 Gmail API。",
              "AI 服务商：仅在你主动生成赛前直播稿时使用，即 Google 的 Gemini API（默认）或 Anthropic 的 Claude（如果本站设置为使用它）。发送的内容是这场比赛、按你所在时区的开球时间、本站的公开数据、阵容、伤病和交易信息，以及你为这份稿件选择的选项和填写的一手补充信息。稿件写好后，它的正文和本站数据会再次发送给 Google 的 Gemini API 做事实核查，本站数据无法核实的说法（可能包括你的一手补充信息）会交给带 Google 搜索（Grounding with Google Search）的 Gemini 联网核实。你的 Gmail 数据、预订邮件、行程、日程和个人资料绝不会发送给 AI 服务商。",
              "赛后采访的问题和译文也由 Google 的 Gemini API 写出，仅在你打开赛后采访页时使用。生成问题时发送的是 ESPN 的实时比分、技术统计和比赛过程、你勾选的球员、场边笔记和采访风格；翻译时发送的是你粘贴或录下的回答（转写时发送录音本身）。",
              "本站使用 Gemini 的免费层。根据 [Google 对免费层的条款](https://aistudio.google.com/docs/terms#data-use-unpaid)，Google 可能用发送的内容（包括你的一手补充信息、场边笔记和要翻译的回答）改进其产品，并可能由人工审核员阅读。直播稿表单和赛后采访页都有提示；请不要在其中填写敏感、机密或个人信息。",
              "公开数据源，例如 ESPN、Open-Meteo 和美国国家气象局。服务器从这些来源获取公开的体育数据和天气。查询天气时只发送地名和坐标（例如你所在的城市或球馆），不包含任何能识别你身份的信息。",
            ],
          },
          "如法律要求，数据也可能被依法披露。",
        ],
      },
      {
        id: "google",
        title: "Google API 服务用户数据政策",
        blocks: [
          `The app's use and transfer of information received from Google APIs to any other app will adhere to the [Google API Services User Data Policy](${GOOGLE_USER_DATA_POLICY}), including the Limited Use requirements.`,
          `即：本应用对从 Google API 获得的信息的使用，以及向任何其他应用的传输，都将遵守 [Google API 服务用户数据政策](${GOOGLE_USER_DATA_POLICY})，包括其中的“有限使用”（Limited Use）要求。`,
          "具体到你的 Gmail 数据：",
          {
            list: [
              "只用于找出你的航班和酒店预订并显示在你的行程中，这是一项你能看到、也能随时关闭的功能。",
              "不会传输给任何其他人，除非是提供这项功能所必需（即上文的托管服务）、为遵守法律，或经你同意。",
              "不会用于任何形式的广告（包括再营销和个性化广告），不会出售，也不会用于训练 AI 模型。",
              "没有任何人会阅读这些数据，除非你就某封邮件寻求帮助并同意让人查看，或出于安全需要（例如调查滥用行为）或为遵守法律。",
            ],
          },
        ],
      },
      {
        id: "retention",
        title: "保存期限与删除",
        blocks: [
          {
            list: [
              "账号存续期间，你的账号数据会一直保存。",
              "在“行程”页点“断开连接”，会立即撤销本站在 Google 的访问权限，并删除保存的令牌和连接记录，此后不再读取任何邮件。已导入的航班、酒店和邮件记录会保留，直到你删除它们。你也可以在 [Google 账号](https://myaccount.google.com/connections) 中移除本站的访问权限，之后本站将无法再读取你的邮件。",
              "你可以随时在“行程”页删除任何行程、航班或酒店；删除行程会一并删除其中的航班和酒店。",
              "已导入邮件的 HTML 和文本在读取 90 天后自动删除。",
              "如需删除账号，请联系邀请你的人。删除账号会删除与之相关的所有数据：个人资料、日程、比赛、行程、航班、酒店、社交账号、赛前直播稿、赛后采访、已导入的邮件以及 Gmail 连接。对方也可以只删除你的邮件记录，或把你的邮箱从邀请名单中移除。",
            ],
          },
        ],
      },
      {
        id: "security",
        title: "安全",
        blocks: [
          "本站只通过 HTTPS 提供服务。数据库将你的数据的访问权限限定在你自己的账号内，Gmail 令牌按上文所述加密。没有任何系统是绝对安全的，但本站的设计原则是只保存必需的最少数据。",
        ],
      },
      {
        id: "changes",
        title: "政策变更",
        blocks: [
          "本政策如有变更，新版本会发布在本页并更新日期。若变更涉及以新的方式使用你的数据，会在生效前告知。",
          "另请参阅[使用条款](/zh/terms)。",
        ],
      },
    ],
  },
};
