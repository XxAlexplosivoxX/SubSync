/** FROZEN. Workstreams do not edit src/lib/contracts. */

import type { ReactionEmoji } from "./limits";

export type { ReactionEmoji };

export type DeckId = "a" | "b";
export type SyncMaster = "auto" | DeckId;
export type SessionStatus = "live" | "ended";
export type RequestStatus = "pending" | "accepted" | "dismissed";

export interface CuePoint {
  id: string;
  timeSec: number;
  label: string;
}

export interface SavedLoop {
  id: string;
  startSec: number;
  endSec: number;
  label: string;
}

/** Decibels. UI range is -12..+12. 0 is unity. */
export interface EqBand {
  low: number;
  mid: number;
  high: number;
}

export interface TrackDraft {
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  bpm: number;
  musicalKey: string;
  beatOffsetMs: number;
  cues: CuePoint[];
  loops: SavedLoop[];
}

export interface TrackRecord extends TrackDraft {
  id: string;
  ownerId: string;
  storagePath: string;
  coverPath: string | null;
  camelot: string;
  bytes: number;
  createdAt: string;
}

export interface NowPlayingDeck {
  trackId: string | null;
  title: string;
  artist: string;
  coverUrl: string | null;
  playing: boolean;
  positionSec: number;
}

export interface NowPlaying {
  master: DeckId;
  crossfader: number;
  decks: Record<DeckId, NowPlayingDeck>;
}

export const EMPTY_DECK: NowPlayingDeck = {
  trackId: null,
  title: "",
  artist: "",
  coverUrl: null,
  playing: false,
  positionSec: 0,
};

export const EMPTY_NOW_PLAYING: NowPlaying = {
  master: "a",
  crossfader: 0.5,
  decks: {
    a: { ...EMPTY_DECK },
    b: { ...EMPTY_DECK },
  },
};

export interface SessionRecord {
  id: string;
  hostId: string;
  title: string;
  status: SessionStatus;
  nowPlaying: NowPlaying;
  createdAt: string;
  endedAt: string | null;
  hostDisplayName: string;
}

export interface RequestRecord {
  id: string;
  sessionId: string;
  trackId: string;
  requesterId: string;
  status: RequestStatus;
  createdAt: string;
  voteCount: number;
  track?: Pick<TrackRecord, "id" | "title" | "artist" | "musicalKey" | "camelot" | "bpm">;
}

export interface MessageRecord {
  id: string;
  sessionId: string;
  userId: string;
  body: string;
  createdAt: string;
  authorDisplayName: string;
}

export interface ReactionRecord {
  id: string;
  sessionId: string;
  userId: string;
  emoji: ReactionEmoji;
  createdAt: string;
}

export interface DeckLoadMeta {
  trackId: string;
  bpm: number;
  beatOffsetMs: number;
  durationSec: number;
  cues: CuePoint[];
  loops: SavedLoop[];
}

export interface ActiveLoop {
  startSec: number;
  endSec: number;
  enabled: boolean;
}

export interface DeckSnapshot {
  trackId: string | null;
  playing: boolean;
  positionSec: number;
  durationSec: number;
  volume: number;
  eq: EqBand;
  pan: number;
  playbackRate: number;
  cues: CuePoint[];
  loop: ActiveLoop | null;
}

export interface MixerSnapshot {
  crossfader: number;
  masterVolume: number;
  masterEq: EqBand;
  syncMaster: SyncMaster;
  resolvedMaster: DeckId;
  decks: Record<DeckId, DeckSnapshot>;
}

export interface MixerEngine {
  load(deck: DeckId, buffer: AudioBuffer, meta: DeckLoadMeta): Promise<void>;
  unload(deck: DeckId): void;
  play(deck: DeckId): void;
  pause(deck: DeckId): void;
  seek(deck: DeckId, positionSec: number): void;
  setVolume(deck: DeckId, volume: number): void;
  setEq(deck: DeckId, eq: EqBand): void;
  setPan(deck: DeckId, pan: number): void;
  setCrossfader(value: number): void;
  setMasterVolume(volume: number): void;
  setMasterEq(eq: EqBand): void;
  setSyncMaster(mode: SyncMaster): void;
  /** Match slave BPM with playbackRate and snap its downbeat to the master. */
  sync(): void;
  /** Returns null when the deck already has 8 cues. */
  addCue(deck: DeckId, timeSec: number, label?: string): CuePoint | null;
  removeCue(deck: DeckId, cueId: string): void;
  jumpToCue(deck: DeckId, cueId: string): void;
  setLoop(deck: DeckId, loop: ActiveLoop | null): void;
  getMasterStream(): MediaStream;
  getSnapshot(): MixerSnapshot;
  subscribe(listener: (snapshot: MixerSnapshot) => void): () => void;
  resume(): Promise<void>;
  destroy(): void;
}
