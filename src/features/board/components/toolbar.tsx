"use client";

/**
 * The main toolbar, floating at the bottom of the board: how to interact
 * (select, draw, erase), what to add (note, text, shape, sticker, photos),
 * the board's surface, and undo / redo. On a phone the surface and undo /
 * redo move up to the BoardBar so the strip fits without scrolling, and
 * the whole toolbar steps aside while you write.
 */
import {
  Eraser,
  ImagePlus,
  MousePointer2,
  PenLine,
  Redo2,
  Shapes,
  Sticker,
  StickyNote,
  Type,
  Undo2,
  Wallpaper,
} from "lucide-react";
import { useRef, type ComponentProps } from "react";
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import { swatchStyle } from "../art/backgrounds";
import { SHAPE_SIZE, ShapeIcon } from "../art/shapes";
import { STICKER_ART, StickerArt } from "../art/stickers";
import { tilt } from "../client/editor";
import { useHistoryState, useUi } from "../client/store";
import { BACKGROUNDS, BRUSH_SIZES, INKS, PAPERS, SHAPES, STICKERS, type ShapeKey, type StickerKey } from "../constants";
import { Choices, Divider, PanelLabel, Popover, Swatches, ToolButton } from "./controls";
import { useBoard, useDefaultInk } from "./context";

export function Toolbar() {
  const { t } = useI18n();
  const tb = t.board;
  const { editor } = useBoard();
  const { store } = editor;
  const ui = useUi(store);
  const ink = useDefaultInk(store);
  const fileInput = useRef<HTMLInputElement>(null);

  const typing = ui.editingId !== null;

  const setTool = (tool: typeof ui.tool) => {
    if (store.ui.editingId) (document.activeElement as HTMLElement | null)?.blur();
    editor.select(null);
    store.setUi({ tool });
  };

  const addNote = () => {
    setTool("select");
    const item = editor.add({
      kind: "note",
      mediaAssetId: null,
      ...editor.placeAtCenter(260, 250),
      content: {
        text: "",
        font: "hand",
        size: 38,
        color: INKS[0],
        align: "center",
        style: "sticky",
        paper: PAPERS[Math.floor(Math.random() * 4)],
      },
    });
    if (item) editor.startEditing(item.id);
  };

  const addText = () => {
    setTool("select");
    const item = editor.add(
      {
        kind: "text",
        mediaAssetId: null,
        ...editor.placeAtCenter(440, 72, tilt(2)),
        content: { text: "", font: "hand", size: 56, color: ink, align: "left" },
      },
      { record: false },
    );
    if (item) editor.startEditing(item.id);
  };

  const addShape = (shape: ShapeKey) => {
    setTool("select");
    const size = SHAPE_SIZE[shape];
    editor.add({
      kind: "shape",
      mediaAssetId: null,
      ...editor.placeAtCenter(size.width, size.height),
      content: {
        shape,
        color: ink === INKS[0] ? INKS[1] : ink,
        fill: shape === "heart" || shape === "sparkle",
        stroke: 6,
      },
    });
  };

  const addSticker = (sticker: StickerKey) => {
    setTool("select");
    const art = STICKER_ART[sticker];
    editor.add({
      kind: "sticker",
      mediaAssetId: null,
      ...editor.placeAtCenter(art.width, art.height, tilt(sticker === "tape" ? 10 : 6)),
      content: { sticker },
    });
  };

  return (
    <div className={cn("pointer-events-none absolute inset-x-0 bottom-3 flex flex-col items-center gap-2 px-2 lg:bottom-5", typing && "max-sm:hidden")}>
      {ui.tool === "pen" ? (
        <div className="pointer-events-auto flex max-w-full items-center gap-3 overflow-x-auto rounded-sheet bg-paper/95 px-3 py-1.5 shadow-float ring-1 ring-line backdrop-blur-md">
          <Swatches label={tb.pen.color} colors={INKS} value={ui.pen.color} onChange={(color) => store.setUi({ pen: { ...ui.pen, color } })} />
          <Divider />
          <Choices
            label={tb.pen.size}
            options={BRUSH_SIZES}
            value={ui.pen.size as (typeof BRUSH_SIZES)[number]}
            onChange={(size) => store.setUi({ pen: { ...ui.pen, size } })}
            render={(size) => ({
              label: tb.pen.sizes[BRUSH_SIZES.indexOf(size)],
              content: (
                <span
                  className="rounded-full"
                  style={{ width: 4 + size * 0.75, height: 4 + size * 0.75, backgroundColor: ui.pen.color }}
                />
              ),
            })}
            className="flex-nowrap"
          />
        </div>
      ) : null}

      <div
        role="toolbar"
        aria-label={tb.tools.label}
        className="pointer-events-auto flex max-w-full items-center gap-0.5 overflow-x-auto rounded-sheet bg-paper/95 p-1 shadow-float ring-1 ring-line backdrop-blur-md [scrollbar-width:none]"
      >
        <ToolButton label={tb.tools.select} toggle active={ui.tool === "select"} onClick={() => setTool("select")}>
          <MousePointer2 />
        </ToolButton>
        <ToolButton label={tb.tools.pen} toggle active={ui.tool === "pen"} onClick={() => setTool(ui.tool === "pen" ? "select" : "pen")}>
          <PenLine />
        </ToolButton>
        <ToolButton label={tb.tools.eraser} toggle active={ui.tool === "eraser"} onClick={() => setTool(ui.tool === "eraser" ? "select" : "eraser")}>
          <Eraser />
        </ToolButton>
        <Divider />
        <ToolButton label={tb.tools.note} onClick={addNote}>
          <StickyNote />
        </ToolButton>
        <ToolButton label={tb.tools.text} onClick={addText}>
          <Type />
        </ToolButton>
        <Popover label={tb.tools.shape} icon={<Shapes />} panelClassName="w-[19rem]">
          {(close) => (
            <div className="grid grid-cols-5 gap-1">
              {SHAPES.map((shape) => (
                <ToolButton
                  key={shape}
                  label={tb.shapes[shape]}
                  className="h-12 text-ink"
                  onClick={() => {
                    addShape(shape);
                    close();
                  }}
                >
                  <ShapeIcon shape={shape} />
                </ToolButton>
              ))}
            </div>
          )}
        </Popover>
        <Popover label={tb.tools.sticker} icon={<Sticker />} panelClassName="w-[20rem]">
          {(close) => (
            <div className="grid grid-cols-5 gap-1">
              {STICKERS.map((sticker) => {
                const art = STICKER_ART[sticker];
                const scale = 40 / Math.max(art.width, art.height);
                return (
                  <ToolButton
                    key={sticker}
                    label={tb.stickers[sticker]}
                    className="h-14"
                    onClick={() => {
                      addSticker(sticker);
                      close();
                    }}
                  >
                    <span style={{ width: art.width * scale, height: art.height * scale }} className="block">
                      <StickerArt sticker={sticker} />
                    </span>
                  </ToolButton>
                );
              })}
            </div>
          )}
        </Popover>
        <ToolButton label={tb.tools.photo} onClick={() => fileInput.current?.click()}>
          <ImagePlus />
        </ToolButton>
        <input
          ref={fileInput}
          type="file"
          accept="image/*,.heic,.heif"
          multiple
          hidden
          onChange={(event) => {
            const files = [...(event.target.files ?? [])];
            event.target.value = "";
            if (files.length) void editor.addPhotos(files);
          }}
        />
        {/* On a phone these live in the bar at the top (see BoardBar). */}
        <div className="contents max-sm:hidden">
          <Divider />
          <SurfacePicker />
          <Divider />
          <HistoryButtons />
        </div>
      </div>
    </div>
  );
}

/** Picks the board's surface (cork, cream, ...): a change both partners see. */
export function SurfacePicker({ side = "top" }: { side?: ComponentProps<typeof Popover>["side"] }) {
  const { t } = useI18n();
  const tb = t.board;
  const { editor } = useBoard();
  const ui = useUi(editor.store);
  return (
    <Popover label={tb.tools.background} icon={<Wallpaper />} side={side} panelClassName="w-[19rem]">
      {(close) => (
        <>
          <PanelLabel>{tb.tools.background}</PanelLabel>
          <div role="radiogroup" aria-label={tb.tools.background} className="grid grid-cols-3 gap-2">
            {BACKGROUNDS.map((background) => (
              <button
                key={background}
                type="button"
                role="radio"
                aria-checked={ui.background === background}
                onClick={() => {
                  editor.setBackground(background);
                  close();
                }}
                className="flex flex-col items-center gap-1.5 rounded-control p-1 text-caption text-ink-soft hover:bg-ivory"
              >
                <span
                  className={cn(
                    "h-12 w-full rounded-control shadow-[inset_0_0_0_1px_rgb(0_0_0/0.1)]",
                    ui.background === background && "ring-2 ring-brand ring-offset-2 ring-offset-paper",
                  )}
                  style={swatchStyle(background)}
                />
                {tb.backgrounds[background]}
              </button>
            ))}
          </div>
        </>
      )}
    </Popover>
  );
}

export function HistoryButtons() {
  const { t } = useI18n();
  const { editor } = useBoard();
  const { canUndo, canRedo } = useHistoryState(editor.store);
  return (
    <>
      <ToolButton label={t.board.tools.undo} disabled={!canUndo} onClick={() => editor.undo()}>
        <Undo2 />
      </ToolButton>
      <ToolButton label={t.board.tools.redo} disabled={!canRedo} onClick={() => editor.redo()}>
        <Redo2 />
      </ToolButton>
    </>
  );
}
