import { timingSafeEqual } from "node:crypto";
import { after, NextResponse, type NextRequest } from "next/server";
import { callbackUrl, OAUTH_COOKIE, readOAuthCookie, tripsUrl } from "@/features/travel-import/gmail/link";
import { gmailSetup, saveGmailLink, syncUser } from "@/features/travel-import/gmail/sync";
import { defaultLocale } from "@/i18n/config";
import { getAllowedUser } from "@/lib/auth";
import { exchangeCode, GMAIL_SCOPE } from "@/lib/google/oauth";

// The first sync (the last year of booking emails) starts here, after the redirect is sent.
export const maxDuration = 60;

const sameState = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Google sends the person back here with a one-time code, which becomes the saved (encrypted) refresh token. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const saved = readOAuthCookie(request.cookies.get(OAUTH_COOKIE)?.value);
  const origin = request.nextUrl.origin;
  const locale = saved?.locale ?? defaultLocale;
  const done = (outcome: Parameters<typeof tripsUrl>[2]) => {
    const response = NextResponse.redirect(tripsUrl(origin, locale, outcome));
    response.cookies.delete({ name: OAUTH_COOKIE, path: "/api/travel/gmail" });
    return response;
  };

  const [user, setup] = await Promise.all([getAllowedUser(), Promise.resolve(gmailSetup())]);
  const state = params.get("state") ?? "";
  if (!user || !setup || !saved || !sameState(state, saved.state)) return done("failed");
  if (params.get("error")) return done("denied");
  const code = params.get("code");
  if (!code) return done("failed");

  try {
    const tokens = await exchangeCode(setup.client, code, callbackUrl(origin));
    // Google lets people untick scopes on the consent page; without Gmail read access there is nothing to sync.
    if (!tokens.scope?.split(" ").includes(GMAIL_SCOPE)) return done("scope");
    if (!tokens.refresh_token) return done("failed");
    await saveGmailLink(setup, user.id, tokens.refresh_token);
  } catch (e) {
    console.error(`Linking Gmail failed: ${(e as Error).message}`);
    return done("failed");
  }
  after(() => syncUser(setup, user.id).catch((e) => console.error(`First Gmail sync failed: ${e.message}`)));
  return done("connected");
}
