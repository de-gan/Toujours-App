"use client";

/**
 * One element on the board, positioned in board units and drawn by kind.
 * Subscribes only to its own element (and the partner's live drag of it),
 * so moving one thing never re-renders the others.
 */
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { FONT_FAMILY, FONT_TUNING } from "../art/fonts";
import { HitLine, ShapeArt } from "../art/shapes";
import { StickerArt, STICKER_ART } from "../art/stickers";
import { useItem, useLive, useMedia } from "../client/store";
import { FRAME_MARGINS, smoothPath } from "../geometry";
import type { BoardItem, ItemOf, NoteContent, TextContent } from "../model";
import { useBoard, useSelect, useZoomStep } from "./context";

const PAPER_SHADOW = "0 1px 1.5px rgb(0 0 0 / 0.2), 0 12px 24px -14px rgb(0 0 0 / 0.55)";
const STICKER_SHADOW = "drop-shadow(0 1px 0.8px rgb(0 0 0 / 0.28)) drop-shadow(0 6px 8px rgb(0 0 0 / 0.16))";
const PRINT_WHITE = "#fbfaf6";

export const ItemView = memo(function ItemView({ id }: { id: string }) {
  const { editor } = useBoard();
  const { t } = useI18n();
  const item = useItem(editor.store, id);
  const live = useLive(editor.store, id);
  const editing = useSelect(editor.store, "ui", () => editor.store.ui.editingId === id);
  const selectMode = useSelect(editor.store, "ui", () => editor.store.ui.tool === "select");
  const selected = useSelect(editor.store, "ui", () => editor.store.ui.selectedId === id);
  if (!item) return null;
  const g = live ?? item;

  return (
    <div
      data-item-id={id}
      role="button"
      tabIndex={0}
      aria-label={describe(item, t.board)}
      aria-roledescription={t.board.kinds[item.kind]}
      onFocus={() => {
        if (editor.store.ui.selectedId === id) return;
        editor.select(id);
        // Reached with the keyboard while off screen: bring it into view.
        const { x, y } = editor.camera.toScreen({ x: item.x + item.width / 2, y: item.y + item.height / 2 });
        const { width, height } = editor.camera.size;
        if (x < 0 || y < 0 || x > width || y > height) editor.camera.centerOn({ x: item.x + item.width / 2, y: item.y + item.height / 2 });
      }}
      className={cn(
        "absolute top-0 left-0 outline-none",
        // A doodle or a line catches the pointer only on its ink (see its
        // art) so what lies under its empty box stays reachable; selected, its
        // whole box can be dragged.
        !selected && hollow(item) && "pointer-events-none",
      )}
      style={{
        width: g.width,
        height: g.height,
        transform: `translate(${g.x}px, ${g.y}px) rotate(${g.rotation}deg)`,
        transition: live ? "transform 90ms linear, width 90ms linear, height 90ms linear" : undefined,
        cursor: selectMode && !editing ? "move" : undefined,
      }}
    >
      <ItemBody item={item} editing={editing} />
    </div>
  );
});

/** Items mostly made of empty space around a line. */
function hollow(item: BoardItem): boolean {
  return item.kind === "drawing" || item.kind === "shape";
}

function describe(item: BoardItem, tb: ReturnType<typeof useI18n>["t"]["board"]): string {
  const short = (text: string) => (text.length > 80 ? `${text.slice(0, 80)}…` : text);
  switch (item.kind) {
    case "photo":
      return item.content.caption ? interpolate(tb.describe.photoCaption, { caption: short(item.content.caption) }) : tb.describe.photo;
    case "text":
      return interpolate(tb.describe.text, { text: short(item.content.text) });
    case "note":
      return item.content.text ? interpolate(tb.describe.note, { text: short(item.content.text) }) : tb.describe.emptyNote;
    case "shape":
      return interpolate(tb.describe.shape, { shape: tb.shapes[item.content.shape] });
    case "sticker":
      return interpolate(tb.describe.sticker, { sticker: tb.stickers[item.content.sticker] });
    case "drawing":
      return tb.describe.drawing;
  }
}

function ItemBody({ item, editing }: { item: BoardItem; editing: boolean }) {
  switch (item.kind) {
    case "photo":
      return <PhotoBody item={item} editing={editing} />;
    case "text":
      return <TextBody item={item} editing={editing} />;
    case "note":
      return <NoteBody item={item} editing={editing} />;
    case "shape":
      return (
        <ShapeArt
          shape={item.content.shape}
          width={item.width}
          height={item.height}
          color={item.content.color}
          fill={item.content.fill}
          stroke={item.content.stroke}
        />
      );
    case "sticker":
      return (
        <div className="h-full w-full" style={{ filter: STICKER_SHADOW }}>
          <StickerArt sticker={item.content.sticker} color={item.content.color} />
        </div>
      );
    case "drawing": {
      const path = smoothPath(item.content.points);
      return (
        <svg
          viewBox={`0 0 ${item.content.w0} ${item.content.h0}`}
          width="100%"
          height="100%"
          preserveAspectRatio="none"
          aria-hidden
          className="pointer-events-none block overflow-visible"
        >
          <path
            d={path}
            fill="none"
            stroke={item.content.color}
            strokeWidth={item.content.size}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <HitLine d={path} width={item.content.size} />
        </svg>
      );
    }
  }
}

/* ----------------------------------------------------------------- photos */

function PhotoBody({ item, editing }: { item: ItemOf<"photo">; editing: boolean }) {
  const { editor } = useBoard();
  const { t } = useI18n();
  const media = useMedia(editor.store).get(item.mediaAssetId);
  const zoom = useZoomStep(editor.camera);
  const failed = useRef(false);
  const { frame, caption } = item.content;
  const [side, top, bottom] = FRAME_MARGINS[frame];
  const w = item.width;
  // The small copy while it's small on screen; the large one when looked at closely.
  const src = w * zoom > 560 ? (media?.urls.display ?? media?.urls.thumb) : (media?.urls.thumb ?? media?.urls.display);

  return (
    <div
      className="relative h-full w-full"
      style={{
        padding: `${top * w}px ${side * w}px ${bottom * w}px`,
        background: frame === "bare" ? undefined : PRINT_WHITE,
        boxShadow: PAPER_SHADOW,
      }}
    >
      <div className="relative h-full w-full overflow-hidden bg-[#e6dfd3]">
        {src ? (
          // Signed, private URLs that expire: next/image's optimiser can't cache them usefully.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={src}
            alt=""
            draggable={false}
            decoding="async"
            className="pointer-events-none h-full w-full object-cover select-none"
            onError={() => {
              if (failed.current) return;
              failed.current = true;
              editor.refreshMedia(item.mediaAssetId);
            }}
            onLoad={() => {
              failed.current = false;
            }}
          />
        ) : null}
        <div aria-hidden className="pointer-events-none absolute inset-0 shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]" />
      </div>
      {frame === "polaroid" ? (
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center" style={{ height: bottom * w, padding: `0 ${side * w}px` }}>
          {editing ? (
            <TextEditor
              id={item.id}
              initial={caption ?? ""}
              placeholder={t.board.placeholder.caption}
              style={{ ...letteringStyle("hand", w * 0.075, "#2b2724", "center"), height: "100%" }}
              maxLength={200}
            />
          ) : caption ? (
            <p
              className="w-full overflow-hidden break-words whitespace-pre-wrap"
              style={{ ...letteringStyle("hand", w * 0.075, "#2b2724", "center"), maxHeight: bottom * w }}
            >
              {caption}
            </p>
          ) : null}
        </div>
      ) : null}
      {frame === "tape" ? (
        <div
          aria-hidden
          className="absolute left-1/2"
          style={{ width: w * 0.46, height: w * 0.125, top: -w * 0.06, transform: "translateX(-50%) rotate(-3deg)" }}
        >
          <StickerArt sticker="tape" />
        </div>
      ) : null}
      {frame === "pin" ? (
        <div
          aria-hidden
          className="absolute left-1/2"
          style={{
            width: w * 0.11,
            height: (w * 0.11 * STICKER_ART.pin.height) / STICKER_ART.pin.width,
            top: -w * 0.05,
            transform: "translateX(-50%)",
            filter: STICKER_SHADOW,
          }}
        >
          <StickerArt sticker="pin" />
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------ lettering */

function letteringStyle(font: TextContent["font"], size: number, color: string, align: TextContent["align"]): CSSProperties {
  return {
    fontFamily: FONT_FAMILY[font],
    fontSize: size,
    lineHeight: FONT_TUNING[font].lineHeight,
    fontWeight: FONT_TUNING[font].weight,
    color,
    textAlign: align,
  };
}

function TextBody({ item, editing }: { item: ItemOf<"text">; editing: boolean }) {
  const { t } = useI18n();
  const { font, size, color, align, text } = item.content;
  const style = letteringStyle(font, size, color, align);
  if (editing) {
    return <TextEditor id={item.id} initial={text} placeholder={t.board.placeholder.text} style={style} grow="fit" />;
  }
  return (
    <p className="h-full w-full break-words whitespace-pre-wrap select-none" style={style}>
      {text}
    </p>
  );
}

/** A paper note: sticky, index card, lined or torn. */
function NoteBody({ item, editing }: { item: ItemOf<"note">; editing: boolean }) {
  const { t } = useI18n();
  const { font, size, color, align, text } = item.content;
  const pad = Math.min(item.width, item.height) * 0.11;
  return (
    <div className="relative h-full w-full" style={{ ...paperStyle(item.content, item.width, size), padding: pad }}>
      {editing ? (
        <TextEditor
          id={item.id}
          initial={text}
          placeholder={t.board.placeholder.note}
          style={letteringStyle(font, size, color, align)}
          grow="atLeast"
          padding={pad}
        />
      ) : (
        <p className="h-full w-full overflow-hidden break-words whitespace-pre-wrap select-none" style={letteringStyle(font, size, color, align)}>
          {text}
        </p>
      )}
    </div>
  );
}

/** A deterministic torn edge along the bottom, as a clip path. */
function tornEdge(width: number): string {
  const steps = Math.max(12, Math.round(width / 14));
  const points = ["0% 0%", "100% 0%"];
  for (let i = steps; i >= 0; i--) {
    const x = (i / steps) * 100;
    const wobble = 2.2 + 1.8 * Math.sin(i * 2.7) + 1.2 * Math.cos(i * 5.1);
    points.push(`${x.toFixed(2)}% calc(100% - ${wobble.toFixed(1)}%)`);
  }
  return `polygon(${points.join(", ")})`;
}

function paperStyle(content: NoteContent, width: number, size: number): CSSProperties {
  const rule = Math.round(size * FONT_TUNING[content.font].lineHeight);
  switch (content.style) {
    case "sticky":
      return {
        background: `linear-gradient(165deg, ${content.paper} 0%, ${content.paper} 70%, color-mix(in srgb, ${content.paper} 88%, #000) 100%)`,
        boxShadow: "0 1px 1px rgb(0 0 0 / 0.15), 0 14px 18px -14px rgb(0 0 0 / 0.6)",
      };
    case "card":
      return {
        backgroundColor: content.paper,
        backgroundImage: `linear-gradient(to bottom, transparent ${rule * 1.4}px, rgb(196 111 124 / 0.55) ${rule * 1.4}px, rgb(196 111 124 / 0.55) ${rule * 1.4 + 2}px, transparent ${rule * 1.4 + 2}px), repeating-linear-gradient(to bottom, transparent 0 ${rule - 1.5}px, rgb(92 127 158 / 0.25) ${rule - 1.5}px ${rule}px)`,
        backgroundPosition: `0 0, 0 ${rule * 0.55}px`,
        boxShadow: PAPER_SHADOW,
      };
    case "lined":
      return {
        backgroundColor: content.paper,
        backgroundImage: `linear-gradient(to right, transparent ${width * 0.12}px, rgb(196 111 124 / 0.45) ${width * 0.12}px, rgb(196 111 124 / 0.45) ${width * 0.12 + 2}px, transparent ${width * 0.12 + 2}px), repeating-linear-gradient(to bottom, transparent 0 ${rule - 1.5}px, rgb(92 127 158 / 0.28) ${rule - 1.5}px ${rule}px)`,
        backgroundPosition: `0 0, 0 ${rule * 0.6}px`,
        boxShadow: PAPER_SHADOW,
      };
    case "torn":
      return {
        backgroundColor: content.paper,
        clipPath: tornEdge(width),
        filter: "drop-shadow(0 6px 8px rgb(0 0 0 / 0.22))",
      };
  }
}

/* ---------------------------------------------------------- text editor */

/**
 * Writing on an element, in place: same lettering, same size, rotated with
 * it. Committed when focus leaves (or Escape / ⌘↵); an empty new text is
 * dropped. `grow`: "fit" sizes the box to the text, "atLeast" only grows it.
 */
function TextEditor({
  id,
  initial,
  placeholder,
  style,
  grow,
  padding = 0,
  maxLength = 2000,
}: {
  id: string;
  initial: string;
  placeholder: string;
  style: CSSProperties;
  grow?: "fit" | "atLeast";
  padding?: number;
  maxLength?: number;
}) {
  const { editor } = useBoard();
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(initial);
  const committed = useRef(false);
  const baseHeight = useRef(editor.store.get(id)?.height ?? 0);

  useEffect(() => {
    const area = ref.current;
    if (!area) return;
    area.focus({ preventScroll: true });
    area.setSelectionRange(area.value.length, area.value.length);
  }, []);

  const measure = () => {
    const area = ref.current;
    if (!area || !grow) return undefined;
    // At zero height, scrollHeight is the text's own height.
    const previous = area.style.height;
    area.style.height = "0px";
    const needed = area.scrollHeight + padding * 2;
    area.style.height = previous;
    return grow === "fit" ? Math.max(24, needed) : Math.max(baseHeight.current, needed);
  };

  // Grow the box with the text while typing (shown locally; saved on commit).
  useLayoutEffect(() => {
    const height = measure();
    const item = editor.store.get(id);
    if (height !== undefined && item && Math.abs(item.height - height) > 1) editor.store.put({ ...item, height });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const commit = () => {
    if (committed.current) return;
    committed.current = true;
    editor.commitText(id, value, measure(), grow ? baseHeight.current : undefined);
    editor.finishEditing();
  };

  return (
    <textarea
      ref={ref}
      value={value}
      maxLength={maxLength}
      placeholder={placeholder}
      rows={1}
      onChange={(event) => setValue(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape" || (event.key === "Enter" && (event.metaKey || event.ctrlKey))) {
          event.preventDefault();
          ref.current?.blur();
        }
      }}
      className="block h-full w-full resize-none overflow-hidden border-0 bg-transparent p-0 outline-none placeholder:opacity-45"
      style={{ ...style, cursor: "text" }}
    />
  );
}
