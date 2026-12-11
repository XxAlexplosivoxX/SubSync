# 02 — USB

Rama: `ws/02-library`. Worktree: `/home/al3x/Projects/SubSync-ws-02`.

Lee [../AGENTS.md](../AGENTS.md), [../00-product.md](../00-product.md), [../02-data-model.md](../02-data-model.md) y la sección USB de [../05-routes-and-ui.md](../05-routes-and-ui.md).

## Archivos

- `src/lib/library/metadata.ts` — tags y portada.
- `src/lib/library/analyze.ts` — `suggestBpmAndKey(samples: Float32Array, sampleRate: number): Promise<{ bpm: number | null; musicalKey: string | null }>`.
- `src/app/library/page.tsx` y componentes bajo `src/app/library/**` o `src/lib/library/**` si hace falta partir la pantalla.

Usa `createSupabaseBrowserClient` y `useUser` con las firmas de AGENTS.md. Si en tu worktree aún no existen, importa esas rutas igual.

## Reglas

- Cuota y MIME desde `@/lib/contracts`. No copies el número 100 MB.
- `musical_key` guardada con `canonicalKey`. Tonalidad elegida en un `<select>` de `keysByCamelot()`.
- BPM sugerido se redondea a 2 decimales. El DJ puede corregirlo. Insert solo con BPM > 0, clave canónica y downbeat marcado (el valor 0 ms es válido).
- Id del track: `crypto.randomUUID()` antes del upload. Path `{userId}/{trackId}.{ext}`.
- Portada al bucket `covers` solo si el archivo trae imagen y pesa como mucho `MAX_COVER_BYTES`.
- Si el insert falla por la cuota, enseña que el USB está lleno y borra los objetos que hayas alcanzado a subir.
- Essentia solo mira los primeros `ANALYSIS_MAX_SECONDS`. Un fallo del WASM deja los campos vacíos; la subida manual sigue disponible.
- Textos en español. Sin librería de componentes.

## Aceptación

- Un mp3 con tags rellena título, artista, álbum y portada, y el DJ confirma BPM, tonalidad y downbeat.
- Un archivo de 21 MB no llega a Storage.
- La lista muestra Camelot vía `trackFromRow`, no un cálculo paralelo.
- El diff no sale de `src/app/library/**` y `src/lib/library/**`.

Commit: `Add the DJ library upload flow`.
