import {
  Cake,
  Flower2,
  Gem,
  Gift,
  Heart,
  House,
  PartyPopper,
  Plane,
  Sparkles,
  Star,
  Sun,
  TreePine,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { CountdownIcon as IconKey } from "../constants";

const ICONS: Record<IconKey, LucideIcon> = {
  heart: Heart,
  plane: Plane,
  gift: Gift,
  cake: Cake,
  star: Star,
  sparkles: Sparkles,
  tree: TreePine,
  sun: Sun,
  home: House,
  gem: Gem,
  party: PartyPopper,
  flower: Flower2,
};

/** A countdown's symbol. Decorative: the title says what it is. */
export function CountdownIcon({ icon, className }: { icon: IconKey; className?: string }) {
  const Icon = ICONS[icon];
  return <Icon aria-hidden strokeWidth={1.5} className={cn("size-5", className)} />;
}
