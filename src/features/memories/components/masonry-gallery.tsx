"use client";

/**
 * The gallery: memories grouped by month, each month laid out as a masonry
 * of columns. Items go, in order, to the shortest column (using their known
 * proportions), so the reading order stays chronological left to right.
 * More pages load as the end comes into view.
 */
import { useEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { aspectOf, groupByMonth, monthLabel } from "../client/format";
import type { MemoryFeed } from "../client/use-memory-feed";
import type { MemoryView } from "../types";
import { MemoryTile } from "./memory-tile";

const QUERIES: [string, number][] = [
  ["(min-width: 1024px)", 4],
  ["(min-width: 768px)", 3],
];

function useColumnCount(): number {
  return useSyncExternalStore(
    (onChange) => {
      const lists = QUERIES.map(([query]) => window.matchMedia(query));
      for (const list of lists) list.addEventListener("change", onChange);
      return () => {
        for (const list of lists) list.removeEventListener("change", onChange);
      };
    },
    () => QUERIES.find(([query]) => window.matchMedia(query).matches)?.[1] ?? 2,
    () => 2,
  );
}

/** Taller than 1:2 (long screenshots, panoramas on end) is shown whole inside a 1:2 frame. */
const MAX_TILE_ASPECT = 2;

function distribute(items: readonly MemoryView[], count: number): MemoryView[][] {
  const columns: MemoryView[][] = Array.from({ length: count }, () => []);
  const heights = new Array<number>(count).fill(0);
  for (const item of items) {
    const shortest = heights.indexOf(Math.min(...heights));
    columns[shortest].push(item);
    heights[shortest] += Math.min(aspectOf(item), MAX_TILE_ASPECT) + 0.06; // + the gap, in column widths
  }
  return columns;
}

/** A gallery tile at the picture's own proportions, scaled down only when very tall. */
function GalleryTile({ memory, onOpen, onMediaError }: { memory: MemoryView; onOpen: () => void; onMediaError: () => void }) {
  const tooTall = aspectOf(memory) > MAX_TILE_ASPECT;
  const tile = (
    <MemoryTile
      memory={memory}
      sizes="(min-width: 1024px) 22vw, (min-width: 768px) 30vw, 48vw"
      onOpen={onOpen}
      onMediaError={onMediaError}
      fit={tooTall ? "contain" : undefined}
      className={tooTall ? "size-full" : undefined}
      frameClassName={tooTall ? "size-full" : undefined}
    />
  );
  return tooTall ? (
    <div className="overflow-hidden" style={{ aspectRatio: `1 / ${MAX_TILE_ASPECT}` }}>
      {tile}
    </div>
  ) : (
    tile
  );
}

export function useLoadMoreSentinel(feed: Pick<MemoryFeed, "hasMore" | "status" | "loadMore">, root?: () => Element | null, margin = "900px") {
  const ref = useRef<HTMLDivElement>(null);
  const { hasMore, status, loadMore } = feed;
  useEffect(() => {
    const node = ref.current;
    if (!node || !hasMore || status !== "idle") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadMore();
      },
      { root: root?.() ?? null, rootMargin: margin },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, status, loadMore, root, margin]);
  return ref;
}

export function LoadMoreStatus({ feed }: { feed: Pick<MemoryFeed, "status" | "loadMore" | "hasMore"> }) {
  const { t } = useI18n();
  if (feed.status === "error") {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-4 text-small text-ink-soft">
        {t.memories.loadFailed}
        <Button variant="secondary" size="sm" onClick={() => void feed.loadMore()}>
          {t.memories.retry}
        </Button>
      </div>
    );
  }
  return (
    <p aria-live="polite" className="text-small text-ink-soft">
      {feed.status === "loading" ? t.memories.loading : ""}
    </p>
  );
}

export function MasonryGallery({
  feed,
  onOpen,
  empty,
}: {
  feed: MemoryFeed;
  onOpen: (index: number) => void;
  /** Shown when the list is complete and has nothing in it. */
  empty?: ReactNode;
}) {
  const { locale, t } = useI18n();
  const columns = useColumnCount();
  const sentinel = useLoadMoreSentinel(feed);

  const indexOf = useMemo(() => new Map(feed.items.map((item, i) => [item.id, i])), [feed.items]);
  const groups = useMemo(
    () => groupByMonth(feed.items).map((group) => ({ ...group, columns: distribute(group.items, columns) })),
    [feed.items, columns],
  );

  if (feed.items.length === 0 && !feed.hasMore && feed.status === "idle") return <>{empty}</>;

  return (
    <div className="flex flex-col gap-14 lg:gap-20">
      {groups.map((group) => (
        <section key={group.key} aria-labelledby={`month-${group.key}`} className="flex flex-col gap-5 lg:gap-7">
          <header className="flex items-baseline justify-between gap-4 border-b border-line pb-3">
            <h3 id={`month-${group.key}`} className="type-heading font-light italic first-letter:uppercase">
              {monthLabel(group.key, locale)}
            </h3>
            <span className="text-caption text-ink-soft numerals-tabular">
              {plural(t.memories.count, group.items.length, locale)}
            </span>
          </header>
          <div className="flex gap-2.5 md:gap-4">
            {group.columns.map((column, c) => (
              <div key={c} className="flex min-w-0 flex-1 flex-col gap-2.5 md:gap-4">
                {column.map((memory) => (
                  <GalleryTile
                    key={memory.id}
                    memory={memory}
                    onOpen={() => onOpen(indexOf.get(memory.id) ?? 0)}
                    onMediaError={() => feed.renew(memory.id)}
                  />
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
      <div ref={sentinel} aria-hidden />
      <LoadMoreStatus feed={feed} />
    </div>
  );
}
