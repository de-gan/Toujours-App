import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Buttons are near-square (2px) and typographic: no pills, no shadows.
 * Round shapes are reserved for seals and markers.
 * Default size is 48px tall; `sm` is 40px; all meet the 44px touch target
 * through padding or the `icon` size.
 */
const buttonVariants = cva(
  [
    "inline-flex shrink-0 items-center justify-center gap-2.5 rounded-control font-sans font-semibold",
    "whitespace-nowrap select-none cursor-pointer tracking-[0.01em]",
    "transition-[background-color,color,box-shadow,transform] duration-200 ease-out-soft",
    "active:translate-y-px disabled:pointer-events-none disabled:opacity-45",
    "[&_svg]:pointer-events-none [&_svg]:size-[1.125em] [&_svg]:shrink-0",
  ],
  {
    variants: {
      variant: {
        /** The one main action on a screen. */
        primary: "bg-primary text-on-primary hover:bg-primary-hover",
        /** Alternatives to the main action. */
        secondary: "bg-ivory text-ink shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-stone",
        /** Cancel, back, tertiary actions: text with an underline on hover. */
        quiet:
          "px-1! text-ink-soft underline-offset-[6px] decoration-1 hover:text-ink hover:underline",
        /** Destructive actions. Never filled: the label carries the danger. */
        danger: "bg-ivory text-danger shadow-[inset_0_0_0_1px_var(--color-stone)] hover:bg-stone",
      },
      size: {
        sm: "h-10 px-4 text-small",
        md: "h-12 px-6 text-small",
        lg: "h-14 px-8 text-body",
        icon: "size-11",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

type ButtonProps = ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    /** Render the child element (e.g. a Link) with button styling. */
    asChild?: boolean;
  };

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Component = asChild ? Slot : "button";
  return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { buttonVariants };
