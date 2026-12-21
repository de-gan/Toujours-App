/** The four keepsakes hidden in the house, small: for their panel and the collection. */
import { cn } from "@/lib/utils";
import type { KeepsakeId } from "../../constants";

/** The four keepsakes, small. */
export function KeepsakeArt({ id, className }: { id: KeepsakeId; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("size-16 shrink-0", className)} aria-hidden>
      {id === "carved-initials" ? (
        <g>
          <rect x={4} y={18} width={56} height={28} rx={3} fill="#9a7352" />
          <rect x={4} y={18} width={56} height={6} fill="#b48a63" />
          <path d="M14,40V28l6,12V28M30,28h-6v12h6M24,34h5" stroke="#5b3f2a" strokeWidth={2} fill="none" strokeLinecap="round" />
          <path d="M44,32c-3,-5 -9,-1 -4,4l4,4l4,-4c5,-5 -1,-9 -4,-4Z" fill="#5b3f2a" />
        </g>
      ) : id === "mouse-hole" ? (
        <g>
          <path d="M8,54V34a14,14 0 0 1 28,0V54Z" fill="#2c231e" />
          <ellipse cx={40} cy={50} rx={12} ry={7} fill="#9a8f86" />
          <circle cx={50} cy={46} r={5} fill="#a89d94" />
          <circle cx={47} cy={41} r={3.4} fill="#c7a3a0" />
          <circle cx={52.5} cy={45} r={1} fill="#2a2420" />
          <path d="M28,52c-8,2 -12,-2 -16,2" stroke="#9a8f86" strokeWidth={1.6} fill="none" />
        </g>
      ) : id === "old-letters" ? (
        <g>
          <rect x={10} y={22} width={44} height={28} rx={2} fill="#efe3c6" transform="rotate(-6 32 36)" />
          <rect x={12} y={20} width={42} height={28} rx={2} fill="#f6edd6" />
          <path d="M12,20l21,16l21,-16" stroke="#cdbb94" strokeWidth={1.4} fill="none" />
          <path d="M33,18V50" stroke="#c4506a" strokeWidth={3} />
          <path d="M33,34c-6,-6 -10,-2 -8,2M33,34c6,-6 10,-2 8,2" stroke="#c4506a" strokeWidth={2} fill="none" />
        </g>
      ) : (
        <g>
          <rect x={14} y={8} width={36} height={48} rx={2} fill="#f3ead2" />
          <path d="M32,48V26" stroke="#7d8f5f" strokeWidth={1.6} />
          <path d="M32,38c-6,-2 -8,-6 -8,-6c4,0 7,2 8,6ZM32,34c5,-2 7,-6 7,-6c-4,0 -6,2 -7,6Z" fill="#8ea36a" />
          {[0, 72, 144, 216, 288].map((a) => (
            <ellipse key={a} cx={32} cy={20} rx={3} ry={6} fill="#c98aa0" opacity={0.85} transform={`rotate(${a} 32 25)`} />
          ))}
          <circle cx={32} cy={25} r={2.4} fill="#e2b85e" />
        </g>
      )}
    </svg>
  );
}

