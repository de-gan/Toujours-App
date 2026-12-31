"use client";

/** The watering, in the picture: the can, its drops on the soil, then the tree's leaves stirring. Decorative. */
import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { cssOf } from "../pixel/palette";
import { OverlaySheet, PixSprite, useStage } from "../pixel/stage";
import { canArt, SPOUT } from "../scene/can";
import { girthAt } from "../scene/growth";
import { rustle, type TreePicture, type TreeView } from "../scene/scene";
import styles from "./tree.module.css";

/** How long the whole scene takes, in ms. */
export const WATERING_MS = 3_400;
const STIR_FROM = 1_300;

export function Watering({ picture, view }: { picture: TreePicture; view: TreeView }) {
  const { phase } = useStage();
  const can = useMemo(() => canArt(), []);
  const [stirring, setStirring] = useState(false);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setTimeout(() => setStirring(true), STIR_FROM);
    return () => window.clearTimeout(timer);
  }, []);
  const stir = useMemo(() => (stirring ? rustle(picture, view) : null), [stirring, picture, view]);

  const { foot, height } = picture;
  // beside the sapling, or at the great trunk's roots: always within reach of the soil
  const canY = Math.round(foot.y - 24 - Math.min(16, height * 0.2));
  const canX = Math.round(foot.x - 25 - girthAt(view.growth, view.tree?.cycles ?? 0) * 0.55);
  const spoutX = canX + SPOUT.x;
  const spoutY = canY + SPOUT.y;
  const spread = 3 + Math.min(10, height * 0.05);

  return (
    <>
      {stir ? <OverlaySheet overlay={stir} phase={phase} /> : null}
      <div className={styles.can} style={{ "--x": canX, "--y": canY } as CSSProperties}>
        <span className={styles.upright}><PixSprite pix={can.upright} x={0} y={0} /></span>
        <span className={styles.pouring}><PixSprite pix={can.pouring} x={0} y={0} /></span>
      </div>
      {Array.from({ length: 9 }, (_, i) => (
        <span
          key={`d${i}`}
          className={styles.drop}
          style={{
            "--x": Math.round(spoutX + ((i * 5) % 9) * (spread / 9)),
            "--y": spoutY + (i % 3),
            "--fall": Math.max(4, foot.y + 1 + (i % 3) - spoutY),
            "--at": `${0.56 + ((i * 7) % 9) * 0.06}s`,
            "--c": cssOf(i % 2 ? "water4" : "water5", phase),
          } as CSSProperties}
        />
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <span
          key={`s${i}`}
          className={styles.spark}
          style={{
            "--x": Math.round(foot.x + Math.sin(i * 2.4) * (5 + height * 0.34)),
            "--y": Math.round(foot.y - height * (0.45 + ((i * 0.37) % 0.55))),
            "--at": `${1.4 + (i % 5) * 0.12}s`,
            "--c": cssOf(i % 3 ? "firefly1" : "wisp1", phase),
          } as CSSProperties}
        />
      ))}
    </>
  );
}
