"use client";

/**
 * The two jars, side by side on a shelf at the top of the Letters page.
 *
 * - My jar holds the notes my partner wrote for me. Opening it takes one out
 *   at random (unread first): the lid lifts, a note rises, and it opens in
 *   the reader. What's inside is known here only as a count and colours.
 * - My partner's jar holds the notes I wrote for them. Tapping it opens the
 *   composer; a saved note drops in.
 * - Changes made elsewhere (my partner writing, finding or removing a note)
 *   arrive live (useJarLive) and refresh both jars.
 */
import Link from "next/link";
import { PenLine } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { useState } from "react";
import { toast } from "sonner";
import { Sparkle } from "@/components/brand/ornament";
import { Section } from "@/components/layout/container";
import { NotedHeading } from "@/components/layout/noted-heading";
import { Button } from "@/components/ui/button";
import type { SpacePerson } from "@/features/auth/people";
import { useI18n } from "@/i18n/client";
import { interpolate, plural } from "@/i18n/format";
import { haptic } from "@/lib/native/haptics";
import { useTimeZone } from "@/lib/use-time-zone";
import { drawNote, jarSnapshot } from "../actions";
import { useJarLive } from "../client/use-jar-live";
import type { Paper } from "../constants";
import { notesPath } from "../paths";
import type { JarNote, JarSnapshot } from "../types";
import { Jar } from "./jar";
import { NoteComposer } from "./note-composer";
import { NoteReader } from "./note-reader";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
const seedOf = (id: string) => Number.parseInt(id.replace(/-/g, "").slice(0, 8), 16) || 1;

export function NoteJars({
  initial,
  me,
  partner,
  spaceId,
  timeZone: fallbackZone,
}: {
  initial: JarSnapshot | null;
  me: SpacePerson;
  partner: SpacePerson | null;
  spaceId: string;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tj = t.jar;
  const reduce = useReducedMotion();
  const timeZone = useTimeZone(fallbackZone);
  const [snapshot, setSnapshot] = useState(initial);
  // Next can re-render this page with new server data without remounting it
  // (navigating back, or after signing in as the other partner): take it.
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setSnapshot(initial);
  }
  const [opening, setOpening] = useState(false);
  const [risingPaper, setRisingPaper] = useState<Paper | null>(null);
  const [reading, setReading] = useState<JarNote | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [composerOpen, setComposerOpen] = useState(false);
  const [drop, setDrop] = useState<{ key: number; paper: Paper }>({ key: 0, paper: "cream" });

  const partnerName = partner?.name ?? t.together.someone;
  const myName = me.name ?? t.together.you;

  useJarLive(spaceId, async () => {
    const result = await jarSnapshot();
    if (!result.ok) return;
    setSnapshot((current) => {
      if (current && result.data.state.mine.total > current.state.mine.total) toast(tj.toasts.arrived);
      return result.data;
    });
  });

  if (!partner) {
    return (
      <Section aria-labelledby="jars-title">
        <JarsHeading />
        <p className="mt-6 max-w-measure text-ink-soft">{tj.noPartner}</p>
      </Section>
    );
  }
  if (!snapshot) {
    return (
      <Section aria-labelledby="jars-title">
        <JarsHeading />
        <p role="alert" className="mt-6 max-w-measure text-ink-soft">
          {tj.unavailable}
        </p>
      </Section>
    );
  }

  const { state, found, left } = snapshot;
  const name = { name: partnerName };

  /** Takes a note out of my jar: the animation and the draw run together. */
  const draw = async () => {
    if (opening || state.mine.total === 0) return;
    setRisingPaper(null);
    setOpening(true);
    // The lid lifts while the note is chosen; it never opens faster than it looks.
    const [result] = await Promise.all([drawNote(), wait(reduce ? 0 : 550)]);
    if (!result.ok) {
      setOpening(false);
      toast.error(interpolate(tj.errors[result.error], name));
      if (result.error === "empty") {
        const fresh = await jarSnapshot();
        if (fresh.ok) setSnapshot(fresh.data);
      }
      return;
    }
    const note = result.data;
    haptic("soft");
    setRisingPaper(note.paper);
    await wait(reduce ? 150 : 650);
    setReading(note);
    setReaderOpen(true);
    setOpening(false);
    setSnapshot((current) => {
      if (!current) return current;
      const firstTime = !current.found.some((entry) => entry.id === note.id);
      return {
        ...current,
        state: firstTime
          ? { ...current.state, mine: { ...current.state.mine, unread: Math.max(0, current.state.mine.unread - 1) } }
          : current.state,
        found: [note, ...current.found.filter((entry) => entry.id !== note.id)],
      };
    });
  };

  const another = async () => {
    setReaderOpen(false);
    await wait(reduce ? 50 : 450);
    await draw();
  };

  const onSaved = (note: JarNote) => {
    setSnapshot((current) =>
      current
        ? {
            ...current,
            state: {
              ...current.state,
              theirs: { total: current.state.theirs.total + 1, unread: current.state.theirs.unread + 1 },
            },
            left: [note, ...current.left],
          }
        : current,
    );
    setDrop((current) => ({ key: current.key + 1, paper: note.paper }));
    toast(interpolate(tj.toasts.left, name));
  };

  const mineStatus =
    state.mine.total === 0
      ? interpolate(tj.mine.empty, name)
      : state.mine.unread > 0
        ? plural(tj.mine.waiting, state.mine.unread, locale)
        : plural(tj.mine.allRead, state.mine.total, locale);
  const theirsStatus =
    state.theirs.total === 0
      ? interpolate(tj.theirs.empty, name)
      : [
          plural(tj.theirs.count, state.theirs.total, locale),
          state.theirs.unread > 0 ? plural(tj.theirs.notFound, state.theirs.unread, locale) : tj.theirs.allFound,
        ].join(" · ");
  const theirsPapers = left.map((note) => note.paper).reverse();

  return (
    <Section aria-labelledby="jars-title">
      <JarsHeading />
      <div className="relative -mt-5">
        {/* The shelf they stand on. */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-[calc(min(15rem,(100vw-3rem)/2-1rem)*1.65-0.75rem)] hidden h-3 rounded-full sm:block"
          style={{
            background:
              "linear-gradient(180deg, color-mix(in oklab, var(--color-gold) 40%, transparent), color-mix(in oklab, var(--color-gold) 12%, transparent))",
          }}
        />
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-12">
          <li className="flex flex-col items-center gap-5 text-center">
            <Jar
              papers={state.mine.papers}
              ink={me.ink}
              glow={state.mine.unread > 0}
              opening={opening}
              risingPaper={risingPaper}
              seed={seedOf(me.id)}
              label={`${tj.mine.open}. ${mineStatus}`}
              disabled={state.mine.total === 0}
              busy={opening}
              onClick={() => void draw()}
            />
            <div className="flex flex-col items-center gap-1.5">
              <h3 className="font-serif text-subheading text-ink">{tj.mine.label}</h3>
              <p className="text-caption text-ink-soft">{interpolate(tj.mine.from, name)}</p>
              <p className="max-w-[18rem] text-small text-ink" aria-live="polite">
                {opening ? tj.mine.opening : mineStatus}
              </p>
              {found.length ? (
                <Link
                  href={notesPath(locale, "found")}
                  className="mt-1 inline-flex min-h-11 items-center text-small font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                >
                  {tj.archive.found} · {found.length}
                </Link>
              ) : null}
            </div>
          </li>
          <li className="flex flex-col items-center gap-5 text-center">
            <Jar
              papers={theirsPapers}
              ink={partner.ink}
              glow={false}
              dropKey={drop.key}
              dropPaper={drop.paper}
              seed={seedOf(partner.id)}
              label={`${interpolate(tj.composer.title, name)}. ${theirsStatus}`}
              onClick={() => setComposerOpen(true)}
            />
            <div className="flex flex-col items-center gap-1.5">
              <h3 className="font-serif text-subheading text-ink">{interpolate(tj.theirs.label, name)}</h3>
              <p className="text-caption text-ink-soft">{interpolate(tj.theirs.for, name)}</p>
              <p className="max-w-[18rem] text-small text-ink">{theirsStatus}</p>
              <div className="mt-2 flex flex-col items-center gap-1">
                <Button size="sm" onClick={() => setComposerOpen(true)}>
                  <PenLine aria-hidden strokeWidth={1.5} />
                  {tj.write}
                </Button>
                {left.length ? (
                  <Link
                    href={notesPath(locale, "left")}
                    className="inline-flex min-h-11 items-center text-small font-medium text-ink-soft underline-offset-4 hover:text-ink hover:underline"
                  >
                    {tj.archive.left} · {left.length}
                  </Link>
                ) : null}
              </div>
            </div>
          </li>
        </ul>
      </div>

      <NoteReader
        note={reading}
        open={readerOpen}
        onOpenChange={setReaderOpen}
        authorName={partnerName}
        authorInk={partner.ink}
        recipientName={myName}
        timeZone={timeZone}
        onAnother={state.mine.total > 1 ? () => void another() : undefined}
      />
      <NoteComposer
        open={composerOpen}
        onOpenChange={setComposerOpen}
        partnerName={partnerName}
        editing={null}
        onSaved={onSaved}
      />
    </Section>
  );
}

function JarsHeading() {
  const { t } = useI18n();
  return (
    <NotedHeading as="h2" id="jars-title" className="type-heading text-ink" note={t.jar.intro}>
      <Sparkle className="size-[0.4em] text-gold" />
      {t.jar.title}
    </NotedHeading>
  );
}
