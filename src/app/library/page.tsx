"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useUser } from "@/lib/supabase/use-user";
import { canonicalKey, keysByCamelot } from "@/lib/contracts/camelot";
import { trackFromRow, type TrackRow } from "@/lib/contracts/db";
import {
  ANALYSIS_MAX_SECONDS,
  DJ_QUOTA_BYTES,
  isAllowedAudio,
  MAX_COVER_BYTES,
  MAX_FILE_BYTES,
} from "@/lib/contracts/limits";
import type { TrackRecord } from "@/lib/contracts/types";
import { suggestBpmAndKey } from "@/lib/library/analyze";
import { readAudioTags, type AudioTags } from "@/lib/library/metadata";

const supabase = createSupabaseBrowserClient();
const keyOptions = keysByCamelot();

function formatBytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function coverExtension(mime: string): string {
  return mime === "image/jpeg" ? "jpg" : mime.slice("image/".length);
}

export default function LibraryPage() {
  const router = useRouter();
  const { user, loading } = useUser();
  const [tracks, setTracks] = useState<TrackRecord[]>([]);
  const [tracksLoading, setTracksLoading] = useState(true);
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [tags, setTags] = useState<AudioTags | null>(null);
  const [bpm, setBpm] = useState("");
  const [musicalKey, setMusicalKey] = useState("");
  const [offsetMs, setOffsetMs] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const bytesUsed = useMemo(() => tracks.reduce((total, track) => total + track.bytes, 0), [tracks]);
  const remainingBytes = Math.max(0, DJ_QUOTA_BYTES - bytesUsed);

  const refreshTracks = useCallback(async () => {
    if (!user) return;
    setTracksLoading(true);
    const { data, error } = await supabase
      .from("tracks")
      .select("*")
      .eq("owner_id", user.id)
      .order("created_at", { ascending: false });
    if (error) setMessage("No se pudo cargar tu USB. Intenta de nuevo.");
    else setTracks((data ?? []).map((row) => trackFromRow(row as TrackRow)));
    setTracksLoading(false);
  }, [user]);

  useEffect(() => {
    if (!loading && !user) router.replace(`/login?next=${encodeURIComponent("/library")}`);
  }, [loading, user, router]);

  useEffect(() => {
    void refreshTracks();
  }, [refreshTracks]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  const resetDraft = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl("");
    setDraftFile(null);
    setTags(null);
    setBpm("");
    setMusicalKey("");
    setOffsetMs(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const analyzeFile = async (file: File) => {
    setMessage("");
    if (!isAllowedAudio(file)) {
      setMessage(`Elige un MP3, AAC, M4A u OGG de hasta ${formatBytes(MAX_FILE_BYTES)}.`);
      return;
    }
    if (file.size > remainingBytes) {
      setMessage("No hay suficiente espacio en tu USB para este archivo.");
      return;
    }

    setBusy(true);
    setDraftFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    try {
      const parsed = await readAudioTags(file);
      setTags(parsed);

      let suggestion: { bpm: number | null; musicalKey: string | null } = { bpm: null, musicalKey: null };
      try {
        const context = new AudioContext();
        try {
          // Slice the encoded input to the first minute before decoding. Some containers
          // need indexes from the tail of the file; in that case tags/manual analysis still work.
          const analysisBytes = parsed.durationMs > 0 && parsed.durationMs > ANALYSIS_MAX_SECONDS * 1000
            ? Math.ceil(file.size * (ANALYSIS_MAX_SECONDS / (parsed.durationMs / 1000)))
            : file.size;
          const encoded = await file.slice(0, analysisBytes).arrayBuffer();
          const decoded = await context.decodeAudioData(encoded);
          const frames = Math.min(decoded.length, Math.ceil(decoded.sampleRate * ANALYSIS_MAX_SECONDS));
          const mono = new Float32Array(frames);
          const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
          for (const channel of channels) {
            for (let i = 0; i < frames; i += 1) mono[i] += channel[i] / channels.length;
          }
          suggestion = await suggestBpmAndKey(mono, decoded.sampleRate);
        } finally {
          await context.close();
        }
      } catch {
        // Analysis is advisory; the DJ can always enter BPM and key manually.
      }
      setBpm(suggestion.bpm ? String(suggestion.bpm) : "");
      setMusicalKey(suggestion.musicalKey ?? "");
      if (!suggestion.bpm || !suggestion.musicalKey) {
        setMessage("Completa BPM y tonalidad manualmente si no aparecen sugeridos.");
      }
    } catch {
      setTags({
        title: file.name.replace(/\.[^.]+$/, ""),
        artist: "",
        album: "",
        durationMs: 0,
        cover: null,
      });
      setMessage("No pudimos leer los tags. Puedes completar los campos manualmente.");
    } finally {
      setBusy(false);
    }
  };

  const saveTrack = async () => {
    if (!user || !draftFile || !tags) return;
    const parsedBpm = Number(bpm);
    const normalizedKey = canonicalKey(musicalKey);
    if (!tags.title.trim() || !Number.isFinite(parsedBpm) || parsedBpm <= 0 || parsedBpm >= 400 || !normalizedKey || offsetMs === null) {
      setMessage("Completa título, BPM válido, tonalidad y marca el downbeat antes de guardar.");
      return;
    }
    if (draftFile.size > remainingBytes) {
      setMessage("No hay suficiente espacio en tu USB para este archivo.");
      return;
    }

    setBusy(true);
    setMessage("");
    const trackId = crypto.randomUUID();
    const extension = draftFile.name.split(".").pop()?.toLowerCase() || "mp3";
    const storagePath = `${user.id}/${trackId}.${extension}`;
    const coverPath = tags.cover ? `${user.id}/${trackId}.${coverExtension(tags.cover.type)}` : null;
    let audioUploaded = false;
    let coverUploaded = false;

    try {
      const audioResult = await supabase.storage.from("tracks").upload(storagePath, draftFile, {
        contentType: draftFile.type || undefined,
        upsert: false,
      });
      if (audioResult.error) throw audioResult.error;
      audioUploaded = true;

      if (tags.cover && coverPath && tags.cover.size <= MAX_COVER_BYTES) {
        const coverResult = await supabase.storage.from("covers").upload(coverPath, tags.cover, {
          contentType: tags.cover.type,
          upsert: false,
        });
        if (!coverResult.error) coverUploaded = true;
      }

      const { error } = await supabase.from("tracks").insert({
        id: trackId,
        owner_id: user.id,
        storage_path: storagePath,
        cover_path: coverUploaded ? coverPath : null,
        title: tags.title.trim(),
        artist: tags.artist.trim(),
        album: tags.album.trim(),
        duration_ms: tags.durationMs,
        bpm: Math.round(parsedBpm * 100) / 100,
        musical_key: normalizedKey,
        beat_offset_ms: Math.round(offsetMs),
        cues: [],
        loops: [],
        bytes: draftFile.size,
      });
      if (error) throw error;

      resetDraft();
      await refreshTracks();
      setMessage("Track guardado en tu USB.");
    } catch (error) {
      if (audioUploaded) await supabase.storage.from("tracks").remove([storagePath]);
      if (coverUploaded && coverPath) await supabase.storage.from("covers").remove([coverPath]);
      const detail = error instanceof Error ? error.message : "";
      setMessage(/quota|USB quota/i.test(detail)
        ? "Tu USB está lleno. Borra un track para liberar espacio."
        : `No se pudo guardar el track${detail ? `: ${detail}` : ". Intenta de nuevo."}`);
    } finally {
      setBusy(false);
    }
  };

  const deleteTrack = async (track: TrackRecord) => {
    if (!user || !window.confirm(`¿Borrar “${track.title}” de tu USB?`)) return;
    setBusy(true);
    const { error } = await supabase.from("tracks").delete().eq("id", track.id).eq("owner_id", user.id);
    if (error) setMessage("No se pudo borrar el track.");
    else {
      const paths = [track.storagePath];
      await supabase.storage.from("tracks").remove(paths);
      if (track.coverPath) await supabase.storage.from("covers").remove([track.coverPath]);
      await refreshTracks();
      setMessage("Track borrado; el espacio está disponible.");
    }
    setBusy(false);
  };

  const nudge = (delta: number) => setOffsetMs((current) => Math.max(0, (current ?? 0) + delta));
  const beatMs = Number(bpm) > 0 ? 60000 / Number(bpm) : 0;

  if (loading || !user) {
    return <main className="mx-auto max-w-xl px-5 py-16 text-zinc-400">Cargando tu USB…</main>;
  }

  return (
    <main className="mx-auto min-h-screen max-w-2xl px-4 pb-16 pt-8 text-zinc-100 sm:px-6">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <a href="/" className="text-sm text-zinc-400 hover:text-white">← SubSync</a>
          <h1 className="mt-2 text-3xl font-semibold">Tu USB</h1>
        </div>
        <button type="button" onClick={() => fileInputRef.current?.click()} className="min-h-11 rounded-xl bg-amber-400 px-4 font-semibold text-zinc-950 hover:bg-amber-300">
          Subir track
        </button>
      </header>

      <section aria-label="Espacio usado" className="mb-7 rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
        <div className="flex justify-between text-sm"><span>Espacio usado</span><span>{formatBytes(bytesUsed)} de {formatBytes(DJ_QUOTA_BYTES)}</span></div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-800">
          <div className="h-full rounded-full bg-amber-400" style={{ width: `${Math.min(100, bytesUsed / DJ_QUOTA_BYTES * 100)}%` }} />
        </div>
        <p className="mt-2 text-xs text-zinc-500">Cada archivo puede pesar hasta {formatBytes(MAX_FILE_BYTES)}.</p>
      </section>

      <input ref={fileInputRef} className="sr-only" type="file" accept=".mp3,.aac,.m4a,.ogg,audio/mpeg,audio/aac,audio/mp4,audio/ogg" onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) void analyzeFile(file);
      }} />

      {message && <p role="status" className="mb-5 rounded-xl border border-zinc-800 bg-zinc-900 px-4 py-3 text-sm text-zinc-300">{message}</p>}

      {draftFile && tags && <section className="mb-8 rounded-2xl border border-amber-400/40 bg-zinc-900 p-5">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div><h2 className="text-xl font-semibold">Revisa antes de guardar</h2><p className="mt-1 text-sm text-zinc-400">{draftFile.name} · {formatBytes(draftFile.size)}</p></div>
          <button disabled={busy} onClick={resetDraft} className="min-h-11 px-2 text-sm text-zinc-400 hover:text-white">Cancelar</button>
        </div>
        {busy && <p className="mb-3 text-sm text-amber-300">Leyendo tags y analizando los primeros {ANALYSIS_MAX_SECONDS} segundos…</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm text-zinc-300">Título<input value={tags.title} onChange={(e) => setTags({ ...tags, title: e.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-white" /></label>
          <label className="text-sm text-zinc-300">Artista<input value={tags.artist} onChange={(e) => setTags({ ...tags, artist: e.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-white" /></label>
          <label className="text-sm text-zinc-300">Álbum<input value={tags.album} onChange={(e) => setTags({ ...tags, album: e.target.value })} className="mt-1 min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-white" /></label>
          <label className="text-sm text-zinc-300">BPM<input type="number" min="1" max="399.99" step="0.01" inputMode="decimal" value={bpm} onChange={(e) => setBpm(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-white" /></label>
          <label className="text-sm text-zinc-300 sm:col-span-2">Tonalidad
            <select value={musicalKey} onChange={(e) => setMusicalKey(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 text-white">
              <option value="">Elige una tonalidad</option>
              {keyOptions.map((key) => <option key={key} value={key}>{key}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-5 rounded-xl border border-zinc-800 p-4">
          <h3 className="font-medium">Marca el downbeat</h3>
          <p className="mt-1 text-sm text-zinc-400">Escucha la primera entrada del compás y pulsa el botón. El offset 0 también es válido.</p>
          <audio ref={audioRef} src={previewUrl} controls className="mt-3 w-full" />
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setOffsetMs(Math.round((audioRef.current?.currentTime ?? 0) * 1000))} className="min-h-11 rounded-lg bg-zinc-100 px-4 font-medium text-zinc-950">Este es el downbeat</button>
            <button type="button" onClick={() => nudge(-10)} className="min-h-11 rounded-lg border border-zinc-700 px-3">−10 ms</button>
            <button type="button" onClick={() => nudge(10)} className="min-h-11 rounded-lg border border-zinc-700 px-3">+10 ms</button>
            <button type="button" disabled={!beatMs} onClick={() => nudge(-beatMs)} className="min-h-11 rounded-lg border border-zinc-700 px-3 disabled:opacity-40">−1 beat</button>
            <button type="button" disabled={!beatMs} onClick={() => nudge(beatMs)} className="min-h-11 rounded-lg border border-zinc-700 px-3 disabled:opacity-40">+1 beat</button>
            <span className="text-sm text-zinc-300">{offsetMs === null ? "Aún sin marcar" : `${Math.round(offsetMs)} ms`}</span>
          </div>
        </div>
        <button type="button" disabled={busy} onClick={() => void saveTrack()} className="mt-5 min-h-12 w-full rounded-xl bg-amber-400 px-4 font-semibold text-zinc-950 hover:bg-amber-300 disabled:cursor-wait disabled:opacity-50">Guardar en mi USB</button>
      </section>}

      <section>
        <div className="mb-3 flex items-baseline justify-between"><h2 className="text-xl font-semibold">Tracks</h2><span className="text-sm text-zinc-500">{tracks.length}</span></div>
        {tracksLoading ? <p className="py-8 text-center text-zinc-500">Cargando tracks…</p> : tracks.length === 0 ? <div className="rounded-2xl border border-dashed border-zinc-800 px-4 py-12 text-center text-zinc-400">Tu USB está vacío. Sube un track para empezar.</div> :
          <ul className="space-y-2">{tracks.map((track) => <li key={track.id} className="flex items-center gap-3 rounded-xl border border-zinc-800 bg-zinc-900 p-3">
            {track.coverPath ? <img src={`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/covers/${track.coverPath}`} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <div aria-hidden="true" className="h-14 w-14 shrink-0 rounded-lg bg-zinc-800" />}
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{track.title}</p><p className="truncate text-sm text-zinc-400">{track.artist || "Artista desconocido"}</p><p className="mt-1 text-xs text-zinc-500">{track.bpm.toFixed(2)} BPM · {track.camelot || track.musicalKey}</p></div>
            <button type="button" disabled={busy} onClick={() => void deleteTrack(track)} className="min-h-11 min-w-11 rounded-lg px-2 text-sm text-red-300 hover:bg-zinc-800 disabled:opacity-50">Borrar</button>
          </li>)}</ul>}
      </section>
    </main>
  );
}
