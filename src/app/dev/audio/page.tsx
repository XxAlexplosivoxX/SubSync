"use client";

import { useRef, useState } from "react";
import { createMixerEngine } from "@/lib/audio/engine";
import type { MixerEngine, MixerSnapshot, DeckId } from "@/lib/contracts";

const EMPTY_SNAPSHOT = {
  crossfader: 0.5, masterVolume: 0.9, masterEq: { low: 0, mid: 0, high: 0 }, syncMaster: "auto" as const,
  resolvedMaster: "b" as const,
  decks: {
    a: { trackId: null, playing: false, positionSec: 0, durationSec: 0, volume: 0.8, eq: { low: 0, mid: 0, high: 0 }, pan: 0, playbackRate: 1, cues: [], loop: null },
    b: { trackId: null, playing: false, positionSec: 0, durationSec: 0, volume: 0.8, eq: { low: 0, mid: 0, high: 0 }, pan: 0, playbackRate: 1, cues: [], loop: null },
  },
} satisfies MixerSnapshot;

function seconds(value: number): string {
  const total = Math.floor(value);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export default function AudioHarnessPage() {
  const engineRef = useRef<MixerEngine | null>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const [snapshot, setSnapshot] = useState<MixerSnapshot>(EMPTY_SNAPSHOT);
  const [titles, setTitles] = useState<Record<DeckId, string>>({ a: "Deck A", b: "Deck B" });
  const [bpms, setBpms] = useState<Record<DeckId, number>>({ a: 100, b: 120 });
  const [error, setError] = useState("");

  function ensureEngine(): MixerEngine {
    if (!engineRef.current) {
      const context = new AudioContext();
      contextRef.current = context;
      engineRef.current = createMixerEngine(context);
      engineRef.current.subscribe(setSnapshot);
    }
    return engineRef.current;
  }

  async function loadFile(deck: DeckId, file?: File) {
    if (!file) return;
    setError("");
    try {
      const engine = ensureEngine();
      await engine.resume();
      const context = contextRef.current!;
      const buffer = await context.decodeAudioData(await file.arrayBuffer());
      await engine.load(deck, buffer, {
        trackId: `local-${deck}`, bpm: bpms[deck], beatOffsetMs: 0, durationSec: buffer.duration,
        cues: [], loops: [],
      });
      setTitles((value) => ({ ...value, [deck]: file.name }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo cargar el audio.");
    }
  }

  function toggle(deck: DeckId) {
    const engine = ensureEngine();
    void engine.resume().then(() => {
      if (snapshot.decks[deck].playing) engine.pause(deck);
      else engine.play(deck);
    }).catch((cause: unknown) => setError(cause instanceof Error ? cause.message : "No se pudo iniciar el audio."));
  }

  const deckCard = (id: DeckId) => {
    const deck = snapshot.decks[id];
    return <section className="deck" key={id}>
      <div className="deck-heading"><div><p className="eyebrow">DECK {id.toUpperCase()}</p><h2>{titles[id]}</h2></div><span className={`status ${deck.playing ? "on" : ""}`}>{deck.playing ? "PLAYING" : "PAUSED"}</span></div>
      <label className="file-picker">Cargar audio local<input type="file" accept="audio/*" onChange={(event) => void loadFile(id, event.currentTarget.files?.[0])} /></label>
      <label className="control bpm-control"><span>BPM detectado</span><input type="number" min="1" max="400" value={bpms[id]} onChange={(event) => setBpms((current) => ({ ...current, [id]: Number(event.target.value) || 1 }))} /><b>SYNC</b></label>
      <div className="transport"><button className="play" onClick={() => toggle(id)} disabled={!deck.trackId}>{deck.playing ? "Pausar" : "Reproducir"}</button><span>{seconds(deck.positionSec)} <i>/</i> {seconds(deck.durationSec)}</span></div>
      <input aria-label={`Posición del Deck ${id.toUpperCase()}`} className="range seek" type="range" min="0" max={Math.max(deck.durationSec, 0.01)} step="0.01" value={deck.positionSec} onChange={(event) => engineRef.current?.seek(id, Number(event.target.value))} />
      <label className="control"><span>Volumen</span><input className="range" type="range" min="0" max="1" step="0.01" value={deck.volume} onChange={(event) => engineRef.current?.setVolume(id, Number(event.target.value))} /></label>
      <label className="control"><span>EQ low</span><input className="range" type="range" min="-12" max="12" value={deck.eq.low} onChange={(event) => engineRef.current?.setEq(id, { ...deck.eq, low: Number(event.target.value) })} /><b>{deck.eq.low} dB</b></label>
      <label className="control"><span>EQ mid</span><input className="range" type="range" min="-12" max="12" value={deck.eq.mid} onChange={(event) => engineRef.current?.setEq(id, { ...deck.eq, mid: Number(event.target.value) })} /><b>{deck.eq.mid} dB</b></label>
      <label className="control"><span>EQ high</span><input className="range" type="range" min="-12" max="12" value={deck.eq.high} onChange={(event) => engineRef.current?.setEq(id, { ...deck.eq, high: Number(event.target.value) })} /><b>{deck.eq.high} dB</b></label>
      <div className="readout">RATE <strong>{deck.playbackRate.toFixed(3)}×</strong></div>
    </section>;
  };

  return <main className="harness">
    <header><div className="brand"><span className="brand-mark">S</span> SUBSYNC <span className="dev-tag">AUDIO LAB</span></div><h1>Two decks.<br /><em>One room.</em></h1><p className="intro">Load local tracks to preview the mixer, crossfade and beat sync in your browser.</p></header>
    <div className="decks">{deckCard("a")}{deckCard("b")}</div>
    <section className="master">
      <div className="master-top"><div><p className="eyebrow">MASTER CONTROL</p><h2>Mix the room</h2></div><button className="sync-button" onClick={() => engineRef.current?.sync()}>↗ &nbsp; SYNC TO {snapshot.resolvedMaster.toUpperCase()}</button></div>
      <div className="cross-labels"><span>Deck A</span><span>Crossfader</span><span>Deck B</span></div>
      <input aria-label="Crossfader" className="range crossfader" type="range" min="0" max="1" step="0.001" value={snapshot.crossfader} onChange={(event) => engineRef.current?.setCrossfader(Number(event.target.value))} />
      <label className="control master-volume"><span>Master volume</span><input className="range" type="range" min="0" max="1" step="0.01" value={snapshot.masterVolume} onChange={(event) => engineRef.current?.setMasterVolume(Number(event.target.value))} /><b>{Math.round(snapshot.masterVolume * 100)}%</b></label>
      <div className="master-footer"><span>MASTER&nbsp; EQ&nbsp; <b>FLAT</b></span><span>SYNC MASTER&nbsp; <b>{snapshot.resolvedMaster.toUpperCase()}</b></span><button onClick={() => engineRef.current?.setSyncMaster(snapshot.syncMaster === "auto" ? "a" : snapshot.syncMaster === "a" ? "b" : "auto")}>MODE: {snapshot.syncMaster.toUpperCase()} ↻</button></div>
    </section>
    {error && <p className="error" role="alert">{error}</p>}
    <footer>SUBSYNC AUDIO ENGINE <span>LOCAL PREVIEW · NO STREAMING</span></footer>
    <style jsx>{`
      :global(*){box-sizing:border-box} :global(body){margin:0;background:#0b0e0e;color:#ecf3ef;font-family:Arial,Helvetica,sans-serif}
      .harness{max-width:1120px;margin:auto;padding:42px 32px 28px;background:radial-gradient(ellipse at 48% 0%,#14231d 0%,#0b0e0e 45%);min-height:100vh}
      header{position:relative;padding:0 0 35px;border-bottom:1px solid #26302c}.brand{font-size:12px;font-weight:800;letter-spacing:.18em;color:#dce8e2;display:flex;align-items:center;gap:10px}.brand-mark{width:25px;height:25px;display:grid;place-items:center;border-radius:7px;background:#cbff63;color:#11180b;font-size:14px}.dev-tag{font-size:9px;color:#8c9891;border-left:1px solid #45504a;padding-left:12px;margin-left:4px}
      h1{font-size:clamp(44px,7vw,76px);line-height:.92;letter-spacing:-.065em;margin:36px 0 16px;font-weight:760}h1 em{color:#cbff63;font-style:normal}.intro{margin:0;color:#a6b0aa;font-size:14px;line-height:1.55;max-width:410px}
      .decks{display:grid;grid-template-columns:1fr 1fr;gap:15px;margin:18px 0}.deck,.master{background:#131817;border:1px solid #29322e;border-radius:13px;padding:22px}.deck-heading,.master-top{display:flex;align-items:center;justify-content:space-between}.eyebrow{font-size:9px;letter-spacing:.18em;color:#8a9990;font-weight:700;margin:0 0 8px}.deck h2,.master h2{font-size:19px;letter-spacing:-.03em;margin:0}.status{font-size:9px;letter-spacing:.12em;color:#78847d;padding:7px 9px;border:1px solid #34403a;border-radius:20px}.status.on{color:#cbff63;border-color:#566739}.file-picker{display:block;position:relative;overflow:hidden;border:1px dashed #39443e;border-radius:8px;margin:22px 0 15px;padding:12px;text-align:center;font-size:11px;color:#a6b0aa;cursor:pointer}.file-picker input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.transport{display:flex;align-items:center;justify-content:space-between;font-size:11px;color:#a5b0a9}.transport i{font-style:normal;color:#66736b;padding:0 5px}.play,.sync-button{border:0;background:#cbff63;color:#11180b;border-radius:6px;padding:10px 14px;font-size:11px;font-weight:800;cursor:pointer}.play:disabled{opacity:.35;cursor:default}.range{width:100%;accent-color:#cbff63;height:4px;cursor:pointer}.seek{margin:15px 0 9px}.control{display:grid;grid-template-columns:76px 1fr 48px;gap:10px;align-items:center;margin:13px 0;color:#9ba69f;font-size:10px}.control b{text-align:right;font-weight:500;color:#c8d1cb;font-size:9px}.bpm-control input{width:76px;background:#0b0e0e;border:1px solid #34403a;color:#eaf1ec;border-radius:5px;padding:6px 8px;font-size:11px}.readout{font-size:9px;letter-spacing:.12em;color:#758279;padding-top:12px;border-top:1px solid #29322e;margin-top:17px}.readout strong{color:#cbff63;margin-left:8px;font-size:11px}
      .master{padding:23px 25px}.sync-button{background:transparent;color:#cbff63;border:1px solid #64794a;letter-spacing:.08em}.cross-labels{display:flex;justify-content:space-between;color:#9da8a0;font-size:10px;margin:29px 0 6px}.crossfader{height:6px}.master-volume{margin-top:26px}.master-footer{border-top:1px solid #29322e;padding-top:15px;margin-top:20px;display:flex;gap:26px;align-items:center;font-size:9px;letter-spacing:.09em;color:#748078}.master-footer b{color:#e3ebe6}.master-footer button{margin-left:auto;color:#b9c3bc;background:none;border:1px solid #354039;padding:8px 10px;border-radius:6px;font-size:9px;cursor:pointer}.error{color:#ff9a82;font-size:12px}footer{margin-top:32px;display:flex;justify-content:space-between;font-size:8px;letter-spacing:.15em;color:#58635d}
      @media(max-width:680px){.harness{padding:26px 17px 20px}.decks{grid-template-columns:1fr}.deck{padding:18px}.master{padding:19px}.master-footer{gap:12px;flex-wrap:wrap}.master-footer button{margin-left:0}footer span{max-width:120px;text-align:right}}
    `}</style>
  </main>;
}
