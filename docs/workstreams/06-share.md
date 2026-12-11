# 06 — Compartir

Rama: `ws/06-share`. Worktree: `/home/al3x/Projects/SubSync-ws-06`.

Lee [../AGENTS.md](../AGENTS.md) y la mención a compartir en [../00-product.md](../00-product.md).

## Archivos

Solo `src/components/share/**`.

Exporta este componente cliente:

```tsx
export function ShareSession(props: { sessionId: string; title: string }): JSX.Element
```

La URL es `${window.location.origin}/session/${sessionId}`. En el server render, no leas `window`: muestra la ruta relativa hasta que monte.

UI, en español:

- La URL en texto, seleccionable.
- Botón Copiar.
- QR generado con el paquete `qrcode` (canvas o data URL). Tamaño legible en un teléfono, unos 240 px.
- Botón Compartir que llama `navigator.share({ title, url })` cuando existe. Si no existe, el botón no se muestra.

No navegues, no crees sesiones y no importes la cabina. La cabina te importa a ti.

## Aceptación

- El QR decodifica a la URL de esa sesión.
- Copiar escribe esa URL en el portapapeles.
- El diff no sale de `src/components/share/**`.

Commit: `Add session link and QR sharing`.
