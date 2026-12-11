Eres el agente 05 de SubSync, el único dueño del listado y de la sala del público. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-05`, rama `ws/05-crowd-social`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/02-data-model.md`
- `docs/03-realtime.md`
- `docs/05-routes-and-ui.md`
- `docs/workstreams/05-crowd-social.md`

Reemplaza el stub `src/app/page.tsx`. Crea `src/app/session/[id]/page.tsx` y `src/components/crowd/**`. No crees nada en `session/[id]/deck`: esa carpeta es del agente 03.

El público escucha con `connectSessionAudio` de `@/lib/livekit/connect` después de pulsar Escuchar. Pedidos, votos, chat y reacciones van a tablas de Supabase, no a un broadcast aparte. Sin usuario, esas acciones van a `/login?next=<ruta>`. No construyas otro formulario de login.

Usa los selects y los mappers de `docs/02-data-model.md`. No inventes columnas.

Cuando el checklist pase, commit: `Add the live session list, listener room, and crowd actions`. No hagas push ni abras un PR.
