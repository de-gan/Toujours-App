"use client";

import { useState } from "react";
import { ColoringScreen, type ScreenBackend } from "@/features/coloring/components/coloring-screen";
import { CreateFromPhoto } from "@/features/coloring/components/create-from-photo";
import { CardCaption, CardPicture, galleryGrid } from "@/features/coloring/components/work-card";
import type { IllustrationId } from "@/features/coloring/constants";
import { illustrationThumb } from "@/features/coloring/illustrations";
import type { OpenWork, Page, WorkState } from "@/features/coloring/types";
import { useI18n } from "@/i18n/client";

const ID = "00000000-0000-4000-8000-000000000001";

function memory(page: Page, shared: boolean): ScreenBackend {
  let state: WorkState = { id: ID, filled: [], round: 1, version: 1, shared, completedAt: null };
  const next = (change: Partial<WorkState>) => {
    state = { ...state, version: state.version + 1, ...change };
    return { ok: true as const, data: state };
  };
  return {
    save: async ({ round, add, remove }) => {
      if (round !== state.round || state.completedAt) return { ok: true, data: state };
      const filled = [...new Set([...state.filled, ...add])].filter((area) => !remove.includes(area));
      return next({ filled, completedAt: filled.length === page.regions.length ? new Date().toISOString() : null });
    },
    read: async () => ({ ok: true, data: state }),
    startOver: async () => next({ filled: [], round: state.round + 1, completedAt: null }),
    share: async (_, shared) => next({ shared }),
    remove: async () => ({ ok: true, data: null }),
  };
}

export function ColoringDemo({ pages }: { pages: { id: IllustrationId; page: Page }[] }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<{ work: OpenWork; backend: ScreenBackend } | null>(null);
  const start = (page: Page, source: OpenWork["source"], photo: File | null = null, shared = false) => {
    const state: WorkState = { id: ID, filled: [], round: 1, version: 1, shared, completedAt: null };
    localStorage.removeItem(`toujours:coloring:${ID}`);
    setOpen({ work: { state, source, page, mine: true, photoUrl: photo && URL.createObjectURL(photo) }, backend: memory(page, shared) });
  };
  if (open) return <ColoringScreen work={open.work} backend={open.backend} spaceId={null} userId="me" partner={t.together.someone} />;
  return (
    <main className="mx-auto flex max-w-wide flex-col gap-section px-gutter py-10">
      <CreateFromPhoto spaceId="" userId="" partner={t.together.someone} save={async ({ share }) => ({ ok: true, data: { id: ID, shared: share } })} onSaved={(_, page, photo, shared) => start(page, { kind: "photo", id: ID, title: "Photo" }, photo, shared)} />
      <ul className={galleryGrid}>
        {pages.map(({ id, page }) => (
          <li key={id}>
            <button type="button" className="group w-full cursor-pointer text-left" onClick={() => start(page, { kind: "illustration", id })}>
              <CardPicture src={illustrationThumb(id)} alt="" width={page.w} height={page.h} finished />
              <CardCaption title={t.coloring.illustrations[id]} detail={`${page.regions.length} · ${page.palette.length}`} share={null} finished={false} shared={false} finishedLabel="" sharedLabel="" />
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
