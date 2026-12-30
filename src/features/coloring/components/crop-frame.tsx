"use client";

/** Choosing the part of a photo to colour: the photo moves and zooms behind a fixed frame. */
import { useEffect, useImperativeHandle, useMemo, useRef, type Ref } from "react";
import { cn } from "@/lib/utils";
import { Camera } from "../client/camera";
import type { Crop } from "../client/converter";
import { useGestures } from "../client/use-gestures";

/** The closest crop still has this many photo pixels along its longer side. */
const LEAST_PIXELS = 240;

export function CropFrame({ photo, label, className, ref }: { photo: ImageBitmap; label: string; className?: string; ref: Ref<{ crop: () => Crop }> }) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const camera = useMemo(() => {
    const longer = { current: 0 };
    const made: Camera = new Camera({ width: photo.width, height: photo.height }, "cover", (fit) => {
      longer.current = Math.max(made.frame.width, made.frame.height);
      return Math.max(fit, Math.min(fit * 12, longer.current / LEAST_PIXELS));
    });
    return made;
  }, [photo]);
  useGestures(frame, camera);

  useEffect(() => {
    const draw = () => {
      const surface = canvas.current;
      const { width, height } = camera.frame;
      if (!surface || !width) return;
      const density = Math.min(window.devicePixelRatio || 1, 2);
      const [w, h] = [Math.round(width * density), Math.round(height * density)];
      if (surface.width !== w || surface.height !== h) {
        surface.width = w;
        surface.height = h;
      }
      const { x, y, zoom } = camera.view;
      const context = surface.getContext("2d")!;
      context.setTransform(zoom * density, 0, 0, zoom * density, x * density, y * density);
      context.drawImage(photo, 0, 0);
    };
    draw();
    return camera.subscribe(draw);
  }, [camera, photo]);

  useImperativeHandle(ref, () => ({
    crop: () => {
      const { x, y, zoom } = camera.view;
      const { width, height } = camera.frame;
      return { x: Math.max(0, -x / zoom), y: Math.max(0, -y / zoom), width: Math.min(photo.width, width / zoom), height: Math.min(photo.height, height / zoom) };
    },
  }));

  return (
    <div
      ref={frame}
      role="application"
      aria-label={label}
      tabIndex={0}
      onKeyDown={(event) => {
        const middle = { x: camera.frame.width / 2, y: camera.frame.height / 2 };
        const keys: Record<string, () => void> = {
          ArrowLeft: () => camera.panBy(24, 0),
          ArrowRight: () => camera.panBy(-24, 0),
          ArrowUp: () => camera.panBy(0, 24),
          ArrowDown: () => camera.panBy(0, -24),
          "+": () => camera.zoomAbout(middle, middle, 1.15),
          "=": () => camera.zoomAbout(middle, middle, 1.15),
          "-": () => camera.zoomAbout(middle, middle, 1 / 1.15),
        };
        if (!keys[event.key]) return;
        event.preventDefault();
        keys[event.key]();
      }}
      className={cn("cursor-grab touch-none overflow-hidden rounded-media bg-plate select-none active:cursor-grabbing", className)}
    >
      <canvas ref={canvas} aria-hidden className="block size-full" />
    </div>
  );
}
