"use client";

/**
 * The board surface and everything on it, plus every pointer gesture:
 *
 *   one finger / mouse on an element   select it and move it
 *   on a corner handle / top handle    resize / rotate (Shift: free ratio, no snapping)
 *   on the empty board                 deselect and pan
 *   two fingers                        pinch to zoom and pan (cancels a stroke in progress)
 *   wheel / trackpad                   pan; with Ctrl or ⌘ (or a trackpad pinch) zoom
 *   pen tool                           draw; eraser tool: rub over drawings
 *   double tap / double click          write in a text, note or photo caption
 *   drop or paste image files          pin photos
 *
 * The camera transform is written straight to the board layer (no React
 * render per frame). Pen strokes in progress are drawn into one SVG path.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useI18n } from "@/i18n/client";
import { interpolate } from "@/i18n/format";
import { cn } from "@/lib/utils";
import { BACKGROUND_STYLE } from "../art/backgrounds";
import { PROPORTIONAL_SHAPES } from "../art/shapes";
import { useOrder, useUi, useUploads } from "../client/store";
import { BOARD_HEIGHT, BOARD_WIDTH, FONT_SIZE_MAX, FONT_SIZE_MIN } from "../constants";
import {
  clamp,
  resizeFromCorner,
  rotateTowards,
  smoothPath,
  snapAngle,
  type Corner,
  type Point,
} from "../geometry";
import type { BoardItem } from "../model";
import { useBoard } from "./context";
import { ItemView } from "./item-view";
import { SelectionLayer } from "./selection";

type Mode =
  | { type: "idle" }
  | { type: "pan"; last: Point }
  | { type: "pinch"; last: { mid: Point; distance: number } }
  | { type: "press"; id: string; start: Point; startBoard: Point; item: BoardItem; moved: boolean; touch: boolean }
  | { type: "resize"; corner: Corner; start: BoardItem }
  | { type: "rotate"; start: BoardItem; from: Point }
  | { type: "draw"; points: Point[] }
  | { type: "erase" };

const DOUBLE_TAP_MS = 350;
const ERASER_RADIUS = 14;

function isProportional(item: BoardItem): boolean {
  if (item.kind === "note") return false;
  if (item.kind === "shape") return PROPORTIONAL_SHAPES.includes(item.content.shape);
  return true;
}

function pinchOf(a: Point, b: Point) {
  return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.hypot(a.x - b.x, a.y - b.y) };
}

export function Viewport() {
  const { t } = useI18n();
  const { editor } = useBoard();
  const { store, camera } = editor;
  const order = useOrder(store);
  const ui = useUi(store);
  const uploads = useUploads(store);

  const viewport = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const strokePath = useRef<SVGPathElement>(null);
  const pointers = useRef(new Map<number, Point>());
  const mode = useRef<Mode>({ type: "idle" });
  const lastTap = useRef<{ id: string; at: number } | null>(null);
  const spaceDown = useRef(false);
  const [panning, setPanning] = useState(false);
  const [dropping, setDropping] = useState(false);

  /* ------------------------------------------------------------- camera */

  useLayoutEffect(() => {
    const element = viewport.current!;
    const apply = () => {
      const { x, y, zoom } = camera.view;
      if (world.current) world.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${zoom})`;
    };
    const unsubscribe = camera.subscribe(apply);
    let first = true;
    const resize = (width: number, height: number) => {
      if (width === 0 || height === 0) return;
      camera.setSize({ width, height });
      if (first) {
        first = false;
        camera.open();
      }
      camera.flush();
    };
    // Measure now, not at the observer's first callback: something added in
    // between would be placed around a camera that has no size yet (the corner).
    resize(element.clientWidth, element.clientHeight);
    const observer = new ResizeObserver(([entry]) => resize(entry.contentRect.width, entry.contentRect.height));
    observer.observe(element);
    return () => {
      unsubscribe();
      observer.disconnect();
    };
  }, [camera]);

  // Wheel: pan, or zoom with Ctrl/⌘ (trackpad pinches arrive as Ctrl+wheel).
  useEffect(() => {
    const element = viewport.current!;
    const onWheel = (event: WheelEvent) => {
      if ((event.target as HTMLElement).closest("textarea")) return;
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const point = { x: event.clientX - rect.left, y: event.clientY - rect.top };
      const unit = event.deltaMode === 1 ? 16 : 1;
      if (event.ctrlKey || event.metaKey) {
        camera.zoomAt(point, Math.exp(-event.deltaY * unit * 0.01));
      } else {
        camera.panBy(-event.deltaX * unit, -event.deltaY * unit);
      }
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [camera]);

  // Hold Space to pan with the mouse, as in drawing apps.
  useEffect(() => {
    const typing = (event: KeyboardEvent) => (event.target as HTMLElement).closest("input, textarea, [contenteditable]");
    const down = (event: KeyboardEvent) => {
      if (event.code === "Space" && !typing(event)) {
        spaceDown.current = true;
        setPanning(true);
        if (event.target === document.body || viewport.current?.contains(event.target as Node)) event.preventDefault();
      }
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === "Space") {
        spaceDown.current = false;
        setPanning(false);
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  /* ------------------------------------------------------------ helpers */

  const local = useCallback((event: { clientX: number; clientY: number }): Point => {
    const rect = viewport.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }, []);

  const drawStroke = (points: Point[]) => {
    const path = strokePath.current;
    if (!path) return;
    path.setAttribute("d", points.length ? smoothPath(points.flatMap((p) => [p.x, p.y])) : "");
  };

  /** Ends whatever is under way; `cancel` drops a stroke in progress. */
  const finish = (cancel: boolean) => {
    const current = mode.current;
    mode.current = { type: "idle" };
    setPanning(spaceDown.current);
    switch (current.type) {
      case "press":
        if (current.moved) editor.endGesture();
        break;
      case "resize":
      case "rotate":
        editor.endGesture();
        break;
      case "draw":
        if (!cancel && current.points.length > 0) editor.addStroke(current.points);
        drawStroke([]);
        break;
      case "erase":
        editor.endErasing();
        break;
    }
  };

  /* ------------------------------------------------------------ pointers */

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("textarea")) return;
    if (event.pointerType === "mouse" && event.button === 2) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = local(event);
    pointers.current.set(event.pointerId, point);

    if (pointers.current.size === 2) {
      // A second finger: whatever the first one started becomes a pinch.
      finish(true);
      const [a, b] = [...pointers.current.values()];
      mode.current = { type: "pinch", last: pinchOf(a, b) };
      return;
    }
    if (pointers.current.size > 2) return;

    const board = camera.toBoard(point);
    const handle = target.closest<HTMLElement>("[data-handle]")?.dataset.handle;
    const itemId = target.closest<HTMLElement>("[data-item-id]")?.dataset.itemId;
    const tool = store.ui.tool;

    if (event.button === 1 || spaceDown.current) {
      mode.current = { type: "pan", last: point };
      setPanning(true);
    } else if (tool === "pen") {
      mode.current = { type: "draw", points: [board] };
      drawStroke([board]);
    } else if (tool === "eraser") {
      editor.beginErasing();
      editor.eraseAt(board, ERASER_RADIUS / camera.view.zoom);
      mode.current = { type: "erase" };
    } else if (handle && store.ui.selectedId) {
      const start = store.get(store.ui.selectedId);
      if (!start) return;
      editor.beginGesture(start.id);
      mode.current =
        handle === "rotate"
          ? { type: "rotate", start, from: board }
          : { type: "resize", corner: handle as Corner, start };
    } else if (itemId) {
      const item = store.get(itemId);
      if (!item) return;
      if (store.ui.editingId && store.ui.editingId !== itemId) (document.activeElement as HTMLElement | null)?.blur();
      editor.select(itemId);
      mode.current = {
        type: "press",
        id: itemId,
        start: point,
        startBoard: board,
        item,
        moved: false,
        touch: event.pointerType !== "mouse",
      };
    } else {
      if (store.ui.editingId) (document.activeElement as HTMLElement | null)?.blur();
      editor.select(null);
      mode.current = { type: "pan", last: point };
      setPanning(true);
    }
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(event.pointerId)) return;
    const point = local(event);
    pointers.current.set(event.pointerId, point);
    const current = mode.current;

    switch (current.type) {
      case "pan": {
        camera.panBy(point.x - current.last.x, point.y - current.last.y);
        current.last = point;
        break;
      }
      case "pinch": {
        const [a, b] = [...pointers.current.values()];
        if (!a || !b) break;
        const next = pinchOf(a, b);
        camera.pinch(current.last, next);
        current.last = next;
        break;
      }
      case "press": {
        if (!current.moved) {
          if (Math.hypot(point.x - current.start.x, point.y - current.start.y) < (current.touch ? 7 : 3)) break;
          current.moved = true;
          editor.beginGesture(current.id);
        }
        const board = camera.toBoard(point);
        const { item } = current;
        editor.preview(current.id, {
          x: item.x + board.x - current.startBoard.x,
          y: item.y + board.y - current.startBoard.y,
          width: item.width,
          height: item.height,
          rotation: item.rotation,
        });
        break;
      }
      case "resize": {
        const { start } = current;
        const free = event.shiftKey ? isProportional(start) : !isProportional(start);
        const g = resizeFromCorner(start, current.corner, camera.toBoard(point), !free);
        const content =
          start.kind === "text"
            ? {
                ...start.content,
                size: clamp(Math.round(start.content.size * (g.width / start.width)), FONT_SIZE_MIN, FONT_SIZE_MAX),
              }
            : undefined;
        editor.preview(start.id, g, content);
        break;
      }
      case "rotate": {
        const angle = rotateTowards(current.start, current.from, camera.toBoard(point));
        editor.preview(current.start.id, { ...current.start, rotation: event.shiftKey ? angle : snapAngle(angle) });
        break;
      }
      case "draw": {
        const events = event.nativeEvent.getCoalescedEvents?.() ?? [event.nativeEvent];
        for (const coalesced of events) current.points.push(camera.toBoard(local(coalesced)));
        drawStroke(current.points);
        break;
      }
      case "erase": {
        editor.eraseAt(camera.toBoard(point), ERASER_RADIUS / camera.view.zoom);
        break;
      }
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(event.pointerId)) return;
    const current = mode.current;
    if (current.type === "pinch") {
      if (pointers.current.size === 0) mode.current = { type: "idle" };
      return;
    }
    if (event.type === "pointercancel") {
      finish(true);
      return;
    }
    if (current.type === "press" && !current.moved) {
      // A tap. Two on the same element: write in it.
      const now = performance.now();
      const previous = lastTap.current;
      if (previous && previous.id === current.id && now - previous.at < DOUBLE_TAP_MS) {
        lastTap.current = null;
        mode.current = { type: "idle" };
        editor.startEditing(current.id);
        return;
      }
      lastTap.current = { id: current.id, at: now };
    }
    finish(false);
  };

  /* ---------------------------------------------------------- drop files */

  const hasFiles = (event: DragEvent) => [...event.dataTransfer.types].includes("Files");

  const cursor =
    panning ? "grabbing" : ui.tool === "pen" ? "crosshair" : ui.tool === "eraser" ? "cell" : "default";

  return (
    <div
      ref={viewport}
      role="application"
      aria-label={t.board.label}
      aria-describedby="board-hint"
      className="absolute inset-0 touch-none overflow-hidden select-none"
      style={{ cursor }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onLostPointerCapture={onPointerUp}
      onScroll={(event) => {
        // Focus can scroll even a clipped container; the camera does the moving here.
        event.currentTarget.scrollTop = 0;
        event.currentTarget.scrollLeft = 0;
      }}
      onContextMenu={(event) => {
        if (!(event.target as HTMLElement).closest("textarea")) event.preventDefault();
      }}
      onDragOver={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDropping(false);
      }}
      onDrop={(event) => {
        if (!hasFiles(event)) return;
        event.preventDefault();
        setDropping(false);
        const files = [...event.dataTransfer.files];
        if (files.length) void editor.addPhotos(files, camera.toBoard(local(event)));
      }}
    >
      <p id="board-hint" className="sr-only">
        {t.board.hint}
      </p>
      <div ref={world} className="absolute top-0 left-0 origin-top-left will-change-transform">
        <div
          aria-hidden
          data-board-surface={ui.background}
          className="absolute top-0 left-0 rounded-[6px] shadow-[0_2px_3px_rgb(0_0_0/0.12),0_30px_60px_-30px_rgb(0_0_0/0.45)]"
          style={{ width: BOARD_WIDTH, height: BOARD_HEIGHT, ...BACKGROUND_STYLE[ui.background] }}
        />
        {order.map((id) => (
          <ItemView key={id} id={id} />
        ))}
        {uploads.map((upload) => (
          <div
            key={upload.id}
            role="status"
            aria-label={interpolate(t.board.upload.uploading, { percent: Math.round(upload.progress * 100) })}
            className="absolute top-0 left-0 bg-[#fbfaf6] p-[5%] shadow-[0_12px_24px_-14px_rgb(0_0_0/0.55)]"
            style={{
              width: upload.width,
              height: upload.height,
              transform: `translate(${upload.x}px, ${upload.y}px) rotate(${upload.rotation}deg)`,
            }}
          >
            {upload.preview ? (
              // A local preview of the file being uploaded.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={upload.preview} alt="" className="h-[78%] w-full object-cover opacity-60" draggable={false} />
            ) : null}
            <div className="mt-[6%] h-[3%] w-full overflow-hidden bg-stone">
              <div className="h-full bg-brand transition-[width] duration-200" style={{ width: `${upload.progress * 100}%` }} />
            </div>
          </div>
        ))}
        <SelectionLayer />
        <svg
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 overflow-visible"
          width={BOARD_WIDTH}
          height={BOARD_HEIGHT}
        >
          <path
            ref={strokePath}
            fill="none"
            stroke={ui.pen.color}
            strokeWidth={ui.pen.size}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {dropping ? (
        <div className="pointer-events-none absolute inset-3 grid place-items-center rounded-sheet border-2 border-dashed border-brand bg-paper/40">
          <p className="rounded-control bg-paper px-4 py-2 text-small font-medium text-ink shadow-float">{t.board.dropHere}</p>
        </div>
      ) : null}
      {order.length === 0 && uploads.length === 0 ? <EmptyBoard dark={ui.background === "wine"} /> : null}
    </div>
  );
}

function EmptyBoard({ dark }: { dark: boolean }) {
  const { t } = useI18n();
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center p-8">
      <div
        className={cn(
          "max-w-sm rotate-[-1.5deg] bg-[#faf6ee] px-7 py-6 text-center shadow-[0_1px_1.5px_rgb(0_0_0/0.18),0_14px_26px_-14px_rgb(0_0_0/0.5)]",
          dark && "bg-[#f3e3ab]",
        )}
      >
        <p className="font-[family-name:var(--font-caveat)] text-[2rem] leading-tight text-[#2b2724]">{t.board.empty.title}</p>
        <p className="mt-2 text-small text-[#6b6359]">{t.board.empty.body}</p>
      </div>
    </div>
  );
}
