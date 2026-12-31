import { readPhoneAddress, readPushPermission } from "@/lib/native/push";
import { registerPhone } from "../actions";

/** Tells Toujours where this iPhone is reached, and which time zone it is in. Only if iOS allows notifications. */
export async function registerThisPhone(): Promise<boolean> {
  if ((await readPushPermission()) !== "granted") return false;
  const address = await readPhoneAddress();
  if (!address) return false;
  const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
  return registerPhone({ ...address, timeZone }).then(({ ok }) => ok, () => false);
}
