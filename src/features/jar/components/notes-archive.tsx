"use client";

/**
 * Every note found in my jar, and every note I've left in my partner's,
 * laid out as loose sheets of paper rather than an inbox. Each sheet says
 * who wrote it, when, and (for my own notes) whether it has been found yet.
 * Tapping one rereads it; notes I wrote and that are still waiting can be
 * changed, and any note I wrote can be taken out.
 */
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import type { SpacePerson } from "@/features/auth/people";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useTimeZone } from "@/lib/use-time-zone";
import { deleteNote, jarSnapshot } from "../actions";
import { useJarLive } from "../client/use-jar-live";
import { notesPath, type NotesView } from "../paths";
import type { JarNote, JarSnapshot } from "../types";
import { NoteComposer } from "./note-composer";
import { NoteReader } from "./note-reader";
import { PAPER, PAPER_INK, PAPER_INK_SOFT } from "./paper";

/** A small, steady tilt per note, so the sheets look set down by hand. */
const tilt = (id: string) => ((Number.parseInt(id.slice(0, 2), 16) % 7) - 3) * 0.45;

export function NotesArchive({
  initial,
  view,
  me,
  partner,
  spaceId,
  timeZone: fallbackZone,
}: {
  initial: JarSnapshot | null;
  view: NotesView;
  me: SpacePerson;
  partner: SpacePerson | null;
  spaceId: string;
  timeZone: string | null;
}) {
  const { t, locale } = useI18n();
  const tj = t.jar;
  const timeZone = useTimeZone(fallbackZone);
  const [snapshot, setSnapshot] = useState(initial);
  // Next can re-render this page with new server data without remounting it
  // (navigating back, or after signing in as the other partner): take it.
  const [fromServer, setFromServer] = useState(initial);
  if (initial !== fromServer) {
    setFromServer(initial);
    setSnapshot(initial);
  }
  const [reading, setReading] = useState<JarNote | null>(null);
  const [readerOpen, setReaderOpen] = useState(false);
  const [editing, setEditing] = useState<JarNote | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [removing, setRemoving] = useState<JarNote | null>(null);
  const [busy, setBusy] = useState(false);

  const partnerName = partner ? (partner.name ?? t.together.someone) : t.common.formerMember;
  const myName = me.name ?? t.together.you;
  const name = { name: partnerName };
  const day = (iso: string) => formatDate(iso, locale, "long", timeZone);

  useJarLive(spaceId, async () => {
    const result = await jarSnapshot();
    if (result.ok) setSnapshot(result.data);
  });

  if (!snapshot) {
    return (
      <p role="alert" className="mt-10 max-w-measure text-ink-soft">
        {tj.unavailable}
      </p>
    );
  }

  const notes = view === "found" ? snapshot.found : snapshot.left;
  const replace = (note: JarNote) =>
    setSnapshot((current) =>
      current ? { ...current, left: current.left.map((entry) => (entry.id === note.id ? note : entry)) } : current,
    );

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    const result = await deleteNote(removing.id);
    setBusy(false);
    if (!result.ok) {
      toast.error(interpolate(tj.errors[result.error], name));
      return;
    }
    const id = removing.id;
    setSnapshot((current) =>
      current
        ? {
            ...current,
            left: current.left.filter((entry) => entry.id !== id),
            state: {
              ...current.state,
              theirs: {
                total: Math.max(0, current.state.theirs.total - 1),
                unread: Math.max(0, current.state.theirs.unread - (removing.openedAt ? 0 : 1)),
              },
            },
          }
        : current,
    );
    setRemoving(null);
    toast(tj.toasts.deleted);
  };

  return (
    <>
      <nav aria-label={tj.notes.views.label} className="mt-10">
        <ul className="flex gap-6 sm:gap-8">
          {(["found", "left"] as const).map((key) => {
            const count = key === "found" ? snapshot.found.length : snapshot.left.length;
            return (
              <li key={key}>
                <Link
                  href={notesPath(locale, key)}
                  scroll={false}
                  aria-current={view === key ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-11 items-center gap-2 border-b text-small font-semibold transition-colors duration-200",
                    view === key ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink",
                  )}
                >
                  {tj.notes.views[key]}
                  {count > 0 ? (
                    <span className="text-caption font-medium text-ink-soft numerals-tabular">{count}</span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {notes.length === 0 ? (
        <EmptyState
          className="mt-14"
          title={tj.notes.empty[view].title}
          body={interpolate(tj.notes.empty[view].body, name)}
        />
      ) : (
        <ul className="mt-12 grid grid-cols-1 items-start gap-x-8 gap-y-10 min-[30rem]:grid-cols-2 lg:grid-cols-3">
          {notes.map((note) => {
            const author = note.mine ? myName : partnerName;
            const status =
              view === "found"
                ? interpolate(tj.status.found, { date: day(note.openedAt ?? note.createdAt) })
                : note.openedAt
                  ? interpolate(tj.status.found, { date: day(note.openedAt) })
                  : tj.status.waiting;
            return (
              <li key={note.id} className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setReading(note);
                    setReaderOpen(true);
                  }}
                  className="group relative flex min-h-48 flex-col gap-3 rounded-[3px] p-6 text-left shadow-[0_1px_2px_rgb(60_40_30/0.12),0_12px_28px_-14px_rgb(60_40_30/0.35)] transition-transform duration-300 ease-out hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink motion-reduce:transition-none"
                  style={{ background: PAPER[note.paper].fill, color: PAPER_INK, rotate: `${tilt(note.id)}deg` }}
                >
                  {/* The crease where it was folded. */}
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-x-0 top-1/2 h-px"
                    style={{ background: `linear-gradient(90deg, transparent, ${PAPER[note.paper].shade}, transparent)` }}
                  />
                  <span className="text-caption" style={{ color: PAPER_INK_SOFT }}>
                    {interpolate(tj.reader.from, { name: author })}
                  </span>
                  {note.title ? <span className="font-serif text-subheading leading-snug">{note.title}</span> : null}
                  <span className={cn("font-serif whitespace-pre-line", note.title ? "line-clamp-3" : "line-clamp-5 text-body-lg")}>
                    {note.body}
                  </span>
                  <span className="mt-auto pt-2 text-caption" style={{ color: PAPER_INK_SOFT }}>
                    {interpolate(tj.reader.written, { date: day(note.createdAt) })}
                  </span>
                </button>
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
                  <p className={cn("text-small", note.openedAt ? "text-ink-soft" : "text-ink")}>{status}</p>
                  {note.mine ? (
                    <div className="flex gap-1">
                      {!note.openedAt ? (
                        <Button variant="quiet" size="sm" onClick={() => {
                            setEditing(note);
                            setEditorOpen(true);
                          }}>
                          {tj.actions.edit}
                        </Button>
                      ) : null}
                      <Button variant="quiet" size="sm" onClick={() => setRemoving(note)}>
                        {tj.actions.delete}
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <NoteReader
        note={reading}
        open={readerOpen}
        onOpenChange={setReaderOpen}
        authorName={reading?.mine ? myName : partnerName}
        authorInk={reading?.mine ? me.ink : (partner?.ink ?? (me.ink === 1 ? 2 : 1))}
        recipientName={reading?.mine ? partnerName : myName}
        timeZone={timeZone}
      />
      <NoteComposer
        open={editorOpen}
        onOpenChange={setEditorOpen}
        partnerName={partnerName}
        editing={editing}
        onSaved={(note) => {
          replace(note);
          toast(tj.toasts.saved);
        }}
      />
      <Dialog open={removing !== null} onOpenChange={(open) => (open || busy ? undefined : setRemoving(null))}>
        <DialogContent
          title={tj.actions.confirm.title}
          description={interpolate(removing?.openedAt ? tj.actions.confirm.found : tj.actions.confirm.waiting, name)}
        >
          <DialogActions>
            <Button variant="secondary" onClick={() => setRemoving(null)} disabled={busy}>
              {tj.actions.confirm.cancel}
            </Button>
            <Button variant="danger" onClick={() => void remove()} disabled={busy}>
              {tj.actions.confirm.confirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </>
  );
}
