import {
  CircleDashed,
  CloudRain,
  Ellipsis,
  Flame,
  Heart,
  Leaf,
  Moon,
  Sparkles,
  Sun,
  Waves,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { Mood } from "../constants";

const ICONS: Record<Mood, LucideIcon> = {
  happy: Sun,
  loved: Heart,
  excited: Sparkles,
  calm: Leaf,
  tired: Moon,
  stressed: Zap,
  sad: CloudRain,
  overwhelmed: Waves,
  lonely: CircleDashed,
  frustrated: Flame,
  other: Ellipsis,
};

/** A mood's mark, beside its name (decorative: the name is the text). */
export function MoodIcon({ mood, className }: { mood: Mood; className?: string }) {
  const Icon = ICONS[mood];
  return <Icon aria-hidden strokeWidth={1.5} className={className} />;
}
