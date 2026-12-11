import type { DeckId, SyncMaster } from "@/lib/contracts";

export function resolveMaster(mode: SyncMaster, crossfader: number): DeckId {
  if (mode === "a" || mode === "b") return mode;
  return crossfader < 0.5 ? "a" : "b";
}

export function slavePlaybackRate(masterBpm: number, slaveBpm: number): number {
  if (!(masterBpm > 0) || !(slaveBpm > 0)) return 1;
  return Math.min(2, Math.max(0.5, masterBpm / slaveBpm));
}

export function quantizeToBeat(timeSec: number, bpm: number, beatOffsetMs: number): number {
  if (!(bpm > 0) || !Number.isFinite(timeSec) || !Number.isFinite(beatOffsetMs)) return Math.max(0, timeSec || 0);
  const beatSec = 60 / bpm;
  const offsetSec = beatOffsetMs / 1000;
  const index = Math.round((timeSec - offsetSec) / beatSec);
  return Math.max(0, offsetSec + index * beatSec);
}

export function alignedBufferPosition(input: {
  masterPositionSec: number;
  masterBpm: number;
  masterOffsetMs: number;
  slavePositionSec: number;
  slaveBpm: number;
  slaveOffsetMs: number;
}): number {
  if (!(input.masterBpm > 0) || !(input.slaveBpm > 0)) return Math.max(0, input.slavePositionSec || 0);
  const masterBeat = 60 / input.masterBpm;
  const slaveBeat = 60 / input.slaveBpm;
  const masterOffsetSec = input.masterOffsetMs / 1000;
  const slaveOffsetSec = input.slaveOffsetMs / 1000;
  const phase = positiveMod(input.masterPositionSec - masterOffsetSec, masterBeat) / masterBeat;
  const phasePos = slaveOffsetSec + phase * slaveBeat;
  const steps = Math.round((input.slavePositionSec - phasePos) / slaveBeat);
  let target = phasePos + steps * slaveBeat;
  if (target < 0) target += slaveBeat;
  return target;
}

function positiveMod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}
