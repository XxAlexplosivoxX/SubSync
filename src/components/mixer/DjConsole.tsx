"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { createMixerEngine } from "@/lib/audio/engine";
import { connectSessionAudio } from "@/lib/livekit/connect";
import { ShareSession } from "@/components/share/ShareSession";
import {
  coverPublicUrl, keysAreCompatible, NOW_PLAYING_MIN_INTERVAL_MS,
  type DeckId, type EqBand, type MixerEngine, type MixerSnapshot, type SessionRecord, type TrackRecord,
} from "@/lib/contracts";

const emptyEq: EqBand = { low: 0, mid: 0, high: 0 };
const fmtTime = (value: number) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;

export function DjConsole({ session, tracks }: { session: SessionRecord; tracks: TrackRecord[] }) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const engineRef = useRef<MixerEngine | null>(null);
  const connectionRef = useRef<{ disconnect: () => void } | null>(null);
  const loadedRef = useRef<Record<DeckId, TrackRecord | null>>({ a: null, b: null });
  const lastNowPlayingRef = useRef(0);
  const writeNowPlayingRef = useRef<(force?: boolean) => Promise<void>>(async () => {});
  const [snapshot, setSnapshot] = useState<MixerSnapshot | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [loopIn, setLoopIn] = useState<Record<DeckId, number | null>>({ a: null, b: null });
  const [loopOut, setLoopOut] = useState<Record<DeckId, number | null>>({ a: null, b: null });

  const ensureEngine = useCallback(() => {
    if (!engineRef.current) {
      const engine = createMixerEngine();
      engineRef.current = engine;
    }
    return engineRef.current;
  }, []);

  const writeNowPlaying = useCallback(async (force = false) => {
    const engine = engineRef.current;
    if (!engine) return;
    const now = Date.now();
    if (!force && now - lastNowPlayingRef.current < NOW_PLAYING_MIN_INTERVAL_MS) return;
    const current = engine.getSnapshot();
    const decks = { a: current.decks.a, b: current.decks.b };
    const serialized = {
      master: current.resolvedMaster,
      crossfader: current.crossfader,
      decks: {
        a: nowPlayingDeck("a", decks.a, loadedRef.current.a),
        b: nowPlayingDeck("b", decks.b, loadedRef.current.b),
      },
    };
    const { error } = await supabase.from("sessions").update({ now_playing: serialized }).eq("id", session.id);
    if (error) setMessage("No se pudo guardar el estado de la mezcla.");
    else lastNowPlayingRef.current = Date.now();
  }, [session.id, supabase]);

  writeNowPlayingRef.current = writeNowPlaying;

  useEffect(() => {
    const engine = ensureEngine();
    setSnapshot(engine.getSnapshot());
    const unsubscribe = engine.subscribe((value) => {
      setSnapshot(value);
      void writeNowPlayingRef.current(false);
    });
    return () => {
      unsubscribe();
      connectionRef.current?.disconnect();
      engine.destroy();
      engineRef.current = null;
    };
  }, [ensureEngine]);

  useEffect(() => {
    if (!snapshot) return;
    for (const deckId of ["a", "b"] as const) {
      const track = loadedRef.current[deckId];
      if (!track) continue;
      const deck = snapshot.decks[deckId];
      const cuesKey = JSON.stringify(deck.cues);
      const loopsKey = JSON.stringify(deck.loop ? [{ id: "active", startSec: deck.loop.startSec, endSec: deck.loop.endSec, label: "Loop" }] : []);
      const key = `${track.id}:${cuesKey}:${loopsKey}`;
      if (persistedRef.current[deckId] === key) continue;
      persistedRef.current[deckId] = key;
      void supabase.from("tracks").update({ cues: deck.cues, loops: deck.loop ? [{ id: "active", startSec: deck.loop.startSec, endSec: deck.loop.endSec, label: "Loop" }] : [] }).eq("id", track.id);
    }
  }, [snapshot, supabase]);

  async function loadTrack(deckId: DeckId, trackId: string) {
    const track = tracks.find((item) => item.id === trackId);
    if (!track) return;
    setBusy(true); setMessage("");
    try {
      const engine = ensureEngine();
      // Resume before any network work so Safari still counts it as a user gesture.
      await engine.resume();
      const { data, error } = await supabase.storage.from("tracks").createSignedUrl(track.storagePath, 3600);
      if (error || !data?.signedUrl) throw error ?? new Error("No hay URL disponible.");
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error("No se pudo descargar el track.");
      const bytes = await response.arrayBuffer();
      const context = new AudioContext();
      const buffer = await context.decodeAudioData(bytes.slice(0));
      await context.close();
      loadedRef.current[deckId] = track;
      await engine.load(deckId, buffer, {
        trackId: track.id, bpm: track.bpm, beatOffsetMs: track.beatOffsetMs,
        durationSec: track.durationMs / 1000, cues: track.cues, loops: track.loops,
      });
      persistedRef.current[deckId] = `${track.id}:${JSON.stringify(track.cues)}:${JSON.stringify(track.loops)}`;
      if (track.loops[0]) {
        setLoopIn((value) => ({ ...value, [deckId]: track.loops[0].startSec }));
        setLoopOut((value) => ({ ...value, [deckId]: track.loops[0].endSec }));
        engine.setLoop(deckId, { startSec: track.loops[0].startSec, endSec: track.loops[0].endSec, enabled: false });
      }
      await writeNowPlaying(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo cargar el track.");
    } finally { setBusy(false); }
  }

  const persistedRef = useRef<Record<DeckId, string>>({ a: "", b: "" });

  async function startDeckAudio() {
    const engine = ensureEngine();
    await engine.resume();
    if (!connectionRef.current) {
      const localTrack = engine.getMasterStream().getAudioTracks()[0];
      if (!localTrack) throw new Error("No se pudo iniciar el audio del master.");
      connectionRef.current = await connectSessionAudio({ sessionId: session.id, role: "host", localTrack });
    }
  }

  async function togglePlay(deckId: DeckId) {
    try {
      const engine = ensureEngine();
      if (!engine.getSnapshot().decks[deckId].playing) await startDeckAudio();
      if (engine.getSnapshot().decks[deckId].playing) engine.pause(deckId); else engine.play(deckId);
      await writeNowPlaying(true);
    } catch (error) { setMessage(error instanceof Error ? error.message : "No se pudo iniciar el audio."); }
  }

  async function unload(deckId: DeckId) {
    engineRef.current?.unload(deckId);
    loadedRef.current[deckId] = null;
    await writeNowPlaying(true);
  }

  async function finishSession() {
    if (!window.confirm("¿Terminar esta sesión? El público dejará de escuchar.")) return;
    setBusy(true);
    connectionRef.current?.disconnect(); connectionRef.current = null;
    const { error } = await supabase.from("sessions").update({ status: "ended", ended_at: new Date().toISOString() }).eq("id", session.id);
    if (error) { setMessage("No se pudo terminar la sesión."); setBusy(false); return; }
    engineRef.current?.destroy(); engineRef.current = null;
    router.push("/");
  }

  function setLoopEdge(deckId: DeckId, edge: "in" | "out") {
    const position = engineRef.current?.getSnapshot().decks[deckId].positionSec ?? 0;
    if (edge === "in") setLoopIn((value) => ({ ...value, [deckId]: position }));
    else setLoopOut((value) => ({ ...value, [deckId]: position }));
  }

  async function setLoop(deckId: DeckId, enabled: boolean) {
    const engine = ensureEngine();
    const inValue = loopIn[deckId]; const outValue = loopOut[deckId];
    if (inValue == null || outValue == null || outValue <= inValue) { setMessage("Marca primero un inicio y un final del loop."); return; }
    engine.setLoop(deckId, { startSec: inValue, endSec: outValue, enabled });
    await writeNowPlaying(true);
  }

  const compatible = !loadedRef.current.a || !loadedRef.current.b || keysAreCompatible(loadedRef.current.a.musicalKey, loadedRef.current.b.musicalKey);

  return <main className="mx-auto min-h-screen max-w-xl px-4 pb-32 pt-5 text-zinc-100">
    <header className="mb-5 flex items-start justify-between gap-3">
      <div><p className="text-xs uppercase tracking-widest text-amber-400">Cabina</p><h1 className="mt-1 text-2xl font-bold">{session.title}</h1></div>
      <button onClick={finishSession} disabled={busy} className="min-h-11 rounded-lg border border-red-900 px-3 text-sm text-red-300">Terminar</button>
    </header>
    <ShareSession sessionId={session.id} title={session.title} />

    {message && <p role="status" className="my-3 rounded-lg border border-amber-900 bg-amber-950/50 p-3 text-sm text-amber-200">{message}</p>}
    <DeckPanel id="a" tracks={tracks} engine={ensureEngine()} snapshot={snapshot} busy={busy} compatible={compatible} loaded={loadedRef.current.a} onLoad={loadTrack} onUnload={unload} onPlay={togglePlay} onLoopEdge={setLoopEdge} onLoop={setLoop} />
    <section className="my-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
      <h2 className="mb-3 font-semibold">Mezcla</h2>
      <label className="block text-sm">Crossfader <input aria-label="Crossfader" className="mt-2 w-full accent-amber-400" type="range" min="0" max="1" step="0.01" value={snapshot?.crossfader ?? 0.5} onChange={(event) => ensureEngine().setCrossfader(Number(event.target.value))} /></label>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {(["auto", "a", "b"] as const).map((mode) => <button key={mode} onClick={() => ensureEngine().setSyncMaster(mode)} className={`min-h-11 rounded-lg border text-sm ${snapshot?.syncMaster === mode ? "border-amber-400 text-amber-300" : "border-zinc-700"}`}>{mode === "auto" ? "Auto" : `Fijar ${mode.toUpperCase()}`}</button>)}
      </div>
      <button onClick={() => { ensureEngine().sync(); void writeNowPlaying(true); }} className="mt-3 min-h-11 w-full rounded-lg bg-amber-400 font-semibold text-zinc-950">Sync</button>
    </section>
    <DeckPanel id="b" tracks={tracks} engine={ensureEngine()} snapshot={snapshot} busy={busy} compatible={compatible} loaded={loadedRef.current.b} onLoad={loadTrack} onUnload={unload} onPlay={togglePlay} onLoopEdge={setLoopEdge} onLoop={setLoop} />
    <div className="fixed inset-x-0 bottom-0 border-t border-zinc-800 bg-zinc-950/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
      <div className="mx-auto grid max-w-xl grid-cols-2 gap-3">
        <Range label="Volumen master" min={0} max={1} step={0.01} value={snapshot?.masterVolume ?? 0.9} onChange={(value) => ensureEngine().setMasterVolume(value)} />
        <EqControl label="EQ master" value={snapshot?.masterEq ?? emptyEq} onChange={(value) => ensureEngine().setMasterEq(value)} />
      </div>
    </div>
  </main>;
}

function nowPlayingDeck(_id: DeckId, deck: MixerSnapshot["decks"][DeckId], track: TrackRecord | null) {
  return {
    trackId: track?.id ?? null, title: track?.title ?? "", artist: track?.artist ?? "",
    coverUrl: track ? coverPublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", track.coverPath) : null,
    playing: deck.playing, positionSec: deck.positionSec,
  };
}

function DeckPanel(props: {
  id: DeckId; tracks: TrackRecord[]; engine: MixerEngine; snapshot: MixerSnapshot | null; busy: boolean;
  compatible: boolean; loaded: TrackRecord | null;
  onLoad: (id: DeckId, trackId: string) => void; onUnload: (id: DeckId) => void; onPlay: (id: DeckId) => void;
  onLoopEdge: (id: DeckId, edge: "in" | "out") => void; onLoop: (id: DeckId, enabled: boolean) => void;
}) {
  const { id, tracks, engine, snapshot, busy, loaded } = props;
  const deck = snapshot?.decks[id];
  const master = snapshot?.resolvedMaster !== id;
  return <section className="mb-4 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
    <div className="mb-3 flex items-center justify-between"><h2 className="font-semibold">Deck {id.toUpperCase()}</h2>{master && loaded && !props.compatible && <span title="Tonalidades incompatibles" className="h-3 w-3 rounded-full bg-amber-400" />}</div>
    <select aria-label={`Cargar track en deck ${id.toUpperCase()}`} disabled={busy} value={loaded?.id ?? ""} onChange={(event) => event.target.value ? props.onLoad(id, event.target.value) : props.onUnload(id)} className="min-h-12 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3">
      <option value="">{tracks.length ? "Cargar del USB" : "USB vacío: añade tracks en Biblioteca"}</option>
      {tracks.map((track) => <option key={track.id} value={track.id}>{track.title} · {track.artist || "Artista desconocido"} · {track.bpm} BPM</option>)}
    </select>
    {loaded && deck && <>
      <div className="mt-3 flex items-center justify-between gap-2"><div className="min-w-0"><p className="truncate font-medium">{loaded.title}</p><p className="truncate text-sm text-zinc-400">{loaded.artist} · {loaded.camelot || loaded.musicalKey}</p></div><button onClick={() => props.onUnload(id)} className="min-h-11 rounded-lg px-3 text-sm text-zinc-400">Quitar</button></div>
      <div className="mt-3 flex items-center gap-3"><button onClick={() => props.onPlay(id)} className="min-h-12 min-w-24 rounded-lg bg-amber-400 px-4 font-bold text-zinc-950">{deck.playing ? "Pausar" : "Play"}</button><span className="font-mono text-sm">{fmtTime(deck.positionSec)} / {fmtTime(deck.durationSec)}</span><span className="ml-auto text-xs text-zinc-400">{deck.playbackRate.toFixed(2)}×</span></div>
      <Range label="Volumen" min={0} max={1} step={0.01} value={deck.volume} onChange={(value) => engine.setVolume(id, value)} />
      <EqControl label="EQ" value={deck.eq} onChange={(value) => engine.setEq(id, value)} />
      <Range label="Panorama" min={-1} max={1} step={0.01} value={deck.pan} onChange={(value) => engine.setPan(id, value)} />
      <div className="mt-4"><div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-medium">Cues</h3><button onClick={() => engine.addCue(id, deck.positionSec)} disabled={deck.cues.length >= 8} className="min-h-11 rounded-lg border border-zinc-700 px-3 text-sm disabled:opacity-50">Añadir cue</button></div>
        <div className="grid grid-cols-2 gap-2">{deck.cues.map((cue) => <div key={cue.id} className="flex min-h-11 items-center gap-1 rounded-lg border border-zinc-800 px-2"><button onClick={() => engine.jumpToCue(id, cue.id)} className="min-w-0 flex-1 truncate text-left text-sm">{cue.label} · {fmtTime(cue.timeSec)}</button><button aria-label={`Eliminar ${cue.label}`} onClick={() => engine.removeCue(id, cue.id)} className="px-2 text-zinc-500">×</button></div>)}</div>
      </div>
      <div className="mt-4"><h3 className="mb-2 text-sm font-medium">Loop cuantizado</h3><div className="grid grid-cols-3 gap-2"><button onClick={() => props.onLoopEdge(id, "in")} className="min-h-11 rounded-lg border border-zinc-700 text-sm">Marcar in</button><button onClick={() => props.onLoopEdge(id, "out")} className="min-h-11 rounded-lg border border-zinc-700 text-sm">Marcar out</button><button onClick={() => props.onLoop(id, !deck.loop?.enabled)} className="min-h-11 rounded-lg border border-amber-700 text-sm">{deck.loop?.enabled ? "Desactivar" : "Activar"}</button></div></div>
    </>}
  </section>;
}

function Range({ label, min, max, step, value, onChange }: { label: string; min: number; max: number; step: number; value: number; onChange: (value: number) => void }) {
  return <label className="mt-3 block text-xs text-zinc-400">{label}<input aria-label={label} className="mt-1 block h-7 w-full accent-amber-400" type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} /></label>;
}

function EqControl({ label, value, onChange }: { label: string; value: EqBand; onChange: (value: EqBand) => void }) {
  return <fieldset className="mt-3"><legend className="text-xs text-zinc-400">{label} (dB)</legend><div className="grid grid-cols-3 gap-2">{(["low", "mid", "high"] as const).map((band) => <label key={band} className="text-xs text-zinc-400">{band}<input aria-label={`${label} ${band}`} className="mt-1 block h-7 w-full accent-amber-400" type="range" min={-12} max={12} step={0.5} value={value[band]} onChange={(event) => onChange({ ...value, [band]: Number(event.target.value) })} /></label>)}</div></fieldset>;
}
