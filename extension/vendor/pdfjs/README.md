# pdf.js (vendorizado)

Copia local, sin modificar, de la build ESM minificada de **pdf.js** (librería
oficial de Mozilla para leer PDFs en el navegador).

- Paquete: `pdfjs-dist`
- Versión: `6.2.108`
- Origen: `https://registry.npmjs.org/pdfjs-dist/-/pdfjs-dist-6.2.108.tgz`
- Archivos incluidos: `legacy/build/pdf.min.mjs` → `pdf.min.mjs`, `legacy/build/pdf.worker.min.mjs` → `pdf.worker.min.mjs`
  (build "legacy", no la moderna, para mantener compatibilidad con el mínimo de Firefox declarado en el manifest, `strict_min_version: 109.0`).
- Licencia: Apache License 2.0 (ver `LICENSE` en esta misma carpeta).

Se usa localmente (sin CDN) porque Manifest V3 prohíbe ejecutar código
remoto — todo el parseo de PDFs ocurre 100% offline, dentro de la propia
extensión, sin enviar el archivo a ningún servidor externo.

Para actualizar la versión: descargar el tarball de `pdfjs-dist` desde npm,
extraer `build/pdf.min.mjs` y `build/pdf.worker.min.mjs`, y sustituir estos
dos archivos manteniendo los mismos nombres (el código en
`src/lib/pdf-extractor.js` los referencia por ruta relativa).
