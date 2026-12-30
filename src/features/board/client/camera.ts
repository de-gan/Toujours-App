"use client";

/**
 * Where this device is looking: screen = board × zoom + (x, y).
 *
 * The viewport applies it to the board layer directly (a CSS transform set
 * from a subscription, no React render per frame). Overlays that need screen
 * positions (the element toolbar) read it with useCamera.
 */
import { useSyncExternalStore } from "react";
import { BOARD_HEIGHT, BOARD_WIDTH, ZOOM_MAX, ZOOM_MIN } from "../constants";
import { clamp, type Point } from "../geometry";

export type View = { x: number; y: number; zoom: number };
type Size = { width: number; height: number };

export class Camera {
  view: View = { x: 0, y: 0, zoom: 0.4 };
  size: Size = { width: 1, height: 1 };
  /** False until the viewport has been measured (size is a placeholder until then). */
  measured = false;
  private listeners = new Set<() => void>();
  private frame = 0;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  /** Listeners run at most once per animation frame. */
  private set(view: View) {
    this.view = this.constrain(view);
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.listeners.forEach((listener) => listener());
    });
  }

  /** Immediate notification (first layout, tests). */
  flush() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.listeners.forEach((listener) => listener());
  }

  setSize(size: Size) {
    this.size = size;
    this.measured = true;
    this.set(this.view);
  }

  toBoard(screen: Point): Point {
    return { x: (screen.x - this.view.x) / this.view.zoom, y: (screen.y - this.view.y) / this.view.zoom };
  }

  toScreen(board: Point): Point {
    return { x: board.x * this.view.zoom + this.view.x, y: board.y * this.view.zoom + this.view.y };
  }

  panBy(dx: number, dy: number) {
    this.set({ ...this.view, x: this.view.x + dx, y: this.view.y + dy });
  }

  /** Zooms by `factor`, keeping the board point under `screen` in place. */
  zoomAt(screen: Point, factor: number) {
    const zoom = clamp(this.view.zoom * factor, this.minZoom(), ZOOM_MAX);
    const board = this.toBoard(screen);
    this.set({ zoom, x: screen.x - board.x * zoom, y: screen.y - board.y * zoom });
  }

  /** A pinch: zoom about the midpoint and follow it as it moves. */
  pinch(from: { mid: Point; distance: number }, to: { mid: Point; distance: number }) {
    const factor = to.distance / Math.max(1, from.distance);
    const board = this.toBoard(from.mid);
    const zoom = clamp(this.view.zoom * factor, this.minZoom(), ZOOM_MAX);
    this.set({ zoom, x: to.mid.x - board.x * zoom, y: to.mid.y - board.y * zoom });
  }

  zoomBy(factor: number) {
    this.zoomAt({ x: this.size.width / 2, y: this.size.height / 2 }, factor);
  }

  /** The zoom that shows the whole board with a margin. */
  fitZoom(): number {
    const margin = Math.min(48, this.size.width * 0.06);
    return Math.min(
      (this.size.width - margin * 2) / BOARD_WIDTH,
      (this.size.height - margin * 2) / BOARD_HEIGHT,
    );
  }

  fit() {
    const zoom = clamp(this.fitZoom(), ZOOM_MIN, ZOOM_MAX);
    this.set({
      zoom,
      x: (this.size.width - BOARD_WIDTH * zoom) / 2,
      y: (this.size.height - BOARD_HEIGHT * zoom) / 2,
    });
  }

  /**
   * The first view: the whole board, except on a tall, narrow screen (a phone
   * held upright), where that would leave it a thin strip. There the board
   * fills the height instead, centred, and you pan to see its sides.
   */
  open() {
    const margin = Math.min(48, this.size.width * 0.06);
    const fillHeight = (this.size.height - margin * 2) / BOARD_HEIGHT;
    const zoom = clamp(Math.max(this.fitZoom(), Math.min(fillHeight, this.fitZoom() * 2.5)), ZOOM_MIN, ZOOM_MAX);
    this.set({
      zoom,
      x: (this.size.width - BOARD_WIDTH * zoom) / 2,
      y: (this.size.height - BOARD_HEIGHT * zoom) / 2,
    });
  }

  /** Centres a board point on screen at the current zoom. */
  centerOn(point: Point) {
    this.set({
      ...this.view,
      x: this.size.width / 2 - point.x * this.view.zoom,
      y: this.size.height / 2 - point.y * this.view.zoom,
    });
  }

  /** Back to an earlier view. */
  show(view: View) {
    this.set(view);
  }

  /**
   * Brings a box to where it can be read while it is written on: between
   * `top` and `bottom` (screen), as large as fits. A box taller than that at
   * `minZoom` shows its end, where the writing is.
   */
  bringIntoView(box: { left: number; top: number; right: number; bottom: number }, area: { top: number; bottom: number }, minZoom: number) {
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    const room = Math.max(1, area.bottom - area.top - 24);
    const zoom = clamp(Math.max(Math.min((this.size.width * 0.86) / width, room / height), minZoom), ZOOM_MIN, 1);
    const tall = height * zoom > room;
    this.set({
      zoom,
      x: this.size.width / 2 - ((box.left + box.right) / 2) * zoom,
      y: tall ? area.bottom - 12 - box.bottom * zoom : (area.top + area.bottom) / 2 - ((box.top + box.bottom) / 2) * zoom,
    });
  }

  /** The board point at the centre of the screen. */
  centerPoint(): Point {
    return this.toBoard({ x: this.size.width / 2, y: this.size.height / 2 });
  }

  private minZoom() {
    return Math.max(ZOOM_MIN, Math.min(this.fitZoom() * 0.6, 0.5));
  }

  /** Never lose the board: at least a quarter of the screen keeps showing it. */
  private constrain(view: View): View {
    const zoom = clamp(view.zoom, ZOOM_MIN, ZOOM_MAX);
    const w = BOARD_WIDTH * zoom;
    const h = BOARD_HEIGHT * zoom;
    const keepX = Math.min(w, this.size.width) * 0.25;
    const keepY = Math.min(h, this.size.height) * 0.25;
    return {
      zoom,
      x: clamp(view.x, keepX - w, this.size.width - keepX),
      y: clamp(view.y, keepY - h, this.size.height - keepY),
    };
  }
}

export function useCamera(camera: Camera): View {
  return useSyncExternalStore(
    camera.subscribe,
    () => camera.view,
    () => camera.view,
  );
}
