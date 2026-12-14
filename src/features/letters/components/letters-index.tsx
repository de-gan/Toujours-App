"use client";

/**
 * The letterbox: letters for you, letters from you, and drafts.
 *
 * Letters waiting to be opened are envelopes, the one bold element of the
 * page. Everything already read, sent or in progress is a quiet list.
 * What each person can see was decided by RLS on the server; this only
 * arranges it.
 */
import Link from "next/link";
import { PenLine } from "lucide-react";
import { Byline } from "@/components/brand/partner-ink";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import type { SpacePerson } from "@/features/auth/people";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useTimeZone } from "@/lib/use-time-zone";
import { categoryLabel, formatDay, letterLabel } from "../format";
import { letterPath, lettersPath, newLetterPath, type LettersView } from "../paths";
import type { LetterSummary } from "../types";
import { Envelope } from "./envelope";

type People = { me: SpacePerson; partner: SpacePerson | null };

const byPublishDesc = (a: LetterSummary, b: LetterSummary) => Date.parse(b.publishAt) - Date.parse(a.publishAt);

export function LettersIndex({
  letters,
  view,
  people,
  timeZone: fallbackZone,
}: {
  letters: LetterSummary[];
  view: LettersView;
  people: People;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tl = t.letters;
  const timeZone = useTimeZone(fallbackZone);
  // Letters received with no partner now were written by someone who has left.
  const partnerName = people.partner ? (people.partner.name ?? tl.state.someone) : t.common.formerMember;
  const day = (iso: string) => formatDay(iso, locale, timeZone);

  const received = letters.filter((letter) => !letter.mine);
  const waiting = received
    .filter((letter) => letter.phase === "locked" || !letter.readAt)
    .sort((a, b) => {
      // Readable first (newest), then locked ones by the day they open.
      if ((a.phase === "locked") !== (b.phase === "locked")) return a.phase === "locked" ? 1 : -1;
      return a.phase === "locked"
        ? Date.parse(a.unlockAt ?? a.publishAt) - Date.parse(b.unlockAt ?? b.publishAt)
        : byPublishDesc(a, b);
    });
  const read = received.filter((letter) => letter.phase !== "locked" && letter.readAt).sort(byPublishDesc);
  const sent = letters.filter((letter) => letter.mine && letter.phase !== "draft");
  const onTheWay = sent
    .filter((letter) => letter.phase === "scheduled")
    .sort((a, b) => Date.parse(a.publishAt) - Date.parse(b.publishAt));
  const delivered = sent.filter((letter) => letter.phase !== "scheduled").sort(byPublishDesc);
  const drafts = letters
    .filter((letter) => letter.mine && letter.phase === "draft")
    .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));

  const counts: Record<LettersView, number> = {
    received: waiting.filter((letter) => letter.phase !== "locked").length,
    sent: onTheWay.length,
    drafts: drafts.length,
  };

  const write = (
    <Button asChild>
      <Link href={newLetterPath(locale)}>
        <PenLine aria-hidden strokeWidth={1.5} />
        {tl.write}
      </Link>
    </Button>
  );

  /** Status line for a letter the viewer sent. */
  const sentStatus = (letter: LetterSummary) => {
    if (letter.phase === "scheduled") return interpolate(tl.state.arrives, { date: day(letter.publishAt) });
    if (letter.phase === "locked" && letter.unlockAt)
      return interpolate(tl.state.opens, { date: day(letter.unlockAt) });
    return letter.readAt ? interpolate(tl.state.opened, { date: day(letter.readAt) }) : tl.state.notOpened;
  };

  return (
    <>
      <nav aria-label={tl.views.label} className="mt-6 flex flex-wrap items-center justify-between gap-x-8 gap-y-6 sm:mt-8">
        <ul className="flex gap-6 sm:gap-8">
          {(["received", "sent", "drafts"] as const).map((key) => (
            <li key={key}>
              <Link
                href={lettersPath(locale, key)}
                scroll={false}
                aria-current={view === key ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center gap-2 border-b text-small font-semibold transition-colors duration-200",
                  view === key ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink",
                )}
              >
                {tl.views[key]}
                {counts[key] > 0 ? (
                  <span className="text-caption font-medium text-ink-soft numerals-tabular">{counts[key]}</span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
        {write}
      </nav>

      {view === "received" ? (
        waiting.length + read.length === 0 ? (
          <Section>
            <EmptyState
              title={tl.empty.received.title}
              body={interpolate(tl.empty.received.body, { name: partnerName })}
            />
          </Section>
        ) : (
          <>
            {waiting.length ? (
              <Section aria-labelledby="letters-waiting">
                <h2 id="letters-waiting" className="type-label text-ink-soft">
                  {tl.groups.waiting}
                </h2>
                <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  {waiting.map((letter) => {
                    const locked = letter.phase === "locked";
                    const occasion = categoryLabel(tl, letter.type, letter.category);
                    const status = locked
                      ? interpolate(tl.state.opens, {
                          date: day(letter.unlockAt ?? letter.publishAt),
                        })
                      : letter.type === "open_when"
                        ? tl.state.sealed
                        : tl.state.unread;
                    return (
                      <li key={letter.id}>
                        <Link
                          href={letterPath(locale, letter.id)}
                          className="group block rounded-media transition-transform duration-300 ease-out-soft hover:-translate-y-0.5"
                        >
                          <Envelope
                            from={interpolate(tl.state.from, {
                              name: partnerName,
                            })}
                            ink={people.partner?.ink ?? 2}
                            title={
                              letter.type === "open_when" ? (occasion ?? tl.types.open_when) : letterLabel(tl, letter)
                            }
                            status={status}
                            sealLabel={tl.state.sealed}
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            ) : null}
            {read.length ? (
              <Section aria-labelledby="letters-read">
                <h2 id="letters-read" className="type-label text-ink-soft">
                  {tl.groups.read}
                </h2>
                <LetterList
                  letters={read}
                  title={(letter) => letterLabel(tl, letter)}
                  meta={(letter) => (
                    <>
                      <Byline ink={people.partner?.ink ?? 2}>
                        {interpolate(tl.state.from, { name: partnerName })}
                      </Byline>
                      <span>{day(letter.publishAt)}</span>
                    </>
                  )}
                />
              </Section>
            ) : null}
          </>
        )
      ) : null}

      {view === "sent" ? (
        sent.length === 0 ? (
          <Section>
            <EmptyState title={tl.empty.sent.title} body={tl.empty.sent.body} />
          </Section>
        ) : (
          <>
            {onTheWay.length ? (
              <Section aria-labelledby="letters-on-the-way">
                <h2 id="letters-on-the-way" className="type-label text-ink-soft">
                  {tl.groups.onTheWay}
                </h2>
                <LetterList
                  letters={onTheWay}
                  title={(letter) => letterLabel(tl, letter)}
                  meta={(letter) => <span className="text-gold-text">{sentStatus(letter)}</span>}
                />
              </Section>
            ) : null}
            {delivered.length ? (
              <Section aria-labelledby="letters-delivered">
                <h2 id="letters-delivered" className="type-label text-ink-soft">
                  {tl.groups.delivered}
                </h2>
                <LetterList
                  letters={delivered}
                  title={(letter) => letterLabel(tl, letter)}
                  meta={(letter) => (
                    <>
                      <span>{day(letter.publishAt)}</span>
                      <span className={letter.phase === "locked" ? "text-gold-text" : undefined}>
                        {sentStatus(letter)}
                      </span>
                    </>
                  )}
                />
              </Section>
            ) : null}
          </>
        )
      ) : null}

      {view === "drafts" ? (
        drafts.length === 0 ? (
          <Section>
            <EmptyState title={tl.empty.drafts.title} body={tl.empty.drafts.body} />
          </Section>
        ) : (
          <Section>
            <LetterList
              letters={drafts}
              draft
              title={(letter) => letterLabel(tl, letter)}
              meta={(letter) => (
                <>
                  <span>{tl.state.draft}</span>
                  <span>{t.letters.types[letter.type]}</span>
                  <span>{day(letter.updatedAt)}</span>
                </>
              )}
            />
          </Section>
        )
      ) : null}
    </>
  );
}

function LetterList({
  letters,
  title,
  meta,
  draft = false,
}: {
  letters: LetterSummary[];
  title: (letter: LetterSummary) => string;
  meta: (letter: LetterSummary) => React.ReactNode;
  draft?: boolean;
}) {
  const { locale } = useI18n();
  return (
    <ul className="mt-4 flex max-w-content flex-col">
      {letters.map((letter) => (
        <li key={letter.id} className="border-b border-line last:border-b-0">
          <Link
            href={letterPath(locale, letter.id)}
            className="group flex min-h-16 flex-col justify-center gap-1.5 py-4 transition-colors duration-200"
          >
            <span
              className={cn(
                "font-serif text-subheading text-ink underline-offset-4 decoration-1 group-hover:underline",
                draft && "italic text-ink-soft",
              )}
            >
              {title(letter)}
            </span>
            <span className="flex flex-wrap gap-x-4 gap-y-1 text-caption text-ink-soft numerals-tabular">
              {meta(letter)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
