import type { ReactNode } from "react";
import { Section } from "@/components/layout/container";

/** A setting group: its heading on the left on wide screens, the controls on the right. */
export function SettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Section aria-labelledby={id} className="grid-editorial gap-y-5">
      <h2 id={id} className="col-span-full type-heading lg:col-span-4">
        {title}
      </h2>
      <div className="col-span-full flex flex-col gap-6 lg:col-span-6 lg:col-start-6">{children}</div>
    </Section>
  );
}
