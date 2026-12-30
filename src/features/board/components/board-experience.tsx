"use client";

/**
 * The Canvas: one shared board for the two of you.
 *
 * Owns the editor for this visit (store, camera, undo history, save queue,
 * live connection), the keyboard shortcuts, pasting photos, and the warning
 * before leaving while changes are still being saved.
 *
 * Keyboard: ⌘/Ctrl+Z undo, ⇧⌘Z or Ctrl+Y redo, Delete remove, ⌘/Ctrl+D
 * duplicate, arrows nudge (⇧ for more), Enter write, [ and ] layer order,
 * V select, P draw, E erase, + / − / 0 zoom, Escape deselect.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { boardFontVariables } from "../art/fonts";
import { BoardEditor, type Notice } from "../client/editor";
import { MemoryBoardBackend } from "../client/memory-backend";
import { SupabaseBoardBackend } from "../client/supabase-backend";
import type { BoardData } from "../types";
import { BoardBar } from "./board-bar";
import { BoardProvider, type BoardPerson } from "./context";
import { ItemToolbar } from "./item-toolbar";
import { Toolbar } from "./toolbar";
import { Viewport } from "./viewport";
import { WritingView } from "./writing-view";

const typingIn = (target: EventTarget | null) =>
  target instanceof HTMLElement && !!target.closest("input, textarea, select, [contenteditable='true']");

export function BoardExperience({
  data,
  me,
  partner,
  demo = false,
  className,
}: {
  data: BoardData;
  me: BoardPerson;
  partner: BoardPerson | null;
  /** The development style guide: an in-memory board, nothing saved. */
  demo?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const [editor] = useState(() =>
    new BoardEditor(
      demo
        ? new MemoryBoardBackend()
        : new SupabaseBoardBackend({ boardId: data.boardId, spaceId: data.spaceId, userId: me.id }),
      data,
    ),
  );

  useEffect(() => {
    editor.setNoticeHandler((notice: Notice) => {
      const tb = t.board;
      if (notice.type === "refused") toast.error(tb.errors.refused);
      else if (notice.type === "tooLong") toast(tb.errors.tooLong);
      else {
        const reason = notice.error === "notImage" ? tb.upload.notImage : t.media.uploadErrors[notice.error];
        toast.error(interpolate(tb.upload.failed, { name: notice.name, reason }));
      }
    });
  }, [editor, t]);

  useEffect(() => {
    editor.start();
    return () => editor.stop();
  }, [editor]);

  // Don't lose what's still on its way.
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (document.activeElement instanceof HTMLTextAreaElement) document.activeElement.blur();
      if (editor.unsaved) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [editor]);

  // Paste photos straight onto the board.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      if (typingIn(event.target)) return;
      const files = [...(event.clipboardData?.files ?? [])].filter((file) => file.type.startsWith("image/"));
      if (files.length === 0) return;
      event.preventDefault();
      void editor.addPhotos(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [editor]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (typingIn(event.target) || event.defaultPrevented) return;
      const { store, camera } = editor;
      const mod = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();
      const selected = store.ui.selectedId ? store.get(store.ui.selectedId) : undefined;

      const handled = (() => {
        if (mod && key === "z") {
          if (event.shiftKey) editor.redo();
          else editor.undo();
          return true;
        }
        if (mod && key === "y") {
          editor.redo();
          return true;
        }
        if (mod && (key === "=" || key === "+")) {
          camera.zoomBy(1.25);
          return true;
        }
        if (mod && key === "-") {
          camera.zoomBy(1 / 1.25);
          return true;
        }
        if (mod && key === "0") {
          camera.fit();
          return true;
        }
        if (mod) {
          if (key === "d" && selected) {
            editor.duplicate(selected.id);
            return true;
          }
          if (key === "]" && selected) {
            editor.arrange(selected.id, "front");
            return true;
          }
          if (key === "[" && selected) {
            editor.arrange(selected.id, "back");
            return true;
          }
          return false;
        }
        if (event.key === "Escape") {
          if (store.ui.tool !== "select") store.setUi({ tool: "select" });
          editor.select(null);
          return true;
        }
        if (key === "v" || key === "p" || key === "e") {
          editor.select(null);
          store.setUi({ tool: key === "v" ? "select" : key === "p" ? "pen" : "eraser" });
          return true;
        }
        if (key === "+" || key === "=") {
          camera.zoomBy(1.25);
          return true;
        }
        if (key === "-") {
          camera.zoomBy(1 / 1.25);
          return true;
        }
        if (!selected) return false;
        if (event.key === "Delete" || event.key === "Backspace") {
          editor.remove(selected.id);
          return true;
        }
        if (event.key === "Enter") {
          editor.startEditing(selected.id);
          return true;
        }
        if (key === "]" || key === "[") {
          editor.arrange(selected.id, key === "]" ? "forward" : "backward");
          return true;
        }
        const step = event.shiftKey ? 20 : 2;
        const nudge: Record<string, [number, number]> = {
          ArrowLeft: [-step, 0],
          ArrowRight: [step, 0],
          ArrowUp: [0, -step],
          ArrowDown: [0, step],
        };
        const delta = nudge[event.key];
        if (delta) {
          editor.change(selected.id, { x: selected.x + delta[0], y: selected.y + delta[1] });
          return true;
        }
        return false;
      })();
      if (handled) event.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editor]);

  return (
    <BoardProvider value={{ editor, me, partner }}>
      <div className={cn(boardFontVariables, "relative overflow-hidden bg-plate", className)}>
        <Viewport />
        <BoardBar />
        <ItemToolbar />
        <Toolbar />
        <WritingView />
      </div>
    </BoardProvider>
  );
}
