import type { Theme } from "../types";
import { ChristmasOpening } from "./opening";
import { PresentArt } from "./present-art";
import { ChristmasScene } from "./scene";

export const christmasTheme: Theme = {
  occasion: "christmas",
  Scene: ChristmasScene,
  Opening: ChristmasOpening,
  Swatch: ({ wrapping, className }) => <PresentArt wrapping={wrapping} shape="cube" className={className} />,
  overlayClassName:
    "bg-[radial-gradient(ellipse_at_50%_40%,rgb(74_44_24/0.92),rgb(20_12_7/0.97)_70%)] backdrop-blur-[3px]",
  paperClassName: "bg-[#f8f2e6] text-[#2a1b13] shadow-[0_30px_80px_rgb(0_0_0/0.55)]",
};
