/**
 * The letter's controlled formatting, stored as plain text:
 *
 *   Paragraphs are separated by a blank line; single line breaks are kept.
 *   **bold**   *italic*   and a paragraph whose lines start with "> " is a
 *   quotation.
 *
 * Nothing else is interpreted, and the result is rendered as React elements:
 * user text is never treated as HTML. The same marks survive translation
 * (the translator is told to keep them) and read naturally if they don't.
 */

export type Inline = { text: string; bold?: boolean; italic?: boolean };
export type Block = { kind: "paragraph" | "quote"; lines: Inline[][] };

const QUOTE_LINE = /^>\s?/;
const INLINE = /(\*\*[^*\n]+?\*\*|\*[^*\s][^*\n]*?\*)/g;

export function parseInline(line: string): Inline[] {
  const out: Inline[] = [];
  let last = 0;
  for (const match of line.matchAll(INLINE)) {
    const token = match[0];
    const at = match.index ?? 0;
    if (at > last) out.push({ text: line.slice(last, at) });
    if (token.startsWith("**")) out.push({ text: token.slice(2, -2), bold: true });
    else out.push({ text: token.slice(1, -1), italic: true });
    last = at + token.length;
  }
  if (last < line.length) out.push({ text: line.slice(last) });
  return out;
}

export function parseLetter(body: string): Block[] {
  return body
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((chunk) => chunk.replace(/^\n+|\s+$/g, ""))
    .filter((chunk) => chunk !== "")
    .map((chunk) => {
      const lines = chunk.split("\n");
      const quote = lines.every((line) => QUOTE_LINE.test(line));
      return {
        kind: quote ? ("quote" as const) : ("paragraph" as const),
        lines: lines.map((line) => parseInline(quote ? line.replace(QUOTE_LINE, "") : line)),
      };
    });
}

/** The words without marks: for previews, lengths and accessible labels. */
export function plainText(body: string): string {
  return parseLetter(body)
    .map((block) => block.lines.map((line) => line.map((part) => part.text).join("")).join("\n"))
    .join("\n\n");
}

/* --------------------------------------------------- editing (textarea) */

export type Selection = { value: string; start: number; end: number };

/** Wraps the selection in a mark, or removes the mark if it is already there. */
export function toggleWrap(sel: Selection, mark: "**" | "*"): Selection {
  const { value, start, end } = sel;
  const before = value.slice(0, start);
  const inner = value.slice(start, end);
  const after = value.slice(end);
  const n = mark.length;
  // Already wrapped just outside the selection: unwrap.
  if (
    before.endsWith(mark) &&
    after.startsWith(mark) &&
    !(mark === "*" && before.endsWith("**") && after.startsWith("**"))
  ) {
    return {
      value: before.slice(0, -n) + inner + after.slice(n),
      start: start - n,
      end: end - n,
    };
  }
  // Selection itself includes the marks: unwrap.
  if (inner.length >= 2 * n && inner.startsWith(mark) && inner.endsWith(mark)) {
    const stripped = inner.slice(n, -n);
    return {
      value: before + stripped + after,
      start,
      end: start + stripped.length,
    };
  }
  return {
    value: before + mark + inner + mark + after,
    start: start + n,
    end: end + n,
  };
}

/** Turns the selected lines into a quotation, or back into plain lines. */
export function toggleQuote(sel: Selection): Selection {
  const { value, start, end } = sel;
  const lineStart = value.lastIndexOf("\n", start - 1) + 1;
  const nextBreak = value.indexOf("\n", end);
  const lineEnd = nextBreak === -1 ? value.length : nextBreak;
  const lines = value.slice(lineStart, lineEnd).split("\n");
  const quoted = lines.every((line) => QUOTE_LINE.test(line));
  const changed = lines.map((line) => (quoted ? line.replace(QUOTE_LINE, "") : `> ${line}`)).join("\n");
  return {
    value: value.slice(0, lineStart) + changed + value.slice(lineEnd),
    start: lineStart,
    end: lineStart + changed.length,
  };
}
