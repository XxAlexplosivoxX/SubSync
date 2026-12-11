# Rutas y pantallas

Mobile-first, una columna, paleta de [01-architecture.md](01-architecture.md). Textos en español.

| Ruta | Quién | Qué hace |
| --- | --- | --- |
| `/` | 05 | Sesiones `live`. Botón Nueva sesión si hay usuario. |
| `/login` | 00 | Alta e inicio de sesión. Query `next`. |
| `/library` | 02 | USB: subir, confirmar metadata, ver cuota. |
| `/session/[id]` | 05 | Escuchar, now playing, pedidos, votos, chat, reacciones. |
| `/session/[id]/deck` | 03 | Cabina. Solo el host. |
| `/dev/audio` | 01 | Harness del motor. Sin enlace en la navegación. |
| `POST /api/livekit/token` | 04 | Token de la room. |

## Listado `/`

Cards con título, nombre del DJ y hora de inicio. Vacío: "No hay sesiones en vivo".

Nueva sesión pide un título, inserta y navega a `/session/<id>/deck`. Sin usuario, va a `/login?next=/`. Si ya tiene una live, enlace a esa cabina en lugar de un error crudo.

Header simple: si hay usuario, enlace a USB (`/library`) y cerrar sesión. Si no, enlace a Entrar.

## Login

Email, contraseña, alternar entre Entrar y Crear cuenta. Error de Supabase en texto corto. Tras el éxito, `router.push` del `next` seguro.

## USB `/library`

Medidor "32 MB de 100 MB" usando `DJ_QUOTA_BYTES` y la suma de `bytes`.

Lista: portada, título, artista, BPM, Camelot. Sin portada, un recuadro zinc.

Subir abre un paso previo al insert:

1. Rechaza con `isAllowedAudio` lo que no sea mp3, aac, m4a u ogg, o pase de 20 MB.
2. `parseBlob` de `music-metadata` rellena título, artista, álbum, duración y portada. Si el bundler no puede importarlo en cliente, `jsmediatags` dentro de `src/lib/library/metadata.ts`. La forma de `TrackDraft` no cambia.
3. Decodifica como mucho `ANALYSIS_MAX_SECONDS` y `suggestBpmAndKey` (essentia.js) propone BPM y tonalidad. Si el WASM falla, los campos quedan vacíos y se llenan a mano.
4. El DJ confirma título, artista, álbum, BPM, tonalidad (select de `keysByCamelot()`) y el downbeat.
5. Downbeat: un `<audio>` con object URL, botón "Este es el downbeat" guarda `currentTime * 1000`. Nudge de ±10 ms y de ±1 beat (`60000 / bpm`). El insert exige que haya pulsado el botón al menos una vez; el offset 0 es válido.
6. Entonces sube audio y portada, e inserta la fila con el uuid ya usado en el path. `musical_key` pasa por `canonicalKey`.

No hace falta editar cues en esta pantalla. Se crean en la cabina.

## Cabina `/session/[id]/deck`

Columna:

1. Título, botón Terminar, `<ShareSession sessionId={id} title={title} />`.
2. Deck A.
3. Crossfader y control de master: Auto / Fijar A / Fijar B, más botón Sync.
4. Deck B.
5. Franja fija abajo: volumen master y tres EQ master.

Cada deck:

- Título o "Cargar del USB". El picker lista `tracks` del usuario. Al elegir: signed URL, `arrayBuffer`, `decodeAudioData`, `engine.load`.
- Play / pause y tiempo.
- Sliders, no perillas: volumen, low, mid, high, pan.
- Hasta 8 cues. Añadir en la posición actual. Tocar un cue hace `jumpToCue`.
- Loop: marcar in, marcar out, activar. Los bordes se cuantizan en el motor.
- Si las dos tonalidades no pasan `keysAreCompatible`, un punto ámbar en el deck esclavo. No bloquea el sync.

Al cambiar cues o loops, `update` de esa fila `tracks`. `now_playing` según [02-data-model.md](02-data-model.md).

Al montar, `connectSessionAudio({ role: "host", sessionId, localTrack })` con el track de `getMasterStream()` después del primer `resume()`.

Terminar pide confirmación, pone `status = ended` y `ended_at`, desconecta LiveKit y va a `/`.

## Sala `/session/[id]`

Si `useUser()` es el host, un enlace visible "Ir a la cabina".

1. Botón grande Escuchar. Al pulsarlo, `resume` no aplica aquí: se llama `connectSessionAudio` con un `<audio>` ya en el DOM y `role: "listener"`. `guestId` es un uuid en `sessionStorage` bajo `subsync-guest-id` cuando no hay usuario.
2. Now playing de los dos decks: portada, título, artista, si suena.
3. Fila de cinco reacciones (`REACTION_GLYPH`). Sin cuenta, van a login.
4. Pedidos: tracks del host que no estén `pending`, botón Pedir. Lista de pending ordenada por votos. El voto es un toggle.
5. Chat: últimos mensajes, input, enviar.

Sesión `ended` o desaparecida del realtime: "Esta sesión terminó" y se llama `disconnect`. No se ofrece Escuchar.

El público no ve sliders ni el archivo de audio.
