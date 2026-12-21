import type { WorldRefusal } from "./constants";

/** A photo that couldn't be kept (a special star's picture). */
export type WorldMediaError = "fileTooLarge" | "invalidFile" | "uploadFailed";

/** Why a world action didn't happen: the database's refusal, or an app-level reason. */
export type WorldError = WorldRefusal | WorldMediaError | "notSignedIn" | "failed";

export type WorldResult<T> = { ok: true; data: T } | { ok: false; error: WorldError };
