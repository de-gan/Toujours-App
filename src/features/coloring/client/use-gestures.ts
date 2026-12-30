"use client";

/**
 * Touch, mouse and trackpad on a picture: one finger pans, two pinch, the
 * wheel pans (with Ctrl or ⌘, or a trackpad pinch, it zooms), and a press
 * that doesn't travel is a tap.
 */
import { useEffect, useRef, type RefObject } from "react";
import type { Camera, Point } from "./camera";

/** A fingertip wobbles more than a mouse. */
const TAP_TRAVEL = { mouse: 4, touch: 10 };

export function useGestures(frame: RefObject<HTMLElement | null>, camera: Camera, onTap?: (event: PointerEvent) => void) {
  const tap = useRef(onTap);
  useEffect(() => {
    tap.current = onTap;
  });

  useEffect(() => {
    const element = frame.current!;
    const fingers = new Map<number, Point>();
    let start: Point | null = null;
    let moved = false;

    const local = (event: { clientX: number; clientY: number }): Point => {
      const box = element.getBoundingClientRect();
      return { x: event.clientX - box.left, y: event.clientY - box.top };
    };
    const pinch = () => {
      const [a, b] = [...fingers.values()];
      return { middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
    };

    const down = (event: PointerEvent) => {
      if (event.button !== 0 || fingers.size >= 2) return;
      element.setPointerCapture(event.pointerId);
      const point = local(event);
      fingers.set(event.pointerId, point);
      moved = fingers.size > 1;
      start = point;
    };
    const move = (event: PointerEvent) => {
      const last = fingers.get(event.pointerId);
      if (!last) return;
      const point = local(event);
      if (fingers.size === 2) {
        const before = pinch();
        fingers.set(event.pointerId, point);
        const now = pinch();
        camera.zoomAbout(before.middle, now.middle, now.distance / before.distance);
        return;
      }
      const travel = event.pointerType === "mouse" ? TAP_TRAVEL.mouse : TAP_TRAVEL.touch;
      if (!moved && start && Math.hypot(point.x - start.x, point.y - start.y) < travel) return;
      moved = true;
      fingers.set(event.pointerId, point);
      camera.panBy(point.x - last.x, point.y - last.y);
    };
    const up = (event: PointerEvent) => {
      if (!fingers.delete(event.pointerId)) return;
      if (event.type === "pointerup" && !moved && fingers.size === 0) tap.current?.(event);
    };
    const wheel = (event: WheelEvent) => {
      event.preventDefault();
      const unit = event.deltaMode === 1 ? 16 : 1;
      const point = local(event);
      if (event.ctrlKey || event.metaKey) camera.zoomAbout(point, point, Math.exp(-event.deltaY * unit * 0.01));
      else camera.panBy(-event.deltaX * unit, -event.deltaY * unit);
    };

    const observer = new ResizeObserver(() => {
      if (element.clientWidth && element.clientHeight) camera.resize({ width: element.clientWidth, height: element.clientHeight });
    });
    observer.observe(element);
    element.addEventListener("pointerdown", down);
    element.addEventListener("pointermove", move);
    element.addEventListener("pointerup", up);
    element.addEventListener("pointercancel", up);
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      observer.disconnect();
      element.removeEventListener("pointerdown", down);
      element.removeEventListener("pointermove", move);
      element.removeEventListener("pointerup", up);
      element.removeEventListener("pointercancel", up);
      element.removeEventListener("wheel", wheel);
    };
  }, [frame, camera]);
}
