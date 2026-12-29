import { randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { callbackUrl, OAUTH_COOKIE } from "@/features/travel-import/gmail/link";
import { gmailSetup } from "@/features/travel-import/gmail/sync";
import { defaultLocale, hasLocale } from "@/i18n/config";
import { getAllowedUser } from "@/lib/auth";
import { consentUrl } from "@/lib/google/oauth";

/** "Connect Gmail": sends the signed-in person to Google's consent page for read-only Gmail. */
export async function GET(request: NextRequest) {
  const param = request.nextUrl.searchParams.get("locale") ?? undefined;
  const locale = hasLocale(param) ? param : defaultLocale;
  const user = await getAllowedUser();
  if (!user) return NextResponse.redirect(new URL(`/${locale}/login?next=/${locale}/trips`, request.url));
  const setup = gmailSetup();
  if (!setup) return NextResponse.redirect(new URL(`/${locale}/trips?gmail=failed`, request.url));

  const state = randomBytes(24).toString("base64url");
  const response = NextResponse.redirect(
    consentUrl(setup.client, callbackUrl(request.nextUrl.origin), state, user.email),
  );
  response.cookies.set(OAUTH_COOKIE, `${state}.${locale}`, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:",
    sameSite: "lax",
    path: "/api/travel/gmail",
    maxAge: 600,
  });
  return response;
}
