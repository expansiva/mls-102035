/// <mls fileReference="_102035_/l2/solution/helpers/defsCreatedAt.ts" enhancement="_blank"/>

// The Studio editor may save with `\r\n`: both line ends are recognized, and the rest of the text keeps its own.
const HEADER = /^\/\/\/ <mls[^\r\n]*\/>(\r?\n)\1/;
const STAMP = /^\/\/ createdAt: \d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z(\r?\n)\1/;

/** Text without the creation line and the blank line that belongs to it. Any other copy of the phrase stays. */
export function withoutDefsCreatedAt(source: string): string {
  const header = HEADER.exec(source);
  if (!header) return source;
  const rest = source.slice(header[0].length);
  const stamp = STAMP.exec(rest);
  if (!stamp) return source;
  return header[0] + rest.slice(stamp[0].length);
}

/**
 * The first `previous` text that matches `next` once the creation line is ignored, as that text stands.
 * Otherwise `next` with `at` (or now) in the header slot. A text with no `/// <mls` header is returned with no date added.
 */
export function stampDefsCreatedAt(next: string, previous: readonly string[], at?: Date): string {
  for (const item of previous) {
    if (withoutDefsCreatedAt(item) === withoutDefsCreatedAt(next)) return item;
  }
  const bare = withoutDefsCreatedAt(next);
  const header = HEADER.exec(bare);
  if (!header) return next;
  const [head, eol] = header;
  const when = (at ?? new Date()).toISOString();
  return `${head}// createdAt: ${when}${eol}${eol}${bare.slice(head.length)}`;
}
