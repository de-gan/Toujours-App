"use client";

/** A quiet button that opens the welcome letter again (Home, beside "Edit Home"). */
import { Mail } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/client";
import { WelcomeLetter } from "./welcome-letter";

export function WelcomeButton({ name }: { name: string | null }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" size="sm" onClick={() => setOpen(true)}>
        <Mail aria-hidden strokeWidth={1.5} />
        {t.welcome.reread}
      </Button>
      {open ? <WelcomeLetter name={name} revisit onClose={() => setOpen(false)} /> : null}
    </>
  );
}
