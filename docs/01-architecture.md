# Arquitectura

Una sola app Next.js (App Router, TypeScript, Tailwind) en este repo. Supabase guarda usuarios, tracks, sesiones y el tiempo real social. LiveKit transporta solo el audio del master. Vercel hospeda Next.js.

```mermaid
flowchart LR
  dj[DJ browser]
  crowd[Crowd browser]
  next[Next.js on Vercel]
  sb[Supabase]
  lk[LiveKit room]
  dj -->|Web Audio mix local| dj
  dj -->|publish master| lk
  lk -->|subscribe audio| crowd
  dj -->|library session now playing| sb
  crowd -->|requests chat votes reactions| sb
  next -->|LiveKit token| lk
  dj --> next
  crowd --> next
```

El DJ se monitoriza por `audioContext.destination`. El público no oye ese retorno: oye el track publicado en la room. El nombre de la room es el uuid de la sesión.

## Variables

Copia `.env.example` a `.env.local`. No añadas `SUPABASE_SERVICE_ROLE_KEY`. El token de LiveKit se firma en el route handler con la sesión de cookies de Supabase.

| Nombre | Dónde |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | cliente y servidor |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | cliente y servidor |
| `LIVEKIT_URL` | solo servidor; el token response lo devuelve como `serverUrl` |
| `LIVEKIT_API_KEY` | solo servidor |
| `LIVEKIT_API_SECRET` | solo servidor |

## Dependencias

Las instala solo el agente 00, para que los demás no toquen `package.json`.

Runtime:

- `next`, `react`, `react-dom`
- `@supabase/supabase-js`, `@supabase/ssr`
- `livekit-client`, `livekit-server-sdk`
- `music-metadata` (usar `parseBlob` en el cliente)
- `jsmediatags` (respaldo si el bundler rechaza `music-metadata` en un Client Component)
- `essentia.js`
- `qrcode`

Dev: `typescript`, `@types/react`, `@types/react-dom`, `@types/node`, `@types/qrcode`, `tailwindcss`, `eslint`, `eslint-config-next`.

Versiones: las estables actuales. No hace falta fijarlas en los docs.

## Clientes de Supabase

El agente 00 los crea con `@supabase/ssr`.

- `src/lib/supabase/browser.ts`: `createSupabaseBrowserClient()`.
- `src/lib/supabase/server.ts`: `createSupabaseServerClient()` leyendo cookies. Sirve en Server Components y en `src/app/api/livekit/token/route.ts`.
- `src/lib/supabase/use-user.ts`: `useUser()` con `getUser()` y `onAuthStateChange`. Es un Client Component hook.
- `src/middleware.ts` refresca la sesión en cada request y deja pasar las rutas públicas.

Login en `/login`. Lee `next` y, si es una ruta relativa que empieza por un solo `/`, redirige ahí. Si no, va a `/`.

Confirmación de email: para el demo, desactívala en el proyecto (`Authentication → Providers → Email → Confirm email` off) para que el alta devuelva sesión al momento.

## Auth de rutas

- `/`, `/session/[id]`, `/login`: públicas.
- `/library` y `/session/[id]/deck`: usuario presente. Si no, redirect a `/login?next=...`.
- La cabina además exige `session.host_id === user.id`. Si no, manda a `/session/[id]`.
- Chat, votos y reacciones no tienen ruta propia: la UI manda a login.

## Límites que ya están en código

`src/lib/contracts/limits.ts` tiene cuota, MIME, intervalos y emojis. No los dupliques como números mágicos.

Free tier de referencia (diciembre 2026):

- Supabase: 1 GB storage, 50 MB por archivo, 500 MB de base, 5 GB de egress, 200 conexiones Realtime, 2 millones de mensajes Realtime al mes, pausa a los 7 días.
- LiveKit Build: 5.000 minutos WebRTC, 100 participantes concurrentes. El exceso rechaza conexiones nuevas.

## Visual

Sin librería de componentes. Tailwind con la paleta por defecto.

- Fondo `bg-zinc-950`, superficies `bg-zinc-900`, bordes `border-zinc-800`.
- Texto `text-zinc-100`, secundario `text-zinc-400`.
- Acento `amber-400`. Peligro `red-400`.
- Targets táctiles de al menos 44 px. Respeta `safe-area`.
- La fuente la define `layout.tsx` (Geist o la que traiga el scaffold). El resto hereda.
