"use client";

/**
 * The timeline: every memory, oldest first, set as a collage that scrolls
 * left to right. The layout is automatic:
 *
 *   - each picture keeps its own proportions (never cropped or zoomed);
 *   - tall pictures take the full height; very wide ones are scaled down;
 *   - wide pictures of similar shape pair up, one above the other, two times in three;
 *   - every change of month opens with a marker (month in italic, year below).
 *
 * Proportions come from the stored width and height, so nothing shifts as
 * pictures load. Later pages load as the right edge comes near.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { aspectOf, formatDay, monthKey } from "../client/format";
import type { MemoryFeed } from "../client/use-memory-feed";
import type { MemoryView } from "../types";
import { LoadMoreStatus, useLoadMoreSentinel } from "./masonry-gallery";
import { MemoryTile } from "./memory-tile";

/**
 * Sizes are in strip heights (1 = as tall as the strip). Every tile keeps its
 * picture's own proportions: nothing is cropped or zoomed.
 */
type Tile = { item: MemoryView; width: number; height: number };

type Column =
  | { type: "marker"; key: string }
  | { type: "single"; tile: Tile }
  | { type: "pair"; tiles: [Tile, Tile]; width: number };

/** Wider than 2:1 is scaled down (shorter than the strip) rather than cropped. */
const MAX_WIDTH = 2;
const HALF = 0.48; // each half of a pair, leaving room for the gap

function single(item: MemoryView): Tile {
  const ratio = 1 / aspectOf(item); // width over height
  const width = Math.min(ratio, MAX_WIDTH);
  return { item, width, height: width / ratio };
}

function buildColumns(items: readonly MemoryView[]): Column[] {
  const columns: Column[] = [];
  let month = "";
  let pairs = 0;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const key = monthKey(item);
    if (key !== month) {
      columns.push({ type: "marker", key });
      month = key;
    }
    const next = items[i + 1];
    const wide = aspectOf(item) < 0.9;
    // Two wide pictures stack when they are close in proportion: both take
    // the narrower width, so each keeps its own shape and fits in its half.
    if (next && wide && aspectOf(next) < 0.9 && monthKey(next) === key && pairs % 3 !== 2) {
      const a = HALF / aspectOf(item);
      const b = HALF / aspectOf(next);
      if (Math.max(a, b) / Math.min(a, b) <= 1.25) {
        const width = Math.min(a, b);
        columns.push({
          type: "pair",
          width,
          tiles: [
            { item, width, height: width * aspectOf(item) },
            { item: next, width, height: width * aspectOf(next) },
          ],
        });
        pairs++;
        i++;
        continue;
      }
    }
    if (wide) pairs++;
    columns.push({ type: "single", tile: single(item) });
  }
  return columns;
}

const size = (value: number) => `calc(var(--collage-h) * ${value.toFixed(4)})`;

export function MemoryCollage({ feed, onOpen }: { feed: MemoryFeed; onOpen: (index: number) => void }) {
  const { locale, t } = useI18n();
  const scroller = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  const columns = useMemo(() => buildColumns(feed.items), [feed.items]);
  const indexOf = useMemo(() => new Map(feed.items.map((item, i) => [item.id, i])), [feed.items]);

  const getRoot = useCallback(() => scroller.current, []);
  const sentinel = useLoadMoreSentinel(feed, getRoot, "0px 1400px 0px 0px");

  const updateEdges = useCallback(() => {
    const node = scroller.current;
    if (!node) return;
    setEdges({
      start: node.scrollLeft <= 4,
      end: node.scrollLeft + node.clientWidth >= node.scrollWidth - 4 && !feed.hasMore,
    });
  }, [feed.hasMore]);

  useEffect(() => {
    updateEdges();
  }, [updateEdges, columns]);

  const scrollByPage = (direction: 1 | -1) => {
    const node = scroller.current;
    if (!node) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    node.scrollBy({ left: direction * node.clientWidth * 0.8, behavior: reduce ? "auto" : "smooth" });
  };

  const tile = ({ item: memory, width, height }: Tile) => (
    <div key={memory.id} className="shrink-0" style={{ width: size(width), height: size(height) }}>
      <MemoryTile
        memory={memory}
        fit={memory.width && memory.height ? "cover" : "contain"}
        className="size-full"
        frameClassName="size-full"
        sizes="(min-width: 1024px) 30vw, 60vw"
        onOpen={() => onOpen(indexOf.get(memory.id) ?? 0)}
        onMediaError={() => feed.renew(memory.id)}
      />
    </div>
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-end justify-between gap-4">
        <h2 id="timeline-title" className="type-heading">
          {t.memories.timeline}
        </h2>
        <div className="hidden gap-2 md:flex">
          <Button
            variant="secondary"
            size="icon"
            aria-label={t.memories.earlier}
            disabled={edges.start}
            onClick={() => scrollByPage(-1)}
          >
            <ChevronLeft aria-hidden strokeWidth={1.5} />
          </Button>
          <Button
            variant="secondary"
            size="icon"
            aria-label={t.memories.later}
            disabled={edges.end}
            onClick={() => scrollByPage(1)}
          >
            <ChevronRight aria-hidden strokeWidth={1.5} />
          </Button>
        </div>
      </div>

      <p id="timeline-description" className="sr-only">
        {t.memories.timelineLabel}
      </p>
      <div
        ref={scroller}
        role="region"
        aria-labelledby="timeline-title"
        aria-describedby="timeline-description"
        tabIndex={0}
        onScroll={updateEdges}
        className="-mx-gutter overflow-x-auto overscroll-x-contain px-gutter pb-4 [scrollbar-width:thin] focus-visible:-outline-offset-2"
        style={{ "--collage-h": "clamp(15rem, 10rem + 22vw, 30rem)" } as CSSProperties}
      >
        <div className="flex h-(--collage-h) w-max items-end gap-2.5 md:gap-3">
          {columns.map((column) => {
            if (column.type === "marker") {
              const [year] = column.key.split("-");
              return (
                <div key={`m-${column.key}`} className="flex h-full w-24 shrink-0 flex-col justify-end gap-1 pr-2 md:w-32">
                  <span className="font-serif text-subheading leading-tight text-ink italic first-letter:uppercase">
                    {formatDay(`${column.key}-01`, locale, { month: "long" })}
                  </span>
                  <span className="type-label text-ink-soft numerals-tabular">{year}</span>
                </div>
              );
            }
            if (column.type === "single") return tile(column.tile);
            return (
              <div
                key={`p-${column.tiles[0].item.id}`}
                className="flex h-full shrink-0 flex-col justify-between"
                style={{ width: size(column.width) }}
              >
                {tile(column.tiles[0])}
                {tile(column.tiles[1])}
              </div>
            );
          })}
          <div ref={sentinel} aria-hidden className="w-px shrink-0" />
        </div>
      </div>
      <LoadMoreStatus feed={feed} />
    </div>
  );
}
