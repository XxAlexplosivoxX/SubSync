/** FROZEN. Workstreams do not edit src/lib/contracts. */

export const MAX_FILE_BYTES = 20 * 1024 * 1024;
export const DJ_QUOTA_BYTES = 100 * 1024 * 1024;
export const MAX_COVER_BYTES = 2 * 1024 * 1024;
export const MAX_CUES = 8;
export const MAX_LOOPS = 16;
export const MAX_MESSAGE_LENGTH = 200;
export const MAX_SESSION_TITLE = 80;
export const MAX_DISPLAY_NAME = 40;

export const MESSAGE_MIN_INTERVAL_MS = 1000;
export const REACTION_MIN_INTERVAL_MS = 500;
export const NOW_PLAYING_MIN_INTERVAL_MS = 1000;

/** Analyze at most this much audio when suggesting BPM and key. */
export const ANALYSIS_MAX_SECONDS = 60;

export const REACTION_EMOJIS = ["fire", "heart", "clap", "skull", "horn"] as const;
export type ReactionEmoji = (typeof REACTION_EMOJIS)[number];

export const REACTION_GLYPH: Record<ReactionEmoji, string> = {
  fire: "🔥",
  heart: "❤️",
  clap: "👏",
  skull: "💀",
  horn: "🤘",
};

export const ALLOWED_AUDIO_MIME = [
  "audio/mpeg",
  "audio/mp3",
  "audio/aac",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg",
] as const;

export const ALLOWED_AUDIO_EXT = ["mp3", "aac", "m4a", "ogg"] as const;

export const ALLOWED_COVER_MIME = ["image/jpeg", "image/png", "image/webp"] as const;

export function isPastInterval(lastAtMs: number, nowMs: number, minIntervalMs: number): boolean {
  return nowMs - lastAtMs >= minIntervalMs;
}

export function extensionOf(filename: string): string {
  const index = filename.lastIndexOf(".");
  return index >= 0 ? filename.slice(index + 1).toLowerCase() : "";
}

export function isAllowedAudio(file: { type: string; name: string; size: number }): boolean {
  if (file.size <= 0 || file.size > MAX_FILE_BYTES) return false;
  if (ALLOWED_AUDIO_MIME.includes(file.type as (typeof ALLOWED_AUDIO_MIME)[number])) return true;
  return (
    file.type === "" &&
    ALLOWED_AUDIO_EXT.includes(extensionOf(file.name) as (typeof ALLOWED_AUDIO_EXT)[number])
  );
}
