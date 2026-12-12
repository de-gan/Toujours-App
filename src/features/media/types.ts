/** Short-lived signed URLs for one media asset. Absent when the object is missing. */
export type MediaUrls = {
  /** Small copy for tiles and small placements (falls back to the original for photos without one). */
  thumb?: string;
  /** Large still: the display copy, or the original. */
  display?: string;
  /** The uploaded file itself (videos play from it). */
  original?: string;
  /** Video still frame. */
  poster?: string;
};
