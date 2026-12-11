# 00 — Fundación

Rama: `ws/00-foundation`. Worktree: `/home/al3x/Projects/SubSync-ws-00`.

Lee [../AGENTS.md](../AGENTS.md), [../00-product.md](../00-product.md) y [../01-architecture.md](../01-architecture.md).

## Objetivo

Dejar la app Next.js en pie: Tailwind, clientes de Supabase, middleware, login, dependencias de todos los agentes, migración aplicada y proyecto enlazado. No construyas la cabina, la USB, el chat ni LiveKit.

## Archivos

Crea el scaffold a mano o copia un `create-next-app` hecho en un directorio temporal. No corras el generador encima de este repo.

Tiene que quedar:

- `package.json` y lockfile con las dependencias de [../01-architecture.md](../01-architecture.md).
- `tsconfig.json` con `"@/*": ["./src/*"]`.
- `next.config.ts`, `eslint.config.mjs` o el equivalente actual, `postcss.config.mjs` si Tailwind lo pide.
- `src/app/layout.tsx`, `src/app/globals.css`.
- `src/app/login/page.tsx`.
- `src/lib/supabase/browser.ts`, `server.ts`, `use-user.ts`.
- `src/middleware.ts` que refresca la sesión.

No toques `src/app/page.tsx`, `src/lib/contracts/**`, `supabase/migrations/**`, `docs/**`. Si un generador los pisa, `git checkout --` esos paths.

`.gitignore` ya existe. Puedes añadir entradas de Next. No quites las actuales.

## Auth

Email y contraseña. Pantalla en español con Entrar y Crear cuenta. Respeta `next` solo si es una ruta relativa de un solo slash inicial.

En el proyecto Supabase, desactiva la confirmación de email para que el alta devuelva sesión.

`useUser` expone `{ user, loading }` y se suscribe a `onAuthStateChange`.

El middleware no bloquea `/`, `/login` ni `/session`. `/library` y cualquier path bajo `/session/` que termine en `/deck` redirigen a `/login?next=` si no hay usuario. El chequeo de host lo hace el agente 03.

## Supabase y Vercel

Las CLIs ya están autenticadas.

1. Si no hay `supabase/config.toml`, corre `supabase init` sin borrar la migración existente.
2. Crea o enlaza un proyecto (`supabase projects create` / `supabase link`).
3. `supabase db push`.
4. Copia URL y anon key a `.env.local` (no lo commitees).
5. Crea un proyecto LiveKit Cloud en el plan Build y pon `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` en `.env.local`. El código del token lo escribe el agente 04; tú solo dejas las variables y un comentario en `.env.example` si falta alguna. `.env.example` ya está completo: no lo reescribas salvo que falte un nombre.
6. `vercel link` y un deploy de preview cuando `npm run build` pase. Las env de producción se cargan en Vercel, sin commitear secretos.

## Aceptación

- `npm run build` pasa con el stub de `/` y la pantalla de login.
- Un usuario nuevo queda en `auth.users` y en `public.profiles`.
- La migración está aplicada: existen `sessions`, los buckets `tracks` y `covers`.
- El diff no incluye `src/lib/contracts` ni la migración.

Commit: `Add Next.js scaffold, Supabase clients, and login`.
