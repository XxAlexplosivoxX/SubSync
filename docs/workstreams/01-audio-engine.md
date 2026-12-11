# 01 — Motor de audio

Rama: `ws/01-audio-engine`. Worktree: `/home/al3x/Projects/SubSync-ws-01`.

Lee [../AGENTS.md](../AGENTS.md) y [../04-audio-engine.md](../04-audio-engine.md). Implementa ese documento tal cual. El tipo `MixerEngine` está en `@/lib/contracts`. No lo cambies.

## Archivos

- `src/lib/audio/sync.ts` — funciones puras del doc, más `positiveMod` no exportada o exportada, como prefieras.
- `src/lib/audio/sync.test.ts` — pruebas de `resolveMaster`, `slavePlaybackRate`, `quantizeToBeat` y `alignedBufferPosition` sin Web Audio. Usa el runner que ya esté en el scaffold (`node:test` o el que añada el agente 00). Si no hay runner y no puedes tocar `package.json`, un `node --experimental-strip-types` sobre un assert de node basta, o documenta el comando en un comentario al tope de `sync.test.ts`. No añadas dependencias.
- `src/lib/audio/engine.ts` — `createMixerEngine`.
- `src/app/dev/audio/page.tsx` — harness con dos `<input type="file">`.

## Aceptación

- Crossfader en 0 deja mudo el deck B (ganancia de crossfader 0) y al revés en 1.
- `sync()` con BPMs 100 y 120 deja el esclavo a `100/120` y la fase de downbeat alineada según `alignedBufferPosition`.
- Hay un solo `MediaStreamAudioDestinationNode`.
- `addCue` devuelve null en el noveno cue.
- El harness suena en el navegador sin Supabase y sin LiveKit.
- El diff no sale de `src/lib/audio/**` y `src/app/dev/audio/**`.

Commit: `Add the two-deck Web Audio mixer`.
