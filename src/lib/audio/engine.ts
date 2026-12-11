import type {
  ActiveLoop, CuePoint, DeckId, DeckLoadMeta, DeckSnapshot, EqBand,
  MixerEngine, MixerSnapshot, SyncMaster,
} from "@/lib/contracts";
import { alignedBufferPosition, resolveMaster, slavePlaybackRate } from "./sync";

type Deck = {
  buffer: AudioBuffer | null;
  meta: DeckLoadMeta | null;
  source: AudioBufferSourceNode | null;
  startedAt: number;
  startOffset: number;
  playing: boolean;
  volume: number;
  eq: EqBand;
  pan: number;
  playbackRate: number;
  cues: CuePoint[];
  loop: ActiveLoop | null;
  filters: BiquadFilterNode[] | null;
  channelGain: GainNode | null;
  panner: StereoPannerNode | null;
  crossGain: GainNode | null;
};

const DEFAULT_EQ: EqBand = { low: 0, mid: 0, high: 0 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, Number.isFinite(value) ? value : min));

function makeDeck(): Deck {
  return {
    buffer: null, meta: null, source: null, startedAt: 0, startOffset: 0, playing: false,
    volume: 0.8, eq: { ...DEFAULT_EQ }, pan: 0, playbackRate: 1, cues: [], loop: null,
    filters: null, channelGain: null, panner: null, crossGain: null,
  };
}

export function createMixerEngine(providedContext?: AudioContext): MixerEngine {
  let context = providedContext ?? null;
  const ownsContext = !providedContext;
  const decks: Record<DeckId, Deck> = { a: makeDeck(), b: makeDeck() };
  const listeners = new Set<(snapshot: MixerSnapshot) => void>();
  let crossfader = 0.5;
  let masterVolume = 0.9;
  let masterEq: EqBand = { ...DEFAULT_EQ };
  let syncMaster: SyncMaster = "auto";
  let sum: GainNode | null = null;
  let masterFilters: BiquadFilterNode[] | null = null;
  let masterGain: GainNode | null = null;
  let streamDestination: MediaStreamAudioDestinationNode | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let lastTick = 0;
  let destroyed = false;

  function ensureGraph(): void {
    if (!context) context = new AudioContext();
    if (sum) return;
    sum = context.createGain();
    const builtFilters = createEq(context);
    masterFilters = builtFilters.filters;
    masterGain = context.createGain();
    masterGain.gain.value = masterVolume;
    sum.connect(builtFilters.filters[0]);
    builtFilters.output.connect(masterGain);
    masterGain.connect(context.destination);
    streamDestination = context.createMediaStreamDestination();
    masterGain.connect(streamDestination);
    for (const id of ["a", "b"] as const) buildDeckGraph(id);
    updateCrossfader();
    updateEq(masterFilters, masterEq);
  }

  function createEq(ctx: AudioContext): { filters: BiquadFilterNode[]; output: BiquadFilterNode } {
    const low = ctx.createBiquadFilter();
    low.type = "lowshelf"; low.frequency.value = 180;
    const mid = ctx.createBiquadFilter();
    mid.type = "peaking"; mid.frequency.value = 1000; mid.Q.value = 0.7;
    const high = ctx.createBiquadFilter();
    high.type = "highshelf"; high.frequency.value = 3500;
    low.connect(mid); mid.connect(high);
    return { filters: [low, mid, high], output: high };
  }

  function buildDeckGraph(id: DeckId): void {
    if (!context || !sum) return;
    const deck = decks[id];
    if (deck.filters) return;
    const filterGraph = createEq(context);
    const channel = context.createGain();
    channel.gain.value = deck.volume;
    filterGraph.output.connect(channel);
    const panner = context.createStereoPanner();
    panner.pan.value = deck.pan;
    channel.connect(panner);
    const crossGain = context.createGain();
    panner.connect(crossGain);
    crossGain.connect(sum);
    deck.filters = filterGraph.filters;
    deck.channelGain = channel;
    deck.panner = panner;
    deck.crossGain = crossGain;
    updateEq(deck.filters, deck.eq);
  }

  function updateEq(filters: BiquadFilterNode[] | null, eq: EqBand): void {
    if (!filters) return;
    filters[0].gain.setTargetAtTime(clamp(eq.low, -12, 12), context!.currentTime, 0.015);
    filters[1].gain.setTargetAtTime(clamp(eq.mid, -12, 12), context!.currentTime, 0.015);
    filters[2].gain.setTargetAtTime(clamp(eq.high, -12, 12), context!.currentTime, 0.015);
  }

  function updateCrossfader(): void {
    const a = Math.cos(crossfader * Math.PI / 2);
    const b = Math.sin(crossfader * Math.PI / 2);
    for (const [id, value] of [["a", a], ["b", b]] as const) {
      const gain = decks[id].crossGain;
      if (gain && context) gain.gain.setTargetAtTime(value, context.currentTime, 0.01);
    }
  }

  function currentPosition(deck: Deck): number {
    if (!deck.buffer || !deck.meta) return 0;
    const position = deck.playing && context
      ? deck.startOffset + (context.currentTime - deck.startedAt) * deck.playbackRate
      : deck.startOffset;
    return clamp(position, 0, deck.meta.durationSec || deck.buffer.duration);
  }

  function snapshot(): MixerSnapshot {
    const resolvedMaster = resolveMaster(syncMaster, crossfader);
    const mapDeck = (deck: Deck): DeckSnapshot => ({
      trackId: deck.meta?.trackId ?? null,
      playing: deck.playing,
      positionSec: currentPosition(deck),
      durationSec: deck.meta?.durationSec ?? deck.buffer?.duration ?? 0,
      volume: deck.volume,
      eq: { ...deck.eq },
      pan: deck.pan,
      playbackRate: deck.playbackRate,
      cues: deck.cues.map((cue) => ({ ...cue })),
      loop: deck.loop ? { ...deck.loop } : null,
    });
    return {
      crossfader, masterVolume, masterEq: { ...masterEq }, syncMaster, resolvedMaster,
      decks: { a: mapDeck(decks.a), b: mapDeck(decks.b) },
    };
  }

  function emit(): void {
    if (destroyed) return;
    const value = snapshot();
    for (const listener of listeners) listener(value);
  }

  function hasPlayback(): boolean { return decks.a.playing || decks.b.playing; }
  function updateTimer(): void {
    if (hasPlayback() && timer === null) {
      lastTick = 0;
      timer = setInterval(() => {
        if (!context) return;
        for (const deck of [decks.a, decks.b]) {
          const loop = deck.loop;
          if (deck.playing && loop?.enabled && currentPosition(deck) >= loop.endSec) {
            restart(deck, loop.startSec, true);
          }
        }
        const now = context.currentTime;
        if (now - lastTick >= 0.1) { lastTick = now; emit(); }
        if (!hasPlayback() && timer !== null) { clearInterval(timer); timer = null; }
      }, 50);
    } else if (!hasPlayback() && timer !== null) {
      clearInterval(timer); timer = null;
    }
  }

  function stopSource(deck: Deck): void {
    if (!deck.source) return;
    deck.source.onended = null;
    try { deck.source.stop(); } catch { /* It may already have ended. */ }
    deck.source.disconnect();
    deck.source = null;
  }

  function restart(deck: Deck, positionSec: number, playing: boolean): void {
    if (!deck.buffer) { deck.playing = false; return; }
    stopSource(deck);
    const duration = deck.meta?.durationSec || deck.buffer.duration;
    const offset = clamp(positionSec, 0, duration);
    deck.startOffset = offset;
    if (!context) { deck.playing = false; return; }
    deck.playing = playing && offset < duration;
    if (!deck.playing) return;
    const source = context.createBufferSource();
    source.buffer = deck.buffer;
    source.playbackRate.value = deck.playbackRate;
    if (!deck.filters) throw new Error("Deck graph is not initialized");
    source.connect(deck.filters[0]);
    deck.source = source;
    deck.startedAt = context.currentTime;
    source.onended = () => {
      if (deck.source !== source) return;
      deck.source = null;
      deck.playing = false;
      deck.startOffset = duration;
      source.disconnect();
      updateTimer();
      emit();
    };
    source.start(0, offset);
    updateTimer();
  }

  function applyPlaybackRate(deck: Deck, rate: number): void {
    deck.playbackRate = clamp(rate, 0.5, 2);
    if (deck.source && context) deck.source.playbackRate.setTargetAtTime(deck.playbackRate, context.currentTime, 0.02);
  }

  function quantizeLoop(value: ActiveLoop, deck: Deck): ActiveLoop {
    const bpm = deck.meta?.bpm ?? 0;
    const offset = deck.meta?.beatOffsetMs ?? 0;
    if (!(bpm > 0)) return { ...value };
    return {
      startSec: clamp(Math.round((value.startSec - offset / 1000) / (60 / bpm)) * (60 / bpm) + offset / 1000, 0, deck.meta?.durationSec ?? Infinity),
      endSec: clamp(Math.round((value.endSec - offset / 1000) / (60 / bpm)) * (60 / bpm) + offset / 1000, 0, deck.meta?.durationSec ?? Infinity),
      enabled: value.enabled,
    };
  }

  return {
    async load(id, buffer, meta) {
      if (destroyed) return;
      const deck = decks[id];
      stopSource(deck);
      deck.playing = false;
      deck.buffer = buffer;
      deck.meta = { ...meta, cues: meta.cues.map((cue) => ({ ...cue })), loops: meta.loops.map((loop) => ({ ...loop })) };
      deck.startOffset = 0;
      deck.playbackRate = 1;
      deck.cues = deck.meta.cues;
      deck.loop = deck.meta.loops[0] ? { startSec: deck.meta.loops[0].startSec, endSec: deck.meta.loops[0].endSec, enabled: false } : null;
      updateTimer(); emit();
    },
    unload(id) {
      const deck = decks[id]; stopSource(deck); deck.buffer = null; deck.meta = null; deck.playing = false;
      deck.startOffset = 0; deck.playbackRate = 1; deck.cues = []; deck.loop = null; updateTimer(); emit();
    },
    play(id) {
      const deck = decks[id]; if (!deck.buffer) return;
      ensureGraph();
      const position = currentPosition(deck);
      restart(deck, position >= (deck.meta?.durationSec || deck.buffer.duration) ? 0 : position, true); emit();
    },
    pause(id) {
      const deck = decks[id];
      if (!deck.playing) return;
      const position = currentPosition(deck); stopSource(deck); deck.startOffset = position; deck.playing = false;
      updateTimer(); emit();
    },
    seek(id, positionSec) {
      const deck = decks[id]; const wasPlaying = deck.playing;
      restart(deck, positionSec, wasPlaying); emit();
    },
    setVolume(id, volume) { const deck = decks[id]; deck.volume = clamp(volume, 0, 1); if (deck.channelGain && context) deck.channelGain.gain.setTargetAtTime(deck.volume, context.currentTime, 0.015); emit(); },
    setEq(id, eq) { const deck = decks[id]; deck.eq = { low: clamp(eq.low, -12, 12), mid: clamp(eq.mid, -12, 12), high: clamp(eq.high, -12, 12) }; updateEq(deck.filters, deck.eq); emit(); },
    setPan(id, pan) { const deck = decks[id]; deck.pan = clamp(pan, -1, 1); if (deck.panner && context) deck.panner.pan.setTargetAtTime(deck.pan, context.currentTime, 0.015); emit(); },
    setCrossfader(value) { crossfader = clamp(value, 0, 1); updateCrossfader(); emit(); },
    setMasterVolume(volume) { masterVolume = clamp(volume, 0, 1); if (masterGain && context) masterGain.gain.setTargetAtTime(masterVolume, context.currentTime, 0.015); emit(); },
    setMasterEq(eq) { masterEq = { low: clamp(eq.low, -12, 12), mid: clamp(eq.mid, -12, 12), high: clamp(eq.high, -12, 12) }; updateEq(masterFilters, masterEq); emit(); },
    setSyncMaster(mode) { syncMaster = mode; emit(); },
    sync() {
      const masterId = resolveMaster(syncMaster, crossfader);
      const slaveId: DeckId = masterId === "a" ? "b" : "a";
      const master = decks[masterId]; const slave = decks[slaveId];
      if (!master.buffer || !slave.buffer || !master.meta || !slave.meta || !(master.meta.bpm > 0) || !(slave.meta.bpm > 0)) return;
      const rate = slavePlaybackRate(master.meta.bpm, slave.meta.bpm);
      applyPlaybackRate(slave, rate);
      const target = alignedBufferPosition({
        masterPositionSec: currentPosition(master), masterBpm: master.meta.bpm, masterOffsetMs: master.meta.beatOffsetMs,
        slavePositionSec: currentPosition(slave), slaveBpm: slave.meta.bpm, slaveOffsetMs: slave.meta.beatOffsetMs,
      });
      const duration = slave.meta.durationSec || slave.buffer.duration;
      const beat = 60 / slave.meta.bpm;
      let adjusted = target;
      while (adjusted >= duration && adjusted >= beat) adjusted -= beat;
      if (adjusted >= duration || adjusted < 0) adjusted = 0;
      const wasPlaying = slave.playing;
      restart(slave, adjusted, wasPlaying);
      emit();
    },
    addCue(id, timeSec, label) {
      const deck = decks[id]; if (deck.cues.length >= 8) return null;
      const cue = { id: crypto.randomUUID(), timeSec: clamp(timeSec, 0, deck.meta?.durationSec ?? Infinity), label: label?.trim() || `Cue ${deck.cues.length + 1}` };
      deck.cues = [...deck.cues, cue]; emit(); return { ...cue };
    },
    removeCue(id, cueId) { const deck = decks[id]; deck.cues = deck.cues.filter((cue) => cue.id !== cueId); emit(); },
    jumpToCue(id, cueId) { const cue = decks[id].cues.find((item) => item.id === cueId); if (cue) this.seek(id, cue.timeSec); },
    setLoop(id, loop) {
      const deck = decks[id];
      if (!loop) { deck.loop = null; emit(); return; }
      const value = quantizeLoop(loop, deck);
      deck.loop = value.endSec > value.startSec ? value : null;
      if (deck.playing && deck.loop?.enabled && currentPosition(deck) >= deck.loop.endSec) restart(deck, deck.loop.startSec, true);
      emit();
    },
    getMasterStream() { ensureGraph(); return streamDestination!.stream; },
    getSnapshot: snapshot,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    async resume() { ensureGraph(); await context!.resume(); },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (timer !== null) clearInterval(timer);
      timer = null;
      for (const id of ["a", "b"] as const) stopSource(decks[id]);
      for (const node of [...(masterFilters ?? []), ...(masterGain ? [masterGain] : []), ...(sum ? [sum] : []), ...(streamDestination ? [streamDestination] : []), ...[decks.a, decks.b].flatMap((deck) => [...(deck.filters ?? []), ...(deck.channelGain ? [deck.channelGain] : []), ...(deck.panner ? [deck.panner] : []), ...(deck.crossGain ? [deck.crossGain] : [])])]) {
        try { node?.disconnect(); } catch { /* Already disconnected. */ }
      }
      listeners.clear();
      if (ownsContext && context && context.state !== "closed") void context.close();
    },
  };
}
