"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

function safeNextPath(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const supabaseConfigured = Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  );
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabaseConfigured) return;
    setError("");
    setNotice("");
    setBusy(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const result = mode === "signin"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });

      if (result.error) throw result.error;
      if (mode === "signup" && !result.data.session) {
        setNotice("Revisa tu correo para confirmar la cuenta y después inicia sesión.");
        return;
      }

      router.replace(safeNextPath(nextPath));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo completar el acceso.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-zinc-800 bg-zinc-900 p-6 shadow-2xl sm:p-8">
        <a href="/" className="text-sm font-semibold tracking-wide text-amber-400">SUBSYNC</a>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-zinc-100">
          {mode === "signin" ? "Vuelve a la cabina" : "Crea tu cuenta"}
        </h1>
        <p className="mt-2 text-sm leading-6 text-zinc-400">
          Entra para mezclar, compartir sesiones y participar en la sala.
        </p>

        {!supabaseConfigured && (
          <p role="status" className="mt-6 rounded-xl border border-amber-900 bg-amber-950/40 px-4 py-3 text-sm leading-6 text-amber-200">
            El acceso aún no está configurado. Añade NEXT_PUBLIC_SUPABASE_URL y
            NEXT_PUBLIC_SUPABASE_ANON_KEY al archivo .env.local o a las variables
            de entorno del proyecto y vuelve a iniciar la app.
          </p>
        )}

        <form className="mt-8 space-y-5" onSubmit={submit}>
          <label className="block text-sm font-medium text-zinc-200">
            Correo electrónico
            <input
              autoComplete="email"
              className="mt-2 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-zinc-100 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label className="block text-sm font-medium text-zinc-200">
            Contraseña
            <input
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              className="mt-2 min-h-12 w-full rounded-xl border border-zinc-700 bg-zinc-950 px-4 text-base text-zinc-100 outline-none transition focus:border-amber-400 focus:ring-2 focus:ring-amber-400/20"
              type="password"
              minLength={6}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>

          {error && <p role="alert" className="rounded-xl border border-red-900 bg-red-950/50 px-4 py-3 text-sm text-red-300">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-amber-900 bg-amber-950/40 px-4 py-3 text-sm text-amber-200">{notice}</p>}

          <button
            className="min-h-12 w-full rounded-xl bg-amber-400 px-4 font-semibold text-zinc-950 transition hover:bg-amber-300 disabled:cursor-wait disabled:opacity-60"
            type="submit"
            disabled={busy || !supabaseConfigured}
          >
            {busy ? "Un momento…" : mode === "signin" ? "Entrar" : "Crear cuenta"}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-zinc-400">
          {mode === "signin" ? "¿Primera vez por aquí?" : "¿Ya tienes cuenta?"}{" "}
          <button
            className="min-h-11 px-1 font-medium text-amber-400 underline-offset-4 hover:underline"
            type="button"
            onClick={() => {
              setMode(mode === "signin" ? "signup" : "signin");
              setError("");
              setNotice("");
            }}
          >
            {mode === "signin" ? "Crear cuenta" : "Entrar"}
          </button>
        </p>
      </section>
    </main>
  );
}
