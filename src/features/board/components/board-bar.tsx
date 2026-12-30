"use client";

/**
 * Across the top of the board: its title, whether your partner is here,
 * whether everything is saved, and the zoom. On a phone, where pinching
 * zooms, undo / redo and the surface take the zoom buttons' place.
 */
import { Check, CloudOff, LoaderCircle, Maximize, ZoomIn, ZoomOut } from "lucide-react";
import { Sparkle } from "@/components/brand/ornament";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { useCamera } from "../client/camera";
import { usePeers, useStatus, useUi } from "../client/store";
import { ToolButton } from "./controls";
import { useBoard } from "./context";
import { HistoryButtons, SurfacePicker } from "./toolbar";

const chip = "pointer-events-auto flex items-center gap-2 rounded-sheet bg-paper/92 px-3 shadow-float ring-1 ring-line backdrop-blur-md";

export function BoardBar() {
  const { t, locale } = useI18n();
  const tb = t.board;
  const { editor, partner } = useBoard();
  const status = useStatus(editor.store);
  const typing = useUi(editor.store).editingId !== null;
  const peers = usePeers(editor.store);
  const view = useCamera(editor.camera);
  const partnerHere = partner !== null && peers.some((peer) => peer.userId === partner.id);
  const percent = Math.round(view.zoom * 100);

  return (
    <div className={cn("pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2 lg:p-4", typing && "max-sm:hidden")}>
      <div className={cn(chip, "min-h-11")}>
        <h1 className="flex items-center gap-2 font-serif text-subheading leading-none text-ink">
          <Sparkle className="size-2.5 text-gold" />
          {tb.title}
        </h1>
        {partner ? (
          <span className="flex items-center gap-1.5 border-l border-line pl-2.5 text-caption text-ink-soft" aria-live="polite">
            <span
              aria-hidden
              className={cn(
                "size-2 rounded-full transition-opacity",
                partner.ink === 1 ? "bg-ink-1" : "bg-ink-2",
                partnerHere ? "opacity-100" : "opacity-30",
              )}
            />
            {/* On a phone only the dot shows; the words stay for screen readers. */}
            <span className="sr-only sm:not-sr-only">
              {partnerHere ? interpolate(tb.presence.here, { name: partner.name }) : tb.presence.alone}
            </span>
          </span>
        ) : null}
      </div>

      <div className="flex items-center gap-2">
        <div
          className={cn(chip, "min-h-11 px-2.5", status === "offline" && "text-danger")}
          role="status"
          aria-live="polite"
          title={tb.status[status === "failed" ? "saving" : status]}
        >
          {status === "saving" ? (
            <LoaderCircle aria-hidden className="size-4 animate-spin text-ink-soft" />
          ) : status === "offline" ? (
            <CloudOff aria-hidden className="size-4" />
          ) : (
            <Check aria-hidden className="size-4 text-success" />
          )}
          <span className={cn("text-caption", status === "offline" ? "inline" : "sr-only")}>
            {tb.status[status === "failed" ? "saving" : status]}
          </span>
        </div>
        <div className={cn(chip, "gap-0 px-0.5 sm:hidden")}>
          <HistoryButtons />
          <SurfacePicker side="bottom" />
        </div>
        <div role="group" aria-label={tb.zoom.label} className={cn(chip, "gap-0 px-0.5")}>
          <ToolButton label={tb.zoom.out} className="max-sm:hidden" onClick={() => editor.camera.zoomBy(1 / 1.25)}>
            <ZoomOut />
          </ToolButton>
          <span className="hidden w-12 text-center text-caption text-ink-soft numerals-tabular sm:inline" aria-hidden>
            {interpolate(tb.zoom.level, { percent: percent.toLocaleString(locale) })}
          </span>
          <ToolButton label={tb.zoom.in} className="max-sm:hidden" onClick={() => editor.camera.zoomBy(1.25)}>
            <ZoomIn />
          </ToolButton>
          <ToolButton label={tb.zoom.fit} onClick={() => editor.camera.fit()}>
            <Maximize />
          </ToolButton>
        </div>
      </div>
    </div>
  );
}
