import type { ConnectionDay } from "@/features/together/types";

export type ConnectionStatus = "notStarted" | "yourTurn" | "waiting" | "complete";

/** Where today's Daily Connection stands for the viewer: nobody, only them, only their partner, or both. */
export function connectionStatus(day: Pick<ConnectionDay, "mine" | "partner">): ConnectionStatus {
  if (day.mine && day.partner) return "complete";
  if (day.mine) return "waiting";
  if (day.partner) return "yourTurn";
  return "notStarted";
}
