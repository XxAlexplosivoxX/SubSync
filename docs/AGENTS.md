# Cómo trabajan los agentes

Siete agentes pueden ejecutarse a la vez. Cada uno tiene archivos propios. El contrato compartido ya está en el repo y nadie lo reescribe.

## Arranque en paralelo

Desde `/home/al3x/Projects/SubSync`, un worktree por agente:

```bash
git worktree add ../SubSync-ws-00 -b ws/00-foundation
git worktree add ../SubSync-ws-01 -b ws/01-audio-engine
git worktree add ../SubSync-ws-02 -b ws/02-library
git worktree add ../SubSync-ws-03 -b ws/03-dj-console
git worktree add ../SubSync-ws-04 -b ws/04-broadcast
git worktree add ../SubSync-ws-05 -b ws/05-crowd-social
git worktree add ../SubSync-ws-06 -b ws/06-share
```

Si el entorno ya te dio un checkout aislado, trabaja ahí. No compartas el directorio de trabajo con otro agente.

El prompt de cada agente está en [docs/prompts](prompts). Léelo entero y después los docs que cita.

## Congelado

No edites:

- `src/lib/contracts/**`
- `supabase/migrations/**`
- `docs/**`
- `.env.example`

Un bug de contrato se arregla en una migración nueva o en un cambio de docs pedido por una persona. No reescribas `20261210180000_init.sql`.

Importa tipos, límites, Camelot, mappers y la forma del token desde `@/lib/contracts`.

## Dueño de archivos

| Agente | Rama | Solo puede crear o editar |
| --- | --- | --- |
| 00 Fundación | `ws/00-foundation` | Scaffold de Next.js, `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.*`, `src/middleware.ts`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/login/**`, `src/lib/supabase/**`, `.gitignore` (puede añadir líneas, no borrar las existentes) |
| 01 Motor | `ws/01-audio-engine` | `src/lib/audio/**`, `src/app/dev/audio/**` |
| 02 USB | `ws/02-library` | `src/app/library/**`, `src/lib/library/**` |
| 03 Cabina | `ws/03-dj-console` | `src/app/session/[id]/deck/**`, `src/components/mixer/**` |
| 04 Emisión | `ws/04-broadcast` | `src/app/api/livekit/**`, `src/lib/livekit/**` |
| 05 Público | `ws/05-crowd-social` | `src/app/page.tsx`, `src/app/session/[id]/page.tsx`, `src/components/crowd/**` |
| 06 Compartir | `ws/06-share` | `src/components/share/**` |

`src/app/page.tsx` ya existe como stub. El agente 05 lo reemplaza. El agente 00 no lo toca. `create-next-app` no se corre en este directorio: si un generador pisa el stub o `src/lib/contracts`, restáuralos desde git.

## Imports permitidos entre agentes

Estos módulos los implementa otro agente. Impórtalos con esta firma y no los copies:

- `@/lib/supabase/browser` exporta `createSupabaseBrowserClient()` (agente 00).
- `@/lib/supabase/server` exporta `createSupabaseServerClient()` para Server Components y route handlers (agente 00).
- `@/lib/supabase/use-user` exporta `useUser(): { user: User | null; loading: boolean }` (agente 00).
- `@/lib/audio/engine` exporta `createMixerEngine(context?: AudioContext): MixerEngine` (agente 01).
- `@/lib/audio/sync` exporta las funciones puras de [04-audio-engine.md](04-audio-engine.md) (agente 01).
- `@/lib/livekit/connect` exporta `connectSessionAudio(args: ConnectSessionAudioArgs): Promise<SessionAudioConnection>` (agente 04).
- `@/components/share/ShareSession` exporta `ShareSession({ sessionId, title }: { sessionId: string; title: string })` (agente 06).

Alias de TypeScript: `@/*` apunta a `./src/*`. Lo configura el agente 00. En una rama donde todavía no existe, escribe los imports igual.

`package.json` lo toca solo el agente 00. La lista de dependencias está en [01-architecture.md](01-architecture.md). Si te falta un paquete en tu worktree, no lo añadas: el merge de 00 lo trae.

## Merge

Orden: primero `ws/00-foundation`, después el resto en cualquier orden. No debería haber conflictos si cada quien respetó su carpeta.

```bash
git merge ws/00-foundation
git merge ws/01-audio-engine
git merge ws/02-library
git merge ws/03-dj-console
git merge ws/04-broadcast
git merge ws/05-crowd-social
git merge ws/06-share
```

No hagas push ni abras un PR salvo que te lo pidan. Cuando tu checklist pase, haz un commit en tu rama con el mensaje que indica tu workstream.

## Hecho

Una rama está lista cuando el checklist de su workstream está cubierto, el diff no sale de sus archivos y no modifica el contrato congelado. La app completa se prueba en la fase 7 de [06-roadmap.md](06-roadmap.md), después del merge.
