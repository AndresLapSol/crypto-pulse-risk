# tesseract.js (vendorizado)

Copia local de **tesseract.js** (motor de OCR para navegador, envuelve
Tesseract compilado a WebAssembly) y de los datos de idioma que necesita,
usada como *fallback* cuando un PDF tiene una capa de texto ilegible (fuente
con codificación no estándar / sin tabla ToUnicode — ver
`src/lib/ocr-extractor.js` para el detalle de cuándo se activa).

- Paquete: `tesseract.js` — Versión: `7.0.0`
  - Origen: `https://registry.npmjs.org/tesseract.js/-/tesseract.js-7.0.0.tgz`
  - Archivos: `dist/tesseract.esm.min.js` → `tesseract.esm.min.js`, `dist/worker.min.js` → `worker.min.js`
- Paquete: `tesseract.js-core` (binario WASM) — Versión: `6.1.2`
  - Origen: `https://registry.npmjs.org/tesseract.js-core/-/tesseract.js-core-6.1.2.tgz`
  - Variante `simd-lstm` (más rápida; requiere WASM SIMD, soportado por
    Chrome/Edge/Firefox recientes — coherente con el `strict_min_version`
    de Firefox ya declarado en el manifest).
  - Archivos: `tesseract-core-simd-lstm.wasm.js`, `tesseract-core-simd-lstm.wasm`
- Datos de idioma (`lang/`): `tessdata_fast` 4.0.0 de
  `https://github.com/naptha/tessdata` (el repositorio que usa tesseract.js
  por defecto), variante "fast" — buen equilibrio precisión/tamaño para uso
  en navegador. Incluye inglés (`eng.traineddata.gz`, ~1.9MB) y español
  (`spa.traineddata.gz`, ~1.1MB), los dos idiomas que soporta el resto de la
  extensión. Se sirven comprimidos (`.gz`); tesseract.js los descomprime él
  mismo al cargarlos, no hace falta descomprimirlos a mano.
- Licencia: Apache License 2.0 (mismo texto que `vendor/pdfjs/LICENSE`,
  ambos proyectos comparten licencia).

Todo funciona 100% local/offline — sin CDN, sin llamadas de red a terceros —
igual que `vendor/pdfjs/`. El OCR es lento (varios segundos por página) y
solo se usa como último recurso, nunca por defecto.

Para actualizar: descargar los tarballs de npm indicados arriba, extraer los
mismos archivos y sustituirlos manteniendo los nombres (referenciados por
ruta relativa desde `src/lib/ocr-extractor.js`). Para los datos de idioma,
descargar los `.traineddata.gz` de `naptha/tessdata` (rama `gh-pages`,
carpeta `4.0.0_fast/`) para el idioma que se quiera añadir/actualizar.
