import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { intlLocale } from "@/i18n/config";
import { getLocale, getT } from "@/i18n/server";
import { LEGAL_UPDATED, type LegalBlock, type LegalDocument } from "../types";
import { dateTimeFormat } from "@/lib/intl";

const LINK = /\[([^\]]+)\]\(([^)\s]+)\)/g;
const linkStyle =
  "font-medium text-court-400 underline decoration-court-400/40 underline-offset-2 hover:decoration-current";

/** Text with `[label](href)` links: other sites open in a new tab, this site's pages in place. */
function RichText({ text }: { text: string }) {
  const parts: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINK)) {
    const [whole, label, href] = match;
    parts.push(text.slice(last, match.index));
    parts.push(
      href.startsWith("/") ? (
        <Link key={match.index} href={href} className={linkStyle}>
          {label}
        </Link>
      ) : (
        <a key={match.index} href={href} target="_blank" rel="noopener noreferrer" className={linkStyle}>
          {label}
        </a>
      ),
    );
    last = match.index + whole.length;
  }
  parts.push(text.slice(last));
  return <>{parts}</>;
}

function Block({ block }: { block: LegalBlock }) {
  if (typeof block === "string") {
    return (
      <p className="text-pretty">
        <RichText text={block} />
      </p>
    );
  }
  return (
    <ul className="grid list-disc gap-2 pl-5 marker:text-white/35">
      {block.list.map((item) => (
        <li key={item} className="pl-1 text-pretty">
          <RichText text={item} />
        </li>
      ))}
    </ul>
  );
}

/** A privacy policy or terms page: title, date, intro, then numbered sections with anchors. */
export async function LegalDocumentView({ title, doc }: { title: string; doc: LegalDocument }) {
  const [t, locale] = await Promise.all([getT(), getLocale()]);
  const updated = dateTimeFormat(intlLocale[locale], { dateStyle: "long", timeZone: "UTC" }).format(
    new Date(`${LEGAL_UPDATED}T00:00:00Z`),
  );
  return (
    <article className="mx-auto w-full max-w-3xl">
      <header className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-balance sm:text-4xl">{title}</h1>
        <p className="mt-2 text-sm text-white/50">{t("legal.updated", { date: updated })}</p>
        <p className="mt-4 text-lg text-pretty text-white/70">{doc.intro}</p>
      </header>
      <Card className="grid gap-8 leading-relaxed text-white/75 sm:p-8">
        {doc.sections.map((section, i) => (
          <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-6">
            <h2
              id={`${section.id}-title`}
              className="mb-3 flex items-baseline gap-2.5 text-lg font-semibold text-white"
            >
              <span className="text-sm font-semibold text-gold-400 tabular-nums">{i + 1}.</span>
              {section.title}
            </h2>
            <div className="grid gap-3">
              {section.blocks.map((block, j) => (
                <Block key={j} block={block} />
              ))}
            </div>
          </section>
        ))}
      </Card>
    </article>
  );
}
