import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BoardExperience } from "@/features/board/components/board-experience";
import { getI18n } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: `${t.design.title} · ${t.board.title}` };
}

/**
 * Development only (404 in production): the real board editor on an
 * in-memory backend, to try every tool and gesture without an account.
 * Nothing is saved and nobody else sees it.
 */
export default async function BoardDesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const { t } = await getI18n();
  return (
    <BoardExperience
      demo
      data={{ boardId: "demo", spaceId: "demo", background: "cork", items: [], media: {} }}
      me={{ id: "00000000-0000-4000-8000-000000000001", name: t.together.you, ink: 1 }}
      partner={null}
      className="h-dvh w-full"
    />
  );
}
