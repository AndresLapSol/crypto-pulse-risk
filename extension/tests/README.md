# Tests

Pruebas del **test runner nativo de Node** (`node:test`, sin dependencias externas) para
la lógica pura de la extensión — los motores de reglas y sus heurísticas de apoyo.

## Ejecutar

Requiere Node.js ≥ 18.

```bash
cd extension
npm test
# equivalente a: node --test tests/
```

## Qué cubre cada archivo

| Archivo                      | Qué prueba                                                              |
| ----------------------------- | ------------------------------------------------------------------------ |
| `risk-engine.test.js`         | Motor "Nuevo Proyecto" (`src/lib/risk-engine.js`): paridad con el prototipo Python original, truncamiento, extracción de volatilidad, vocabulario bilingüe, bugs reales encontrados con whitepapers reales. |
| `market-engine.test.js`       | Motor "Noticia de Mercado" (`src/lib/market-engine.js`): puntuación por conteo, colisiones de substring, vocabulario bilingüe. |
| `mode-detector.test.js`       | Heurística de detección automática de modo (`src/lib/mode-detector.js`). |
| `text-legibility.test.js`     | Heurística de densidad de letras para detectar texto de PDF ilegible (`src/lib/text-legibility.js`), incluyendo un fragmento real de un PDF con fuente sin tabla ToUnicode. |

## Qué NO cubren estos tests (y por qué)

`pdf-extractor.js` y `ocr-extractor.js` dependen de APIs solo disponibles en un navegador
(`Worker`, `OffscreenCanvas`, `fetch` de recursos `chrome-extension://`...), así que no son
ejecutables con `node --test`. Se verifican manualmente:

1. Cargar la extensión sin empaquetar (ver el README principal del repositorio).
2. Probar sobre un PDF real embebido en una página (p. ej. un whitepaper en
   [whitepaper.io](https://whitepaper.io)) y comprobar que el texto extraído tiene sentido.
3. Si el PDF usa una fuente sin tabla ToUnicode (texto extraído ilegible, símbolos sin
   relación con palabras reales), comprobar que aparece el aviso de OCR y que "🔍 Intentar
   con OCR" produce texto legible.
4. Revisar la consola del popup (clic derecho sobre el icono → Inspeccionar) en busca de
   errores inesperados.

Los content scripts (`src/content/*.js`) tampoco se cubren aquí por el mismo motivo
(dependen del DOM de una página real): se verifican probando sobre sitios con PDFs
embebidos de formas distintas (`<embed>`, `<iframe>`, visores JS tipo "PDF Embedder").
