# 03 — Cabina

Rama: `ws/03-dj-console`. Worktree: `/home/al3x/Projects/SubSync-ws-03`.

Lee [../AGENTS.md](../AGENTS.md), [../04-audio-engine.md](../04-audio-engine.md), [../03-realtime.md](../03-realtime.md) y la sección Cabina de [../05-routes-and-ui.md](../05-routes-and-ui.md).

## Archivos

- `src/app/session/[id]/deck/page.tsx`
- `src/components/mixer/**`

## Encaje

- `createMixerEngine` desde `@/lib/audio/engine`.
- `connectSessionAudio` desde `@/lib/livekit/connect`, rol `host`, con el track de `getMasterStream()` después del primer `resume()`.
- `<ShareSession sessionId title />` desde `@/components/share/ShareSession`. No reimplementes el QR.
- Si el usuario no es el host, `redirect` a `/session/[id]`. Si no hay usuario, a `/login?next=/session/[id]/deck`.

## Comportamiento

- Cargar un track: signed URL del bucket `tracks` (1 hora), decode, `engine.load` con bpm, offset, cues y loops de `trackFromRow`.
- Sliders de volumen, EQ (−12..+12) y pan. Crossfader 0..1. Botones Auto, Fijar A, Fijar B y Sync.
- Cues y loops se persisten con `update` de `tracks` cuando cambian en el snapshot.
- `now_playing` inmediato en play, pause, load y unload; si no, como mucho cada `NOW_PLAYING_MIN_INTERVAL_MS`. Incluye `coverPublicUrl`.
- Punto ámbar si `keysAreCompatible` es falso entre los dos decks cargados.
- Terminar: confirmación, `status: "ended"`, `ended_at`, `disconnect`, ir a `/`.

No insertes sesiones: las crea el agente 05. No dibujes el chat.

## Aceptación

- Dos tracks del USB suenan, el crossfader y el EQ se oyen en el dispositivo del DJ.
- Sync cambia el `playbackRate` del esclavo.
- Un cue sobrevive a recargar la cabina.
- `now_playing.master` coincide con `resolveMaster`.
- El diff no sale de la carpeta de la cabina y `src/components/mixer/**`.

Commit: `Add the DJ deck console`.
