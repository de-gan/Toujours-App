import type { Metadata } from "next";
import { Ornament } from "@/components/brand/ornament";
import { ORNAMENTS, type OrnamentName } from "@/components/brand/ornament-art";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Byline, InkDot } from "@/components/brand/partner-ink";
import { Seal } from "@/components/brand/seal";
import { Lockup } from "@/components/brand/wordmark";
import { DateMark } from "@/components/editorial/date-mark";
import { LetterBody, PullQuote } from "@/components/editorial/prose";
import { Section } from "@/components/layout/container";
import { EmptyState } from "@/components/layout/empty-state";
import { LocaleSwitch } from "@/components/layout/navigation";
import { PageHeader } from "@/components/layout/page-header";
import {
  AlbumCover,
  EditorialFeature,
  MediaFigure,
  MediaMosaic,
  MediaMosaicSkeleton,
  type MediaSource,
} from "@/components/media";
import { Reveal } from "@/components/motion/reveal";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { SkeletonText } from "@/components/ui/skeleton";
import { formatDate, interpolate, plural } from "@/i18n/format";
import { getI18n } from "@/i18n/server";
import { DialogDemo, ToastDemo, UnveilDemo } from "./demos";

/**
 * Living style guide. Development only: returns 404 in production builds.
 * Token and font names are code identifiers and stay untranslated; specimen
 * copy comes from the dictionaries to show both languages.
 *
 * Photographs are shown as plates (media without a source): the real
 * pending state. No stock or invented personal photos.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.design.title };
}

const palette = [
  { name: "Paper", hex: "#F7F4EE", token: "paper", swatch: "bg-paper shadow-[inset_0_0_0_1px_var(--color-line)]" },
  { name: "Ivory", hex: "#EFE9DF", token: "ivory", swatch: "bg-ivory" },
  { name: "Linen", hex: "#DDD2C2", token: "linen", swatch: "bg-linen" },
  { name: "Stone", hex: "#D8D0C5", token: "stone · line", swatch: "bg-stone" },
  { name: "Muted Taupe", hex: "#A49A8D", token: "ink-faint", swatch: "bg-ink-faint" },
  { name: "Ink", hex: "#292724", token: "ink", swatch: "bg-ink" },
  { name: "Velvet Burgundy", hex: "#6D2333", token: "primary · brand", swatch: "bg-primary" },
  { name: "Deep Wine", hex: "#4C1A26", token: "wine · velvet", swatch: "bg-wine" },
  { name: "Brass", hex: "#C2A36B", token: "gold / gold-text", swatch: "bg-gold" },
  { name: "Rosewood", hex: "#A8736C", token: "rosewood / -text", swatch: "bg-rosewood" },
  { name: "Mocha", hex: "#7D655D", token: "mocha / -text", swatch: "bg-mocha" },
  { name: "Muted Plum", hex: "#8A6878", token: "plum / -text", swatch: "bg-plum" },
  { name: "Sage", hex: "#879080", token: "sage / ink-1", swatch: "bg-sage" },
  { name: "Dusty Clay", hex: "#B78D7B", token: "clay / ink-2", swatch: "bg-clay" },
] as const;

// Fixed date so specimens are deterministic (and prerenderable).
const SPECIMEN_DATE = new Date("2026-12-08T19:40:00Z");

export default async function DesignPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const { locale, t } = await getI18n();
  const d = t.design;

  const plate = (kind: MediaSource["kind"] = "photo"): MediaSource => ({ kind, alt: t.media[kind] });
  const mosaic = Array.from({ length: 5 }, (_, i) => ({
    id: String(i),
    media: plate(i === 3 ? "video" : "photo"),
    caption: i === 0 ? d.specimenCaption : undefined,
    date: i === 0 ? formatDate(SPECIMEN_DATE, locale, "short", "UTC") : undefined,
  }));

  return (
    <main id="main" className="mx-auto max-w-wide px-gutter py-12 lg:py-20">
      <div className="mb-16 flex items-start justify-between gap-6 lg:mb-24">
        <Lockup tagline={t.meta.tagline} />
        <LocaleSwitch />
      </div>

      <PageHeader title={d.title} standfirst={d.intro} />

      <Block title={d.palette} lead={d.paletteBody}>
        <ul className="grid grid-cols-2 gap-x-5 gap-y-8 sm:grid-cols-5">
          {palette.map((c) => (
            <li key={c.name} className="flex flex-col gap-3">
              <div className={`aspect-[3/4] rounded-media ${c.swatch}`} />
              <div className="flex flex-col gap-0.5">
                <p className="font-serif text-subheading leading-tight">{c.name}</p>
                <p className="text-caption text-ink-soft numerals-tabular">{c.hex}</p>
                <p className="text-caption text-ink-soft">{c.token}</p>
              </div>
            </li>
          ))}
        </ul>
      </Block>

      <Block title={d.ornaments} lead={d.ornamentsBody}>
        <ul className="grid grid-cols-3 gap-5 sm:grid-cols-5 lg:grid-cols-9">
          {(Object.keys(ORNAMENTS) as OrnamentName[]).map((name) => (
            <li key={name} className="flex flex-col items-center gap-2 rounded-media bg-ivory p-4 text-brand">
              <Ornament name={name} className="size-20" />
              <p className="text-caption text-ink-soft">{name}</p>
            </li>
          ))}
        </ul>
      </Block>

      <Block title={d.type}>
        <div className="flex flex-col gap-16">
          <Specimen label="type-masthead · Newsreader 250 · caps">
            <p className="type-masthead">{t.nav.memories}</p>
          </Specimen>
          <Specimen label="type-display · Newsreader 300">
            <p className="type-display max-w-[16ch]">{d.specimenDisplay}</p>
            <p className="type-label text-gold-text">{plural(t.units.days, 42, locale)}</p>
          </Specimen>
          <Specimen label="type-numeral · DateMark">
            <DateMark date={SPECIMEN_DATE} locale={locale} timeZone="UTC" size="lg" />
          </Specimen>
          <Specimen label="type-quote · PullQuote">
            <PullQuote>{d.specimenQuote}</PullQuote>
          </Specimen>
          <Specimen label="type-letter · drop-cap · LetterBody">
            <LetterBody paragraphs={[d.specimenLetter]} signature={d.specimenSignature} ink={1} />
          </Specimen>
          <Specimen label="type-title / type-heading / type-standfirst">
            <p className="type-title">{t.nav.letters}</p>
            <p className="type-heading">{t.nav.together}</p>
            <p className="type-standfirst text-ink-soft">{t.pages.surprisesIntro}</p>
          </Specimen>
          <Specimen label="Manrope · body / small / caption / label">
            <p className="max-w-measure">{t.pages.lettersIntro}</p>
            <p className="text-small text-ink-soft">{t.pages.memoriesIntro}</p>
            <p className="text-caption text-ink-soft numerals-tabular">
              {formatDate(SPECIMEN_DATE, locale, "long", "UTC")}, {formatDate(SPECIMEN_DATE, locale, "time", "UTC")}
            </p>
            <p className="type-label text-ink-soft">{t.seal.sealed}</p>
          </Specimen>
        </div>
      </Block>

      <Block title={d.layout} lead={d.layoutBody}>
        <div aria-hidden className="grid-editorial h-40">
          {Array.from({ length: 12 }, (_, i) => (
            <div
              key={i}
              className={`bg-ivory ${i >= 6 ? "hidden lg:block" : i >= 4 ? "hidden md:block" : ""}`}
            />
          ))}
        </div>
      </Block>

      <Block title={d.components}>
        <div className="grid-editorial gap-y-16">
          <div className="col-span-full flex flex-col gap-10 lg:col-span-5">
            <div className="flex flex-wrap items-center gap-3">
              <Button>{d.buttonPrimary}</Button>
              <Button variant="secondary">{d.buttonSecondary}</Button>
              <Button variant="quiet">{d.buttonQuiet}</Button>
            </div>
            <div className="flex flex-wrap gap-3">
              <DialogDemo />
              <ToastDemo />
            </div>
            <Field label={d.fieldLabel} hint={d.fieldHint}>
              {(control) => <Input {...control} name="title" autoComplete="off" placeholder={d.fieldPlaceholder} />}
            </Field>
            <Field label={d.fieldLabel} error={d.fieldError}>
              {(control) => <Input {...control} name="title-invalid" autoComplete="off" />}
            </Field>
          </div>
          <div className="col-span-full flex flex-col gap-14 lg:col-span-5 lg:col-start-8">
            <EmptyState title={d.emptyTitle} body={d.emptyBody} action={<Button>{d.emptyAction}</Button>} />
            <div role="status" aria-label={t.common.loading} className="flex flex-col gap-4">
              <SkeletonText lines={4} />
            </div>
          </div>
        </div>
      </Block>

      <Block title={d.media} lead={d.mediaBody}>
        <div className="flex flex-col gap-section">
          <Reveal>
            <EditorialFeature
              media={plate()}
              meta={formatDate(SPECIMEN_DATE, locale, "long", "UTC")}
              title={d.specimenCaption}
              body={t.pages.memoriesIntro}
            />
          </Reveal>
          <Reveal>
            <MediaMosaic items={mosaic} />
          </Reveal>
          <Reveal>
            <ul className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <li key={i}>
                  <AlbumCover
                    href="#"
                    title={t.media.untitledAlbum}
                    count={plural(t.media.items, i * 7 + 1, locale)}
                    cover={plate()}
                  />
                </li>
              ))}
            </ul>
          </Reveal>
          <div className="grid gap-10 md:grid-cols-2">
            <Specimen label="error state">
              <MediaFigure media={{ kind: "photo", src: "/__missing-specimen.jpg", alt: t.media.photo }} ratio="wide" />
            </Specimen>
            <Specimen label="video · 1:24">
              <MediaFigure media={{ ...plate("video"), durationSeconds: 84 }} ratio="wide" />
            </Specimen>
          </div>
          <Specimen label="MediaMosaicSkeleton">
            <MediaMosaicSkeleton count={2} />
          </Specimen>
        </div>
      </Block>

      <Block title={d.motion}>
        <div className="grid-editorial gap-y-12">
          <div className="col-span-full lg:col-span-6">
            <UnveilDemo />
          </div>
          <div className="col-span-full flex flex-col gap-6 lg:col-span-5 lg:col-start-8">
            <div className="flex items-end gap-6">
              <Seal size={96} label={t.seal.sealed} />
              <Seal size={48} />
              <Seal size={24} />
            </div>
            <p className="type-label text-gold-text">
              {interpolate(t.seal.sealedUntil, { date: formatDate("2026-12-24T12:00:00Z", locale, "long", "UTC") })}
            </p>
          </div>
        </div>
      </Block>

      <Block title={d.partnerInks} lead={d.partnerInksBody}>
        <div className="flex flex-wrap gap-x-12 gap-y-4">
          <p className="flex items-center gap-2.5">
            <InkDot ink={1} />
            <Byline ink={1}>Sage · ink-1</Byline>
          </p>
          <p className="flex items-center gap-2.5">
            <InkDot ink={2} />
            <Byline ink={2}>Clay · ink-2</Byline>
          </p>
        </div>
      </Block>
    </main>
  );
}

function Block({ title, lead, children }: { title: string; lead?: string; children: ReactNode }) {
  return (
    <Section className="flex flex-col gap-12">
      <div className="grid-editorial gap-y-3">
        <h2 className="col-span-full type-title lg:col-span-5">{title}</h2>
        {lead ? <p className="col-span-full max-w-measure text-ink-soft lg:col-span-5 lg:col-start-7">{lead}</p> : null}
      </div>
      {children}
    </Section>
  );
}

function Specimen({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <p className="text-caption text-ink-soft">{label}</p>
      <div className="flex min-w-0 flex-col gap-3">{children}</div>
    </div>
  );
}
