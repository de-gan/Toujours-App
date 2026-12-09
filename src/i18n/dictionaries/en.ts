/**
 * English interface strings. This file defines the dictionary shape:
 * fr.ts is typed against it, so a missing or extra key fails type-checking.
 *
 * Conventions (see docs/FRONTEND_ARCHITECTURE.md §6):
 * - Group by surface, not by component.
 * - `{name}` placeholders are filled with `interpolate()`.
 * - Plurals are `{ one, other }` objects resolved with `plural()`.
 * - Sentence case. Buttons say exactly what they do. Typographic quotes (’ “ ”).
 */
const en = {
  meta: {
    appName: "Toujours",
    description: "A private place for the two of you.",
    concept: "The art of us",
    /** The concept broken for the staggered cover title. */
    conceptLines: ["The art", "of us"],
    tagline: "Every moment, kept.",
  },
  nav: {
    label: "Main",
    home: "Home",
    memories: "Memories",
    letters: "Letters",
    together: "Together",
    surprises: "Surprises",
    settings: "Settings",
  },
  common: {
    skipToContent: "Skip to content",
    loading: "Loading…",
    language: "Language",
    switchTo: "Lire en français",
    close: "Close",
    today: "Today",
    notBuiltTitle: "Not open yet",
    notBuiltBody: "This part of Toujours is still being built.",
  },
  errors: {
    title: "This page didn’t load",
    body: "Check your connection, then try again.",
    retry: "Try again",
    notFoundTitle: "There’s nothing on this page",
    notFoundBody: "The link may be old, or the page was moved.",
    backHome: "Go to Home",
  },
  pages: {
    homeIntro: "Every moment, kept.",
    memoriesIntro: "Photographs, films and drawings, kept together.",
    lettersIntro: "Words for each other, some to be opened later.",
    togetherIntro: "Moods, plans, and the distance in between.",
    surprisesIntro: "Prepared in secret, revealed in time.",
    settingsIntro: "Your account, language and notifications.",
  },
  media: {
    photo: "Photograph",
    video: "Video",
    drawing: "Drawing",
    unavailable: "This photo couldn’t be loaded.",
    play: "Play video",
    untitledAlbum: "Untitled album",
    items: { one: "{count} memory", other: "{count} memories" },
  },
  seal: {
    sealed: "Sealed",
    sealedUntil: "Sealed until {date}",
    open: "Open",
  },
  units: {
    days: { one: "{count} day", other: "{count} days" },
  },
  design: {
    title: "Design system",
    intro: "Tokens, type and components for Toujours. Visible in development only.",
    palette: "Palette",
    paletteBody:
      "Mid-tones are for fills, rules and large type. Where text needs them, a darker variant of the same hue is used.",
    type: "Typography",
    layout: "Layout",
    layoutBody: "Four columns on phones, six on tablets, twelve from 1024px. Text aligns to one left edge.",
    components: "Components",
    media: "Photography",
    mediaBody:
      "Plates stand in for photographs until real media exists. Each keeps the proportions and crop the photo will have.",
    motion: "Motion",
    partnerInks: "Partner inks",
    partnerInksBody: "Each of you writes in your own ink. It shows who wrote what, never who matters more.",
    specimenDisplay: "Forty-two days until Lyon",
    specimenQuote: "You make ordinary Tuesdays feel like somewhere worth arriving.",
    specimenLetter:
      "I found the ticket from our first train ride in my coat this morning. It’s creased, the ink has faded, and I’ve decided it’s the most valuable thing I own.",
    specimenSignature: "Always yours",
    specimenCaption: "Quai Saint-Antoine, after the rain",
    buttonPrimary: "Send letter",
    buttonSecondary: "Save draft",
    buttonQuiet: "Cancel",
    buttonDanger: "Delete memory",
    fieldLabel: "Title",
    fieldHint: "Shown above the photo.",
    fieldPlaceholder: "A name for this memory…",
    fieldError: "Add a title before saving.",
    toastShow: "Show a notification",
    toastMessage: "Letter saved as a draft",
    emptyTitle: "No letters yet",
    emptyBody: "Write the first one. You can schedule it to arrive later.",
    emptyAction: "Write a letter",
    dialogOpen: "Delete a memory",
    dialogTitle: "Delete this memory?",
    dialogBody: "The memory is removed for both of you. The photo itself stays in your space.",
    dialogConfirm: "Delete memory",
    dialogCancel: "Keep it",
    surpriseTitle: "Something for you",
    surpriseBody: "Prepared ahead of time, and ready now.",
    replay: "Seal it again",
  },
};

export type Dictionary = typeof en;
export default en;
