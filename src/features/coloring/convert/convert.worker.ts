/** Converts photos off the main thread, so the page stays responsive. */
import { convertPhoto, type ConvertInput } from "./convert";

self.onmessage = (event: MessageEvent<{ id: number; input: ConvertInput }>) => {
  const { id, input } = event.data;
  try {
    self.postMessage({ id, ok: true, ...convertPhoto(input) });
  } catch {
    self.postMessage({ id, ok: false });
  }
};
