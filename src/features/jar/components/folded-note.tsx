import type { Paper } from "../constants";
import { PAPER } from "./paper";

/**
 * A folded note, as SVG, centred on (0, 0): a small sheet folded like an
 * envelope flap. Used inside the jars and for the note that comes out.
 */
export function FoldedNote({ paper, size = 1 }: { paper: Paper; size?: number }) {
  const { fill, shade } = PAPER[paper];
  const w = 26 * size;
  const h = 16 * size;
  return (
    <g>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={1.6 * size} fill={fill} stroke={shade} strokeWidth={0.7} />
      <path
        d={`M${-w / 2 + 0.6} ${-h / 2 + 0.6} L0 ${h * 0.12} L${w / 2 - 0.6} ${-h / 2 + 0.6}`}
        fill={shade}
        fillOpacity={0.35}
        stroke={shade}
        strokeWidth={0.8}
        strokeLinejoin="round"
      />
    </g>
  );
}
