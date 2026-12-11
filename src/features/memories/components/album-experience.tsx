"use client";

/**
 * One album: its details, its memories as a gallery, and its management
 * (add existing memories, upload new ones into it, rename, choose a cover,
 * remove a memory, delete). Both members may do all of this except delete,
 * which is for the album's creator or the space owner.
 */
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { plural } from "@/i18n/format";
import { removeFromAlbum } from "../actions";
import { useMemoryFeed } from "../client/use-memory-feed";
import { memoriesPath, newMemoriesPath } from "../paths";
import type { AlbumView, MemberName, MemoryView, Page } from "../types";
import { AlbumAddDialog, AlbumCoverDialog, AlbumDeleteDialog, AlbumFormDialog } from "./album-dialogs";
import { MasonryGallery } from "./masonry-gallery";
import { MemoryViewer } from "./memory-viewer";

type Open = "add" | "edit" | "cover" | "delete" | null;

export function AlbumExperience({
  album,
  initial,
  albums,
  members,
}: {
  album: AlbumView;
  initial: Page<MemoryView>;
  albums: readonly AlbumView[];
  members: readonly MemberName[];
}) {
  const { locale, t } = useI18n();
  const router = useRouter();
  const feed = useMemoryFeed({ initial, order: "newest", albumId: album.id });
  const [index, setIndex] = useState<number | null>(null);
  const [dialog, setDialog] = useState<Open>(null);
  const setOpen = (name: Exclude<Open, null>) => (open: boolean) => setDialog(open ? name : null);

  const remove = async (memory: MemoryView) => {
    const result = await removeFromAlbum(album.id, memory.id);
    if (!result.ok) return toast.error(t.memories.errors[result.error]);
    toast(t.memories.album.removed);
    if (index !== null && index >= feed.items.length - 1) setIndex(feed.items.length > 1 ? index - 1 : null);
    feed.remove(memory.id);
    router.refresh();
  };

  return (
    <>
      <Link
        href={memoriesPath(locale)}
        className="mb-8 inline-flex min-h-11 items-center gap-2 text-small text-ink-soft hover:text-ink lg:mb-12"
      >
        <ArrowLeft aria-hidden strokeWidth={1.5} className="size-4" />
        {t.memories.album.back}
      </Link>

      <PageHeader
        context={`${t.memories.album.label} · ${plural(t.memories.count, album.count, locale)}`}
        title={album.title}
        standfirst={album.description ?? undefined}
        actions={
          <>
            <Button onClick={() => setDialog("add")}>{t.memories.album.addMemories}</Button>
            <Button variant="secondary" asChild>
              <Link href={newMemoriesPath(locale, album.id)}>{t.memories.album.upload}</Link>
            </Button>
            <Button variant="quiet" onClick={() => setDialog("edit")}>
              {t.memories.album.edit}
            </Button>
            {feed.items.length > 0 ? (
              <Button variant="quiet" onClick={() => setDialog("cover")}>
                {t.memories.album.cover}
              </Button>
            ) : null}
            {album.canDelete ? (
              <Button variant="quiet" className="text-danger hover:text-danger" onClick={() => setDialog("delete")}>
                {t.memories.album.delete}
              </Button>
            ) : null}
          </>
        }
      />

      <Section>
        <MasonryGallery
          feed={feed}
          onOpen={setIndex}
          empty={<EmptyState title={t.memories.emptyAlbum.title} body={t.memories.emptyAlbum.body} />}
        />
      </Section>

      <MemoryViewer
        items={feed.items}
        index={index}
        onIndexChange={setIndex}
        members={members}
        albums={albums}
        hasMore={feed.hasMore}
        onNearEnd={feed.loadMore}
        onRenew={feed.renew}
        isTranslating={feed.isTranslating}
        onSaved={(memory) => {
          if (memory.albumIds.includes(album.id)) feed.replace(memory);
          else feed.remove(memory.id);
          router.refresh();
        }}
        onDeleted={(id) => {
          feed.remove(id);
          router.refresh();
        }}
        albumAction={{ label: t.memories.viewer.removeFromAlbum, run: (memory) => void remove(memory) }}
      />

      <AlbumAddDialog
        key={`add-${dialog === "add"}`}
        album={album}
        open={dialog === "add"}
        onOpenChange={setOpen("add")}
        onAdded={() => {
          void feed.reload();
          router.refresh();
        }}
      />
      <AlbumFormDialog key={`edit-${dialog === "edit"}`} album={album} open={dialog === "edit"} onOpenChange={setOpen("edit")} />
      <AlbumCoverDialog
        key={`cover-${dialog === "cover"}`}
        album={album}
        memories={feed.items}
        open={dialog === "cover"}
        onOpenChange={setOpen("cover")}
      />
      <AlbumDeleteDialog album={album} open={dialog === "delete"} onOpenChange={setOpen("delete")} />
    </>
  );
}
