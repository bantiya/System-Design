export type TextAnchor = {
  quote: string;
  prefix: string;
  suffix: string;
  start: number;
  end: number;
};

export function resolveTextAnchor(text: string, anchor: TextAnchor): [number, number] | null {
  if (text.slice(anchor.start, anchor.end) === anchor.quote) return [anchor.start, anchor.end];
  const candidates: { start: number; end: number; prefix: string; suffix: string }[] = [];
  const collect = (haystack: string, needle: string, map?: { starts: number[]; ends: number[] }): void => {
    let from = 0;
    while (needle && (from = haystack.indexOf(needle, from)) >= 0) {
      const rawStart = map ? map.starts[from] : from;
      const rawEnd = map ? map.ends[from + needle.length - 1] : from + needle.length;
      candidates.push({ start: rawStart, end: rawEnd, prefix: text.slice(Math.max(0, rawStart - 160), rawStart), suffix: text.slice(rawEnd, rawEnd + 160) });
      from++;
    }
  };
  collect(text, anchor.quote);
  if (!candidates.length) {
    const normalized = normalizeTextWithMap(text);
    collect(normalized.text, normalizeWhitespace(anchor.quote), normalized);
  }
  const prefixHint = normalizeWhitespace(anchor.prefix);
  const suffixHint = normalizeWhitespace(anchor.suffix);
  const ranked = candidates.map((candidate) => ({
    start: candidate.start,
    end: candidate.end,
    score: commonTail(normalizeWhitespace(candidate.prefix).slice(-prefixHint.length), prefixHint) + commonHead(normalizeWhitespace(candidate.suffix), suffixHint),
  })).sort((a, b) => b.score - a.score);
  if (ranked.length && (ranked.length === 1 || ranked[0].score > ranked[1].score)) return [ranked[0].start, ranked[0].end];
  return null;
}

function normalizeWhitespace(value: string): string { return value.replace(/\s+/g, ' '); }
function normalizeTextWithMap(input: string): { text: string; starts: number[]; ends: number[] } {
  const chars: string[] = []; const starts: number[] = []; const ends: number[] = [];
  for (let index = 0; index < input.length;) {
    const start = index;
    if (/\s/.test(input[index])) {
      while (index < input.length && /\s/.test(input[index])) index++;
      chars.push(' '); starts.push(start); ends.push(index);
    } else { chars.push(input[index]); starts.push(index); ends.push(index + 1); index++; }
  }
  return { text: chars.join(''), starts, ends };
}
function commonTail(a: string, b: string): number { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n; }
function commonHead(a: string, b: string): number { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n; }
