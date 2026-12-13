"use client";

/**
 * Small controls for the board's toolbars: buttons with an icon and a
 * spoken name, colour swatches, and a popover. Popovers render in a portal
 * with fixed coordinates, so a toolbar that scrolls sideways on a phone
 * (or a page transition's transform) never clips or shifts them.
 */
import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export const ToolButton = forwardRef<
  HTMLButtonElement,
  ComponentProps<"button"> & { label: string; active?: boolean; toggle?: boolean; showLabel?: boolean }
>(function ToolButton({ label, active = false, toggle = false, showLabel = false, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={showLabel ? undefined : label}
      title={label}
      aria-pressed={toggle ? active : undefined}
      className={cn(
        "relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-control px-2.5 text-ink-soft",
        "transition-colors duration-150 hover:bg-ivory hover:text-ink disabled:pointer-events-none disabled:opacity-35",
        "[&_svg]:size-5 [&_svg]:shrink-0",
        active && "bg-ivory text-brand shadow-[inset_0_0_0_1px_var(--color-stone)]",
        className,
      )}
      {...props}
    >
      {children}
      {showLabel ? <span className="text-small font-medium">{label}</span> : null}
    </button>
  );
});

export function Divider() {
  return <span aria-hidden className="mx-1 h-6 w-px shrink-0 self-center bg-line" />;
}

export function Swatches({
  label,
  colors,
  value,
  onChange,
  names,
}: {
  label: string;
  colors: readonly string[];
  value: string | undefined;
  onChange: (color: string) => void;
  names?: readonly string[];
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {colors.map((color, index) => {
        const selected = value === color;
        return (
          <button
            key={color}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={names?.[index] ?? color}
            title={names?.[index]}
            onClick={() => onChange(color)}
            className="grid size-9 place-items-center rounded-full"
          >
            <span
              className={cn(
                "size-7 rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.14)] transition-transform duration-150",
                selected && "scale-110 ring-2 ring-brand ring-offset-2 ring-offset-paper",
              )}
              style={{ backgroundColor: color }}
            />
          </button>
        );
      })}
    </div>
  );
}

/** A row of mutually exclusive choices. */
export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  render,
  className,
}: {
  label: string;
  options: readonly T[];
  value: T | undefined;
  onChange: (value: T) => void;
  render: (option: T) => { label: string; content: ReactNode };
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-1", className)}>
      {options.map((option) => {
        const { label: name, content } = render(option);
        const selected = option === value;
        return (
          <button
            key={String(option)}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={name}
            title={name}
            onClick={() => onChange(option)}
            className={cn(
              "inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-2 text-ink-soft transition-colors hover:bg-ivory hover:text-ink",
              selected && "bg-ivory text-brand shadow-[inset_0_0_0_1px_var(--color-stone)]",
            )}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}

export function PanelLabel({ children }: { children: ReactNode }) {
  return <p className="type-label text-ink-soft">{children}</p>;
}

/**
 * A button that opens a small panel above (or below) it. Escape or a tap
 * outside closes it and focus returns to the button.
 */
export function Popover({
  label,
  icon,
  active,
  side = "top",
  children,
  panelClassName,
  showLabel,
}: {
  label: string;
  icon: ReactNode;
  active?: boolean;
  side?: "top" | "bottom";
  children: (close: () => void) => ReactNode;
  panelClassName?: string;
  showLabel?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const close = useCallback(() => setOpen(false), []);

  const place = useCallback(() => {
    const anchor = button.current?.getBoundingClientRect();
    const box = panel.current?.getBoundingClientRect();
    if (!anchor) return;
    const width = box?.width ?? 280;
    const margin = 8;
    const left = Math.min(
      Math.max(margin, anchor.left + anchor.width / 2 - width / 2),
      window.innerWidth - width - margin,
    );
    setPosition(
      side === "top"
        ? { left, bottom: window.innerHeight - anchor.top + 10 }
        : { left, top: anchor.bottom + 10 },
    );
  }, [side]);

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (panel.current?.contains(target) || button.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        close();
      }
    };
    window.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", place);
    const anchor = button.current;
    return () => {
      window.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", place);
      // Closed with focus inside the panel (now gone): give it back to the button.
      requestAnimationFrame(() => {
        if (!document.activeElement || document.activeElement === document.body) anchor?.focus({ preventScroll: true });
      });
    };
  }, [open, close, place]);

  return (
    <>
      <ToolButton
        ref={button}
        label={label}
        active={active || open}
        showLabel={showLabel}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
      >
        {icon}
      </ToolButton>
      {open
        ? createPortal(
            <div
              ref={panel}
              role="dialog"
              aria-label={label}
              className={cn(
                "fixed z-50 flex max-w-[calc(100vw-1rem)] flex-col gap-3 rounded-sheet bg-paper p-3 text-ink shadow-float ring-1 ring-line",
                panelClassName,
              )}
              style={position ?? { left: -9999, top: -9999 }}
            >
              {children(close)}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
