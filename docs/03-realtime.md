# Tiempo real y LiveKit

Hay dos canales distintos.

- Supabase Realtime refleja filas: sesión, now playing, pedidos, votos, chat, reacciones.
- LiveKit transporta un solo track de audio llamado `master`.

## Token

`POST /api/livekit/token`

Body: `LiveKitTokenRequest` (`sessionId`, `role`, `guestId?`).

Response 200: `LiveKitTokenResponse` (`token`, `serverUrl`, `identity`).

Errores:

- 401 si `role` es `host` y no hay usuario.
- 403 si `role` es `host` y `session.host_id` no es ese usuario.
- 404 si la sesión no existe.
- 409 si la sesión no está `live`.
- 400 si un oyente anónimo no manda un `guestId` UUID.

Implementación:

1. `createSupabaseServerClient()` y `auth.getUser()`. La anon key más las cookies bastan. No uses service role.
2. Lee la sesión. Para el host, la policy deja leerla. Para un anónimo, solo si está `live`.
3. Firma con `livekit-server-sdk` (`AccessToken`), TTL 4 horas.
4. Room name = `session.id`.
5. Identidad: `host:${user.id}`, `user:${user.id}` si el oyente tiene cuenta, o `guest:${guestId}`.
6. Grants del host: `roomJoin`, `canPublish: true`, `canSubscribe: false`, `canPublishData: false`.
7. Grants del oyente: `roomJoin`, `canPublish: false`, `canSubscribe: true`, `canPublishData: false`.
8. `serverUrl` es `process.env.LIVEKIT_URL`.

## connectSessionAudio

`src/lib/livekit/connect.ts` exporta la función cuyo tipo es `ConnectSessionAudio` en `@/lib/contracts`.

- Pide el token al route anterior, con `credentials: "include"`.
- `Room.connect(serverUrl, token)`.
- Host: `localParticipant.publishTrack(localTrack, { name: "master", audioBitrate: 96000 })`. No te suscribas y no reproduzcas el retorno. Publica el `MediaStreamTrack` que sale de `engine.getMasterStream()`. No captures el micrófono.
- Oyente: en `TrackSubscribed`, si el track es audio, `track.attach(audioElement)`. El elemento ya existe porque el usuario pulsó Escuchar.
- `disconnect` hace `room.disconnect()`.
- Al terminar la sesión, el DJ llama `disconnect`. Los oyentes, al ver `status = ended` por Realtime, también desconectan y muestran que la sesión terminó.

## Escrituras sociales

Todas desde el cliente con el usuario autenticado. RLS hace el resto.

- Crear sesión: `insert` en `sessions` con `host_id`, `title` recortado a `MAX_SESSION_TITLE`. Si el índice único falla, busca la sesión `live` de ese host y enlázala. No crees otra.
- Pedir: `insert` en `requests` con `status: "pending"`. Si ya hay un pending de ese track, no insertes de nuevo.
- Votar: si ya existe la fila en `request_votes`, `delete`; si no, `insert`.
- Aceptar o descartar: el DJ hace `update` de `status`. Aceptar no carga el deck solo; la cabina tiene su propio botón de cargar.
- Chat: `insert` en `messages` si `isPastInterval` contra el último envío local (`MESSAGE_MIN_INTERVAL_MS`) y el texto, ya recortado, mide entre 1 y 200.
- Reacción: `insert` en `reactions` si pasó `REACTION_MIN_INTERVAL_MS`. La UI no muestra historial: anima los inserts nuevos (unos 1,5 s) y ya.

`useUser().user` nulo en pedir, votar, chatear o reaccionar navega a `/login?next=` más la ruta actual.

## Qué no va por Supabase

El PCM, el grafo de Web Audio y el `MediaStream` del master. Un mensaje Realtime no es un frame de audio.
