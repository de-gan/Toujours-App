"use client";

/**
 * Home as widgets: the viewer's own layout, laid out on a grid that fills
 * its gaps (two columns on phones and tablets, four on wide screens), and
 * the editing that changes it.
 *
 * - The server reads the layout and renders each widget on it (`slots`, by
 *   widget id); this arranges them. Moving, resizing and hiding happen here
 *   at once, without reading anything again. A widget just added or shown
 *   is read once its layout is saved (router.refresh).
 * - Every change is saved on its own, a moment after the last one (and at
 *   once on Done), as the whole list (saveHomeLayout). RLS keeps it the
 *   viewer's own: the partner's layout is never read or written.
 * - Saved on another of the viewer's devices: Realtime brings the new
 *   layout (useLayoutLive), unless this screen has changes of its own still
 *   to save.
 */
import { DragDropProvider } from "@dnd-kit/react";
import { isSortable } from "@dnd-kit/react/sortable";
import { Accessibility, type Draggable } from "@dnd-kit/dom";
import { Check, Eye, LayoutGrid, Plus, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions, DialogContent } from "@/components/ui/dialog";
import { WelcomeButton } from "@/features/welcome/components/welcome-button";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { restoreHomeLayout, saveHomeLayout } from "../layout-actions";
import {
  DEFAULT_LAYOUT,
  addWidget,
  availableWidgets,
  moveWidget,
  removeWidget,
  resizeWidget,
  sameLayout,
  setHidden,
  type HomeLayout,
} from "./layout";
import type { WidgetId, WidgetSize } from "./registry";
import { useLayoutLive } from "./use-layout-live";
import { WidgetFrame } from "./widget-frame";
import { WidgetLibrary } from "./widget-library";
import { WidgetOptions } from "./widget-options";

/** How long after the last change a layout is saved. */
const SAVE_DELAY_MS = 700;

type SaveState = "idle" | "saving" | "saved" | "failed";

/** dnd-kit's plugin list, as DragDropProvider takes it. */
type PluginList = Exclude<NonNullable<ComponentProps<typeof DragDropProvider>["plugins"]>, (...args: never[]) => unknown>;

export function HomeDashboard({
  userId,
  userName,
  partnerName,
  initial,
  updatedAt,
  slots,
}: {
  userId: string;
  /** The viewer's own name, for the welcome letter's greeting. */
  userName: string | null;
  partnerName: string | null;
  initial: HomeLayout;
  /** When the layout was last saved; null for the default. */
  updatedAt: string | null;
  /** Each widget on the layout and not hidden, rendered by the server. */
  slots: Partial<Record<WidgetId, ReactNode>>;
}) {
  const { t } = useI18n();
  const tw = t.home.widgets;
  const router = useRouter();

  const [layout, setLayout] = useState(initial);
  const [editing, setEditing] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [save, setSave] = useState<SaveState>("idle");
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [optionsFor, setOptionsFor] = useState<string | null>(null);
  const [restoring, startRestore] = useTransition();

  // Saving: the layout waiting to be saved, and the save under way.
  const pending = useRef<HomeLayout | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const inFlight = useRef<Promise<void> | null>(null);
  /** updated_at of this screen's own last save, to tell its echo from another device's save. */
  const ownSave = useRef<string | null>(updatedAt);
  const slotsRef = useRef(slots);
  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  // A new layout from the server (a refresh, another device) wins, unless
  // this screen has changes of its own still to save ("saving", or "failed"
  // with the change kept to try again).
  const [fromServer, setFromServer] = useState({ initial, updatedAt });
  if (fromServer.initial !== initial || fromServer.updatedAt !== updatedAt) {
    setFromServer({ initial, updatedAt });
    if ((save === "idle" || save === "saved") && !sameLayout(layout, initial)) setLayout(initial);
  }

  /** Reads Home again if a widget on the layout hasn't been rendered yet. */
  const fetchMissing = useCallback(
    (saved: HomeLayout) => {
      if (saved.some((item) => !item.hidden && !(item.widget in slotsRef.current))) router.refresh();
    },
    [router],
  );

  const flush = useCallback(async (): Promise<void> => {
    window.clearTimeout(timer.current);
    if (inFlight.current) await inFlight.current;
    const next = pending.current;
    if (!next) return;
    pending.current = null;
    setSave("saving");
    const run = (async () => {
      const result = await saveHomeLayout(next).catch(() => null);
      if (result?.ok) {
        ownSave.current = result.data.updatedAt;
        // Saved, unless something changed meanwhile (that is saved next).
        setSave(pending.current ? "saving" : "saved");
        fetchMissing(next);
      } else {
        // Keep it to try again with the next change, or from "Try again".
        pending.current ??= next;
        setSave("failed");
      }
    })();
    inFlight.current = run;
    await run;
    inFlight.current = null;
  }, [fetchMissing]);

  /** Applies a change at once, and saves it shortly. */
  const change = useCallback(
    (update: (current: HomeLayout) => HomeLayout) => {
      setLayout((current) => {
        const next = update(current);
        if (next === current) return current;
        pending.current = next;
        return next;
      });
      setSave("saving");
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  // Leaving the page with a change not yet saved: save it on the way out.
  useEffect(
    () => () => {
      if (pending.current) void flush();
    },
    [flush],
  );

  useLayoutLive(userId, (savedAt) => {
    // This screen's own save coming back (Realtime and the RPC may write the time differently).
    if (savedAt && ownSave.current && Date.parse(savedAt) === Date.parse(ownSave.current)) return;
    if (pending.current || inFlight.current) return;
    router.refresh();
  });

  const finish = async () => {
    setPreviewing(false);
    setEditing(false);
    await flush();
  };

  const restore = () => {
    startRestore(async () => {
      window.clearTimeout(timer.current);
      pending.current = null;
      if (inFlight.current) await inFlight.current;
      const result = await restoreHomeLayout().catch(() => null);
      if (!result?.ok) {
        toast.error(tw.saveFailed);
        return;
      }
      ownSave.current = null;
      setLayout(DEFAULT_LAYOUT);
      setSave("saved");
      setRestoreOpen(false);
      toast.success(tw.restoreDialog.done);
      router.refresh();
    });
  };

  const controls = editing && !previewing;
  const shown = useMemo(() => (controls ? layout : layout.filter((item) => !item.hidden)), [controls, layout]);
  const options = layout.find((item) => item.id === optionsFor) ?? null;
  const available = availableWidgets(layout);
  const nameOf = useCallback((id: unknown) => {
    const item = layout.find((entry) => entry.id === id);
    return item ? tw.items[item.widget].name : "";
  }, [layout, tw]);

  // What screen readers hear while a widget is moved, in the reader's language.
  const announcements = useMemo(() => {
    type Moment = { operation: { source: Draggable | null }; canceled?: boolean };
    const name = (source: Draggable) => nameOf(source.id);
    const position = (source: Draggable) => (isSortable(source) ? source.index + 1 : 0);
    const total = layout.length;
    return Accessibility.configure({
      screenReaderInstructions: { draggable: tw.announce.instructions },
      announcements: {
        dragstart: ({ operation: { source } }: Moment) =>
          source ? interpolate(tw.announce.picked, { name: name(source) }) : undefined,
        dragover: ({ operation: { source } }: Moment) =>
          source ? interpolate(tw.announce.over, { name: name(source), position: position(source), total }) : undefined,
        dragend: ({ operation: { source }, canceled }: Moment) =>
          !source
            ? undefined
            : canceled
              ? interpolate(tw.announce.canceled, { name: name(source) })
              : interpolate(tw.announce.dropped, { name: name(source), position: position(source), total }),
      },
    });
  }, [tw, nameOf, layout.length]);
  // Stable between renders: a new value would set the drag manager up again, mid-drag.
  const plugins = useCallback(
    (defaults: PluginList): PluginList => [...defaults.filter((plugin) => plugin !== Accessibility), announcements],
    [announcements],
  );

  return (
    <div className="flex flex-col gap-3 lg:gap-6">
      {editing ? (
        <EditBar
          previewing={previewing}
          save={save}
          hint={partnerName ? interpolate(tw.hint, { name: partnerName }) : tw.hintAlone}
          onAdd={() => setLibraryOpen(true)}
          onPreview={() => setPreviewing(!previewing)}
          onRestore={() => setRestoreOpen(true)}
          onRetry={() => void flush()}
          onDone={() => void finish()}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-x-2">
          <WelcomeButton name={userName} />
          <Button
            variant="quiet"
            size="sm"
            onClick={() => {
              setEditing(true);
              // A fresh start: "Saved" only once something is (a failed save keeps saying so).
              setSave((current) => (current === "failed" ? current : "idle"));
            }}
          >
            <LayoutGrid aria-hidden strokeWidth={1.5} />
            {tw.edit}
          </Button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="rounded-media border border-dashed border-stone p-[clamp(1.5rem,4vw,3rem)]">
          <EmptyState
            title={tw.empty.title}
            body={tw.empty.body}
            action={
              <Button
                onClick={() => {
                  setEditing(true);
                  setLibraryOpen(true);
                }}
              >
                <Plus aria-hidden />
                {tw.add}
              </Button>
            }
          />
        </div>
      ) : (
        <DragDropProvider
          plugins={plugins}
          onDragEnd={(event) => {
            if (event.canceled) return;
            // Where it was picked up and where it now sits (kept by the sortable even
            // when the pointer ends over the widget itself), read now: the drag
            // operation is reset once this returns.
            const { source } = event.operation;
            if (!source || !isSortable(source)) return;
            // Only while editing, when the grid holds the whole layout (hidden widgets too).
            if (!controls) return;
            const from = source.initialIndex;
            const to = source.index;
            if (from !== to) change((current) => moveWidget(current, from, to));
          }}
        >
          <ul
            className={cn(
              "grid grid-flow-row-dense grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4 lg:gap-8",
              "auto-rows-[minmax(8rem,auto)] sm:auto-rows-[minmax(10rem,auto)]",
              controls && "gap-6 pt-3 sm:gap-8 lg:gap-10",
            )}
          >
            {shown.map((item, index) => (
              <WidgetFrame
                key={item.id}
                item={item}
                index={index}
                editing={controls}
                content={item.hidden ? null : slots[item.widget]}
                onOptions={() => setOptionsFor(item.id)}
                onRemove={() => {
                  change((current) => removeWidget(current, item.id));
                  toast(interpolate(tw.removed, { name: tw.items[item.widget].name }));
                }}
                onShow={() => change((current) => setHidden(current, item.id, false))}
              />
            ))}
          </ul>
        </DragDropProvider>
      )}

      <WidgetLibrary
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        available={available}
        onAdd={(widget: WidgetId, size: WidgetSize) => {
          change((current) => addWidget(current, widget, size));
          setLibraryOpen(false);
          toast.success(interpolate(tw.library.added, { name: tw.items[widget].name }));
        }}
      />
      <WidgetOptions
        item={options}
        onOpenChange={(open) => !open && setOptionsFor(null)}
        onResize={(size) => options && change((current) => resizeWidget(current, options.id, size))}
        onHidden={(hidden) => {
          if (options) change((current) => setHidden(current, options.id, hidden));
          setOptionsFor(null);
        }}
        onRemove={() => {
          if (options) {
            change((current) => removeWidget(current, options.id));
            toast(interpolate(tw.removed, { name: tw.items[options.widget].name }));
          }
          setOptionsFor(null);
        }}
      />
      <Dialog open={restoreOpen} onOpenChange={setRestoreOpen}>
        <DialogContent
          title={tw.restoreDialog.title}
          description={
            partnerName ? interpolate(tw.restoreDialog.body, { name: partnerName }) : tw.restoreDialog.bodyAlone
          }
        >
          <DialogActions>
            <Button variant="quiet" onClick={() => setRestoreOpen(false)}>
              {tw.restoreDialog.cancel}
            </Button>
            <Button onClick={restore} disabled={restoring}>
              <RotateCcw aria-hidden strokeWidth={1.5} />
              {tw.restoreDialog.confirm}
            </Button>
          </DialogActions>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** The bar shown while editing: where you are, whether it's saved, and what you can do. */
function EditBar({
  previewing,
  save,
  hint,
  onAdd,
  onPreview,
  onRestore,
  onRetry,
  onDone,
}: {
  previewing: boolean;
  save: SaveState;
  hint: string;
  onAdd: () => void;
  onPreview: () => void;
  onRestore: () => void;
  onRetry: () => void;
  onDone: () => void;
}) {
  const { t } = useI18n();
  const tw = t.home.widgets;
  return (
    <div
      role="region"
      aria-label={tw.editing}
      className="sticky top-[calc(0.75rem+env(safe-area-inset-top))] z-30 flex flex-col gap-3 rounded-media sm:gap-4 bg-paper/95 p-4 shadow-[0_0_0_1px_var(--color-stone),0_18px_40px_-24px_rgb(60_40_30/0.45)] backdrop-blur-sm sm:p-5 lg:flex-row lg:items-center lg:justify-between"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-serif text-subheading text-ink">{tw.editing}</span>
          <span aria-live="polite" className={cn("text-caption", save === "failed" ? "text-danger" : "text-ink-soft")}>
            {save === "saving" ? tw.saving : save === "saved" ? tw.saved : save === "failed" ? tw.saveFailed : null}
          </span>
          {save === "failed" ? (
            <Button variant="quiet" size="sm" onClick={onRetry} className="h-auto">
              {tw.retry}
            </Button>
          ) : null}
        </p>
        <p className="text-small text-ink-soft max-sm:sr-only">{hint}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onAdd} disabled={previewing}>
          <Plus aria-hidden />
          {tw.add}
        </Button>
        <Button variant="secondary" size="sm" onClick={onPreview} aria-pressed={previewing}>
          <Eye aria-hidden strokeWidth={1.5} />
          {previewing ? tw.backToEditing : tw.preview}
        </Button>
        <Button variant="quiet" size="sm" onClick={onRestore} disabled={previewing}>
          <RotateCcw aria-hidden strokeWidth={1.5} />
          {tw.restore}
        </Button>
        <Button size="sm" onClick={onDone} className="ml-auto lg:ml-2">
          <Check aria-hidden strokeWidth={2} />
          {tw.done}
        </Button>
      </div>
    </div>
  );
}
