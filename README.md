# 📊 Crypto-Pulse Risk

*[Read in English](README.en.md)*

Sistema experto de análisis de riesgo cripto con **razonamiento explicable**: cada
veredicto viene acompañado de una "Caja de Cristal" que detalla, paso a paso, qué
señales se detectaron en el texto y cómo se llegó al resultado — nada de caja negra.

El proyecto existe en dos formas:

- **[`extension/`](extension/)** — una extensión de navegador (Manifest V3, JavaScript
  puro, sin backend) que analiza el contenido de la pestaña activa directamente:
  páginas, noticias y whitepapers en PDF. **Es la versión activa y recomendada.**
- **[`app.py`](app.py) + [`crypto_riesgos.py`](crypto_riesgos.py)** — el prototipo
  original en Streamlit/Python, con el motor de reglas construido sobre
  [`experta`](https://github.com/nilp0inter/experta). Se conserva como referencia
  histórica y como forma de verificar que el motor de la extensión reproduce fielmente
  su comportamiento.

> ⚠️ **Aviso**: esta herramienta es un apoyo educativo/informativo basado en
> coincidencia de palabras clave, no asesoramiento financiero ni un sustituto del
> análisis (DYOR) antes de invertir.

---

## Índice

- [¿Qué hace?](#qué-hace)
- [Extensión de navegador](#extensión-de-navegador)
  - [Características](#características)
  - [Instalación](#instalación-modo-desarrollador)
  - [Estructura](#estructura-del-código)
  - [Cómo funciona el motor de reglas](#cómo-funciona-el-motor-de-reglas)
  - [Tests](#tests)
  - [Limitaciones conocidas](#limitaciones-conocidas)
- [Prototipo original (Streamlit)](#prototipo-original-streamlit)
- [Librerías de terceros vendorizadas](#librerías-de-terceros-vendorizadas)
- [Licencia](#licencia)

---

## ¿Qué hace?

Dos modos de análisis, cada uno con su propio motor de reglas y panel de pesos
configurable ("Panel de Experto"):

| Modo                    | Analiza                                                    | Veredicto                          |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------ |
| 🆕 **Nuevo Proyecto**    | La carta blanca (whitepaper) de un token/proyecto nuevo: opacidad del equipo, falta de auditoría, volatilidad reportada. | ✅ ACEPTABLE · ⚠️ PRECAUCIÓN · 🛑 DENEGADO |
| 📈 **Noticia de Mercado** | Una noticia sobre una criptomoneda ya existente: riesgo regulatorio, incidentes de seguridad, sentimiento de mercado. | 🟢 INVERTIR · 🟡 MANTENER · 🔴 VENDER |

El modo se sugiere automáticamente según el contenido detectado (con toggle manual
siempre disponible), y cada resultado incluye la **bitácora de razonamiento**: una
lista explícita de qué se encontró (o no) en cada categoría, para que "no hay señal"
nunca se confunda visualmente con "todo está bien".

## Extensión de navegador

### Características

- **Detección automática de contenido** en la pestaña activa: texto de la página, un
  PDF embebido (incluso dentro del visor nativo del navegador, vía
  `webNavigation.getAllFrames`, y con varios métodos de fallback para visores JS como
  "PDF Embedder"), o un PDF cargado directamente.
- **Extracción real de texto de PDF** con [pdf.js](https://mozilla.github.io/pdf.js/)
  vendorizado localmente — no depende de copiar/pegar a mano.
- **OCR de reserva** ([Tesseract.js](https://tesseract.projectnaptha.com/), bilingüe
  inglés/español) para PDFs cuya fuente no incluye tabla `ToUnicode` (frecuente en
  documentos exportados desde herramientas de diseño): en esos casos el texto extraído
  es irrecuperable por software normal, y la única vía es renderizar cada página como
  imagen y reconocer el texto visualmente. Es una acción explícita del usuario (nunca
  automática, porque es notablemente más lenta), con progreso visible por página.
- **Vocabulario bilingüe** (español + inglés) en ambos motores, incluyendo nombres
  reales de auditoras de contratos inteligentes (CertiK, Hacken, PeckShield...).
- **Puntuación por conteo** (no "primera coincidencia gana") en el motor de mercado,
  para que una única palabra aislada en un texto largo no dispare el riesgo máximo.
- **Caché por pestaña** entre aperturas del popup: como un popup de extensión se
  destruye por completo al cerrarse, se guarda el texto ya resuelto (evitando repetir
  una extracción de PDF, y sobre todo un OCR de varios segundos por página) al reabrir
  sobre la misma pestaña. Botón 🔄 para forzar una relectura real.
- **Sin backend, sin telemetría, sin llamadas de red propias**: todas las
  dependencias (pdf.js, Tesseract.js y sus datos de idioma) están vendorizadas
  localmente dentro de la extensión. La única red que toca la extensión es la
  descarga del propio PDF que el usuario está viendo.
- Permisos de host **opcionales y bajo demanda** (`chrome.permissions.request`) solo
  cuando hace falta descargar un PDF de un origen distinto al de la página.

### Instalación (modo desarrollador)

Todavía no está publicada en ninguna tienda de extensiones, así que se instala en
"modo desarrollador" — es igual de rápido, solo un par de clics más.

**0. Consigue el código:**

```bash
git clone https://github.com/AndresLapSol/crypto-pulse-risk.git
```

(o, si no usas git, botón verde "Code" → "Download ZIP" en GitHub y descomprímelo).
No requiere `npm install` ni proceso de build: es JavaScript vanilla cargado como
módulos ES nativos directamente por el navegador.

**Chrome / Edge / Brave / Opera:**

1. Ve a `chrome://extensions` (o el equivalente del navegador).
2. Activa "Modo de desarrollador" (arriba a la derecha).
3. "Cargar descomprimida" → selecciona la carpeta `extension/` dentro de lo que
   acabas de clonar/descomprimir.
4. El icono 📊 aparece en la barra de herramientas — ábrelo sobre cualquier página o
   PDF para analizarlo.

**Firefox (≥ 109):**

1. Ve a `about:debugging#/runtime/this-firefox`.
2. "Cargar complemento temporal…" → selecciona `extension/manifest.json`.

> En Firefox, el complemento temporal se desinstala solo al cerrar el navegador
> (limitación de Firefox para extensiones sin firmar) — hay que repetir el paso
> anterior en cada sesión. En Chrome/Edge/Brave/Opera es permanente hasta que la
> quites tú.

### Estructura del código

```
extension/
├── manifest.json              Manifest V3
├── package.json                Solo para node --test (sin dependencias npm)
├── src/
│   ├── lib/
│   │   ├── risk-engine.js      Motor "Nuevo Proyecto" (port fiel de crypto_riesgos.py)
│   │   ├── market-engine.js    Motor "Noticia de Mercado"
│   │   ├── mode-detector.js    Heurística de detección automática de modo
│   │   ├── pdf-extractor.js    Extracción de texto real de PDF (pdf.js)
│   │   ├── ocr-extractor.js    Fallback de OCR (Tesseract.js)
│   │   ├── text-legibility.js  Heurística: ¿el texto extraído es legible o basura?
│   │   └── browser-api.js      Shim cross-browser chrome.* / browser.*
│   ├── content/
│   │   ├── extract-text.js     Extrae el texto "de artículo" de una página
│   │   └── find-pdf-url.js     Localiza la URL de un PDF embebido en el DOM
│   └── popup/
│       ├── popup.html
│       ├── popup.css
│       └── popup.js            Orquestación: UI, extracción, caché, análisis
├── vendor/
│   ├── pdfjs/                  pdf.js vendorizado (ver su propio README)
│   └── tesseract/              Tesseract.js + datos de idioma (ver su propio README)
├── tests/                      node --test (ver tests/README.md)
├── tools/generate-icons.ps1    Genera los iconos PNG (no se empaqueta)
└── icons/
```

### Cómo funciona el motor de reglas

Ambos motores son **deliberadamente simples y auditables**: coincidencia de
palabras/frases clave por categoría y severidad (alta/media/baja), combinadas en una
media ponderada por los pesos del Panel de Experto. No hay modelo de lenguaje ni caja
negra — es la base de la propia "Caja de Cristal": cualquiera puede leer el código y
saber exactamente por qué se llegó a un veredicto.

El motor "Nuevo Proyecto" es un port 1:1 del motor Python original
(`crypto_riesgos.py`, construido con `experta`), conservando intencionadamente sus
peculiaridades (truncamiento en vez de redondeo, coincidencia por substring, prioridad
"primera categoría que matchea gana"). El vocabulario sí se amplió respecto al
original para cubrir lenguaje real de whitepapers (bilingüe, nombres de auditoras
reales, etc.) — los detalles de cada ampliación están documentados en los comentarios
de cabecera de [`risk-engine.js`](extension/src/lib/risk-engine.js).

El motor "Noticia de Mercado" es una extensión posterior con un enfoque distinto
(puntuación por conteo de coincidencias en vez de "la primera gana"), pensado para
textos largos como artículos o PDFs completos, donde una sola palabra aislada no debe
disparar el riesgo máximo.

### Tests

```bash
cd extension
npm test
```

Ver [`tests/README.md`](extension/tests/README.md) para el detalle de qué cubre cada
archivo y qué partes (las que dependen de APIs de navegador) se verifican manualmente
en su lugar.

### Limitaciones conocidas

- **Basado en palabras clave, no en comprensión del lenguaje**: puede haber falsos
  positivos/negativos ante frases inusuales, negaciones o ironía. Varios de estos
  casos están documentados (y corregidos donde se detectaron) directamente en los
  comentarios del código y en los tests.
- La detección automática de modo es una heurística por conteo de palabras; el
  toggle manual siempre está disponible si se equivoca.
- El OCR es notablemente más lento (varios segundos por página) y está limitado a
  15 páginas por documento.
- Solo analiza texto: no interpreta gráficos, tablas complejas ni imágenes.
- No sustituye asesoramiento financiero profesional.

## Prototipo original (Streamlit)

Versión Python de referencia, con el motor de reglas construido como sistema experto
sobre `experta`. Sirve como especificación original y como forma de contrastar que el
motor JS de la extensión reproduce el mismo comportamiento.

```bash
python -m venv .venv
.venv\Scripts\activate        # Windows
pip install -r requirements.txt
streamlit run app.py
```

## Librerías de terceros vendorizadas

La extensión no tiene dependencias npm ni de red: vendoriza localmente todo lo que
necesita, cada una con su propio `README.md`/`LICENSE` dentro de `extension/vendor/`:

| Librería | Versión | Uso | Licencia |
| --- | --- | --- | --- |
| [pdf.js](https://mozilla.github.io/pdf.js/) | 6.2.108 (legacy) | Extracción de texto y renderizado de páginas de PDF | Apache-2.0 |
| [Tesseract.js](https://tesseract.projectnaptha.com/) | 7.0.0 (core 6.1.2, `simd-lstm`) | OCR de reserva para PDFs con fuente sin `ToUnicode` | Apache-2.0 |
| [tessdata_fast](https://github.com/naptha/tessdata) | 4.0.0 | Datos de idioma inglés/español para Tesseract.js | Apache-2.0 |

El prototipo Python usa [Streamlit](https://streamlit.io/) y
[`experta`](https://github.com/nilp0inter/experta) (ver [`requirements.txt`](requirements.txt)).

## Licencia

Código propio bajo licencia [GPL-3.0](LICENSE): cualquiera puede usar, copiar y
modificar este proyecto, pero toda redistribución (igual o modificada) debe
conservar la atribución original y publicarse también en abierto bajo GPL-3.0 — no
puede convertirse en software propietario cerrado.

Las librerías vendorizadas en `extension/vendor/` (pdf.js, Tesseract.js,
tessdata_fast) conservan su propia licencia Apache-2.0 — ver el `LICENSE`/`README.md`
de cada una dentro de su carpeta. Apache-2.0 es compatible con GPL-3.0 (se puede
combinar sin conflicto, ver la [lista de compatibilidad de la FSF](https://www.gnu.org/licenses/license-list.html#apache2)).

