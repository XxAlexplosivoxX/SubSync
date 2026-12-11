import { parseBlob } from "music-metadata";
import { ALLOWED_COVER_MIME, MAX_COVER_BYTES } from "@/lib/contracts/limits";

export interface AudioTags {
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  cover: Blob | null;
}

export async function readAudioTags(file: File): Promise<AudioTags> {
  const metadata = await parseBlob(file, { duration: true });
  const picture = metadata.common.picture?.[0];
  let cover: Blob | null = null;

  if (picture && picture.data.byteLength <= MAX_COVER_BYTES) {
    const mime = picture.format.toLowerCase();
    if (ALLOWED_COVER_MIME.includes(mime as (typeof ALLOWED_COVER_MIME)[number])) {
      const extension = mime === "image/jpeg" ? "jpg" : mime.slice("image/".length);
      cover = new Blob([picture.data], { type: mime });
      Object.defineProperty(cover, "name", { value: `cover.${extension}` });
    }
  }

  return {
    title: metadata.common.title?.trim() || file.name.replace(/\.[^.]+$/, ""),
    artist: metadata.common.artist?.trim() || "",
    album: metadata.common.album?.trim() || "",
    durationMs: Math.round((metadata.format.duration ?? 0) * 1000),
    cover,
  };
}
