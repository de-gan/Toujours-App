"use client";

/** Photo conversion on this device: cutting out the crop, and a worker that does the work. */
import { PAGE_SIZE, type Page } from "../geometry";
import { WORKING_SIZE, type ConvertInput, type Quality } from "../convert/convert";

export type Crop = { x: number; y: number; width: number; height: number };
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

/** The cropped part of a photo at working size. Shrinks by halves: one big step would leave noise. */
export function readCrop(photo: ImageBitmap, crop: Crop): Pixels | null {
  const scale = WORKING_SIZE / Math.max(crop.width, crop.height);
  const width = Math.round(crop.width * scale);
  const height = Math.round(crop.height * scale);
  let source: CanvasImageSource = photo;
  let from = crop;
  for (;;) {
    const half = from.width / 2 > width * 1.2;
    const w = half ? Math.round(from.width / 2) : width;
    const h = half ? Math.round(from.height / 2) : height;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d", { willReadFrequently: !half });
    if (!context) return null;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, from.x, from.y, from.width, from.height, 0, 0, w, h);
    if (!half) return { data: context.getImageData(0, 0, w, h).data, width: w, height: h };
    source = canvas;
    from = { x: 0, y: 0, width: w, height: h };
  }
}

type Reply = { id: number } & ({ ok: true; page: Page; quality: Quality } | { ok: false });

export class Converter {
  private worker: Worker | null = null;
  private next = 0;
  private waiting = new Map<number, (reply: Reply | null) => void>();

  /** The page, or null when it failed or a newer request replaced this one. */
  async convert(input: ConvertInput): Promise<{ page: Page; quality: Quality } | null> {
    this.cancel();
    if (!this.worker) {
      this.worker = new Worker(new URL("../convert/convert.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (event: MessageEvent<Reply>) => this.settle(event.data.id, event.data);
      this.worker.onerror = () => this.dispose();
    }
    const id = ++this.next;
    const reply = await new Promise<Reply | null>((resolve) => {
      this.waiting.set(id, resolve);
      this.worker!.postMessage({ id, input });
    });
    return reply?.ok ? { page: reply.page, quality: reply.quality } : null;
  }

  private settle(id: number, reply: Reply | null) {
    this.waiting.get(id)?.(reply);
    this.waiting.delete(id);
  }

  /** Drops work under way: the person has changed their mind about the settings. */
  private cancel() {
    if (this.waiting.size) this.dispose();
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    for (const id of [...this.waiting.keys()]) this.settle(id, null);
  }
}

/** Draws a page on a canvas: the finished picture, or its outlines. */
export function drawPage(page: Page, longest: number, style: "finished" | "outline"): HTMLCanvasElement {
  const scale = longest / PAGE_SIZE;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(page.w * scale);
  canvas.height = Math.round(page.h * scale);
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fffdf8";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.lineJoin = "round";
  for (const region of page.regions) {
    const path = new Path2D(region.d);
    if (style === "finished") {
      context.fillStyle = page.palette[region.c];
      context.fill(path, "evenodd");
    }
    // Neighbours share an edge: a hair of its own colour closes the seam.
    context.strokeStyle = style === "finished" ? page.palette[region.c] : "#8b8178";
    context.lineWidth = style === "finished" ? 0.9 : 1.4;
    context.stroke(path);
  }
  return canvas;
}

export const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
