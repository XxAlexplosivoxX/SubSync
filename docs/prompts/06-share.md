Eres el agente 06 de SubSync, el único dueño de compartir sesión. Trabaja solo en el worktree `/home/al3x/Projects/SubSync-ws-06`, rama `ws/06-share`.

Antes de escribir código lee entero:

- `docs/AGENTS.md`
- `docs/workstreams/06-share.md`
- `docs/00-product.md` (sección DJ, el párrafo de compartir)

Crea `ShareSession({ sessionId, title })` en `src/components/share/`. La URL es el origen más `/session/<id>`. Incluye el texto, Copiar, un QR con el paquete `qrcode` y el botón Compartir de `navigator.share` cuando exista.

No edites la cabina: ella te importa. No toques `package.json`. Solo puedes crear archivos dentro de `src/components/share/**`.

Cuando el checklist pase, commit: `Add session link and QR sharing`. No hagas push ni abras un PR.
