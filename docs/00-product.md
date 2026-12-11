# Producto

SubSync es una app web mobile-first. Un DJ crea una sesión, mezcla dos tracks en el teléfono y comparte la URL o un QR. Quien entra escucha la mezcla en vivo, ve qué suena y puede pedir canciones del USB de ese DJ.

La interfaz va en español, con tuteo. El código, las tablas y las rutas van en inglés.

## Roles

No hay roles globales. El rol depende de la sesión.

- El usuario autenticado que crea la sesión es el DJ de esa sesión.
- Quien entra después es público, aunque tenga cuenta.
- La misma persona puede ser DJ en su sesión y público en otra.
- Solo puede haber una sesión `live` por DJ.

## DJ

Tiene que iniciar sesión (email y contraseña).

- Mezcla dos decks a la vez. Cada deck tiene volumen, EQ low/mid/high y panorama.
- El master tiene volumen y el mismo EQ.
- Play, pause, cue points persistentes (máximo 8 por track) y loops persistentes cuantizados al beat.
- Beat sync: el deck master es el lado del crossfader (A si el valor es menor que 0.5, B si es mayor o igual) o un deck bloqueado a mano. El esclavo iguala el BPM con `playbackRate` y se alinea al downbeat. El pitch cambia con el tempo. No hay time-stretch que conserve el pitch.
- Comparte `https://<origen>/session/<id>` por QR o por el share sheet del sistema.
- Sube canciones a su USB. Del archivo se leen título, artista, álbum, portada y duración. BPM y tonalidad se sugieren y el DJ las confirma. El offset del downbeat lo marca escuchando el track. Esos tres campos son obligatorios.
- La notación Camelot se calcula; no se escribe a mano.
- Termina la sesión. Sale del listado global y el audio del público se corta.

## Público

Puede ver el listado global y escuchar sin cuenta.

- Entra por el listado o por la URL.
- Solo oye la mezcla. No descarga el audio del DJ.
- Pide tracks del USB de ese DJ. Otros usuarios autenticados votan. El DJ decide cuándo cargarlo.
- Manda reacciones y escribe en el chat. Esas tres acciones piden cuenta. Si no hay sesión, van a `/login?next=<ruta actual>`.

## Límites del demo

Pensado para el free tier, no para una sala grande.

- 100 MB de audio por DJ y 20 MB por archivo. El proyecto de Supabase tiene 1 GB de storage en total y rechaza archivos de más de 50 MB.
- Formatos: mp3, aac, m4a, ogg.
- LiveKit Cloud plan Build: 5.000 minutos WebRTC al mes y 100 conexiones concurrentes. Al pasarse, las conexiones nuevas fallan.
- El proyecto gratis de Supabase se pausa tras 7 días sin uso.
- Chat de 200 caracteres, como mucho un mensaje por segundo. Reacciones del set fijo, como mucho una cada 500 ms.
- Un oyente pulsa Escuchar antes de oír algo. El navegador no deja sonar audio solo.

## Fuera de este demo

Time-stretch con pitch fijo, grabación de la mezcla, moderación, varios DJs por sesión, streaming de video, y que el público mezcle.
