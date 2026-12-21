/**
 * The day's small finds, drawn centred on (0, 0) in a square of
 * DISCOVERY_SIZE (looks.ts). Used in the scene (small, where it hides) and
 * in the reveal panel and collection (large).
 */
import type { ReactNode } from "react";
import type { DiscoveryId } from "../constants";
import { DISCOVERY_SIZE, LEAF } from "./looks";

function Clover() {
  return (
    <g>
      <path d="M0,4C1,10 3,14 6,17" stroke={LEAF.stem} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      {[0, 90, 180, 270].map((a) => (
        <g key={a} transform={`rotate(${a + 45})`}>
          <path d="M0,0C-6,-3 -8,-10 -4,-12C-2,-13 0,-11 0,-9C0,-11 2,-13 4,-12C8,-10 6,-3 0,0Z" fill={a % 180 ? "#5d9450" : "#6fa75e"} />
          <path d="M0,-2L0,-9" stroke="#9cc98a" strokeWidth={0.8} />
        </g>
      ))}
    </g>
  );
}

function Feather() {
  return (
    <g transform="rotate(-28)">
      <path d="M0,16L0,-16" stroke="#7d5a3e" strokeWidth={1.4} />
      <path d="M0,10C-8,4 -9,-8 -2,-17C0,-12 0,0 0,10Z" fill="#b5532f" />
      <path d="M0,10C8,4 9,-8 2,-17C0,-12 0,0 0,10Z" fill="#d97a4a" />
      <path d="M0,-2L-6,-7M0,4L-6,0M0,-2L6,-7M0,4L6,0" stroke="#f3d2b5" strokeWidth={0.7} opacity={0.7} />
    </g>
  );
}

function Shell() {
  return (
    <g>
      <path d="M-13,8C-14,-4 -6,-12 3,-11C11,-10 14,-2 11,4C8,9 0,9 -2,3C-4,-2 1,-5 4,-3" stroke="#8d6a4a" strokeWidth={2} fill="#e8d5b4" />
      <path d="M-13,8L14,8C15,10 13,11 10,11L-12,11Z" fill="#c6b7a0" />
      <circle cx={-6} cy={-6} r={1.6} fill="#fff" opacity={0.7} />
    </g>
  );
}

function Butterfly() {
  return (
    <g>
      <g data-wing="left">
        <path d="M-1,-1C-10,-14 -19,-10 -16,-2C-14,3 -6,3 -1,0Z" fill="#5f86c9" />
        <path d="M-1,1C-9,4 -13,12 -7,13C-3,13 -1,7 -1,1Z" fill="#7aa0dc" />
        <circle cx={-11} cy={-5} r={1.6} fill="#f3efe4" />
      </g>
      <g data-wing="right">
        <path d="M1,-1C10,-14 19,-10 16,-2C14,3 6,3 1,0Z" fill="#4c72b6" />
        <path d="M1,1C9,4 13,12 7,13C3,13 1,7 1,1Z" fill="#6890d0" />
        <circle cx={11} cy={-5} r={1.6} fill="#f3efe4" />
      </g>
      <rect x={-1} y={-6} width={2} height={14} rx={1} fill="#2d2a33" />
      <path d="M0,-6C-2,-10 -4,-12 -5,-13M0,-6C2,-10 4,-12 5,-13" stroke="#2d2a33" strokeWidth={0.8} fill="none" />
    </g>
  );
}

function Acorn() {
  return (
    <g>
      <ellipse cx={0} cy={3} rx={8} ry={10} fill="#e2b341" />
      <ellipse cx={-3} cy={1} rx={3} ry={6} fill="#f6da7c" />
      <path d="M-10,-4C-10,-12 10,-12 10,-4C10,-1 -10,-1 -10,-4Z" fill="#8a6239" />
      <path d="M-7,-7h14M-8,-4h16" stroke="#6b4a2a" strokeWidth={0.8} />
      <path d="M0,-11C1,-14 3,-15 4,-15" stroke="#6b4a2a" strokeWidth={1.6} fill="none" strokeLinecap="round" />
    </g>
  );
}

function Bottle() {
  return (
    <g transform="rotate(-62)">
      <path d="M-7,-12L-7,10C-7,14 7,14 7,10L7,-12C7,-15 4,-16 3,-18L3,-22L-3,-22L-3,-18C-4,-16 -7,-15 -7,-12Z" fill="#a7c9c0" opacity={0.85} />
      <rect x={-3.6} y={-26} width={7.2} height={5} rx={1} fill="#9b7350" />
      <rect x={-4} y={-8} width={8} height={14} rx={1} fill="#f3e7cc" transform="rotate(8)" />
      <path d="M-2,-5h5M-2,-2h4M-2,1h5" stroke="#b99f72" strokeWidth={0.7} transform="rotate(8)" />
      <path d="M-5,-10L-5,8" stroke="#fff" strokeWidth={1.4} opacity={0.55} />
    </g>
  );
}

function Seed() {
  return (
    <g>
      <circle r={13} fill="#a6b7d9" opacity={0.28} />
      <path d="M0,-11C7,-6 7,6 0,11C-7,6 -7,-6 0,-11Z" fill="#6f5a8a" />
      <path d="M0,-11C7,-6 7,6 0,11C3,4 3,-4 0,-11Z" fill="#54426e" />
      <path d="M-2,-7C-4,-3 -4,2 -2,6" stroke="#b9a8dc" strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </g>
  );
}

function ShootingStar() {
  return (
    <g>
      {/* a twilight halo, like the other finds of the night, so it reads on a light card too */}
      <circle cx={2} cy={0} r={21} fill="#6566a5" opacity={0.3} />
      <path d="M-32,16L6,-4" stroke="url(#tj-world-trail)" strokeWidth={3.5} strokeLinecap="round" />
      <path d="M8,-16L10.8,-7.8L19,-5L10.8,-2.2L8,6L5.2,-2.2L-3,-5L5.2,-7.8Z" fill="#d8bb76" />
      <circle cx={8} cy={-5} r={2.6} fill="#fffaf0" />
    </g>
  );
}

function MoonMoth() {
  return (
    <g>
      <circle r={16} fill="#dfeccf" opacity={0.18} />
      {[-1, 1].map((side) => (
        <g key={side} transform={`scale(${side},1)`}>
          <path d="M1,-2C6,-14 18,-15 17,-5C16,2 8,3 1,1Z" fill="#c5dfb2" />
          <path d="M1,2C6,4 13,8 11,15C9,18 4,12 1,5Z" fill="#acd09a" />
          <circle cx={10} cy={-6} r={2.4} fill="#f4e9b8" stroke="#8aa978" strokeWidth={0.8} />
        </g>
      ))}
      <path d="M0,-6L0,9" stroke="#efe9d4" strokeWidth={2.6} strokeLinecap="round" />
      <path d="M-1,-6C-4,-11 -6,-12 -8,-13M1,-6C4,-11 6,-12 8,-13" stroke="#cfd8bf" strokeWidth={0.8} fill="none" />
    </g>
  );
}

function FairyRing() {
  const caps = [0, 40, 80, 125, 165, 205, 245, 290, 330];
  return (
    <g>
      <ellipse rx={20} ry={8} fill="#7eae67" opacity={0.45} />
      {caps.map((a, i) => {
        const x = Math.cos((a * Math.PI) / 180) * 17;
        const y = Math.sin((a * Math.PI) / 180) * 7;
        const s = i % 3 === 0 ? 1.15 : 0.9;
        return (
          <g key={a} transform={`translate(${x.toFixed(1)},${y.toFixed(1)}) scale(${s})`}>
            <path d="M-1,0L-1,-4L1,-4L1,0Z" fill="#efe4cc" />
            <path d="M-4,-4C-4,-8 4,-8 4,-4Z" fill={i % 2 ? "#e0a07a" : "#cc8460"} />
            <circle cx={-1.4} cy={-5.6} r={0.7} fill="#fff4e6" />
          </g>
        );
      })}
    </g>
  );
}

function GlowMushroom() {
  return (
    <g>
      <circle r={17} fill="#8fd3e8" opacity={0.22} />
      <path d="M-3,12L-2,-1L3,-1L4,12Z" fill="#dcefe9" />
      <path d="M-13,0C-13,-12 13,-12 13,0C8,2 -8,2 -13,0Z" fill="#7cc5dc" />
      <path d="M-8,-3C-6,-8 0,-9 3,-8" stroke="#d6f6ff" strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <circle cx={5} cy={-5} r={1.2} fill="#e9fbff" />
      <path d="M7,12L8,5L11,5L11,12Z" fill="#dcefe9" />
      <path d="M4,5C4,0 15,0 15,5Z" fill="#9ad5e6" />
    </g>
  );
}

function FireflyJar() {
  return (
    <g>
      <circle r={18} fill="#f3e08a" opacity={0.2} />
      <rect x={-10} y={-10} width={20} height={24} rx={6} fill="#cfe3e6" opacity={0.55} stroke="#9fb8bc" strokeWidth={1.2} />
      <rect x={-8} y={-15} width={16} height={5} rx={1.5} fill="#a9825a" />
      {[[-4, 0], [3, 5], [-1, 9], [5, -4], [-12, -12], [12, -16]].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={1.7} fill="#fff1a1" />
      ))}
    </g>
  );
}

function Moonstone() {
  return (
    <g>
      <circle r={14} fill="#e5ecff" opacity={0.25} />
      <path d="M-10,3C-11,-6 -3,-11 4,-10C11,-8 12,0 8,6C4,11 -7,10 -10,3Z" fill="#dfe6f2" />
      <path d="M-6,-3C-4,-7 1,-8 4,-6" stroke="#ffffff" strokeWidth={1.6} fill="none" strokeLinecap="round" opacity={0.9} />
      <path d="M-4,4C0,6 4,5 7,2" stroke="#b9c6e4" strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </g>
  );
}

function HeartLeaf() {
  return (
    <g transform="rotate(-14)">
      <path d="M0,14C-10,6 -16,-2 -14,-8C-12,-14 -4,-15 0,-8C4,-15 12,-14 14,-8C16,-2 10,6 0,14Z" fill="#6f9a52" />
      <path d="M0,14C-6,8 -11,1 -11,-5C-10,-10 -5,-11 -2,-7Z" fill="#8db270" />
      <path d="M0,-6L0,13M0,0L-6,-5M0,5L6,-1M0,8L-5,4" stroke="#4f7346" strokeWidth={1} strokeLinecap="round" fill="none" />
      <path d="M0,13L1,18" stroke="#5b4632" strokeWidth={1.6} strokeLinecap="round" />
      <circle cx={-7} cy={-8} r={1.4} fill="#e2cf86" opacity={0.9} />
    </g>
  );
}

function Dragonfly() {
  return (
    <g transform="rotate(-10)">
      <g data-wing="left">
        <ellipse cx={-10} cy={-4} rx={10} ry={3.4} fill="#f2fafb" stroke="#5f8f99" strokeWidth={0.7} opacity={0.9} transform="rotate(-12 -10 -4)" />
        <ellipse cx={-9} cy={3} rx={9} ry={3} fill="#e6f3f5" stroke="#5f8f99" strokeWidth={0.7} opacity={0.85} transform="rotate(10 -9 3)" />
      </g>
      <g data-wing="right">
        <ellipse cx={10} cy={-4} rx={10} ry={3.4} fill="#f2fafb" stroke="#5f8f99" strokeWidth={0.7} opacity={0.9} transform="rotate(12 10 -4)" />
        <ellipse cx={9} cy={3} rx={9} ry={3} fill="#e6f3f5" stroke="#5f8f99" strokeWidth={0.7} opacity={0.85} transform="rotate(-10 9 3)" />
      </g>
      <rect x={-1.4} y={-2} width={2.8} height={22} rx={1.4} fill="#3f8a8f" />
      <path d="M-1.4,6L1.4,6M-1.4,11L1.4,11M-1.4,16L1.4,16" stroke="#2f6c70" strokeWidth={0.8} />
      <ellipse cy={-1} rx={2.6} ry={3.4} fill="#4a9da1" />
      <circle cx={-1.6} cy={-5.4} r={1.9} fill="#2f6c70" />
      <circle cx={1.6} cy={-5.4} r={1.9} fill="#2f6c70" />
    </g>
  );
}

function StarChart() {
  return (
    <g transform="rotate(-8)">
      <rect x={-17} y={-12} width={34} height={24} rx={1.5} fill="#e9dcbc" />
      <path d="M-17,-12C-20,-8 -20,8 -17,12M17,-12C20,-8 20,8 17,12" stroke="#b79a6c" strokeWidth={2} fill="none" />
      <path d="M-10,5L-3,-4L5,1L11,-6" stroke="#5b6a9a" strokeWidth={0.9} fill="none" />
      {[[-10, 5], [-3, -4], [5, 1], [11, -6], [-11, -7], [8, 8]].map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r={1.4} fill="#3e4a78" />
      ))}
    </g>
  );
}

function Meteorite() {
  return (
    <g>
      <circle r={15} fill="#f2a66b" opacity={0.18} />
      <path d="M-11,4C-12,-4 -5,-10 3,-10C10,-9 13,-2 10,5C7,11 -6,11 -11,4Z" fill="#5d5450" />
      <path d="M-6,-4C-3,-7 2,-7 5,-5" stroke="#8b807a" strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <circle cx={3} cy={2} r={2.2} fill="#3f3835" />
      <circle cx={-4} cy={4} r={1.4} fill="#3f3835" />
      <path d="M6,6L9,3" stroke="#f2a66b" strokeWidth={1.2} strokeLinecap="round" />
    </g>
  );
}

const DRAWINGS: Record<DiscoveryId, () => ReactNode> = {
  "four-leaf-clover": Clover,
  "robin-feather": Feather,
  "snail-shell": Shell,
  "blue-butterfly": Butterfly,
  "golden-acorn": Acorn,
  "message-bottle": Bottle,
  "rare-seed": Seed,
  "shooting-star": ShootingStar,
  "moon-moth": MoonMoth,
  "fairy-ring": FairyRing,
  "glow-mushroom": GlowMushroom,
  "firefly-jar": FireflyJar,
  moonstone: Moonstone,
  "heart-leaf": HeartLeaf,
  dragonfly: Dragonfly,
  "star-chart": StarChart,
  meteorite: Meteorite,
};

export function DiscoveryArt({ id, className }: { id: DiscoveryId; className?: string }) {
  const size = DISCOVERY_SIZE[id];
  const Drawing = DRAWINGS[id];
  return (
    <svg viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} overflow="visible" className={className} aria-hidden focusable="false">
      <defs>
        <linearGradient id="tj-world-trail" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#f6e3a4" stopOpacity={0} />
          <stop offset="1" stopColor="#fffaf0" stopOpacity={0.95} />
        </linearGradient>
      </defs>
      <Drawing />
    </svg>
  );
}
