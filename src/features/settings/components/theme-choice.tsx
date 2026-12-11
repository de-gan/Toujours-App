"use client";

import { useState } from "react";
import { Choice } from "@/components/ui/choice";
import { useI18n } from "@/i18n/client";
import { saveTheme } from "../actions";
import { THEMES, type Theme } from "../constants";
import { useSave } from "./use-save";

/** Shows the theme at once on this page; the server keeps it for the next visit and other devices. */
function apply(theme: Theme) {
  const root = document.documentElement;
  if (theme === "system") delete root.dataset.theme;
  else root.dataset.theme = theme;
}

export function ThemeChoice({ theme }: { theme: Theme }) {
  const { t } = useI18n();
  const ta = t.settings.appearance;
  const [value, setValue] = useState(theme);
  const { save } = useSave();

  return (
    <div className="flex flex-col gap-2">
      <Choice
        legend={ta.legend}
        value={value}
        onChange={(next) => {
          const previous = value;
          setValue(next);
          apply(next);
          save(() => saveTheme(next), {
            onError: () => {
              setValue(previous);
              apply(previous);
            },
          });
        }}
        options={THEMES.map((option) => ({ value: option, ...ta.options[option] }))}
      />
      <p className="text-caption text-ink-soft">{ta.hint}</p>
    </div>
  );
}
