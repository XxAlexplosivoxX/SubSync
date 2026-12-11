# Roadmap

Los workstreams 00–06 se escriben en paralelo, cada uno en su worktree. El orden de abajo es el orden para probar la app ya mezclada, no para empezar a programar.

## Fase 0 — Contratos

Hecha en este commit: docs, `src/lib/contracts`, migración, `.env.example`, stub de `/`.

Criterio: un agente puede implementar su carpeta sin inventar tablas, tipos ni rutas.

## Fase 1 — Fundación

Agente 00. App arranca, login crea `profiles`, la migración está aplicada en el proyecto Supabase, `.env.local` tiene Supabase y LiveKit, el proyecto de Vercel existe.

Criterio: un usuario nuevo entra y vuelve a `/`. `src/app/page.tsx` sigue siendo el stub.

## Fase 2 — Se oye

Agentes 01 y 04, ya en paralelo con el resto. Es el riesgo (Safari, gesto, token) y se prueba en cuanto 00 y estos dos están mezclados, antes de pulir la USB.

Criterio: en `/dev/audio` suenan dos archivos locales con crossfader y sync. En una sesión real, otro navegador pulsa Escuchar y oye el master con unos cientos de milisegundos de retraso. El DJ no se oye a sí mismo por el retorno.

## Fase 3 — USB

Agente 02. Un MP3 sube, se leen tags y portada, essentia sugiere BPM y tonalidad, el DJ marca el downbeat, la fila existe y la cuota rechaza el archivo que pasa de 100 MB.

## Fase 4 — Cabina

Agente 03, más el share del 06. La cabina carga tracks del USB, mueve EQ y crossfader, sincroniza, guarda cues y loops, y escribe `now_playing`.

## Fase 5 — Sala

Agente 05. El listado muestra la sesión. Un oyente anónimo escucha. Con cuenta, pide, vota, reacciona y chatea. Al terminar, la card desaparece y el audio corta.

## Fase 6 — Cierre

Después del merge de las siete ramas. No es un octavo agente paralelo.

- Recorrer en un teléfono: alta, subida, sesión, QR, segundo teléfono escuchando, pedido y voto, terminar.
- Probar el gesto de audio en Safari iOS si hay un dispositivo.
- Confirmar que un anónimo no inserta en `messages` y que no puede crear una signed URL del bucket `tracks`.
- Confirmar que el segundo `live` del mismo DJ no se inserta.

Si algo de la fase 6 falla por un cruce de carpetas, se arregla en la carpeta del dueño, no reescribiendo el contrato.
