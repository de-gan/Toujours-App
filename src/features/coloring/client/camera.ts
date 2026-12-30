/**
 * Where a picture sits in its frame: screen = picture × zoom + (x, y).
 * Shared by the colouring screen and the photo crop. Listeners run at most
 * once per animation frame, outside React.
 */
export type Point = { x: number; y: number };
export type View = Point & { zoom: number };
type Size = { width: number; height: number };

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), high);

export class Camera {
  view: View = { x: 0, y: 0, zoom: 1 };
  frame: Size = { width: 0, height: 0 };
  private listeners = new Set<() => void>();
  private pending = 0;
  private gliding = 0;
  /** Where a glide is going; no zoom means the whole picture. */
  private heading: { point?: Point; zoom?: number } = {};

  constructor(
    readonly picture: Size,
    /** `contain` starts with the whole picture in view; `cover` never leaves the frame bare. */
    private readonly mode: "contain" | "cover",
    private readonly maxZoom: (fit: number) => number,
    private readonly margin = 0,
    /** How much further an edge can be pulled in once zoomed, so nothing stays under a floating button. */
    private readonly slack = 0,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  fitZoom(): number {
    const x = (this.frame.width - 2 * this.margin) / this.picture.width;
    const y = (this.frame.height - 2 * this.margin) / this.picture.height;
    return Math.max(0.01, this.mode === "cover" ? Math.max(x, y) : Math.min(x, y));
  }

  private constrain(view: View): View {
    const fit = this.fitZoom();
    const zoom = clamp(view.zoom, fit, Math.max(fit, this.maxZoom(fit)));
    const reach = this.margin + this.slack * Math.min(1, 3 * (zoom / fit - 1));
    const axis = (at: number, picture: number, frame: number) => {
      const size = picture * zoom;
      // Smaller than the frame: centred. Larger: it may move until its edge (and margin) shows.
      return size + 2 * this.margin <= frame ? (frame - size) / 2 : clamp(at, frame - size - reach, reach);
    };
    return {
      zoom,
      x: axis(view.x, this.picture.width, this.frame.width),
      y: axis(view.y, this.picture.height, this.frame.height),
    };
  }

  private apply(view: View) {
    this.view = this.constrain(view);
    this.pending ||= requestAnimationFrame(() => {
      this.pending = 0;
      this.listeners.forEach((listener) => listener());
    });
  }

  /** A new frame size: keeps the whole picture in view, or the same point in the middle. */
  resize(frame: Size) {
    const first = this.frame.width === 0;
    const whole = first || this.view.zoom <= this.fitZoom() * 1.01;
    const middle = this.toPicture({ x: this.frame.width / 2, y: this.frame.height / 2 });
    this.frame = frame;
    const zoom = whole ? this.fitZoom() : this.view.zoom;
    this.view = this.constrain({
      zoom,
      x: whole ? (frame.width - this.picture.width * zoom) / 2 : frame.width / 2 - middle.x * zoom,
      y: whole ? (frame.height - this.picture.height * zoom) / 2 : frame.height / 2 - middle.y * zoom,
    });
    this.listeners.forEach((listener) => listener());
    if (this.gliding) this.glideTo(this.heading.point, this.heading.zoom);
  }

  toPicture(point: Point): Point {
    return { x: (point.x - this.view.x) / this.view.zoom, y: (point.y - this.view.y) / this.view.zoom };
  }

  panBy(dx: number, dy: number) {
    this.stop();
    this.apply({ ...this.view, x: this.view.x + dx, y: this.view.y + dy });
  }

  /** Zooms by `factor` about a point, which follows the fingers from `from` to `to`. */
  zoomAbout(from: Point, to: Point, factor: number) {
    this.stop();
    const fit = this.fitZoom();
    const zoom = clamp(this.view.zoom * factor, fit, Math.max(fit, this.maxZoom(fit)));
    const at = this.toPicture(from);
    this.apply({ zoom, x: to.x - at.x * zoom, y: to.y - at.y * zoom });
  }

  /** Eases to a view of `point` at `zoom` (the whole picture by default). */
  glideTo(to?: Point, closer?: number) {
    this.stop();
    this.heading = { point: to, zoom: closer };
    const point = to ?? { x: this.picture.width / 2, y: this.picture.height / 2 };
    const zoom = closer ?? this.fitZoom();
    const start = this.view;
    const end = this.constrain({ zoom, x: this.frame.width / 2 - point.x * zoom, y: this.frame.height / 2 - point.y * zoom });
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return this.apply(end);
    const began = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - began) / 380);
      const eased = 1 - (1 - t) ** 3;
      this.view = {
        zoom: start.zoom + (end.zoom - start.zoom) * eased,
        x: start.x + (end.x - start.x) * eased,
        y: start.y + (end.y - start.y) * eased,
      };
      this.listeners.forEach((listener) => listener());
      this.gliding = t < 1 ? requestAnimationFrame(step) : 0;
    };
    this.gliding = requestAnimationFrame(step);
  }

  private stop() {
    if (this.gliding) cancelAnimationFrame(this.gliding);
    this.gliding = 0;
  }
}
