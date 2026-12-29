/**
 * Checks the parsers against your own booking emails, kept only on your machine.
 * Save emails as .eml files (Gmail: ⋮ > Download message) into tests/fixtures/travel-emails/private/
 * (ignored by git) and run `npm run test:emails`. Each must import at least one flight or stay; a name with
 * "not-travel" in it must not. Prints what each one read, so you can compare with the email.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { fromRawEmail } from "@/features/travel-import/message";
import { parseMessage } from "@/features/travel-import/parse";

const dir = "tests/fixtures/travel-emails/private";
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".eml")) : [];

describe.skipIf(files.length === 0)("your own booking emails", () => {
  test.each(files)("%s", async (file) => {
    const outcome = parseMessage(await fromRawEmail(readFileSync(`${dir}/${file}`), "upload"));
    const lines = outcome.payload.bookings.flatMap((b) => [
      `  booking ${b.key ?? "(no confirmation code)"}${b.cancelled ? " CANCELLED" : ""}`,
      ...b.flights.map(
        (f) => `    ${f.flight_number} ${f.from_airport}-${f.to_airport} ${f.departs_at} > ${f.arrives_at}`,
      ),
      ...b.hotels.map((h) => `    ${h.name}, ${h.address ?? "-"}, ${h.check_in} > ${h.check_out}`),
    ]);
    console.log(
      `${file}: ${outcome.status} by ${outcome.parser} (brand ${outcome.brand ?? "unknown"})\n${lines.join("\n")}`,
    );
    expect(outcome.status).toBe(file.includes("not-travel") ? "not_travel" : "imported");
  });
});
