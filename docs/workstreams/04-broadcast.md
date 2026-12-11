# 04 — Emisión

Rama: `ws/04-broadcast`. Worktree: `/home/al3x/Projects/SubSync-ws-04`.

Lee [../AGENTS.md](../AGENTS.md) y [../03-realtime.md](../03-realtime.md). Los tipos `LiveKitTokenRequest`, `LiveKitTokenResponse` y `ConnectSessionAudioArgs` están en `@/lib/contracts`.

## Archivos

- `src/app/api/livekit/token/route.ts`
- `src/lib/livekit/connect.ts`

`connectSessionAudio` debe cumplir el tipo `ConnectSessionAudio`. Host publica y no se suscribe. Oyente adjunta el audio remoto al elemento. Bitrate 96 kbps, nombre de track `master`, room = id de sesión.

El route usa `createSupabaseServerClient` y `livekit-server-sdk`. Códigos HTTP: 400, 401, 403, 404, 409, como el doc de realtime.

No renderices UI. No leas el micrófono.

## Aceptación

- Un host autenticado recibe un token que puede publicar y no suscribirse.
- Un anónimo con `guestId` UUID recibe un token de solo suscripción si la sesión está `live`.
- La misma llamada con la sesión `ended` responde 409.
- `disconnect()` corta la room local.
- El diff no sale de `src/app/api/livekit/**` y `src/lib/livekit/**`.

Commit: `Publish the DJ master mix through LiveKit`.
