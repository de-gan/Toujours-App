import { shellFromUserAgent } from "./platform";

/**
 * A small vibration for the moments that deserve one, in the iOS app only:
 * nothing happens in a browser, or in an app too old to have it. iOS also
 * keeps still when System Haptics are off.
 *
 * - tap: something small landed (an area coloured in).
 * - soft: something opens (a note, a letter).
 * - success: something is done (a picture finished, the tree watered).
 */
export type HapticKind = "tap" | "soft" | "success";

const load = () => import("@capacitor/haptics");

export function haptic(kind: HapticKind): void {
  if (typeof navigator === "undefined" || shellFromUserAgent(navigator.userAgent).kind === "web") return;
  void load()
    .then(({ Haptics, ImpactStyle, NotificationType }) =>
      kind === "success"
        ? Haptics.notification({ type: NotificationType.Success })
        : Haptics.impact({ style: kind === "tap" ? ImpactStyle.Light : ImpactStyle.Medium }),
    )
    .catch(() => undefined);
}
