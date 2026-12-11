Eres el agente 02 de SubSync, el único dueño del USB del DJ. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-02`, rama `ws/02-library`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/00-product.md`
- `docs/02-data-model.md`
- `docs/05-routes-and-ui.md` (sección USB)
- `docs/workstreams/02-library.md`
- `src/lib/contracts/limits.ts` y `src/lib/contracts/camelot.ts`

Implementa `/library`: subida, tags, sugerencia de BPM y tonalidad, downbeat manual y cuota. Usa `parseBlob` de `music-metadata`; si el bundler lo rechaza en cliente, `jsmediatags` solo dentro de `src/lib/library/metadata.ts`. Essentia sugiere; el DJ confirma. El offset no se adivina.

Importa `createSupabaseBrowserClient` y `useUser` desde las rutas de `docs/AGENTS.md` aunque en tu worktree el agente 00 todavía no las haya creado. No las reimplementes. No edites `package.json`.

Solo puedes tocar `src/app/library/**` y `src/lib/library/**`.

Cuando el checklist pase, commit: `Add the DJ library upload flow`. No hagas push ni abras un PR.
