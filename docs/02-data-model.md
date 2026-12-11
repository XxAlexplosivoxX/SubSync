# Datos

La migración congelada es [supabase/migrations/20261210180000_init.sql](../supabase/migrations/20261210180000_init.sql). Los mappers snake_case → camelCase están en `@/lib/contracts`. Usa `trackFromRow`, `sessionFromRow`, `requestFromRow`, `messageFromRow`, `asNowPlaying` y `coverPublicUrl`. No escribas otro mapper.

## Tablas

- `profiles`. `id` = `auth.users.id`. `display_name` sale del email al registrarse. El trigger `handle_new_user` lo inserta. No hay insert desde el cliente.
- `tracks`. USB del DJ. `storage_path` y `cover_path` son `{userId}/{trackId}.{ext}`. `bpm`, `musical_key` y `beat_offset_ms` son obligatorios. `musical_key` es una clave canónica (`Am`, `F#`, …) producida por `canonicalKey`. `cues` y `loops` son jsonb. `bytes` entra en la cuota.
- `sessions`. `status` es `live` o `ended`. Índice único parcial: un `live` por `host_id`. La FK se llama `sessions_host_id_fkey` a propósito.
- `requests`. `pending`, `accepted` o `dismissed`. Un solo `pending` por par sesión + track.
- `request_votes`. PK `(request_id, user_id)`.
- `messages`. 1 a 200 caracteres.
- `reactions`. `emoji` en `fire | heart | clap | skull | horn`.

## now_playing

Lo escribe solo el DJ, en `sessions.now_playing`. Forma de `NowPlaying` en `@/lib/contracts`:

```json
{
  "master": "a",
  "crossfader": 0.2,
  "decks": {
    "a": { "trackId": "uuid", "title": "", "artist": "", "coverUrl": null, "playing": true, "positionSec": 12.4 },
    "b": { "trackId": null, "title": "", "artist": "", "coverUrl": null, "playing": false, "positionSec": 0 }
  }
}
```

`coverUrl` sale de `coverPublicUrl(process.env.NEXT_PUBLIC_SUPABASE_URL, coverPath)`. El audio no va en este objeto.

El DJ escribe de inmediato en play, pause, load y unload. Mientras suena, como mucho una vez por segundo (`NOW_PLAYING_MIN_INTERVAL_MS`).

## Consultas

Listado global:

```ts
supabase
  .from("sessions")
  .select("*, host:profiles!sessions_host_id_fkey(display_name)")
  .eq("status", "live")
  .order("created_at", { ascending: false })
```

Pasa cada fila por `sessionFromRow`.

USB del DJ: `tracks` donde `owner_id = user.id`, orden `created_at` descendente, `trackFromRow`.

Cola de pedidos:

```ts
supabase
  .from("requests")
  .select("*, request_votes(count), track:tracks(id, title, artist, musical_key, bpm)")
  .eq("session_id", sessionId)
  .eq("status", "pending")
```

`requestFromRow` lee `request_votes[0].count`. Ordena en cliente por `voteCount` descendente y `createdAt` ascendente.

Chat: últimos 50 `messages` con `author:profiles!messages_user_id_fkey(display_name)`, orden `created_at` ascendente. El nombre de esa FK lo crea Postgres como `messages_user_id_fkey`.

## Storage

- Bucket `tracks`, privado, 20 MB, MIME de audio de la migración. Solo el dueño lee, escribe y borra. Path `{userId}/{trackId}.{ext}`. El DJ descarga con `createSignedUrl(path, 3600)`.
- Bucket `covers`, público, 2 MB, jpeg/png/webp. Path `{userId}/{trackId}.jpg|png|webp`.

El id del track lo genera el cliente con `crypto.randomUUID()` antes de subir, para que el path exista.

Cuota: el trigger `enforce_track_quota` rechaza el insert si el DJ pasaría de 100 MB. El cliente también suma `bytes` antes de subir y muestra el error. Borrar un track libera cuota.

## RLS, en una frase por tabla

- `profiles`: lectura pública, update solo del dueño.
- `tracks`: el dueño hace todo; cualquiera lee los tracks de un host con sesión `live`.
- `sessions`: cualquiera lee las `live`; el host lee y actualiza las suyas; el insert exige `host_id = auth.uid()` y `status = live`.
- `requests`: lectura si la sesión es visible; insert autenticado, `pending`, track del host, sesión `live`; update solo el host.
- `request_votes`: insert y delete del propio usuario sobre un pedido `pending` de una sesión `live`.
- `messages` y `reactions`: lectura si la sesión es visible; insert del propio usuario en una sesión `live`.

Terminar una sesión es `update` de `status = 'ended'` y `ended_at = now()`. No hay delete.

## Realtime

Estas tablas están en la publicación `supabase_realtime` con `replica identity full`: `sessions`, `tracks`, `requests`, `request_votes`, `messages`, `reactions`.

Suscríbete a `postgres_changes` filtrando `session_id` (o `id` en `sessions`). No uses broadcast para el estado social: la fila es la fuente.
