# Motor de audio

Módulo puro. No importa React ni Supabase. La UI vive en el agente 03. La emisión, en el 04.

`createMixerEngine(context?: AudioContext): MixerEngine` en `src/lib/audio/engine.ts`. El tipo `MixerEngine` está congelado en `@/lib/contracts`.

Las funciones de esta sección viven en `src/lib/audio/sync.ts` y se pueden probar sin Web Audio.

## Grafo

Por deck: `AudioBufferSourceNode` → lowshelf 180 Hz → peaking 1 kHz (Q 0.7) → highshelf 3.5 kHz → gain de canal → `StereoPannerNode` → gain de crossfader.

Los dos gains de crossfader entran a un sumador y de ahí: EQ master (mismos tres filtros) → gain master → se parte hacia `audioContext.destination` y hacia un único `MediaStreamAudioDestinationNode`.

`getMasterStream()` devuelve siempre el mismo `mediaStreamDestination.stream`. No crees otro nodo al publicar.

Crossfader de potencia constante. `value` 0 es todo A, 1 es todo B.

```ts
gainA = Math.cos(value * Math.PI / 2)
gainB = Math.sin(value * Math.PI / 2)
```

Esos gains se multiplican por el volumen del canal (0..1, default 0.8). Volumen master default 0.9. EQ en dB, rango de UI −12..+12, default 0. Pan −1..1, default 0.

## Transporte

Un solo `AudioBufferSourceNode` por deck. `seek`, `load`, `sync` y el loop paran el nodo anterior y arrancan otro en el offset nuevo. `playbackRate` sí se puede cambiar en caliente.

Posición mientras suena: `startOffset + (context.currentTime - startedAt) * playbackRate`. En pause, la posición queda congelada.

`resume()` crea el contexto si no existe y llama `context.resume()`. Hay que llamarlo dentro de un gesto (el primer control que toque el DJ).

`subscribe` emite un `MixerSnapshot` en cada cambio de control y, si algún deck suena, unas 10 veces por segundo. `getSnapshot()` no espera al tick.

`load` guarda `bpm`, `beatOffsetMs`, cues y loops del meta. Reemplaza lo que hubiera en ese deck y queda en pause en 0.

## Sync

```ts
export function resolveMaster(mode: SyncMaster, crossfader: number): DeckId {
  if (mode === "a" || mode === "b") return mode;
  return crossfader < 0.5 ? "a" : "b";
}

export function slavePlaybackRate(masterBpm: number, slaveBpm: number): number {
  if (!(masterBpm > 0) || !(slaveBpm > 0)) return 1;
  return Math.min(2, Math.max(0.5, masterBpm / slaveBpm));
}

export function quantizeToBeat(timeSec: number, bpm: number, beatOffsetMs: number): number {
  const beatSec = 60 / bpm;
  const offsetSec = beatOffsetMs / 1000;
  const index = Math.round((timeSec - offsetSec) / beatSec);
  return Math.max(0, offsetSec + index * beatSec);
}

export function alignedBufferPosition(input: {
  masterPositionSec: number;
  masterBpm: number;
  masterOffsetMs: number;
  slavePositionSec: number;
  slaveBpm: number;
  slaveOffsetMs: number;
}): number {
  const masterBeat = 60 / input.masterBpm;
  const slaveBeat = 60 / input.slaveBpm;
  const masterOffsetSec = input.masterOffsetMs / 1000;
  const slaveOffsetSec = input.slaveOffsetMs / 1000;
  const phase = positiveMod(input.masterPositionSec - masterOffsetSec, masterBeat) / masterBeat;
  const phasePos = slaveOffsetSec + phase * slaveBeat;
  const steps = Math.round((input.slavePositionSec - phasePos) / slaveBeat);
  let target = phasePos + steps * slaveBeat;
  if (target < 0) target += slaveBeat;
  return target;
}

function positiveMod(value: number, modulus: number): number {
  return ((value % modulus) + modulus) % modulus;
}
```

`sync()`:

1. Resuelve el master con `resolveMaster`.
2. Si falta track o BPM en alguno de los dos, no hace nada.
3. Pone `playbackRate` del esclavo a `slavePlaybackRate`.
4. Calcula `alignedBufferPosition` con las posiciones actuales (en tiempo de buffer, no de reloj de pared).
5. Si el target pasa de la duración, resta beats hasta entrar. Si sigue fuera, usa 0.
6. Seek del esclavo a ese punto. Si estaba sonando, sigue sonando.

El master no se mueve. El pitch del esclavo cambia porque `playbackRate` no conserva el tono. Eso es el comportamiento del demo.

`setSyncMaster("auto" | "a" | "b")` solo cambia el modo. No llama `sync()` solo. El botón Sync de la cabina llama `sync()`.

## Cues y loops

`addCue` usa la posición actual, id `crypto.randomUUID()`, y devuelve `null` si ya hay 8. `jumpToCue` hace seek y mantiene play/pause. `removeCue` no para el deck.

`setLoop` cuantiza `startSec` y `endSec` con `quantizeToBeat` antes de guardarlos. Si `enabled` y la posición pasa de `endSec`, seek a `startSec`. Un timer de unos 50 ms basta. El loop activo también se refleja en el snapshot.

La persistencia en `tracks.cues` y `tracks.loops` no es de este módulo. La cabina escribe la fila cuando el snapshot cambia.

## Harness

`src/app/dev/audio/page.tsx` carga dos archivos locales (input file, sin Supabase), muestra play/pause, crossfader, EQ mínimo y un botón Sync, y enseña `resolvedMaster` y los `playbackRate`. Sirve para aceptar el motor sin la cabina.

## iOS

El contexto nace en el gesto. No publiques ni oigas el master stream en la misma página del DJ: el monitoreo es `destination`. Safari necesita el botón Escuchar del público, y eso lo implementa el agente 05, no este.
