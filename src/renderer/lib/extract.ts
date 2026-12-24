export type ExtractedEntityKind = 'url' | 'email' | 'phone' | 'code';

export interface ExtractedEntity {
  kind: ExtractedEntityKind;
  value: string;
}

interface Match {
  kind: ExtractedEntityKind;
  value: string;
  start: number;
  end: number;
}

const URL_PATTERN = /(?:https?:\/\/|www\.)[^\s<>"'`，。；：！？、）》】]+/gi;
const EMAIL_PATTERN = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const MOBILE_PATTERN = /\+?(?:86[-\s]?)?1[3-9]\d{9}\b/g;
const LANDLINE_PATTERN = /\b0\d{2,3}[-\s]?\d{7,8}\b/g;
const CODE_PATTERN = /(?:验证码|校验码|动态码|verification\s*code|one[-\s]?time\s*code|otp|code)\D{0,16}(\d{4,8})/gi;

function trimPunctuation(value: string): string {
  let cleaned = value.replace(/[.,;:!?，。；：！？、》】」』”’]+$/u, '');
  const pairs: Array<[string, string]> = [
    ['(', ')'],
    ['[', ']'],
    ['{', '}'],
    ['（', '）'],
    ['【', '】'],
    ['《', '》'],
  ];

  for (const [opening, closing] of pairs) {
    while (
      cleaned.endsWith(closing) &&
      (cleaned.match(new RegExp(`\\${closing}`, 'g'))?.length ?? 0) >
        (cleaned.match(new RegExp(`\\${opening}`, 'g'))?.length ?? 0)
    ) {
      cleaned = cleaned.slice(0, -closing.length);
    }
  }

  return cleaned;
}

function overlaps(match: Match, matches: Match[]): boolean {
  return matches.some((current) => match.start < current.end && match.end > current.start);
}

/** Pulls copy-ready values from OCR text without making network requests. */
export function extractEntities(text: string): ExtractedEntity[] {
  if (!text.trim()) return [];

  const matches: Match[] = [];
  const add = (kind: ExtractedEntityKind, value: string, start: number, end: number): void => {
    const cleaned = trimPunctuation(value.trim());
    if (!cleaned || matches.some((current) => current.value === cleaned)) return;
    const adjustedEnd = start + cleaned.length;
    const match = { kind, value: cleaned, start, end: Math.min(end, adjustedEnd) };
    if (!overlaps(match, matches)) matches.push(match);
  };

  const collect = (pattern: RegExp, kind: ExtractedEntityKind): void => {
    for (const match of text.matchAll(pattern)) {
      if (match.index == null || !match[0]) continue;
      add(kind, match[0], match.index, match.index + match[0].length);
    }
  };

  collect(URL_PATTERN, 'url');
  collect(EMAIL_PATTERN, 'email');
  collect(MOBILE_PATTERN, 'phone');
  collect(LANDLINE_PATTERN, 'phone');

  for (const match of text.matchAll(CODE_PATTERN)) {
    if (match.index == null || !match[1]) continue;
    const valueStart = match.index + match[0].lastIndexOf(match[1]);
    add('code', match[1], valueStart, valueStart + match[1].length);
  }

  return matches
    .sort((a, b) => a.start - b.start)
    .slice(0, 16)
    .map(({ kind, value }) => ({ kind, value }));
}
