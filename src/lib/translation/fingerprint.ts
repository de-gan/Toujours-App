import { createHash } from "node:crypto";

/**
 * Fingerprint of an original text (all its fields, in order). A stored
 * translation is current only while its source_hash equals the fingerprint
 * of the original as it is now, so editing the original invalidates it.
 */
export function sourceFingerprint(fields: readonly (string | null)[]): string {
  return createHash("sha256")
    .update(JSON.stringify(fields.map((field) => field ?? null)))
    .digest("hex");
}
