"use client";

/**
 * A paged list of memories held in the browser.
 *
 * - `loadMore` fetches the next page through a server action (signed there).
 * - Signed URLs last an hour. `renew(id)` re-signs one that failed to load
 *   (batched); returning to the tab renews any that are close to lapsing.
 * - Titles and captions with no current version in the reader's language
 *   are translated on the server (once, then stored) and merged in as they
 *   arrive. Until then, or if that fails, the original is shown.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { loadMemories, refreshMemories, translateMemories } from "../actions";
import type { ListQuery } from "../schemas";
import type { MemoryView, Page } from "../types";
import { needsTranslation } from "./format";

const RENEW_MARGIN_MS = 5 * 60 * 1000;
const TRANSLATE_BATCH = 12;

/** Identifies one version of a memory's text in one language. */
const textKey = (memory: MemoryView, locale: string) =>
  `${memory.id}:${locale}:${memory.title ?? ""}\u0000${memory.caption ?? ""}`;

export type MemoryFeed = ReturnType<typeof useMemoryFeed>;

export function useMemoryFeed({
  initial,
  order,
  albumId = null,
}: {
  initial: Page<MemoryView>;
  order: ListQuery["order"];
  albumId?: string | null;
}) {
  const [items, setItems] = useState(initial.items);
  const [nextOffset, setNextOffset] = useState(initial.nextOffset);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const busy = useRef(false);

  const loadMore = useCallback(async () => {
    if (busy.current || nextOffset === null) return;
    busy.current = true;
    setStatus("loading");
    const result = await loadMemories({ order, offset: nextOffset, albumId });
    busy.current = false;
    if (!result.ok) {
      setStatus("error");
      return;
    }
    setItems((previous) => {
      const seen = new Set(previous.map((item) => item.id));
      return [...previous, ...result.data.items.filter((item) => !seen.has(item.id))];
    });
    setNextOffset(result.data.nextOffset);
    setStatus("idle");
  }, [albumId, nextOffset, order]);

  /** Reload from the first page (after adding to an album, for example). */
  const reload = useCallback(async () => {
    busy.current = true;
    const result = await loadMemories({ order, offset: 0, albumId });
    busy.current = false;
    if (!result.ok) return;
    setItems(result.data.items);
    setNextOffset(result.data.nextOffset);
    setStatus("idle");
  }, [albumId, order]);

  const replace = useCallback((view: MemoryView) => {
    setItems((previous) => previous.map((item) => (item.id === view.id ? view : item)));
  }, []);

  const remove = useCallback((id: string) => {
    setItems((previous) => previous.filter((item) => item.id !== id));
  }, []);

  /* URL renewal ------------------------------------------------------ */
  const queue = useRef(new Set<string>());
  const attempted = useRef(new Map<string, number>());
  const timer = useRef<number | undefined>(undefined);

  const flush = useCallback(async () => {
    const ids = [...queue.current];
    queue.current.clear();
    for (let i = 0; i < ids.length; i += 100) {
      const result = await refreshMemories(ids.slice(i, i + 100));
      if (!result.ok) continue;
      const fresh = new Map(result.data.map((view) => [view.id, view]));
      setItems((previous) => previous.map((item) => fresh.get(item.id) ?? item));
    }
  }, []);

  const renew = useCallback(
    (id: string) => {
      // One retry per minute per memory: a file that is truly gone stays an error.
      const last = attempted.current.get(id) ?? 0;
      if (Date.now() - last < 60_000) return;
      attempted.current.set(id, Date.now());
      queue.current.add(id);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(flush, 150);
    },
    [flush],
  );

  const latest = useRef(items);
  useEffect(() => {
    latest.current = items;
  }, [items]);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      const soon = Date.now() + RENEW_MARGIN_MS;
      const stale = latest.current.filter((item) => item.expiresAt < soon).map((item) => item.id);
      if (stale.length === 0) return;
      for (const id of stale) queue.current.add(id);
      void flush();
    };
    document.addEventListener("visibilitychange", check);
    const interval = window.setInterval(check, 5 * 60 * 1000);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.clearInterval(interval);
      window.clearTimeout(timer.current);
    };
  }, [flush]);

  /* Translations ----------------------------------------------------- */
  const { locale } = useI18n();
  const requested = useRef(new Set<string>());
  /** Text versions the server has answered for (translated or not). */
  const [settled, setSettled] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const wanted = items.filter(
      (item) => needsTranslation(item, locale) && !requested.current.has(textKey(item, locale)),
    );
    if (wanted.length === 0) return;
    for (const item of wanted) requested.current.add(textKey(item, locale));

    void (async () => {
      for (let i = 0; i < wanted.length; i += TRANSLATE_BATCH) {
        const batch = wanted.slice(i, i + TRANSLATE_BATCH);
        const result = await translateMemories({ ids: batch.map((item) => item.id), locale });
        const found = result.ok ? result.data : {};
        setItems((previous) =>
          previous.map((item) =>
            found[item.id] ? { ...item, translations: { ...item.translations, [locale]: found[item.id] } } : item,
          ),
        );
        setSettled((previous) => new Set([...previous, ...batch.map((item) => textKey(item, locale))]));
      }
    })();
  }, [items, locale]);

  /** A translation for the reader is on its way. */
  const isTranslating = useCallback(
    (memory: MemoryView) => needsTranslation(memory, locale) && !settled.has(textKey(memory, locale)),
    [locale, settled],
  );

  return { items, hasMore: nextOffset !== null, status, loadMore, reload, replace, remove, renew, isTranslating };
}
