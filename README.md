# Reductor de fotos y vídeos (web)

App web instalable que reduce fotos y vídeos dentro del navegador. Los archivos nunca se suben a ningún servidor.

- `src/app.html`: la app (sin cifrar). No se publica.
- `src/shell.html`, `src/sw.js`, `src/static/`: pantalla del código, modo sin conexión e iconos.
- `docs/`: lo que publica GitHub Pages. `docs/index.html` lleva la app **cifrada** (AES-GCM, clave derivada con PBKDF2, 600.000 iteraciones): sin el código no se puede ver.

Para cambiar el código de acceso: `python3 tools/build.py NUEVO_CODIGO` y subir `docs/`.
