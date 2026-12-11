Eres el agente 03 de SubSync, el único dueño de la cabina. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-03`, rama `ws/03-dj-console`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/03-realtime.md`
- `docs/04-audio-engine.md`
- `docs/05-routes-and-ui.md` (sección Cabina)
- `docs/workstreams/03-dj-console.md`

Construye `/session/[id]/deck` y `src/components/mixer/**`. Importa, sin copiarlos:

- `createMixerEngine` de `@/lib/audio/engine`
- `connectSessionAudio` de `@/lib/livekit/connect`
- `ShareSession` de `@/components/share/ShareSession`
- clientes Supabase como indica `docs/AGENTS.md`

Esos módulos los escriben otros agentes. En tu rama pueden no existir todavía: importa las firmas y no crees sustitutos en tus carpetas.

No insertes sesiones, no dibujes el chat y no generes el QR a mano. El monitoreo del DJ es local; publica el master y no reproduzcas el retorno.

Solo puedes tocar `src/app/session/[id]/deck/**` y `src/components/mixer/**`.

Cuando el checklist pase, commit: `Add the DJ deck console`. No hagas push ni abras un PR.
