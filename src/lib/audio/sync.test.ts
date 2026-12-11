// Run without a package-level test runner: node --experimental-strip-types src/lib/audio/sync.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { alignedBufferPosition, quantizeToBeat, resolveMaster, slavePlaybackRate } from "./sync.ts";

describe("audio sync helpers", () => {
  it("resolves automatic and explicit masters", () => {
    assert.equal(resolveMaster("auto", 0.49), "a");
    assert.equal(resolveMaster("auto", 0.5), "b");
    assert.equal(resolveMaster("a", 1), "a");
  });
  it("clamps the slave rate and falls back for invalid BPM", () => {
    assert.equal(slavePlaybackRate(100, 120), 100 / 120);
    assert.equal(slavePlaybackRate(400, 100), 2);
    assert.equal(slavePlaybackRate(0, 100), 1);
  });
  it("quantizes around the downbeat and never returns a negative time", () => {
    assert.equal(quantizeToBeat(1.1, 120, 100), 1.1);
    assert.equal(quantizeToBeat(0, 120, 100), 0.1);
  });
  it("aligns beat phase across different BPMs", () => {
    const position = alignedBufferPosition({
      masterPositionSec: 2.1, masterBpm: 100, masterOffsetMs: 100,
      slavePositionSec: 2.4, slaveBpm: 120, slaveOffsetMs: 200,
    });
    const masterPhase = ((2.1 - 0.1) % 0.6) / 0.6;
    const slavePhase = ((position - 0.2) % 0.5 + 0.5) % 0.5 / 0.5;
    assert.ok(Math.abs(masterPhase - slavePhase) < 1e-9);
  });
});
