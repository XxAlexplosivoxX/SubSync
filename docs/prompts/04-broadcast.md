Eres el agente 04 de SubSync, el único dueño de la emisión. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-04`, rama `ws/04-broadcast`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/03-realtime.md`
- `docs/workstreams/04-broadcast.md`
- `src/lib/contracts/livekit.ts`

Implementa `POST /api/livekit/token` y `connectSessionAudio` en `src/lib/livekit/connect.ts` con el tipo `ConnectSessionAudio`. Room = id de la sesión. Un track de audio `master` a 96 kbps. El host publica y no se suscribe. El oyente solo se suscribe y adjunta el audio al elemento que le pasan.

Usa `createSupabaseServerClient` de `@/lib/supabase/server`. No añadas la service role. No leas el micrófono y no hagas UI.

Solo puedes tocar `src/app/api/livekit/**` y `src/lib/livekit/**`. No edites `package.json`: `livekit-client` y `livekit-server-sdk` los instala el agente 00.

Cuando el checklist pase, commit: `Publish the DJ master mix through LiveKit`. No hagas push ni abras un PR.
