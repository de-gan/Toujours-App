"use client";

/**
 * The colouring screen: the sheet takes everything between a thin bar on top
 * and the colours along the bottom, over the app's own navigation.
 */
import { ArrowLeft, Ellipsis, Image as ImageIcon, LocateFixed, Maximize, RotateCcw, Trash2, Undo2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/client";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { readWork, removeWork, saveFills, shareWork, startOver } from "../actions";
import { saveImage } from "../client/save-image";
import { ColoringStore, type Backend } from "../client/store";
import { useColoring, useColoringLive } from "../client/use-coloring";
import { coloringPath, finishedPath } from "../paths";
import type { ColoringResult, OpenWork, WorkState } from "../types";
import { Palette } from "./palette";
import { Sheet, type SheetHandle } from "./sheet";

/** What the screen can do to a colouring. The design page gives one that keeps everything in memory. */
export type ScreenBackend = Backend & {
  startOver: (id: string) => Promise<ColoringResult<WorkState>>;
  share: (id: string, shared: boolean) => Promise<ColoringResult<WorkState>>;
  remove: (id: string) => Promise<ColoringResult<null>>;
};
const server: ScreenBackend = { save: saveFills, read: readWork, startOver, share: shareWork, remove: removeWork };

type Ask = "menu" | "again" | "remove" | "photo" | null;

export function ColoringScreen({
  work,
  spaceId,
  userId,
  partner,
  backend = server,
}: {
  work: OpenWork;
  /** Null on the design page: nothing is live there. */
  spaceId: string | null;
  userId: string;
  /** The other person's name; null while there is nobody to share with. */
  partner: string | null;
  backend?: ScreenBackend;
}) {
  const { locale, t } = useI18n();
  const tc = t.coloring;
  const router = useRouter();
  // One store per visit: later server renders of the page don't replace it.
  const [store] = useState(() => new ColoringStore(work.page, work.state, backend));
  const together = useColoringLive(store, spaceId, userId);
  const sheet = useRef<SheetHandle>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [hint, setHint] = useState<{ color: number; at: number } | null>(null);
  const [busy, act] = useTransition();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- a portal needs the document, which the server doesn't have
  useEffect(() => setMounted(true), []);

  const filled = useColoring(store, (s) => s.filled);
  const total = useColoring(store, (s) => s.total);
  const canUndo = useColoring(store, (s) => s.canUndo);
  const shared = useColoring(store, (s) => s.shared);
  const saving = useColoring(store, (s) => s.saving);
  const gone = useColoring(store, (s) => s.gone);
  const completedAt = useColoring(store, (s) => s.completedAt);
  const percent = Math.floor((100 * filled) / total);
  const title = work.source.kind === "illustration" ? tc.illustrations[work.source.id] : work.source.title;
  /** The tab this coloring is on now. */
  const back = completedAt ? finishedPath(locale) : coloringPath(locale);
  const name = partner ?? t.together.someone;

  // The picture paints itself once more, only when it is finished while we watch.
  const wasFinished = useRef(completedAt !== null);
  useEffect(() => {
    if (completedAt && !wasFinished.current) sheet.current?.replay();
    wasFinished.current = completedAt !== null;
  }, [completedAt]);

  // The photo's address lasts an hour, and a picture can take longer: ask for a
  // new one when it no longer loads, once, then do without.
  const [photoLost, setPhotoLost] = useState(false);
  const renewing = useRef(false);
  const photoFailed = () => {
    if (renewing.current) return setPhotoLost(true);
    renewing.current = true;
    router.refresh();
  };
  const photoUrl = photoLost ? null : work.photoUrl;

  // My partner's photo opens to me once the server knows we finished: read it then, once.
  const confirmed = useColoring(store, (s) => s.confirmed);
  const looked = useRef(confirmed);
  const theirs = work.source.kind === "photo" && !work.mine;
  useEffect(() => {
    if (confirmed && !looked.current && theirs && !work.photoUrl) router.refresh();
    looked.current = confirmed;
  }, [confirmed, theirs, work.photoUrl, router]);
  const photoHint = shared ? tc.photo.sharedHint : tc.photo.hint;

  // The page behind stays put.
  useEffect(() => {
    const { overflow } = document.documentElement.style;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = overflow;
    };
  }, []);

  const failed = (error: keyof typeof tc.errors) => toast.error(tc.errors[error]);
  const again = () =>
    act(async () => {
      await store.flush();
      const result = await backend.startOver(store.id);
      if (!result.ok) return void failed(result.error);
      store.receive(result.data);
      setAsk(null);
      sheet.current?.fit();
    });
  const share = () =>
    act(async () => {
      await store.flush();
      const result = await backend.share(store.id, !shared);
      if (!result.ok) return void failed(result.error);
      store.receive(result.data);
      setAsk(null);
      toast(interpolate(result.data.shared ? tc.share.on : tc.share.off, { name }));
    });
  const remove = () =>
    act(async () => {
      const result = await backend.remove(store.id);
      if (!result.ok) return void failed(result.error);
      router.replace(back);
    });
  const download = () =>
    act(async () => {
      if ((await saveImage(work.page, title)) === "failed") failed("failed");
    });

  const status = useMemo(() => {
    if (saving === "offline") return tc.saving.offline;
    if (together && !completedAt) return interpolate(tc.share.here, { name });
    if (completedAt) return interpolate(tc.finishedOn, { date: formatDate(new Date(completedAt), locale, "long") });
    return interpolate(tc.percentDone, { percent });
  }, [saving, together, completedAt, percent, name, locale, tc]);

  if (!mounted) return null;

  const icon = "size-[1.375rem]";
  return createPortal(
    <div data-coloring-screen className="fixed inset-0 z-45 flex flex-col bg-paper pt-[env(safe-area-inset-top)] text-ink">
      <header className="flex h-14 shrink-0 items-center gap-1 px-1.5">
        <Button asChild variant="quiet" size="icon" className="rounded-full px-0! hover:bg-ivory">
          <Link href={back} aria-label={tc.back}>
            <ArrowLeft aria-hidden strokeWidth={1.4} className={icon} />
          </Link>
        </Button>
        <div className="min-w-0 flex-1 px-1">
          <h1 className="truncate font-serif text-[1.125rem] leading-tight">{title}</h1>
          <p role="status" className="flex items-center gap-1.5 text-caption leading-tight text-ink-soft numerals-tabular">
            {together ? <span aria-hidden className="size-1.5 rounded-full bg-sage" /> : null}
            {status}
          </p>
        </div>
        {completedAt ? null : (
          <Tool label={tc.undo} disabled={!canUndo} onClick={() => store.undo()}>
            <Undo2 aria-hidden strokeWidth={1.4} className={icon} />
          </Tool>
        )}
        <Tool label={tc.menu} onClick={() => setAsk("menu")}>
          <Ellipsis aria-hidden strokeWidth={1.4} className={icon} />
        </Tool>
      </header>

      <div
        role="progressbar"
        aria-label={tc.progress}
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="h-0.5 shrink-0 bg-stone/60"
      >
        <div className="h-full origin-left bg-brand transition-transform duration-300 ease-out-soft" style={{ transform: `scaleX(${filled / total})` }} />
      </div>

      <div className="flex min-h-0 flex-1 flex-col bg-plate landscape:flex-row">
        <div className="relative min-h-0 min-w-0 flex-1">
          <Sheet
            ref={sheet}
            store={store}
            label={interpolate(tc.sheetLabel, { title })}
            onWrong={(color) => setHint({ color, at: Date.now() })}
            className="h-full"
          />
          <div className="absolute right-3 bottom-3 flex flex-col gap-2">
            {completedAt ? null : (
              <Tool floating label={tc.find} onClick={() => sheet.current?.find()}>
                <LocateFixed aria-hidden strokeWidth={1.4} className={icon} />
              </Tool>
            )}
            <Tool floating label={tc.fit} onClick={() => sheet.current?.fit()}>
              <Maximize aria-hidden strokeWidth={1.4} className="size-5" />
            </Tool>
          </div>
        </div>
        {/* Finished: the photo it came from, the same size beside it. A press opens it larger. */}
        {completedAt && photoUrl ? (
          <button
            type="button"
            aria-label={tc.photo.see}
            onClick={() => setAsk("photo")}
            className="relative min-h-0 min-w-0 flex-1 animate-rise-in cursor-pointer focus-visible:-outline-offset-2"
          >
            {/* A private, signed photo: it must not pass through the shared image optimizer. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photoUrl} alt="" onLoad={() => (renewing.current = false)} onError={photoFailed} className="absolute top-3.5 left-3.5 size-[calc(100%-1.75rem)] object-contain" />
          </button>
        ) : null}
      </div>

      <footer className="shrink-0 pb-[env(safe-area-inset-bottom)]">
        {completedAt ? (
          <div className="mx-auto flex max-w-content animate-rise-in flex-col gap-4 px-gutter py-5">
            <div>
              <h2 className="type-heading italic">{tc.finished.title}</h2>
              <p className="text-small text-ink-soft">{tc.finished.body}</p>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
              <Button onClick={download} disabled={busy}>{tc.finished.save}</Button>
              <Button variant="quiet" onClick={() => sheet.current?.replay()}>{tc.finished.replay}</Button>
            </div>
          </div>
        ) : (
          <Palette store={store} hint={hint} />
        )}
      </footer>

      <Dialog open={ask === "menu"} onOpenChange={(open) => setAsk(open ? "menu" : null)}>
        <DialogContent title={title} description={plural(tc.areas, total, locale)}>
          <ul className="-mx-2 flex flex-col">
            {partner && work.mine ? (
              <Row icon={<UsersRound />} label={interpolate(shared ? tc.share.stop : tc.share.start, { name })} hint={shared ? tc.share.stopHint : work.source.kind !== "photo" ? tc.share.startHint : work.photoUrl ? tc.share.photoHint : tc.share.pageHint} onClick={share} disabled={busy} />
            ) : null}
            {photoUrl && (work.mine || completedAt) ? <Row icon={<ImageIcon />} label={tc.photo.see} hint={photoHint} onClick={() => setAsk("photo")} /> : null}
            <Row icon={<RotateCcw />} label={tc.again.label} onClick={() => setAsk("again")} disabled={filled === 0} />
            {work.mine ? <Row icon={<Trash2 />} label={tc.remove.label} onClick={() => setAsk("remove")} /> : null}
          </ul>
        </DialogContent>
      </Dialog>
      <Dialog open={ask === "again"} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent title={tc.again.title} description={shared ? interpolate(tc.again.sharedBody, { name }) : tc.again.body}>
          <DialogActions>
            <Button variant="quiet" onClick={() => setAsk(null)}>{tc.cancel}</Button>
            <Button onClick={again} disabled={busy}>{tc.again.confirm}</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
      <Dialog open={ask === "remove"} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent title={tc.remove.title} description={work.source.kind === "photo" ? tc.remove.photoBody : shared ? interpolate(tc.remove.sharedBody, { name }) : tc.remove.body}>
          <DialogActions>
            <Button variant="quiet" onClick={() => setAsk(null)}>{tc.cancel}</Button>
            <Button variant="danger" onClick={remove} disabled={busy}>{tc.remove.confirm}</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
      <Dialog open={ask === "photo"} onOpenChange={(open) => !open && setAsk(null)}>
        <DialogContent title={tc.photo.title} description={photoHint}>
          {/* A private, signed photo: it must not pass through the shared image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {photoUrl ? <img src={photoUrl} alt={title} onLoad={() => (renewing.current = false)} onError={photoFailed} className="max-h-[60dvh] w-full rounded-media object-contain" /> : null}
        </DialogContent>
      </Dialog>
      <Dialog open={gone} onOpenChange={() => router.replace(coloringPath(locale))}>
        <DialogContent title={tc.gone.title} description={tc.gone.body}>
          <DialogActions>
            <Button onClick={() => router.replace(coloringPath(locale))}>{tc.gone.back}</Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>,
    document.body,
  );
}

function Tool({ label, floating, children, ...props }: { label: string; floating?: boolean; children: ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <Button
      variant="quiet"
      size="icon"
      aria-label={label}
      title={label}
      className={floating ? "rounded-full bg-paper/92 px-0! shadow-float hover:bg-paper" : "rounded-full px-0! hover:bg-ivory"}
      {...props}
    >
      {children}
    </Button>
  );
}

function Row({ icon, label, hint, ...props }: { icon: ReactNode; label: string; hint?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <li>
      <button
        type="button"
        className="flex min-h-14 w-full cursor-pointer items-center gap-4 rounded-control px-2 py-2 text-left transition-colors duration-200 hover:bg-ivory disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-5 [&_svg]:shrink-0 [&_svg]:stroke-[1.4] [&_svg]:text-ink-soft"
        {...props}
      >
        {icon}
        <span className="flex flex-col">
          <span className="font-medium">{label}</span>
          {hint ? <span className="text-caption text-ink-soft">{hint}</span> : null}
        </span>
      </button>
    </li>
  );
}
