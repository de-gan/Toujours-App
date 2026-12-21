import { redirect } from "next/navigation";

/** The cottage's door opens onto the living room. */
export default async function HousePage({ params }: PageProps<"/[lang]/world/house">) {
  const { lang } = await params;
  redirect(`/${lang}/world/house/living`);
}
