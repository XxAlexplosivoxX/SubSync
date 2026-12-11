/** FROZEN. Workstreams do not edit src/lib/contracts. */

import { camelotOf } from "./camelot";
import { REACTION_EMOJIS, type ReactionEmoji } from "./limits";
import {
  EMPTY_NOW_PLAYING,
  type CuePoint,
  type DeckId,
  type MessageRecord,
  type NowPlaying,
  type NowPlayingDeck,
  type RequestRecord,
  type RequestStatus,
  type SavedLoop,
  type SessionRecord,
  type SessionStatus,
  type TrackRecord,
} from "./types";

export interface TrackRow {
  id: string;
  owner_id: string;
  storage_path: string;
  cover_path: string | null;
  title: string;
  artist: string;
  album: string;
  duration_ms: number;
  bpm: number | string;
  musical_key: string;
  beat_offset_ms: number;
  cues: unknown;
  loops: unknown;
  bytes: number;
  created_at: string;
}

export interface SessionRow {
  id: string;
  host_id: string;
  title: string;
  status: string;
  now_playing: unknown;
  created_at: string;
  ended_at: string | null;
  host?: { display_name?: string } | { display_name?: string }[] | null;
}

export function coverPublicUrl(supabaseUrl: string, coverPath: string | null): string | null {
  if (!coverPath) return null;
  const base = supabaseUrl.replace(/\/$/, "");
  return `${base}/storage/v1/object/public/covers/${coverPath}`;
}

function asCues(value: unknown): CuePoint[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const cue = item as Partial<CuePoint>;
    if (typeof cue.id !== "string" || typeof cue.timeSec !== "number") return [];
    return [{ id: cue.id, timeSec: cue.timeSec, label: typeof cue.label === "string" ? cue.label : "" }];
  });
}

function asLoops(value: unknown): SavedLoop[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const loop = item as Partial<SavedLoop>;
    if (typeof loop.id !== "string" || typeof loop.startSec !== "number" || typeof loop.endSec !== "number") {
      return [];
    }
    return [{
      id: loop.id,
      startSec: loop.startSec,
      endSec: loop.endSec,
      label: typeof loop.label === "string" ? loop.label : "",
    }];
  });
}

export function trackFromRow(row: TrackRow): TrackRecord {
  const musicalKey = row.musical_key;
  return {
    id: row.id,
    ownerId: row.owner_id,
    storagePath: row.storage_path,
    coverPath: row.cover_path,
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: row.duration_ms,
    bpm: Number(row.bpm),
    musicalKey,
    camelot: camelotOf(musicalKey) ?? "",
    beatOffsetMs: row.beat_offset_ms,
    cues: asCues(row.cues),
    loops: asLoops(row.loops),
    bytes: row.bytes,
    createdAt: row.created_at,
  };
}

function asDeck(value: unknown): NowPlayingDeck {
  if (!value || typeof value !== "object") return { ...EMPTY_NOW_PLAYING.decks.a };
  const deck = value as Partial<NowPlayingDeck>;
  return {
    trackId: typeof deck.trackId === "string" ? deck.trackId : null,
    title: typeof deck.title === "string" ? deck.title : "",
    artist: typeof deck.artist === "string" ? deck.artist : "",
    coverUrl: typeof deck.coverUrl === "string" ? deck.coverUrl : null,
    playing: Boolean(deck.playing),
    positionSec: typeof deck.positionSec === "number" ? deck.positionSec : 0,
  };
}

export function asNowPlaying(value: unknown): NowPlaying {
  if (!value || typeof value !== "object") {
    return {
      master: "a",
      crossfader: 0.5,
      decks: {
        a: { ...EMPTY_NOW_PLAYING.decks.a },
        b: { ...EMPTY_NOW_PLAYING.decks.b },
      },
    };
  }
  const raw = value as Partial<NowPlaying> & { decks?: Partial<Record<DeckId, unknown>> };
  const master: DeckId = raw.master === "b" ? "b" : "a";
  return {
    master,
    crossfader: typeof raw.crossfader === "number" ? raw.crossfader : 0.5,
    decks: {
      a: asDeck(raw.decks?.a),
      b: asDeck(raw.decks?.b),
    },
  };
}

function hostName(host: SessionRow["host"]): string {
  if (!host) return "";
  if (Array.isArray(host)) return host[0]?.display_name ?? "";
  return host.display_name ?? "";
}

export function sessionFromRow(row: SessionRow): SessionRecord {
  const status: SessionStatus = row.status === "ended" ? "ended" : "live";
  return {
    id: row.id,
    hostId: row.host_id,
    title: row.title,
    status,
    nowPlaying: asNowPlaying(row.now_playing),
    createdAt: row.created_at,
    endedAt: row.ended_at,
    hostDisplayName: hostName(row.host),
  };
}

export function requestFromRow(row: {
  id: string;
  session_id: string;
  track_id: string;
  requester_id: string;
  status: string;
  created_at: string;
  request_votes?: { count: number }[] | null;
  track?: {
    id: string;
    title: string;
    artist: string;
    musical_key: string;
    bpm: number | string;
  } | null;
}): RequestRecord {
  const status: RequestStatus =
    row.status === "accepted" || row.status === "dismissed" ? row.status : "pending";
  const musicalKey = row.track?.musical_key ?? "";
  return {
    id: row.id,
    sessionId: row.session_id,
    trackId: row.track_id,
    requesterId: row.requester_id,
    status,
    createdAt: row.created_at,
    voteCount: row.request_votes?.[0]?.count ?? 0,
    track: row.track
      ? {
          id: row.track.id,
          title: row.track.title,
          artist: row.artist,
          musicalKey,
          camelot: camelotOf(musicalKey) ?? "",
          bpm: Number(row.track.bpm),
        }
      : undefined,
  };
}

export function messageFromRow(row: {
  id: string;
  session_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author?: { display_name?: string } | { display_name?: string }[] | null;
}): MessageRecord {
  const author = Array.isArray(row.author) ? row.author[0] : row.author;
  return {
    id: row.id,
    sessionId: row.session_id,
    userId: row.user_id,
    body: row.body,
    createdAt: row.created_at,
    authorDisplayName: author?.display_name ?? "",
  };
}

export function isReactionEmoji(value: string): value is ReactionEmoji {
  return (REACTION_EMOJIS as readonly string[]).includes(value);
}
