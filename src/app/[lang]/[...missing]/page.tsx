import { notFound } from "next/navigation";

/** Always 404s, so there is nothing for instant-navigation validation to check. */
export const instant = false;

/** Sends unmatched URLs under a locale to the localized not-found page. */
export default function MissingPage() {
  notFound();
}
