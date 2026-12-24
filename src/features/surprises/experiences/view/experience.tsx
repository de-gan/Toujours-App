"use client";

/**
 * An opened present: its title, then what it holds, played the way its
 * type plays. The same component runs on the stage (contents and answers
 * from the server) and in the owner's preview (the unsaved draft).
 */
import { useI18n } from "@/i18n/client";
import { cn } from "@/lib/utils";
import type { Checker, PresentContentsView } from "../types";
import { LessonExperience } from "./lesson";
import { LetterExperience } from "./letter";
import { MediaExperience } from "./media";
import { MysteryExperience } from "./mystery";
import { PhotoExperience } from "./photo";
import { PuzzleExperience } from "./puzzle";
import { QuizExperience } from "./quiz";
import { ScratchExperience } from "./scratch";
import { WheelExperience } from "./wheel";

function Body({ contents, checker }: { contents: PresentContentsView; checker: Checker }) {
  const { t } = useI18n();
  const { content, media, title } = contents;
  if (!content) return <p className="text-center text-[#6b5847] italic">{t.surprises.contents.empty}</p>;
  switch (content.type) {
    case "letter":
      return <LetterExperience title={title} config={content.config} />;
    case "photo":
      return <PhotoExperience title={title} config={content.config} media={media} />;
    case "media":
      return <MediaExperience config={content.config} media={media} />;
    case "quiz":
      return <QuizExperience config={content.config} checker={checker} />;
    case "puzzle":
      return <PuzzleExperience config={content.config} media={media} />;
    case "scratch":
      return <ScratchExperience config={content.config} media={media} />;
    case "wheel":
      return <WheelExperience config={content.config} />;
    case "mystery":
      return <MysteryExperience title={title} config={content.config} checker={checker} />;
    case "lesson":
      return <LessonExperience title={title} config={content.config} checker={checker} />;
  }
}

export function PresentExperience({
  contents,
  checker,
  className,
}: {
  contents: PresentContentsView;
  checker: Checker;
  className?: string;
}) {
  return (
    <article className={cn("flex flex-col gap-8 text-[#2a1b13]", className)} data-present-type={contents.content?.type ?? "empty"}>
      <h2 className="text-center font-serif text-[clamp(1.6rem,1.2rem+1.4vw,2.4rem)] leading-tight font-light text-balance">
        {contents.title}
      </h2>
      <Body contents={contents} checker={checker} />
    </article>
  );
}
