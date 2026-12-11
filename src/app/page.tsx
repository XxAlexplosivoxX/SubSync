"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import { sessionFromRow, type SessionRow } from "@/lib/contracts";
import type { SessionRecord } from "@/lib/contracts";

export default function HomePage() {
  const backendConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const supabase = useMemo(() => backendConfigured ? createSupabaseBrowserClient() : null, [backendConfigured]);
  const [user, setUser] = useState<User | null>(null);
  const [userLoading, setUserLoading] = useState(backendConfigured);
  const router = useRouter();
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) {
      setUserLoading(false);
      return;
    }

    let active = true;
    void supabase.auth.getUser().then(({ data, error: authError }) => {
      if (!active) return;
      setUser(authError ? null : data.user);
      setUserLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      setUser(session?.user ?? null);
      setUserLoading(false);
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [supabase]);

  const refreshSessions = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    const { data, error: queryError } = await supabase
      .from("sessions")
      .select("*, host:profiles!sessions_host_id_fkey(display_name)")
      .eq("status", "live")
      .order("created_at", { ascending: false });

    if (queryError) {
      setError("No se pudieron cargar las sesiones.");
      setLoading(false);
      return;
    }
    setSessions(((data ?? []) as unknown as SessionRow[]).map(sessionFromRow));
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    if (!supabase) return;
    void refreshSessions();
    const channel = supabase
      .channel("live-session-list")
      .on("postgres_changes", { event: "*", schema: "public", table: "sessions" }, () => {
        void refreshSessions();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [refreshSessions, supabase]);

  async function startSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user) {
      if (!backendConfigured) return;
      router.push("/login?next=/");
      return;
    }
    const cleanTitle = title.trim().slice(0, 80);
    if (!cleanTitle) {
      setError("Escribe un título para la sesión.");
      return;
    }

    setCreating(true);
    setError("");
    const existing = await supabase
      .from("sessions")
      .select("id")
      .eq("host_id", user.id)
      .eq("status", "live")
      .maybeSingle();

    if (existing.data?.id) {
      router.push(`/session/${existing.data.id}/deck`);
      return;
    }

    const { data, error: insertError } = await supabase
      .from("sessions")
      .insert({ host_id: user.id, title: cleanTitle, status: "live" })
      .select("id")
      .single();

    if (data?.id) {
      router.push(`/session/${data.id}/deck`);
      return;
    }

    // A concurrent click in another tab can win the partial unique index.
    const alreadyLive = await supabase
      .from("sessions")
      .select("id")
      .eq("host_id", user.id)
      .eq("status", "live")
      .maybeSingle();
    if (alreadyLive.data?.id) {
      router.push(`/session/${alreadyLive.data.id}/deck`);
      return;
    }

    setError(insertError?.message || existing.error?.message || "No se pudo crear la sesión.");
    setCreating(false);
  }

  async function signOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    router.refresh();
  }

  return (
    <main className="min-h-dvh bg-zinc-950 px-4 py-6 text-zinc-100 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <header className="flex items-center justify-between gap-4 border-b border-zinc-800 pb-5">
          <Link href="/" className="text-xl font-bold tracking-tight">SubSync</Link>
          <nav className="flex items-center gap-2 text-sm">
            {!backendConfigured ? (
              <span className="rounded-lg px-3 py-2 text-zinc-500">Modo de configuración</span>
            ) : user ? (
              <>
                <Link className="rounded-lg px-3 py-2 text-zinc-300 hover:bg-zinc-900" href="/library">USB</Link>
                <button className="min-h-11 rounded-lg px-3 text-zinc-300 hover:bg-zinc-900" onClick={signOut}>Salir</button>
              </>
            ) : !userLoading ? (
              <Link className="min-h-11 rounded-lg px-3 py-3 text-amber-300 hover:bg-zinc-900" href="/login?next=/">Entrar</Link>
            ) : null}
          </nav>
        </header>

        {!backendConfigured && (
          <p role="status" className="mt-5 rounded-xl border border-amber-800/70 bg-amber-950/40 p-4 text-sm text-amber-100">
            El backend de Supabase no está configurado. Añade <code className="rounded bg-zinc-950 px-1.5 py-0.5">NEXT_PUBLIC_SUPABASE_URL</code> y <code className="rounded bg-zinc-950 px-1.5 py-0.5">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> a la configuración del entorno para cargar sesiones en vivo.
          </p>
        )}

        <section className="py-8">
          <p className="text-sm font-semibold uppercase tracking-[0.2em] text-amber-400">En vivo ahora</p>
          <h1 className="mt-2 text-3xl font-bold sm:text-4xl">Encuentra tu próxima sesión.</h1>
          <p className="mt-3 max-w-xl text-zinc-400">Escucha mezclas en directo y comparte la pista con la comunidad.</p>
        </section>

        {user && (
          <form onSubmit={startSession} className="mb-8 rounded-2xl border border-zinc-800 bg-zinc-900 p-4 sm:p-5">
            <label htmlFor="session-title" className="mb-2 block text-sm font-medium text-zinc-300">Nueva sesión</label>
            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                id="session-title"
                maxLength={80}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Viernes de house"
                className="min-h-12 min-w-0 flex-1 rounded-xl border border-zinc-700 bg-zinc-950 px-4 outline-none focus:border-amber-400"
              />
              <button disabled={creating} className="min-h-12 rounded-xl bg-amber-400 px-5 font-semibold text-zinc-950 disabled:opacity-60">
                {creating ? "Abriendo…" : "Abrir cabina"}
              </button>
            </div>
          </form>
        )}

        {error && <p role="alert" className="mb-4 rounded-xl border border-red-900 bg-red-950/50 p-3 text-sm text-red-200">{error}</p>}
        <section aria-labelledby="live-heading">
          <h2 id="live-heading" className="mb-4 text-lg font-semibold">Sesiones en vivo</h2>
          {!backendConfigured ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 px-5 py-10 text-center text-zinc-500">El listado estará disponible cuando se configure Supabase.</div>
          ) : loading ? (
            <p className="py-10 text-center text-zinc-500">Cargando sesiones…</p>
          ) : sessions.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 px-5 py-12 text-center text-zinc-400">No hay sesiones en vivo</div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {sessions.map((session) => (
                <li key={session.id}>
                  <Link href={`/session/${session.id}`} className="block min-h-28 rounded-2xl border border-zinc-800 bg-zinc-900 p-5 transition hover:border-amber-400/60 hover:bg-zinc-900/80">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-red-300"><span className="size-2 rounded-full bg-red-400" /> EN VIVO</span>
                    <h3 className="mt-2 line-clamp-2 text-lg font-semibold text-zinc-100">{session.title}</h3>
                    <p className="mt-1 text-sm text-zinc-400">DJ {session.hostDisplayName || "SubSync"} · {new Date(session.createdAt).toLocaleTimeString("es", { hour: "2-digit", minute: "2-digit" })}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
