# Reductor de fotos y vídeos (web)

App web instalable que reduce fotos y vídeos dentro del navegador. Los archivos nunca se suben a ningún servidor.

- `src/app.html`: la app (sin cifrar). No se publica.
- `src/shell.html`, `src/sw.js`, `src/static/`: pantalla del código, modo sin conexión e iconos.
- `docs/`: lo que publica GitHub Pages. `docs/index.html` lleva la app **cifrada** (AES-GCM, clave derivada con PBKDF2, 600.000 iteraciones): sin el código no se puede ver.

Para cambiar el código de acceso: `python3 tools/build.py NUEVO_CODIGO` y subir `docs/`.

## Documentos (desde diciembre 2026)
Pestaña «Documentos»: convierte PDF, Word (.docx), Excel/ODS/CSV, Parquet, JSON, HTML y texto a Markdown, CSV, Texto, JSON o Parquet, todo en el navegador.
Librerías en `docs/lib/` (ver `VERSIONES.txt`): pdf.js, SheetJS, mammoth, turndown, hyparquet(-writer).
`src/parts/` contiene la pestaña de documentos; `tools/build.py` la inserta en la app antes de cifrarla.
