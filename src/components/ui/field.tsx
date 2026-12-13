import { useId, type ComponentProps, type ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Form primitives. Fields are written on a line, like stationery: an ivory
 * fill with a single rule beneath (3.3:1 against the page) that thickens and
 * turns burgundy on focus. Labels are always visible above the control.
 * Works with React Hook Form: spread `register()` onto <Input>/<Select>/<Textarea>.
 */

const controlBase = [
  "w-full rounded-t-control bg-ivory px-4 text-body text-ink",
  "shadow-[inset_0_-1px_0_var(--color-field)]",
  "placeholder:text-ink-soft/75",
  "transition-[box-shadow,background-color] duration-200 ease-out-soft",
  "hover:shadow-[inset_0_-1px_0_var(--color-ink-soft)]",
  "focus-visible:outline-none focus-visible:shadow-[inset_0_-2px_0_var(--color-brand)]",
  "aria-invalid:shadow-[inset_0_-2px_0_var(--color-danger)]",
  "disabled:cursor-not-allowed disabled:opacity-50",
];

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(controlBase, "h-12", className)} {...props} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(controlBase, "h-12 cursor-pointer", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(controlBase, "min-h-36 py-3 leading-relaxed", className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<"label">) {
  return <label className={cn("type-label text-ink", className)} {...props} />;
}

type FieldProps = {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  /** Receives the ids to wire onto the control. */
  children: (control: {
    id: string;
    "aria-describedby"?: string;
    "aria-invalid"?: boolean;
  }) => ReactNode;
};

export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-2.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && !error ? (
        <p id={hintId} className="text-caption text-ink-soft">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-caption text-danger">
          <CircleAlert aria-hidden className="size-3.5 shrink-0" />
          {error}
        </p>
      ) : null}
    </div>
  );
}
