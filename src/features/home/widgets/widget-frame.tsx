"use client";

/**
 * One widget's place on Home: a grid cell as wide and tall as its size, and
 * a size container, so what's inside fits itself to the cell rather than to
 * the screen.
 *
 * Outside editing it is only the widget. While editing (and not previewing):
 * - a dashed edge shows its bounds, and what's inside is inert, so a tap
 *   never opens it by mistake;
 * - the whole widget is the drag handle (a button: Space or Enter picks it
 *   up, arrows move it, Space or Enter drops it, Escape cancels; on a touch
 *   screen, press and hold, so a swipe still scrolls);
 * - a minus in the corner takes it off Home, and the options button opens
 *   its size, hiding and removing.
 * A hidden widget shows as a quiet tile while editing, and not at all
 * otherwise.
 *
 * Each widget's character (registry: tone and ornament) is handed to what
 * it shows as CSS variables: --tone, --tone-ink and --ornament, which the
 * card surfaces read. On arrival the widgets rise in once, one after the
 * other (CSS, so nothing waits for JavaScript; none with reduced motion).
 */
import { useSortable } from "@dnd-kit/react/sortable";
import { Minus, SlidersHorizontal } from "lucide-react";
import { useRef, type CSSProperties, type ReactNode } from "react";
import { characterStyle } from "@/components/brand/character";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { SIZE_CLASS, type WidgetInstance } from "./layout";
import { WIDGETS } from "./registry";

export function WidgetFrame({
  item,
  index,
  editing,
  content,
  onOptions,
  onRemove,
  onShow,
}: {
  item: WidgetInstance;
  index: number;
  /** Editing, with its controls (false while previewing). */
  editing: boolean;
  /** What the widget shows, from the server; undefined until it has been read (just added). */
  content: ReactNode | undefined;
  onOptions: () => void;
  onRemove: () => void;
  onShow: () => void;
}) {
  const { t } = useI18n();
  const tw = t.home.widgets;
  const name = tw.items[item.widget].name;
  // Only a sortable while editing, with the move button as its handle, both
  // given at once: dnd-kit makes its activator a button, and that must never
  // be the widget itself.
  const cell = useRef<HTMLLIElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const { isDragSource } = useSortable({
    id: item.id,
    index,
    disabled: !editing,
    element: editing ? cell : undefined,
    handle: editing ? handle : undefined,
  });

  const definition = WIDGETS[item.widget];
  const character: CSSProperties = {
    ...characterStyle(definition.tone, definition.ornament),
    animationDelay: `${Math.min(index, 6) * 60}ms`,
  };

  return (
    <li
      ref={cell}
      style={character}
      data-widget={item.widget}
      data-size={item.size}
      data-hidden={item.hidden || undefined}
      className={cn(
        "@container relative min-w-0 animate-rise-in motion-reduce:animate-none",
        SIZE_CLASS[item.size],
        editing && "rounded-media outline-1 outline-offset-[6px] outline-stone outline-dashed",
        isDragSource && "z-20 opacity-90 shadow-float outline-ink",
      )}
    >
      <div
        inert={editing}
        className={cn(
          "h-full transition-[opacity,scale] duration-300 ease-out-soft motion-reduce:transition-none",
          editing && "pointer-events-none select-none",
          editing && !isDragSource && "scale-[0.985]",
          item.hidden && "opacity-0",
        )}
      >
        {content === undefined ? <WidgetLoading /> : content}
      </div>

      {item.hidden ? <HiddenTile item={item} name={name} onShow={onShow} editing={editing} /> : null}

      {editing ? (
        <>
          <button
            ref={handle}
            type="button"
            aria-label={interpolate(tw.move, { name })}
            className="absolute inset-0 z-10 cursor-grab touch-manipulation rounded-media focus-visible:outline-2 focus-visible:outline-offset-[6px] focus-visible:outline-ink active:cursor-grabbing"
          />
          <button
            type="button"
            onClick={onRemove}
            aria-label={interpolate(tw.removeLabel, { name })}
            className="group/remove absolute -top-5 -left-5 z-20 sm:-top-7 sm:-left-7 grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ink"
          >
            <span className="grid size-7 place-items-center rounded-full bg-ink text-paper shadow-[0_2px_6px_rgb(60_40_30/0.25)] transition-transform duration-200 group-hover/remove:scale-110">
              <Minus aria-hidden strokeWidth={2.25} className="size-4" />
            </span>
          </button>
          <button
            type="button"
            onClick={onOptions}
            aria-label={interpolate(tw.options, { name })}
            aria-haspopup="dialog"
            className="group/options absolute -top-5 -right-5 z-20 sm:-top-7 sm:-right-7 grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-ink"
          >
            <span className="grid size-8 place-items-center rounded-full bg-paper text-ink shadow-[0_0_0_1px_var(--color-stone),0_2px_6px_rgb(60_40_30/0.18)] transition-transform duration-200 group-hover/options:scale-110">
              <SlidersHorizontal aria-hidden strokeWidth={1.75} className="size-4" />
            </span>
          </button>
        </>
      ) : null}
    </li>
  );
}

/** Where a hidden widget stays while editing: its name, and the way to show it again. */
function HiddenTile({
  item,
  name,
  editing,
  onShow,
}: {
  item: WidgetInstance;
  name: string;
  editing: boolean;
  onShow: () => void;
}) {
  const { t } = useI18n();
  const tw = t.home.widgets;
  const Icon = WIDGETS[item.widget].icon;
  return (
    <div className="absolute inset-0 flex flex-col items-start justify-between gap-3 rounded-media border border-dashed border-stone bg-paper/80 p-[clamp(0.75rem,6cqi,1.5rem)]">
      <span className="flex items-center gap-2 text-ink-soft">
        <Icon aria-hidden strokeWidth={1.5} className="size-4 shrink-0" />
        <span className="type-label">{tw.hidden}</span>
      </span>
      <span className="font-serif text-[clamp(1rem,6cqi,1.375rem)] leading-snug text-ink-soft">{name}</span>
      {editing ? (
        // Above the drag handle, so it can be pressed.
        <button
          type="button"
          onClick={onShow}
          aria-label={interpolate(tw.showLabel, { name })}
          className="relative z-20 -ml-1 min-h-11 cursor-pointer px-1 text-small font-semibold text-brand underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ink"
        >
          {tw.show}
        </button>
      ) : null}
    </div>
  );
}

/** Until a widget just added has been read. */
function WidgetLoading() {
  return (
    <div aria-hidden className="flex h-full min-h-32 flex-col gap-4 rounded-media bg-ivory/60 p-[clamp(1rem,6cqi,2rem)]">
      <Skeleton className="h-4 w-2/5" />
      <Skeleton className="h-3 w-4/5" />
      <Skeleton className="h-3 w-3/5" />
    </div>
  );
}
