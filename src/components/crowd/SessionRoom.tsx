"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { useUser } from "@/lib/supabase/use-user";
import {
  isPastInterval,
  messageFromRow,
  REACTION_EMOJIS,
  REACTION_GLYPH,
  requestFromRow,
  sessionFromRow,
  trackFromRow,
  MESSAGE_MIN_INTERVAL_MS,
  REACTION_MIN_INTERVAL_MS,
  MAX_MESSAGE_LENGTH,
  type MessageRecord,
  type ReactionEmoji,
  type RequestRecord,
  type SessionRecord,
  type SessionRow,
  type TrackRow,
  coverPublicUrl,
} from "@/lib/contracts";
import { connectSessionAudio } from "@/lib/livekit/connect";

type RequestRow = {
  id: string;
  session_id: string;
  track_id: string;
  requester_id: string;
  status: string;
  created_at: string;
  request_votes?: { count: number }[] | null;
  track?: { id: string; title: string; artist: string; musical_key: string; bpm: number | string } | null;
};

type Burst = { id: string; emoji: ReactionEmoji };

export function SessionRoom({ sessionId: initialSessionId }: { sessionId: string }) {
  const params = useParams<{ id: string }>();
  const sessionId = initialSessionId || params.id;
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const { user, loading: userLoading } = useUser();
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement>(null);
  const connectionRef = useRef<{ disconnect: () => void } | null>(null);
  const lastMessageAt = useRef(0);
  const lastReactionAt = useRef(0);
  const [session, setSession] = useState<SessionRecord | null>(null);
  const [tracks, setTracks] = useState<ReturnType<typeof trackFromRow>[]>([]);
  const [requests, setRequests] = useState<RequestRecord[]>([]);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [bursts, setBursts] = useState<Burst[]>([]);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [messageText, setMessageText] = useState("");
  const [error, setError] = useState("");

  const refreshSession = useCallback(async () => {
    const { data } = await supabase
      .from("sessions")
      .select("*, host:profiles!sessions_host_id_fkey(display_name)")
      .eq("id", sessionId)
      .maybeSingle();
    if (!data) {
      setSession(null);
      setMissing(true);
      connectionRef.current?.disconnect();
      connectionRef.current = null;
      setConnected(false);
      setLoading(false);
      return;
    }
    const mapped = sessionFromRow(data as unknown as SessionRow);
    setSession(mapped);
    setMissing(mapped.status === "ended");
    if (mapped.status === "ended") {
      connectionRef.current?.disconnect();
      connectionRef.current = null;
      setConnected(false);
    }
    setLoading(false);
  }, [sessionId, supabase]);

  const refreshTracks = useCallback(async (hostId: string) => {
    const { data, error: queryError } = await supabase
      .from("tracks")
      .select("*")
      .eq("owner_id", hostId)
      .order("created_at", { ascending: false });
    if (queryError) {
      setError("No se pudo cargar la música del DJ.");
      return;
    }
    setTracks(((data ?? []) as unknown as TrackRow[]).map(trackFromRow));
  }, [supabase]);

  const refreshRequests = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("requests")
      .select("*, request_votes(count), track:tracks(id, title, artist, musical_key, bpm)")
      .eq("session_id", sessionId)
      .eq("status", "pending");
    if (queryError) {
      setError("No se pudo actualizar la lista de pedidos.");
      return;
    }
    const rows = (data ?? []) as unknown as RequestRow[];
    const mapped = rows
      .map((row) => {
        const request = requestFromRow(row);
        // The contract mapper owns the shape; retain the joined artist field for display.
        if (request.track && row.track) request.track.artist = row.track.artist;
        return request;
      })
      .sort((a, b) => b.voteCount - a.voteCount || a.createdAt.localeCompare(b.createdAt));
    setRequests(mapped);

    if (user && mapped.length) {
      const { data: voteRows } = await supabase
        .from("request_votes")
        .select("request_id")
        .eq("user_id", user.id)
        .in("request_id", mapped.map((item) => item.id));
      setMyVotes(new Set((voteRows ?? []).map((vote) => vote.request_id)));
    } else {
      setMyVotes(new Set());
    }
  }, [sessionId, supabase, user]);

  const refreshMessages = useCallback(async () => {
    const { data, error: queryError } = await supabase
      .from("messages")
      .select("*, author:profiles!messages_user_id_fkey(display_name)")
      .eq("session_id", sessionId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (queryError) return;
    setMessages(((data ?? []) as Parameters<typeof messageFromRow>[0][]).map(messageFromRow).reverse());
  }, [sessionId, supabase]);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  useEffect(() => {
    if (!session || session.status !== "live") return;
    void refreshTracks(session.hostId);
    void refreshRequests();
    void refreshMessages();
  }, [refreshMessages, refreshRequests, refreshTracks, session]);

  useEffect(() => {
    const channel = supabase
      .channel(`crowd-session-${sessionId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions", filter: `id=eq.${sessionId}` }, (payload) => {
        const next = payload.new as Partial<SessionRow>;
        if (next.status === "ended") {
          setSession((current) => current ? { ...current, status: "ended" } : current);
          setMissing(true);
          connectionRef.current?.disconnect();
          connectionRef.current = null;
          setConnected(false);
        } else {
          void refreshSession();
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "tracks" }, () => {
        if (session) void refreshTracks(session.hostId);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "requests", filter: `session_id=eq.${sessionId}` }, () => {
        void refreshRequests();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "request_votes" }, () => {
        void refreshRequests();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `session_id=eq.${sessionId}` }, (payload) => {
        if (payload.eventType === "INSERT") {
          const row = payload.new as Parameters<typeof messageFromRow>[0];
          void supabase
            .from("messages")
            .select("*, author:profiles!messages_user_id_fkey(display_name)")
            .eq("id", row.id)
            .maybeSingle()
            .then(({ data }) => {
              if (!data) return;
              const next = messageFromRow(data as Parameters<typeof messageFromRow>[0]);
              setMessages((current) => current.some((item) => item.id === next.id) ? current : [...current, next].slice(-50));
            });
        }
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "reactions", filter: `session_id=eq.${sessionId}` }, (payload) => {
        const row = payload.new as { id?: string; emoji?: string };
        const glyph = row.emoji;
        if (!row.id || !glyph || !REACTION_EMOJIS.includes(glyph as ReactionEmoji)) return;
        const burst = { id: row.id, emoji: glyph as ReactionEmoji };
        setBursts((current) => [...current, burst]);
        window.setTimeout(() => setBursts((current) => current.filter((item) => item.id !== burst.id)), 1600);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshRequests, refreshSession, refreshTracks, session, sessionId, supabase]);

  useEffect(() => () => {
    connectionRef.current?.disconnect();
    connectionRef.current = null;
  }, []);

  function requireUser() {
    if (user) return true;
    router.push(`/login?next=${encodeURIComponent(`/session/${sessionId}`)}`);
    return false;
  }

  async function listen() {
    if (!session || session.status !== "live" || connecting || connected) return;
    setConnecting(true);
    setError("");
    try {
      let guestId: string | undefined;
      if (!user) {
        guestId = sessionStorage.getItem("subsync-guest-id") ?? undefined;
        if (!guestId) {
          guestId = crypto.randomUUID();
          sessionStorage.setItem("subsync-guest-id", guestId);
        }
      }
      if (!audioRef.current) throw new Error("No se encontró el reproductor de audio.");
      const connection = await connectSessionAudio({
        role: "listener",
        sessionId,
        ...(guestId ? { guestId } : {}),
        audioElement: audioRef.current,
      });
      connectionRef.current = connection;
      setConnected(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "No se pudo conectar al audio.");
    } finally {
      setConnecting(false);
    }
  }

  async function requestTrack(trackId: string) {
    if (!requireUser()) return;
    const { error: insertError } = await supabase.from("requests").insert({
      session_id: sessionId,
      track_id: trackId,
      requester_id: user!.id,
      status: "pending",
    });
    if (insertError && insertError.code !== "23505") setError(insertError.message);
    await refreshRequests();
  }

  async function toggleVote(requestId: string) {
    if (!requireUser()) return;
    const ownsVote = myVotes.has(requestId);
    const result = ownsVote
      ? await supabase.from("request_votes").delete().eq("request_id", requestId).eq("user_id", user!.id)
      : await supabase.from("request_votes").insert({ request_id: requestId, user_id: user!.id });
    if (result.error && result.error.code !== "23505") setError(result.error.message);
    await refreshRequests();
  }

  async function sendReaction(emoji: ReactionEmoji) {
    if (!requireUser()) return;
    const now = Date.now();
    if (!isPastInterval(lastReactionAt.current, now, REACTION_MIN_INTERVAL_MS)) return;
    const { error: insertError } = await supabase.from("reactions").insert({ session_id: sessionId, user_id: user!.id, emoji });
    if (insertError) setError(insertError.message);
    else lastReactionAt.current = now;
  }

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!requireUser()) return;
    const body = messageText.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!body) return;
    const now = Date.now();
    if (!isPastInterval(lastMessageAt.current, now, MESSAGE_MIN_INTERVAL_MS)) {
      setError("Espera un momento antes de enviar otro mensaje.");
      return;
    }
    const { error: insertError } = await supabase.from("messages").insert({ session_id: sessionId, user_id: user!.id, body });
    if (insertError) {
      setError(insertError.message);
      return;
    }
    lastMessageAt.current = now;
    setMessageText("");
  }

  if (loading || userLoading) {
    return <main className="grid min-h-dvh place-items-center bg-zinc-950 p-6 text-zinc-400">Cargando sesión…</main>;
  }

  if (missing || !session) {
    return (
      <main className="grid min-h-dvh place-items-center bg-zinc-950 p-6 text-zinc-100">
        <div className="max-w-sm text-center">
          <p className="text-5xl">🎧</p>
          <h1 className="mt-5 text-2xl font-bold">Esta sesión terminó</h1>
          <p className="mt-2 text-zinc-400">Busca otra sesión en vivo y sigue escuchando.</p>
          <Link href="/" className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-amber-400 px-5 font-semibold text-zinc-950">Ver sesiones</Link>
        </div>
      </main>
    );
  }

  const host = user?.id === session.hostId;
  const pendingTracks = new Set(requests.map((request) => request.trackId));
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";

  return (
    <main className="min-h-dvh bg-zinc-950 px-4 py-5 pb-12 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <Link href="/" className="text-lg font-bold">SubSync</Link>
          {host && <Link href={`/session/${sessionId}/deck`} className="min-h-11 rounded-lg px-3 py-3 text-sm font-medium text-amber-300 hover:bg-zinc-900">Ir a la cabina</Link>}
        </header>

        <section className="py-6">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-red-300"><span className="size-2 rounded-full bg-red-400" /> En vivo</div>
          <h1 className="mt-2 text-3xl font-bold">{session.title}</h1>
          <p className="mt-1 text-zinc-400">DJ {session.hostDisplayName || "SubSync"}</p>
          <audio ref={audioRef} autoPlay playsInline className="sr-only" aria-label="Audio de la sesión" />
          <button onClick={() => void listen()} disabled={connected || connecting} className="mt-5 min-h-14 w-full rounded-2xl bg-amber-400 px-6 text-lg font-bold text-zinc-950 disabled:cursor-default disabled:opacity-70 sm:w-auto sm:min-w-56">
            {connected ? "Escuchando en vivo" : connecting ? "Conectando…" : "▶ Escuchar"}
          </button>
        </section>

        {error && <p role="alert" className="mb-4 rounded-xl border border-red-900 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}

        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Sonando ahora</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(["a", "b"] as const).map((deckId) => {
              const deck = session.nowPlaying.decks[deckId];
              const cover = deck.coverUrl || (deck.trackId ? coverPublicUrl(supabaseUrl, tracks.find((track) => track.id === deck.trackId)?.coverPath ?? null) : null);
              return (
                <div key={deckId} className="flex min-w-0 items-center gap-3 rounded-xl bg-zinc-950 p-3">
                  {cover ? <img src={cover} alt="" className="size-16 rounded-lg object-cover" /> : <div className="grid size-16 shrink-0 place-items-center rounded-lg bg-zinc-800 text-2xl">♫</div>}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Deck {deckId.toUpperCase()}{deck.playing ? " · Sonando" : ""}</p>
                    <p className="truncate font-medium">{deck.title || "Esperando música"}</p>
                    <p className="truncate text-sm text-zinc-400">{deck.artist || ""}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Reacciona</h2>
            {!user && <button onClick={() => requireUser()} className="text-sm text-amber-300">Inicia sesión para participar</button>}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {REACTION_EMOJIS.map((emoji) => (
              <button key={emoji} onClick={() => void sendReaction(emoji)} aria-label={`Reaccionar ${emoji}`} className="grid size-12 place-items-center rounded-xl border border-zinc-700 bg-zinc-950 text-2xl hover:border-amber-400 active:scale-95">{REACTION_GLYPH[emoji]}</button>
            ))}
          </div>
          <div aria-live="polite" className="pointer-events-none relative mt-3 flex h-8 gap-2 overflow-hidden text-2xl">
            {bursts.map((burst) => <span key={burst.id} className="animate-bounce" aria-label="Nueva reacción">{REACTION_GLYPH[burst.emoji]}</span>)}
          </div>
        </section>

        <section className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Pide una canción</h2>
          {tracks.length === 0 ? <p className="mt-3 text-sm text-zinc-400">El DJ todavía no ha agregado música a su USB.</p> : (
            <ul className="mt-3 divide-y divide-zinc-800">
              {tracks.map((track) => {
                const pending = pendingTracks.has(track.id);
                return (
                  <li key={track.id} className="flex min-h-16 items-center justify-between gap-3 py-2">
                    <div className="min-w-0"><p className="truncate font-medium">{track.title}</p><p className="truncate text-sm text-zinc-400">{track.artist || "Artista desconocido"} · {track.bpm} BPM · {track.camelot || track.musicalKey}</p></div>
                    <button disabled={pending} onClick={() => void requestTrack(track.id)} className="min-h-11 shrink-0 rounded-lg border border-zinc-700 px-4 text-sm font-medium text-amber-300 disabled:text-zinc-500">{pending ? "En cola" : "Pedir"}</button>
                  </li>
                );
              })}
            </ul>
          )}
          <h3 className="mt-5 text-sm font-semibold uppercase tracking-wide text-zinc-400">Más pedidos</h3>
          {requests.length === 0 ? <p className="mt-2 text-sm text-zinc-500">Aún no hay pedidos.</p> : (
            <ol className="mt-2 divide-y divide-zinc-800">
              {requests.map((request, index) => (
                <li key={request.id} className="flex items-center gap-3 py-3">
                  <span className="w-6 text-sm tabular-nums text-zinc-500">{index + 1}</span>
                  <div className="min-w-0 flex-1"><p className="truncate font-medium">{request.track?.title ?? "Canción"}</p><p className="truncate text-sm text-zinc-400">{request.track?.artist || ""}</p></div>
                  <button onClick={() => void toggleVote(request.id)} aria-pressed={myVotes.has(request.id)} className={`min-h-11 min-w-16 rounded-lg border px-3 text-sm ${myVotes.has(request.id) ? "border-amber-400 bg-amber-400/10 text-amber-300" : "border-zinc-700 text-zinc-300"}`}>▲ {request.voteCount}</button>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="mt-5 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
          <h2 className="text-lg font-semibold">Chat</h2>
          <ol aria-live="polite" className="mt-3 max-h-80 space-y-3 overflow-y-auto rounded-xl bg-zinc-950 p-3">
            {messages.length === 0 ? <li className="py-4 text-center text-sm text-zinc-500">Saluda a la sala.</li> : messages.map((message) => <li key={message.id} className="text-sm"><span className="font-semibold text-amber-300">{message.authorDisplayName || "DJ"}</span><span className="ml-2 break-words text-zinc-200">{message.body}</span></li>)}
          </ol>
          <form onSubmit={sendMessage} className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="chat-message">Escribe un mensaje</label>
            <input id="chat-message" maxLength={MAX_MESSAGE_LENGTH} value={messageText} onChange={(event) => setMessageText(event.target.value)} placeholder={user ? "Escribe algo…" : "Inicia sesión para escribir"} className="min-h-12 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-4 outline-none focus:border-amber-400" />
            <button className="min-h-12 rounded-xl bg-zinc-100 px-4 font-semibold text-zinc-950">Enviar</button>
          </form>
        </section>
      </div>
    </main>
  );
}
