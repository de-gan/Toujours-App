"use client";

/**
 * The selection frame (move, resize from the corners, rotate from the top
 * handle) and the partner's selection, in their ink. Drawn on the board
 * layer, rotated with the element; handle sizes are divided by the zoom so
 * they stay the same size on screen.
 */
import type { CSSProperties } from "react";
import { useCamera } from "../client/camera";
import { useItem, usePeers, useUi } from "../client/store";
import type { Corner } from "../geometry";
import type { Geometry } from "../model";
import { useBoard } from "./context";

const CURSORS: Record<Corner, string> = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize" };

const placed = (g: Geometry): CSSProperties => ({
  width: g.width,
  height: g.height,
  transform: `translate(${g.x}px, ${g.y}px) rotate(${g.rotation}deg)`,
});

export function SelectionLayer() {
  const { editor, partner } = useBoard();
  const { store, camera } = editor;
  const ui = useUi(store);
  const view = useCamera(camera);
  const item = useItem(store, ui.selectedId ?? "");
  const peers = usePeers(store);
  const s = 1 / view.zoom;

  return (
    <>
      {peers.map((peer) =>
        peer.selected && peer.selected !== ui.selectedId ? (
          <PeerOutline key={peer.userId} id={peer.selected} scale={s} name={partner?.name ?? ""} />
        ) : null,
      )}
      {item && ui.tool === "select" ? (
        <div className="pointer-events-none absolute top-0 left-0" style={placed(item)}>
          <div
            aria-hidden
            className="absolute"
            style={{ inset: -5 * s, boxShadow: `0 0 0 ${1.5 * s}px var(--color-brand)` }}
          />
          {ui.editingId !== item.id ? (
            <>
              {(["nw", "ne", "se", "sw"] as const).map((corner) => (
                <Handle key={corner} corner={corner} scale={s} />
              ))}
              <div
                aria-hidden
                className="absolute left-1/2 bg-brand"
                style={{ width: 1.5 * s, height: 22 * s, top: -27 * s, transform: "translateX(-50%)" }}
              />
              <div
                data-handle="rotate"
                aria-hidden
                className="pointer-events-auto absolute left-1/2 grid place-items-center"
                style={{
                  width: 40 * s,
                  height: 40 * s,
                  top: -(27 + 20) * s,
                  transform: "translateX(-50%)",
                  cursor: "grab",
                  touchAction: "none",
                }}
              >
                <span
                  className="rounded-full border-brand bg-paper"
                  style={{ width: 14 * s, height: 14 * s, borderWidth: 1.5 * s }}
                />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

function Handle({ corner, scale: s }: { corner: Corner; scale: number }) {
  const hit = 36 * s;
  const offset = -5 * s - hit / 2;
  return (
    <div
      data-handle={corner}
      aria-hidden
      className="pointer-events-auto absolute grid place-items-center"
      style={{
        width: hit,
        height: hit,
        left: corner.endsWith("w") ? offset : undefined,
        right: corner.endsWith("e") ? offset : undefined,
        top: corner.startsWith("n") ? offset : undefined,
        bottom: corner.startsWith("s") ? offset : undefined,
        cursor: CURSORS[corner],
        touchAction: "none",
      }}
    >
      <span className="rounded-control border-brand bg-paper" style={{ width: 11 * s, height: 11 * s, borderWidth: 1.5 * s }} />
    </div>
  );
}

function PeerOutline({ id, scale: s, name }: { id: string; scale: number; name: string }) {
  const { editor, partner } = useBoard();
  const item = useItem(editor.store, id);
  if (!item) return null;
  const color = partner?.ink === 1 ? "var(--color-ink-1)" : "var(--color-ink-2)";
  return (
    <div aria-hidden data-peer-selection={id} className="pointer-events-none absolute top-0 left-0" style={placed(item)}>
      <div className="absolute" style={{ inset: -6 * s, outline: `${1.5 * s}px dashed ${color}` }} />
      {name ? (
        <span
          className="absolute left-0 rounded-control px-1.5 font-sans font-semibold whitespace-nowrap text-paper"
          style={{ top: -6 * s - 22 * s, fontSize: 12 * s, lineHeight: `${20 * s}px`, backgroundColor: color }}
        >
          {name}
        </span>
      ) : null}
    </div>
  );
}
