/** FROZEN. Workstreams do not edit src/lib/contracts. */

export const CANONICAL_KEYS = [
  "C",
  "C#",
  "D",
  "D#",
  "E",
  "F",
  "F#",
  "G",
  "G#",
  "A",
  "A#",
  "B",
  "Am",
  "A#m",
  "Bm",
  "Cm",
  "C#m",
  "Dm",
  "D#m",
  "Em",
  "Fm",
  "F#m",
  "Gm",
  "G#m",
] as const;

export type CanonicalKey = (typeof CANONICAL_KEYS)[number];

const MAJOR_CAMELOT: Record<string, string> = {
  C: "8B",
  G: "9B",
  D: "10B",
  A: "11B",
  E: "12B",
  B: "1B",
  "F#": "2B",
  "C#": "3B",
  "G#": "4B",
  "D#": "5B",
  "A#": "6B",
  F: "7B",
};

const MINOR_CAMELOT: Record<string, string> = {
  A: "8A",
  E: "9A",
  B: "10A",
  "F#": "11A",
  "C#": "12A",
  "G#": "1A",
  "D#": "2A",
  "A#": "3A",
  F: "4A",
  C: "5A",
  G: "6A",
  D: "7A",
};

const ROOTS: Record<string, string> = {
  c: "C",
  "c#": "C#",
  db: "C#",
  d: "D",
  "d#": "D#",
  eb: "D#",
  e: "E",
  f: "F",
  "f#": "F#",
  gb: "F#",
  g: "G",
  "g#": "G#",
  ab: "G#",
  a: "A",
  "a#": "A#",
  bb: "A#",
  b: "B",
};

function normalizeRoot(value: string): string | null {
  return ROOTS[value] ?? null;
}

/** Accepts "Am", "A minor", "Bb min", "C# major", "f#m". Returns a canonical key or null. */
export function canonicalKey(input: string): CanonicalKey | null {
  let compact = input.trim().toLowerCase().replace(/\s+/g, "");
  compact = compact.replace(/minor/g, "m").replace(/major/g, "").replace(/min/g, "m").replace(/maj/g, "");
  if (!compact) return null;

  const minor = compact.endsWith("m") && compact.length > 1;
  const rootText = minor ? compact.slice(0, -1) : compact;
  const root = normalizeRoot(rootText);
  if (!root) return null;
  const key = (minor ? `${root}m` : root) as CanonicalKey;
  return (CANONICAL_KEYS as readonly string[]).includes(key) ? key : null;
}

export function camelotOf(musicalKey: string): string | null {
  const canonical = canonicalKey(musicalKey);
  const key =
    canonical ??
    ((CANONICAL_KEYS as readonly string[]).includes(musicalKey) ? (musicalKey as CanonicalKey) : null);
  if (!key) return null;
  if (key.endsWith("m")) return MINOR_CAMELOT[key.slice(0, -1)] ?? null;
  return MAJOR_CAMELOT[key] ?? null;
}

function camelotNumber(camelot: string): number {
  return Number.parseInt(camelot, 10);
}

/** Same key, relative major/minor, or one Camelot step on the same mode. */
export function keysAreCompatible(a: string, b: string): boolean {
  const left = camelotOf(a);
  const right = camelotOf(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const leftNumber = camelotNumber(left);
  const rightNumber = camelotNumber(right);
  const leftMode = left.slice(-1);
  const rightMode = right.slice(-1);
  if (leftNumber === rightNumber) return true;
  const distance = Math.abs(leftNumber - rightNumber);
  const adjacent = Math.min(distance, 12 - distance) === 1;
  return adjacent && leftMode === rightMode;
}

export function keysByCamelot(): CanonicalKey[] {
  return [...CANONICAL_KEYS].sort((a, b) => {
    const left = camelotOf(a) ?? "99Z";
    const right = camelotOf(b) ?? "99Z";
    return left.localeCompare(right, undefined, { numeric: true });
  });
}
