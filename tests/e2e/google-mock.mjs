/**
 * A stand-in for Google's OAuth and Gmail APIs, for the end-to-end tests (the app reaches it through
 * GOOGLE_MOCK_URL). One test mailbox, filled with the fixture emails the tests ask for:
 *   POST /_test/reset                  empty mailbox, forget tokens
 *   POST /_test/mail {"files": [...]}  deliver fixture emails (tests/fixtures/travel-emails), each a new message
 *   GET  /_test/state                  what was revoked, how many messages
 * Run: node tests/e2e/google-mock.mjs [port]
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const port = Number(process.argv[2] ?? process.env.GOOGLE_MOCK_PORT ?? 3299);
const EMAIL = "e2e.traveler@gmail.test";
const REFRESH = "mock-refresh-token";
const ACCESS = "mock-access-token";
const SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

let state;
function reset() {
  state = { history: 1000, messages: [], gone: [], revoked: [], refreshValid: true };
}
reset();

const json = (res, status, body) => {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
};

async function body(req) {
  let data = "";
  for await (const chunk of req) data += chunk;
  return data;
}

function fromHeader(raw) {
  return /^From:\s*(.+)$/m.exec(raw)?.[1]?.trim() ?? "";
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const path = url.pathname;
  try {
    if (path === "/_test/health") return json(res, 200, { ok: true });
    if (path === "/_test/reset") return (reset(), json(res, 200, { ok: true }));
    if (path === "/_test/state") return json(res, 200, { revoked: state.revoked, messages: state.messages.length });
    if (path === "/_test/expire") return ((state.refreshValid = false), json(res, 200, { ok: true }));
    // A message Gmail's history lists but that is gone when read, like a draft it replaced or mail deleted since.
    if (path === "/_test/gone" && req.method === "POST") {
      state.history += 1;
      state.gone.push({ id: `gone${state.history}`, historyId: state.history });
      return json(res, 200, { ok: true, history: state.history });
    }
    if (path === "/_test/mail" && req.method === "POST") {
      const { files } = JSON.parse(await body(req));
      for (const file of files) {
        const raw = readFileSync(new URL(`../fixtures/travel-emails/${file}`, import.meta.url), "utf8");
        state.history += 1;
        state.messages.push({ id: `m${state.history}`, historyId: state.history, raw, from: fromHeader(raw) });
      }
      return json(res, 200, { ok: true, history: state.history });
    }

    // OAuth: the consent page says yes at once and goes back with a code.
    if (path === "/o/oauth2/v2/auth") {
      const back = new URL(url.searchParams.get("redirect_uri"));
      back.searchParams.set("code", "mock-code");
      back.searchParams.set("state", url.searchParams.get("state") ?? "");
      back.searchParams.set("scope", url.searchParams.get("scope") ?? "");
      res.writeHead(302, { location: back.toString() });
      return res.end();
    }
    if (path === "/token" && req.method === "POST") {
      const form = new URLSearchParams(await body(req));
      if (form.get("client_id") !== "e2e-client" || form.get("client_secret") !== "e2e-secret") {
        return json(res, 401, { error: "invalid_client" });
      }
      if (form.get("grant_type") === "authorization_code" && form.get("code") === "mock-code") {
        state.refreshValid = true;
        return json(res, 200, { access_token: ACCESS, refresh_token: REFRESH, scope: SCOPE, expires_in: 3599 });
      }
      if (form.get("grant_type") === "refresh_token" && form.get("refresh_token") === REFRESH && state.refreshValid) {
        return json(res, 200, { access_token: ACCESS, scope: SCOPE, expires_in: 3599 });
      }
      return json(res, 400, { error: "invalid_grant" });
    }
    if (path === "/revoke" && req.method === "POST") {
      state.revoked.push(new URLSearchParams(await body(req)).get("token"));
      state.refreshValid = false;
      return json(res, 200, {});
    }

    // Gmail.
    if (path.startsWith("/gmail/v1/users/me/")) {
      if (req.headers.authorization !== `Bearer ${ACCESS}`) return json(res, 401, { error: "unauthenticated" });
      const rest = path.slice("/gmail/v1/users/me/".length);
      if (rest === "profile") return json(res, 200, { emailAddress: EMAIL, historyId: String(state.history) });
      if (rest === "history") {
        const start = Number(url.searchParams.get("startHistoryId"));
        const added = [...state.messages, ...state.gone]
          .filter((m) => m.historyId > start)
          .sort((a, b) => a.historyId - b.historyId);
        return json(res, 200, {
          history: added.map((m) => ({ id: String(m.historyId), messagesAdded: [{ message: { id: m.id } }] })),
          historyId: String(state.history),
        });
      }
      if (rest === "messages") {
        // The sender search: every message from a brand is a match; newest first, like Gmail.
        return json(res, 200, { messages: [...state.messages].reverse().map((m) => ({ id: m.id, threadId: m.id })) });
      }
      const message = state.messages.find((m) => `messages/${m.id}` === rest);
      if (!message) return json(res, 404, { error: "not found" });
      if (url.searchParams.get("format") === "raw") {
        return json(res, 200, { id: message.id, raw: Buffer.from(message.raw).toString("base64url") });
      }
      return json(res, 200, {
        id: message.id,
        labelIds: ["INBOX"],
        payload: { headers: [{ name: "From", value: message.from }] },
      });
    }
    json(res, 404, { error: "not found" });
  } catch (e) {
    json(res, 500, { error: String(e) });
  }
}).listen(port, () => console.log(`Google mock on http://localhost:${port}`));
