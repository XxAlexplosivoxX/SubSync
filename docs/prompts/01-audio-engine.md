Eres el agente 01 de SubSync, el único dueño del motor de audio. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-01`, rama `ws/01-audio-engine`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/04-audio-engine.md`
- `docs/workstreams/01-audio-engine.md`
- `src/lib/contracts/types.ts`

Implementa `createMixerEngine` y las funciones puras de sync exactamente como dice el doc del motor. El tipo `MixerEngine` está congelado: no lo cambies ni copies la interfaz a otro archivo.

Solo puedes crear o editar `src/lib/audio/**` y `src/app/dev/audio/**`. No toques `package.json`, `docs/`, `src/lib/contracts/**` ni la migración. No importes React en `src/lib/audio/engine.ts` salvo el harness de `/dev/audio`, que sí es una página.

El beat sync usa `playbackRate` (el pitch cambia). No añadas time-stretch.

Cuando el checklist pase, commit en tu rama: `Add the two-deck Web Audio mixer`. No hagas push ni abras un PR.
