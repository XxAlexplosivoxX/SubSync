# 05 — Público y social

Rama: `ws/05-crowd-social`. Worktree: `/home/al3x/Projects/SubSync-ws-05`.

Lee [../AGENTS.md](../AGENTS.md), [../02-data-model.md](../02-data-model.md), [../03-realtime.md](../03-realtime.md) y [../05-routes-and-ui.md](../05-routes-and-ui.md).

## Archivos

- Reemplaza `src/app/page.tsx` (hoy es un stub).
- `src/app/session/[id]/page.tsx` — este archivo no es el de `deck/`. No crees nada dentro de `deck/`.
- `src/components/crowd/**`

## Comportamiento

- Listado con el select de [../02-data-model.md](../02-data-model.md) y suscripción a `sessions`. Nueva sesión inserta y abre la cabina. El choque del índice único muestra la sesión que ya está live.
- Sala: Escuchar llama `connectSessionAudio` con rol `listener`. El `guestId` vive en `sessionStorage` (`subsync-guest-id`) si no hay usuario.
- Now playing sale de la fila de la sesión, en vivo.
- Pedir, votar (toggle), reaccionar y chatear según [../03-realtime.md](../03-realtime.md). Sin usuario, `/login?next=` a la ruta actual.
- Reacciones: solo el burst de los inserts nuevos, con `REACTION_GLYPH`.
- Chat: 50 últimos y los inserts en tiempo real.
- Host en la sala: enlace "Ir a la cabina". No muestres controles de mezcla.
- `status = ended`: texto de sesión terminada y `disconnect`.

No subas audio ni firmes tokens a mano. El token lo pide `connectSessionAudio`.

## Aceptación

- Dos navegadores ven la misma sesión aparecer y desaparecer.
- Un anónimo oye al pulsar Escuchar y no puede enviar chat (la UI lo manda a login).
- Un usuario autenticado pide un track del host, otro lo vota, el conteo se actualiza sin recargar.
- El diff no incluye `src/app/session/[id]/deck/**`.

Commit: `Add the live session list, listener room, and crowd actions`.
