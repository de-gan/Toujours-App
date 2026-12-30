"use client";

/**
 * The element toolbar: appears with a selection, offering only what suits
 * that element (lettering for text, paper for notes, frames for photos,
 * colours for shapes…), plus layer order, duplicate and delete. It floats
 * above the element on larger screens and sits at the bottom on phones.
 */
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  BringToFront,
  ChevronDown,
  ChevronUp,
  Copy,
  Frame,
  Layers,
  Minus,
  Palette,
  Pencil,
  Plus,
  SendToBack,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { FONT_FAMILY } from "../art/fonts";
import { useCamera } from "../client/camera";
import { useItem, useUi } from "../client/store";
import {
  ALIGNS,
  BRUSH_SIZES,
  FILLABLE_SHAPES,
  FONTS,
  FONT_SIZE_MAX,
  FONT_SIZE_MIN,
  FRAMES,
  INKS,
  NOTE_STYLES,
  PAPERS,
  STROKE_WEIGHTS,
  TINTABLE_STICKERS,
} from "../constants";
import { STICKER_ART } from "../art/stickers";
import { bounds, clamp, photoHeight } from "../geometry";
import type { BoardItem, ItemOf, TextContent } from "../model";
import { Choices, Divider, PanelLabel, Popover, Swatches, ToolButton } from "./controls";
import { useBoard } from "./context";

const ALIGN_ICONS = { left: <AlignLeft />, center: <AlignCenter />, right: <AlignRight /> } as const;
const DOCK_BELOW = 640;

export function ItemToolbar() {
  const { t } = useI18n();
  const { editor } = useBoard();
  const { store, camera } = editor;
  const ui = useUi(store);
  const item = useItem(store, ui.selectedId ?? "");
  const view = useCamera(camera);
  if (!item || ui.tool !== "select") return null;

  const docked = camera.size.width < DOCK_BELOW;
  // On a phone the keyboard needs the room (writing-view.tsx).
  if (docked && ui.editingId) return null;
  let style: CSSProperties | undefined;
  let side: "top" | "bottom" = "top";
  if (!docked) {
    const box = bounds(item);
    const topLeft = camera.toScreen({ x: box.left, y: box.top });
    const bottomRight = camera.toScreen({ x: box.right, y: box.bottom });
    const centerX = (topLeft.x + bottomRight.x) / 2;
    const above = topLeft.y - 62 * Math.min(1, view.zoom) - 58;
    const top = above > 56 ? above : Math.min(bottomRight.y + 18, camera.size.height - 150);
    side = above > 56 ? "top" : "bottom";
    style = { left: clamp(centerX, 220, camera.size.width - 220), top };
  }

  return (
    <div
      className={
        docked
          ? "pointer-events-none absolute inset-x-0 bottom-[4.75rem] flex justify-center px-2"
          : "pointer-events-none absolute -translate-x-1/2"
      }
      style={style}
    >
      <div
        role="toolbar"
        aria-label={interpolate(t.board.item.label, { kind: t.board.kinds[item.kind] })}
        className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-sheet bg-paper/95 p-1 shadow-float ring-1 ring-line backdrop-blur-md [scrollbar-width:none]"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <KindControls item={item} side={side} />
        <CommonControls item={item} side={side} />
      </div>
    </div>
  );
}

function KindControls({ item, side }: { item: BoardItem; side: "top" | "bottom" }) {
  switch (item.kind) {
    case "photo":
      return <PhotoControls item={item} side={side} />;
    case "text":
    case "note":
      return <LetteringControls item={item} side={side} />;
    case "shape":
      return <ShapeControls item={item} side={side} />;
    case "sticker":
      return <StickerControls item={item} side={side} />;
    case "drawing":
      return <DrawingControls item={item} side={side} />;
  }
}

function CommonControls({ item, side }: { item: BoardItem; side: "top" | "bottom" }) {
  const { t } = useI18n();
  const ti = t.board.item;
  const { editor } = useBoard();
  // No divider after nothing: a sticker that cannot be tinted has no own controls.
  const ownControls = !(item.kind === "sticker" && !TINTABLE_STICKERS.includes(item.content.sticker));
  return (
    <>
      {ownControls ? <Divider /> : null}
      <Popover label={ti.layer} icon={<Layers />} side={side} panelClassName="w-60">
        {(close) => (
          <div className="flex flex-col">
            {(
              [
                ["front", <BringToFront key="f" />, ti.front],
                ["forward", <ChevronUp key="u" />, ti.forward],
                ["backward", <ChevronDown key="d" />, ti.backward],
                ["back", <SendToBack key="b" />, ti.back],
              ] as const
            ).map(([how, icon, label]) => (
              <ToolButton
                key={how}
                label={label}
                showLabel
                className="justify-start text-ink"
                onClick={() => {
                  editor.arrange(item.id, how);
                  close();
                }}
              >
                {icon}
              </ToolButton>
            ))}
          </div>
        )}
      </Popover>
      <ToolButton label={ti.duplicate} onClick={() => editor.duplicate(item.id)}>
        <Copy />
      </ToolButton>
      <ToolButton label={ti.delete} className="hover:text-danger" onClick={() => editor.remove(item.id)}>
        <Trash2 />
      </ToolButton>
    </>
  );
}

function ColorPopover({
  label,
  colors,
  value,
  onChange,
  side,
  extra,
}: {
  label: string;
  colors: readonly string[];
  value: string | undefined;
  onChange: (color: string) => void;
  side: "top" | "bottom";
  extra?: ReactNode;
}) {
  return (
    <Popover
      label={label}
      side={side}
      icon={
        <span
          className="size-5 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.18)]"
          style={{ backgroundColor: value ?? "transparent" }}
        />
      }
      panelClassName="w-[14.5rem]"
    >
      {() => (
        <>
          <PanelLabel>{label}</PanelLabel>
          <Swatches label={label} colors={colors} value={value} onChange={onChange} />
          {extra}
        </>
      )}
    </Popover>
  );
}

/* ---------------------------------------------------------------- photo */

function PhotoControls({ item, side }: { item: ItemOf<"photo">; side: "top" | "bottom" }) {
  const { t } = useI18n();
  const tb = t.board;
  const { editor } = useBoard();
  const { frame, aspect } = item.content;
  return (
    <>
      <Popover label={tb.item.frame} icon={<Frame />} side={side} panelClassName="w-64">
        {(close) => (
          <Choices
            label={tb.item.frame}
            options={FRAMES}
            value={frame}
            className="flex-col items-stretch"
            onChange={(next) => {
              // Keep the picture undistorted and the frame centred where it was.
              const height = photoHeight(item.width, aspect, next);
              editor.change(item.id, {
                content: { ...item.content, frame: next },
                height,
                y: item.y + (item.height - height) / 2,
              });
              close();
            }}
            render={(option) => ({
              label: tb.frames[option],
              content: <span className="w-full text-left text-small font-medium">{tb.frames[option]}</span>,
            })}
          />
        )}
      </Popover>
      {frame === "polaroid" ? (
        <ToolButton label={tb.item.caption} onClick={() => editor.startEditing(item.id)}>
          <Pencil />
        </ToolButton>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------ lettering */

function LetteringControls({ item, side }: { item: ItemOf<"text"> | ItemOf<"note">; side: "top" | "bottom" }) {
  const { t } = useI18n();
  const tb = t.board;
  const { editor } = useBoard();
  const content = item.content;
  const set = (patch: Partial<TextContent>, extra: Partial<Pick<BoardItem, "height">> = {}) =>
    editor.change(item.id, { content: { ...content, ...patch } as BoardItem["content"], ...extra });

  const resize = (factor: number) => {
    const size = clamp(Math.round(content.size * factor), FONT_SIZE_MIN, FONT_SIZE_MAX);
    if (size === content.size) return;
    // A text's box follows its lettering; a note keeps its paper.
    set({ size }, item.kind === "text" ? { height: Math.max(24, item.height * (size / content.size)) } : {});
  };

  return (
    <>
      <ToolButton label={tb.item.edit} onClick={() => editor.startEditing(item.id)}>
        <Pencil />
      </ToolButton>
      <Popover
        label={tb.item.font}
        side={side}
        icon={<span className="text-[1.25rem] leading-none" style={{ fontFamily: FONT_FAMILY[content.font] }}>Aa</span>}
        panelClassName="w-64"
      >
        {() => (
          <>
            <Choices
              label={tb.item.font}
              options={FONTS}
              value={content.font}
              className="flex-col items-stretch"
              onChange={(font) => set({ font })}
              render={(font) => ({
                label: tb.fonts[font],
                content: (
                  <span className="w-full text-left text-[1.35rem] leading-none text-ink" style={{ fontFamily: FONT_FAMILY[font] }}>
                    {tb.fonts[font]}
                  </span>
                ),
              })}
            />
            <Choices
              label={tb.item.align}
              options={ALIGNS}
              value={content.align}
              onChange={(align) => set({ align })}
              render={(align) => ({
                label: tb.item[`align${align[0].toUpperCase()}${align.slice(1)}` as "alignLeft" | "alignCenter" | "alignRight"],
                content: ALIGN_ICONS[align],
              })}
            />
          </>
        )}
      </Popover>
      <ToolButton label={tb.item.smaller} disabled={content.size <= FONT_SIZE_MIN} onClick={() => resize(1 / 1.15)}>
        <Minus />
      </ToolButton>
      <ToolButton label={tb.item.larger} disabled={content.size >= FONT_SIZE_MAX} onClick={() => resize(1.15)}>
        <Plus />
      </ToolButton>
      <ColorPopover label={tb.item.color} colors={INKS} value={content.color} onChange={(color) => set({ color })} side={side} />
      {item.kind === "note" ? (
        <Popover label={tb.item.paper} icon={<Palette />} side={side} panelClassName="w-[15rem]">
          {() => (
            <>
              <PanelLabel>{tb.item.paper}</PanelLabel>
              <Swatches
                label={tb.item.paper}
                colors={PAPERS}
                value={item.content.paper}
                onChange={(paper) => editor.change(item.id, { content: { ...item.content, paper } })}
              />
              <PanelLabel>{tb.item.style}</PanelLabel>
              <Choices
                label={tb.item.style}
                options={NOTE_STYLES}
                value={item.content.style}
                className="flex-col items-stretch"
                onChange={(style) => editor.change(item.id, { content: { ...item.content, style } })}
                render={(style) => ({
                  label: tb.notes[style],
                  content: <span className="w-full text-left text-small font-medium">{tb.notes[style]}</span>,
                })}
              />
            </>
          )}
        </Popover>
      ) : null}
    </>
  );
}

/* --------------------------------------------------------- shapes & co */

function ShapeControls({ item, side }: { item: ItemOf<"shape">; side: "top" | "bottom" }) {
  const { t } = useI18n();
  const ti = t.board.item;
  const { editor } = useBoard();
  const content = item.content;
  const set = (patch: Partial<typeof content>) => editor.change(item.id, { content: { ...content, ...patch } });
  return (
    <>
      <ColorPopover label={ti.color} colors={INKS} value={content.color} onChange={(color) => set({ color })} side={side} />
      {FILLABLE_SHAPES.includes(content.shape) ? (
        <ToolButton
          label={content.fill ? ti.outline : ti.fill}
          onClick={() => set({ fill: !content.fill })}
        >
          <span
            className="size-5 rounded-control border-2"
            style={{ borderColor: content.color, backgroundColor: content.fill ? "transparent" : content.color }}
          />
        </ToolButton>
      ) : null}
      <Popover label={ti.weight} icon={<SlidersHorizontal />} side={side} panelClassName="w-auto">
        {() => (
          <Choices
            label={ti.weight}
            options={STROKE_WEIGHTS}
            value={content.stroke as (typeof STROKE_WEIGHTS)[number]}
            className="flex-nowrap"
            onChange={(stroke) => set({ stroke })}
            render={(weight) => ({
              label: `${weight}`,
              content: <span className="block w-7 rounded-full" style={{ height: weight * 0.7, backgroundColor: content.color }} />,
            })}
          />
        )}
      </Popover>
    </>
  );
}

function StickerControls({ item, side }: { item: ItemOf<"sticker">; side: "top" | "bottom" }) {
  const { t } = useI18n();
  const { editor } = useBoard();
  if (!TINTABLE_STICKERS.includes(item.content.sticker)) return null;
  const value = item.content.color ?? STICKER_ART[item.content.sticker].color;
  return (
    <ColorPopover
      label={t.board.item.color}
      colors={[...PAPERS.slice(0, 5), ...INKS.slice(1, 8)]}
      value={value}
      onChange={(color) => editor.change(item.id, { content: { ...item.content, color } })}
      side={side}
    />
  );
}

function DrawingControls({ item, side }: { item: ItemOf<"drawing">; side: "top" | "bottom" }) {
  const { t } = useI18n();
  const tb = t.board;
  const { editor } = useBoard();
  const content = item.content;
  return (
    <>
      <ColorPopover
        label={tb.pen.color}
        colors={INKS}
        value={content.color}
        onChange={(color) => editor.change(item.id, { content: { ...content, color } })}
        side={side}
      />
      <Popover label={tb.pen.size} icon={<SlidersHorizontal />} side={side} panelClassName="w-auto">
        {() => (
          <Choices
            label={tb.pen.size}
            options={BRUSH_SIZES}
            value={content.size as (typeof BRUSH_SIZES)[number]}
            className="flex-nowrap"
            onChange={(size) => editor.change(item.id, { content: { ...content, size } })}
            render={(size) => ({
              label: tb.pen.sizes[BRUSH_SIZES.indexOf(size)],
              content: (
                <span className="rounded-full" style={{ width: 4 + size * 0.75, height: 4 + size * 0.75, backgroundColor: content.color }} />
              ),
            })}
          />
        )}
      </Popover>
    </>
  );
}
