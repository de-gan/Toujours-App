"use client";

/**
 * The Memories section: the timeline collage, the albums, and the gallery
 * (filterable by album). Each list loads its own pages; an edit or delete
 * made from either viewer updates both.
 */
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { AlbumCover } from "@/components/media/album-cover";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useMemoryFeed, type MemoryFeed } from "../client/use-memory-feed";
import { albumPath, memoriesPath, newMemoriesPath } from "../paths";
import type { AlbumView, MemberName, MemoryView, Page } from "../types";
import { AlbumFormDialog } from "./album-dialogs";
import { MasonryGallery } from "./masonry-gallery";
import { MemoryCollage } from "./memory-collage";
import { MemoryViewer } from "./memory-viewer";

type Shared = {
  members: readonly MemberName[];
  albums: readonly AlbumView[];
  onSaved: (memory: MemoryView) => void;
  onDeleted: (id: string) => void;
  emptyText: string;
};

type FeedApi = Pick<MemoryFeed, "replace" | "remove">;

/** A feed plus its own viewer. */
function useViewer(feed: MemoryFeed, shared: Shared) {
  const [index, setIndex] = useState<number | null>(null);
  const viewer = (
    <MemoryViewer
      items={feed.items}
      index={index}
      onIndexChange={setIndex}
      members={shared.members}
      albums={shared.albums}
      hasMore={feed.hasMore}
      onNearEnd={feed.loadMore}
      onRenew={feed.renew}
      isTranslating={feed.isTranslating}
      onSaved={shared.onSaved}
      onDeleted={shared.onDeleted}
    />
  );
  return { open: setIndex, viewer };
}

function Timeline({ initial, shared, register }: { initial: Page<MemoryView>; shared: Shared; register: (api: FeedApi) => void }) {
  const feed = useMemoryFeed({ initial, order: "oldest" });
  const { open, viewer } = useViewer(feed, shared);
  const { replace, remove } = feed;
  useEffect(() => register({ replace, remove }), [register, replace, remove]);
  return (
    <>
      <MemoryCollage feed={feed} onOpen={open} />
      {viewer}
    </>
  );
}

function Gallery({
  initial,
  albumId,
  shared,
  register,
}: {
  initial: Page<MemoryView>;
  albumId: string | null;
  shared: Shared;
  register: (api: FeedApi) => void;
}) {
  const feed = useMemoryFeed({ initial, order: "newest", albumId });
  const { open, viewer } = useViewer(feed, shared);
  const { replace, remove } = feed;
  useEffect(() => register({ replace, remove }), [register, replace, remove]);
  return (
    <>
      <MasonryGallery
        feed={feed}
        onOpen={open}
        empty={<p className="max-w-measure text-ink-soft">{shared.emptyText}</p>}
      />
      {viewer}
    </>
  );
}

export function MemoriesExperience({
  total,
  timeline,
  gallery,
  galleryAlbumId,
  albums,
  members,
}: {
  total: number;
  timeline: Page<MemoryView>;
  gallery: Page<MemoryView>;
  galleryAlbumId: string | null;
  albums: readonly AlbumView[];
  members: readonly MemberName[];
}) {
  const { locale, t } = useI18n();
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState<string | null>(galleryAlbumId);
  const [count, setCount] = useState(total);

  const feeds = useRef<{ timeline?: FeedApi; gallery?: FeedApi }>({});
  const registerTimeline = useCallback((api: FeedApi) => void (feeds.current.timeline = api), []);
  const registerGallery = useCallback((api: FeedApi) => void (feeds.current.gallery = api), []);

  const shared: Shared = {
    members,
    albums,
    emptyText: t.memories.emptyAlbum.title,
    onSaved: (memory) => {
      feeds.current.timeline?.replace(memory);
      feeds.current.gallery?.replace(memory);
    },
    onDeleted: (id) => {
      feeds.current.timeline?.remove(id);
      feeds.current.gallery?.remove(id);
      setCount((value) => Math.max(0, value - 1));
    },
  };

  const choose = (albumId: string | null) => {
    setFilter(albumId);
    const url = albumId ? `${memoriesPath(locale)}?album=${albumId}` : memoriesPath(locale);
    window.history.replaceState(null, "", url);
  };

  // The gallery's first page came from the server only for the initial filter.
  const galleryInitial: Page<MemoryView> = filter === galleryAlbumId ? gallery : { items: [], nextOffset: 0 };

  return (
    <>
      <PageHeader
        title={t.nav.memories}
        standfirst={t.pages.memoriesIntro}
        context={count > 0 ? plural(t.memories.count, count, locale) : undefined}
        actions={
          <>
            <Button asChild>
              <Link href={newMemoriesPath(locale)}>{t.memories.add}</Link>
            </Button>
            <Button variant="secondary" onClick={() => setCreating(true)}>
              {t.memories.newAlbum}
            </Button>
          </>
        }
      />
      <AlbumFormDialog key={String(creating)} open={creating} onOpenChange={setCreating} />

      {count === 0 && timeline.items.length === 0 ? (
        <Section>
          <EmptyState
            title={t.memories.empty.title}
            body={t.memories.empty.body}
            action={
              <Button asChild>
                <Link href={newMemoriesPath(locale)}>{t.memories.empty.action}</Link>
              </Button>
            }
          />
        </Section>
      ) : (
        <Section aria-labelledby="timeline-title">
          <Timeline initial={timeline} shared={shared} register={registerTimeline} />
        </Section>
      )}

      <Section aria-labelledby="albums-title" className="flex flex-col gap-6">
        <h2 id="albums-title" className="type-heading">
          {t.memories.albums}
        </h2>
        {albums.length === 0 ? (
          <p className="max-w-measure text-ink-soft">{t.memories.noAlbums}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-5">
            {albums.map((album) => (
              <li key={album.id}>
                <AlbumCover
                  href={albumPath(locale, album.id)}
                  title={album.title}
                  count={plural(t.memories.count, album.count, locale)}
                  cover={{
                    kind: album.cover?.kind ?? "photo",
                    src: album.cover?.urls.thumb,
                    posterSrc: album.cover?.urls.thumb,
                    alt: "",
                    width: album.cover?.width,
                    height: album.cover?.height,
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {count > 0 || timeline.items.length > 0 ? (
        <Section aria-labelledby="gallery-title" className="flex flex-col gap-8">
          <div className="flex flex-col gap-4">
            <h2 id="gallery-title" className="type-heading">
              {t.memories.gallery}
            </h2>
            {albums.length > 0 ? (
              <nav aria-label={t.memories.filterLabel} className="-mx-gutter overflow-x-auto px-gutter">
                <ul className="flex w-max gap-x-6">
                  {[{ id: null, title: t.memories.allMemories }, ...albums].map((album) => {
                    const active = filter === album.id;
                    return (
                      <li key={album.id ?? "all"}>
                        <button
                          type="button"
                          aria-pressed={active}
                          onClick={() => choose(album.id)}
                          className={cn(
                            "inline-flex min-h-11 cursor-pointer items-center text-small whitespace-nowrap underline-offset-[8px] transition-colors duration-200",
                            active
                              ? "font-semibold text-ink underline decoration-brand decoration-[1.5px]"
                              : "text-ink-soft hover:text-ink",
                          )}
                        >
                          {album.title}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </nav>
            ) : null}
          </div>
          <Gallery
            key={filter ?? "all"}
            initial={galleryInitial}
            albumId={filter}
            shared={shared}
            register={registerGallery}
          />
        </Section>
      ) : null}
    </>
  );
}
