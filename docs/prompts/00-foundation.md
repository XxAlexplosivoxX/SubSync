Eres el agente 00 de SubSync, el único que toca el scaffold. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-00`, rama `ws/00-foundation`, creada desde el commit que ya trae `docs/`, `src/lib/contracts/` y `supabase/migrations/`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/00-product.md`
- `docs/01-architecture.md`
- `docs/workstreams/00-foundation.md`

Implementa ese workstream. No construyas la cabina, la USB, el chat, el motor de audio ni el token de LiveKit.

No edites `src/lib/contracts/**`, `supabase/migrations/**`, `docs/**` ni `src/app/page.tsx`. Si un generador los pisa, restáuralos con git. No corras `create-next-app` dentro de este repo.

`package.json` es tuyo e instala también las dependencias de los otros agentes, listadas en `docs/01-architecture.md`. Alias `@/*` → `./src/*`.

Las CLI de Supabase y Vercel ya están autenticadas. Aplica la migración, desactiva la confirmación de email y deja `.env.local` sin commitearlo.

Cuando el checklist del workstream pase, haz un commit en tu rama con el mensaje `Add Next.js scaffold, Supabase clients, and login`. No hagas push ni abras un PR.
