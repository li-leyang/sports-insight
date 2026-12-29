import "server-only";

import { z } from "zod";

/** Read-only Gmail: the narrowest scope that can read a message's content. */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

/**
 * Google's endpoints. GOOGLE_MOCK_URL points them all at a stand-in server, for the end-to-end tests only.
 */
export function googleUrls() {
  const mock = process.env.GOOGLE_MOCK_URL?.replace(/\/$/, "");
  return {
    auth: mock ? `${mock}/o/oauth2/v2/auth` : "https://accounts.google.com/o/oauth2/v2/auth",
    token: mock ? `${mock}/token` : "https://oauth2.googleapis.com/token",
    revoke: mock ? `${mock}/revoke` : "https://oauth2.googleapis.com/revoke",
    gmail: mock ? `${mock}/gmail/v1` : "https://gmail.googleapis.com/gmail/v1",
  };
}

export interface GoogleClient {
  clientId: string;
  clientSecret: string;
}

/** The OAuth client from GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET, or undefined when not set up. */
export function googleClient(): GoogleClient | undefined {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : undefined;
}

/** Google's consent page. `prompt=consent` makes Google return a refresh token every time. */
export function consentUrl(client: GoogleClient, redirectUri: string, state: string, loginHint?: string): string {
  const params = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  if (loginHint) params.set("login_hint", loginHint);
  return `${googleUrls().auth}?${params}`;
}

/** Google said the grant is gone (revoked, expired, password changed): the person must connect again. */
export class GoogleGrantError extends Error {}

const tokenSchema = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  scope: z.string().optional(),
  expires_in: z.number().optional(),
});

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch(googleUrls().token, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const json: unknown = await res.json().catch(() => ({}));
  if (!res.ok) {
    const error = z.object({ error: z.string() }).safeParse(json);
    if (error.success && error.data.error === "invalid_grant") throw new GoogleGrantError("invalid_grant");
    throw new Error(`Google token request failed: ${res.status} ${error.success ? error.data.error : ""}`.trim());
  }
  return tokenSchema.parse(json);
}

export function exchangeCode(client: GoogleClient, code: string, redirectUri: string) {
  return tokenRequest({
    code,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    redirect_uri: redirectUri,
    grant_type: "authorization_code",
  });
}

export async function accessToken(client: GoogleClient, refreshToken: string): Promise<string> {
  const t = await tokenRequest({
    refresh_token: refreshToken,
    client_id: client.clientId,
    client_secret: client.clientSecret,
    grant_type: "refresh_token",
  });
  return t.access_token;
}

/** Revokes the grant at Google. A token that is already invalid counts as revoked. */
export async function revokeToken(token: string): Promise<void> {
  const res = await fetch(googleUrls().revoke, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ token }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok && res.status !== 400) throw new Error(`Google revoke failed: ${res.status}`);
}
