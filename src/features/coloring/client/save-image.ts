"use client";

import type { Page } from "../geometry";
import { drawPage, toBlob } from "./converter";

/** Saves the finished picture: the share sheet on a phone (Photos, Files), a download elsewhere. */
export async function saveImage(page: Page, name: string): Promise<"saved" | "cancelled" | "failed"> {
  const blob = await toBlob(drawPage(page, 2400, "finished"), "image/png");
  if (!blob) return "failed";
  const file = new File([blob], `${name.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Toujours"}.png`, { type: "image/png" });
  const touch = window.matchMedia("(pointer: coarse)").matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "saved";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      // Not allowed here: fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return "saved";
}
