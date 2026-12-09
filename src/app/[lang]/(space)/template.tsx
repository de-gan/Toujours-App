import type { ReactNode } from "react";
import { PageTransition } from "@/components/motion/page-transition";

/** Re-mounts on every navigation within the space, giving each page its entrance. */
export default function SpaceTemplate({ children }: { children: ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
