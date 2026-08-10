// Crypto-Pulse Risk
// Copyright (C) 2026 Andrés Lapuente Sola
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

// popup.js
import { analizarNoticia, normalizarPesos } from '../lib/risk-engine.js';
import { analizarNoticiaMercado, normalizarPesosMercado } from '../lib/market-engine.js';
import { detectarModo } from '../lib/mode-detector.js';
import { pareceTextoLegible } from '../lib/text-legibility.js';
import { api } from '../lib/browser-api.js';

// Los módulos de PDF (pdf.js, ~1.8MB) y OCR (tesseract.js, ~10MB) se
// importan de forma PEREZOSA con import() dinámico, solo cuando realmente
// hacen falta — nunca al abrir el popup. Esto es a la vez una optimización
// (no cargar ~12MB en páginas sin PDF, y no cargar tesseract salvo que la
// capa de texto del PDF resulte ilegible) y una salvaguarda: si algo falla
// al cargar cualquiera de los dos, el resto de la extensión sigue
// funcionando con normalidad en vez de romperse entera.
let moduloPdfPromise = null;
let workerPdfConfigurado = false;
function cargarModuloPdf() {
  if (!moduloPdfPromise) {
    moduloPdfPromise = import('../lib/pdf-extractor.js').catch((err) => {
      console.error('[Crypto-Pulse] No se pudo cargar el módulo de PDF (pdf.js):', err);
      return null;
    });
  }
  return moduloPdfPromise;
}

let moduloOcrPromise = null;
function cargarModuloOcr() {
  if (!moduloOcrPromise) {
    moduloOcrPromise = import('../lib/ocr-extractor.js').catch((err) => {
      console.error('[Crypto-Pulse] No se pudo cargar el módulo de OCR (tesseract.js):', err);
      return null;
    });
  }
  return moduloOcrPromise;
}

const MAX_CHARS_EXTRAIDOS = 20000;
const REGEX_URL_PDF = /\.pdf(\?|#|$)/i;
const MENSAJE_SIN_RESULTADO = 'ℹ️ El sistema no ha detectado palabras clave de riesgo en el texto proporcionado.';

// --- Referencias DOM comunes -------------------------------------------
const btnModoProyecto = document.getElementById('btn-modo-proyecto');
const btnModoMercado = document.getElementById('btn-modo-mercado');
const avisoModoAuto = document.getElementById('aviso-modo-auto');
const subtituloModo = document.getElementById('subtitulo-modo');

const panelExpertoProyecto = document.getElementById('panel-experto-proyecto');
const panelExpertoMercado = document.getElementById('panel-experto-mercado');
const infoContenido = document.getElementById('info-contenido');

const textoInput = document.getElementById('texto-input');
const estadoFuente = document.getElementById('estado-fuente');
const btnReintentar = document.getElementById('btn-reintentar');
const avisoPdfPermiso = document.getElementById('aviso-pdf-permiso');
const textoPdfPermiso = document.getElementById('texto-pdf-permiso');
const btnPermitirPdf = document.getElementById('btn-permitir-pdf');
const avisoOcrPendiente = document.getElementById('aviso-ocr-pendiente');
const textoOcrPendiente = document.getElementById('texto-ocr-pendiente');
const btnIntentarOcr = document.getElementById('btn-intentar-ocr');
const btnAnalizar = document.getElementById('btn-analizar');
const estadoCarga = document.getElementById('estado-carga');

const resultadoSection = document.getElementById('resultado');
const sinResultado = document.getElementById('sin-resultado');
const tituloResultado = document.getElementById('titulo-resultado');
const porcentajeTotalEl = document.getElementById('porcentaje-total');
const barraTotal = document.getElementById('barra-total');
const veredictoEl = document.getElementById('veredicto');
const bitacoraList = document.getElementById('bitacora-list');

// --- Sliders: modo "Nuevo Proyecto" -------------------------------------
const slidersProyecto = {
  equipo: document.getElementById('slider-equipo'),
  seguridad: document.getElementById('slider-seguridad'),
  mercado: document.getElementById('slider-mercado'),
};
const outputsProyecto = {
  equipo: document.getElementById('val-equipo'),
  seguridad: document.getElementById('val-seguridad'),
  mercado: document.getElementById('val-mercado'),
};

// --- Sliders: modo "Noticia de Mercado" ---------------------------------
const slidersMercado = {
  regulatorio: document.getElementById('slider-regulatorio'),
  seguridad: document.getElementById('slider-seguridad-mercado'),
  sentimiento: document.getElementById('slider-sentimiento'),
};
const outputsMercado = {
  regulatorio: document.getElementById('val-regulatorio'),
  seguridad: document.getElementById('val-seguridad-mercado'),
  sentimiento: document.getElementById('val-sentimiento'),
};

// --- Configuración por modo: une motor + UI en un solo lugar -----------
const MODOS = {
  proyecto: {
    nombreCorto: 'Nuevo Proyecto',
    subtitulo: 'Analista de Riesgo Cripto Transparente',
    tituloResultado: 'Resultado Global',
    sliders: slidersProyecto,
    outputs: outputsProyecto,
    defaults: { equipo: 40, seguridad: 40, mercado: 20 },
    storageKey: 'pesosProyecto',
    columnas: [
      { titulo: '👤 Equipo', campo: 'riesgo_equipo' },
      { titulo: '🛡️ Seguridad', campo: 'riesgo_seguridad' },
      { titulo: '📉 Mercado', campo: 'riesgo_mercado' },
    ],
    normalizarPesos: (p) => normalizarPesos(p.equipo, p.seguridad, p.mercado),
    analizar: analizarNoticia,
    mensajeSinResultado: 'ℹ️ No se detectaron señales de riesgo ni de transparencia en el texto. Es habitual en whitepapers oficiales pulidos: rara vez admiten ser anónimos o no auditados, y si no citan una auditora conocida tampoco hay señal explícita que detectar. Revisa manualmente si el equipo y la auditoría están documentados.',
    infoHtml: `
      <dl>
        <dt>👤 Equipo</dt>
        <dd>Cuánto oculta su identidad el equipo fundador. Público/transparente = bajo; pseudónimo/poco conocido = medio; anónimo/oculto = alto.</dd>
        <dt>🛡️ Seguridad</dt>
        <dd>Falta de revisión técnica del código. Auditado/código seguro = bajo; revisión parcial/en proceso = medio; sin auditoría = alto.</dd>
        <dt>📉 Mercado</dt>
        <dd>Volatilidad de precio mencionada en el texto: a mayor volatilidad reportada, mayor riesgo.</dd>
      </dl>
      <p class="info-umbrales">El % total es la media de las 3 categorías ponderada por los pesos del Panel de Experto. ≥75% → 🛑 DENEGADO · ≥40% → ⚠️ PRECAUCIÓN · &lt;40% → ✅ ACEPTABLE.</p>
    `,
  },
  mercado: {
    nombreCorto: 'Noticia de Mercado',
    subtitulo: 'Consejo de Inversión sobre Criptomonedas Existentes',
    tituloResultado: 'Riesgo de Caída',
    sliders: slidersMercado,
    outputs: outputsMercado,
    defaults: { regulatorio: 30, seguridad: 30, sentimiento: 40 },
    storageKey: 'pesosMercado',
    columnas: [
      { titulo: '⚖️ Regulatorio', campo: 'riesgo_regulatorio' },
      { titulo: '🛡️ Seguridad', campo: 'riesgo_seguridad' },
      { titulo: '💹 Sentimiento', campo: 'riesgo_sentimiento' },
    ],
    normalizarPesos: (p) => normalizarPesosMercado(p.regulatorio, p.seguridad, p.sentimiento),
    analizar: analizarNoticiaMercado,
    mensajeSinResultado: 'ℹ️ No se detectaron señales regulatorias, de seguridad ni de sentimiento de mercado en el texto proporcionado.',
    infoHtml: `
      <dl>
        <dt>⚖️ Regulatorio</dt>
        <dd>Señales legales sobre la moneda. Aprobación/marco legal claro = bajo; incertidumbre regulatoria = medio; demandas/prohibiciones/sanciones = alto.</dd>
        <dt>🛡️ Seguridad</dt>
        <dd>Incidentes de seguridad del ecosistema (exchange, protocolo...). Sin incidentes = bajo; vulnerabilidad detectada = medio; hackeo/exploit = alto.</dd>
        <dt>💹 Sentimiento</dt>
        <dd>Tono de mercado detectado en el texto. Alzas/adopción = bajo; corrección/incertidumbre = medio; caídas/pánico vendedor = alto.</dd>
      </dl>
      <p class="info-umbrales">Cada categoría promedia TODAS las señales distintas encontradas (no solo la primera), para que una única palabra aislada en un texto largo no dispare el máximo. El % total es la media ponderada por los pesos del Panel de Experto. ≥75% → 🔴 VENDER · ≥40% → 🟡 MANTENER · &lt;40% → 🟢 INVERTIR.</p>
    `,
  },
};

// Estilo (color/icono) según el estado devuelto por cualquiera de los dos motores.
const ESTILO_ESTADO = {
  DENEGADO: { clase: 'rojo', icono: '🛑' },
  'PRECAUCIÓN': { clase: 'amarillo', icono: '⚠️' },
  ACEPTABLE: { clase: 'verde', icono: '✅' },
  VENDER: { clase: 'rojo', icono: '🔴' },
  MANTENER: { clase: 'amarillo', icono: '🟡' },
  INVERTIR: { clase: 'verde', icono: '🟢' },
};

let modoActual = 'proyecto';
let pdfPendiente = null; // { url, origen } de un PDF cross-origin detectado sin permiso todavía
let ocrPendiente = null; // { bytes: ArrayBuffer, paginas } de un PDF con texto ilegible, listo para reintentar con OCR

// El popup de una extensión MV3 se DESTRUYE por completo al cerrarse (no es
// una pestaña ni un service worker persistente) — al reabrirlo se vuelve a
// ejecutar init() desde cero, así que sin esto había que releer la página
// (o, peor, repetir el OCR de varios segundos por página) cada vez que se
// abría el icono, aunque fuera sobre la misma pestaña de antes. Se cachea el
// texto YA RESUELTO (el resultado final, sea de innerText, PDF u OCR) por
// pestaña, en storage.session si el navegador lo soporta (se borra solo al
// cerrar el navegador; Chrome ≥102) o si no en storage.local como fallback
// (Firefox <115 no tiene storage.session todavía). El botón 🔄 sigue
// forzando una relectura real, ignorando la caché.
const PREFIJO_CACHE_TEXTO = 'cacheTexto_';
let tabActivaId; // se fija en obtenerTextoParaAnalisis(); usado para guardar en caché tras un OCR/permiso concedido
let tabActivaUrl;

function almacenCache() {
  return api.storage.session || api.storage.local;
}

async function leerCacheTexto(tabId) {
  if (tabId === undefined) return null;
  try {
    const clave = PREFIJO_CACHE_TEXTO + tabId;
    const datos = await almacenCache().get(clave);
    return datos[clave] || null;
  } catch (err) {
    console.warn('[Crypto-Pulse] No se pudo leer la caché de texto:', err);
    return null;
  }
}

async function guardarCacheTexto(tabId, url, texto, esPdf) {
  if (tabId === undefined || !url || !texto) return;
  try {
    const clave = PREFIJO_CACHE_TEXTO + tabId;
    await almacenCache().set({ [clave]: { url, texto, esPdf, ts: Date.now() } });
  } catch (err) {
    console.warn('[Crypto-Pulse] No se pudo guardar la caché de texto:', err);
  }
}

async function init() {
  // 1) Enganchar TODOS los listeners primero y de forma síncrona, antes de
  // cualquier await. Así, aunque algo falle más abajo (carga de pesos,
  // extracción de texto, pdf.js...), los botones siempre responden.
  Object.entries(MODOS).forEach(([, cfg]) => {
    Object.keys(cfg.sliders).forEach((clave) => {
      cfg.sliders[clave].addEventListener('input', () => {
        sincronizarEtiquetas(cfg);
        guardarPesos(cfg);
      });
    });
  });
  btnModoProyecto.addEventListener('click', () => cambiarModoManual('proyecto'));
  btnModoMercado.addEventListener('click', () => cambiarModoManual('mercado'));
  btnAnalizar.addEventListener('click', () => ejecutarAnalisis());
  btnPermitirPdf.addEventListener('click', () => solicitarPermisoYReintentarPdf());
  btnIntentarOcr.addEventListener('click', () => intentarOcr());
  btnReintentar.addEventListener('click', () => detectarYAnalizarPestanaActiva({ forzar: true }));
  aplicarModoUI('proyecto');

  // 2) Cargar pesos guardados (no crítico: si storage falla, se quedan los
  // valores por defecto de los sliders en el HTML).
  try {
    await cargarPesos('proyecto');
    await cargarPesos('mercado');
  } catch (err) {
    console.error('[Crypto-Pulse] Error cargando pesos guardados:', err);
  }

  // 3) Extracción automática de la pestaña activa (tampoco crítica: si
  // falla, el usuario siempre puede pegar texto a mano, o pulsar 🔄 para
  // reintentar sin tener que cerrar y reabrir el popup — p. ej. si el
  // visor de PDF de la pestaña todavía estaba cargando en el primer intento).
  await detectarYAnalizarPestanaActiva();
}

async function detectarYAnalizarPestanaActiva({ forzar = false } = {}) {
  try {
    if (!forzar) {
      const [tab] = await api.tabs.query({ active: true, currentWindow: true });
      const cache = tab?.id !== undefined ? await leerCacheTexto(tab.id) : null;
      // Solo se reutiliza si la pestaña sigue en la MISMA url que cuando se
      // guardó: si el usuario navegó a otra página desde entonces, la caché
      // queda simplemente ignorada (no se borra explícitamente al navegar,
      // pero al no coincidir la url nunca se usa).
      if (cache && cache.url === tab.url && cache.texto) {
        textoInput.value = cache.texto;
        mostrarEstadoFuente(
          cache.esPdf ? 'pdf' : 'texto',
          `${cache.esPdf ? '📄' : '🌐'} Recuperado del análisis anterior de esta pestaña (${cache.texto.length} caracteres). Pulsa 🔄 para releerla.`
        );
        await sugerirModoYAnalizar(cache.texto, cache.esPdf);
        return;
      }
    }

    const { texto, esPdf } = await obtenerTextoParaAnalisis();
    textoInput.value = texto;

    if (texto.trim()) {
      await sugerirModoYAnalizar(texto, esPdf);
      await guardarCacheTexto(tabActivaId, tabActivaUrl, texto, esPdf);
    }
  } catch (err) {
    console.error('[Crypto-Pulse] Error en la extracción automática:', err);
    mostrarEstadoFuente('error', '❌ Error inesperado leyendo la pestaña. Pega el texto manualmente.');
  }
}

/**
 * Decide el modo (Nuevo Proyecto / Noticia de Mercado) para un texto recién
 * extraído y lanza el análisis. Si el texto viene de un PDF, se asume
 * "Nuevo Proyecto" directamente sin mirar palabras clave: casi ningún PDF es
 * una "noticia de mercado" (esas son artículos HTML), y los whitepapers
 * reales mencionan de sobra términos como "mercado"/"trading"/"exchange" en
 * su contexto de negocio, lo que confundía al detector por conteo de
 * palabras y los clasificaba mal como noticia.
 */
async function sugerirModoYAnalizar(texto, esPdf) {
  const modoSugerido = esPdf ? 'proyecto' : detectarModo(texto);
  aplicarModoUI(modoSugerido);
  const motivo = esPdf ? '(es un PDF)' : '';
  avisoModoAuto.textContent = `🔎 Modo detectado automáticamente: ${MODOS[modoSugerido].nombreCorto} ${motivo}. Puedes cambiarlo arriba.`;
  avisoModoAuto.hidden = false;
  await ejecutarAnalisis();
}

/** Muestra el badge de estado de la fuente (buscando/pdf/texto/error). */
function mostrarEstadoFuente(clase, texto) {
  estadoFuente.className = `estado-fuente ${clase}`;
  estadoFuente.textContent = texto;
  estadoFuente.hidden = false;
}

async function cargarPesos(modo) {
  const cfg = MODOS[modo];
  const guardado = await api.storage.local.get({ [cfg.storageKey]: cfg.defaults });
  const pesos = guardado[cfg.storageKey];
  Object.keys(cfg.sliders).forEach((clave) => {
    cfg.sliders[clave].value = pesos[clave];
  });
  sincronizarEtiquetas(cfg);
}

function sincronizarEtiquetas(cfg) {
  Object.keys(cfg.sliders).forEach((clave) => {
    cfg.outputs[clave].textContent = cfg.sliders[clave].value;
  });
}

async function guardarPesos(cfg) {
  const valores = {};
  Object.keys(cfg.sliders).forEach((clave) => {
    valores[clave] = Number(cfg.sliders[clave].value);
  });
  await api.storage.local.set({ [cfg.storageKey]: valores });
}

function cambiarModoManual(modo) {
  avisoModoAuto.hidden = true;
  aplicarModoUI(modo);
  ejecutarAnalisis();
}

function aplicarModoUI(modo) {
  modoActual = modo;
  const cfg = MODOS[modo];

  btnModoProyecto.classList.toggle('activo', modo === 'proyecto');
  btnModoMercado.classList.toggle('activo', modo === 'mercado');
  panelExpertoProyecto.hidden = modo !== 'proyecto';
  panelExpertoMercado.hidden = modo !== 'mercado';

  subtituloModo.textContent = cfg.subtitulo;
  tituloResultado.textContent = cfg.tituloResultado;
  cfg.columnas.forEach((col, i) => {
    document.getElementById(`titulo-col-${i + 1}`).textContent = col.titulo;
  });
  infoContenido.innerHTML = cfg.infoHtml;
}

/**
 * Orquesta la extracción de texto de la pestaña activa, con 3 casos:
 *  1. La propia pestaña ES un PDF (tab.url termina en .pdf) -> parsear directamente.
 *  2. Página normal con un PDF embebido (whitepaper.io y similares) -> localizar
 *     su URL (por navegación real de frames y, si eso falla, por el DOM) y parsearlo.
 *  3. Página normal sin PDF -> innerText de siempre.
 * Siempre deja estadoFuente con un mensaje claro sobre qué se detectó (o no).
 */
async function obtenerTextoParaAnalisis() {
  pdfPendiente = null;
  ocrPendiente = null;
  avisoPdfPermiso.hidden = true;
  avisoOcrPendiente.hidden = true;
  mostrarEstadoFuente('buscando', '🔎 Buscando contenido en la pestaña…');

  const [tab] = await api.tabs.query({ active: true, currentWindow: true });
  if (!tab || tab.id === undefined) {
    mostrarEstadoFuente('error', '❌ No se pudo acceder a la pestaña activa.');
    return { texto: '', esPdf: false };
  }
  // Se guarda para poder cachear el resultado más tarde desde flujos que no
  // vuelven a pasar por aquí (permiso de PDF concedido, OCR completado).
  tabActivaId = tab.id;
  tabActivaUrl = tab.url;

  // Caso 1: la propia pestaña es directamente un PDF.
  if (tab.url && REGEX_URL_PDF.test(tab.url)) {
    return await intentarExtraerPdf(tab.url, tab.url);
  }

  // Caso 2: PDF embebido dentro de una página normal. Se intenta primero
  // preguntándole al navegador qué URL navegó cada frame de la pestaña
  // (fiable incluso cuando el visor nativo de PDF "se traga" el iframe y ya
  // no es inyectable), y si eso no encuentra nada, con un barrido del DOM.
  const urlPdfEmbebido = (await buscarPdfViaNavegacion(tab.id)) || (await buscarPdfEnDom(tab.id));
  if (urlPdfEmbebido) {
    return await intentarExtraerPdf(urlPdfEmbebido, tab.url);
  }

  // Caso 3: página normal sin PDF detectado.
  return await extraerTextoPlano(tab.id);
}

async function extraerTextoPlano(tabId) {
  try {
    const resultados = await api.scripting.executeScript({
      target: { tabId },
      files: ['src/content/extract-text.js'],
    });
    const texto = (resultados?.[0]?.result || '').trim().slice(0, MAX_CHARS_EXTRAIDOS);
    if (texto) {
      mostrarEstadoFuente('texto', `🌐 Texto extraído de la página (${texto.length} caracteres).`);
    } else {
      mostrarEstadoFuente('error', '❌ No se detectó texto ni PDF automáticamente. Pega el texto manualmente.');
    }
    return { texto, esPdf: false };
  } catch (err) {
    // Páginas restringidas: chrome://, about:, chrome-extension://, Web Store, etc.
    console.warn('[Crypto-Pulse] No se pudo leer innerText de la pestaña:', err);
    mostrarEstadoFuente('error', '❌ Esta pestaña no se puede leer automáticamente. Pega el texto manualmente.');
    return { texto: '', esPdf: false };
  }
}

/**
 * Busca un frame de PDF preguntándole al navegador qué URL navegó realmente
 * cada frame de la pestaña (chrome.webNavigation.getAllFrames). No requiere
 * inyectar nada dentro del frame, así que funciona incluso cuando el visor
 * nativo de PDF del navegador ha tomado el control de un <iframe>/<embed> y
 * ya no es accesible vía scripting.executeScript.
 */
async function buscarPdfViaNavegacion(tabId) {
  try {
    if (!api.webNavigation || !api.webNavigation.getAllFrames) return null;
    const frames = await api.webNavigation.getAllFrames({ tabId });
    if (!frames) return null;
    const candidato = frames.find((f) => f.url && REGEX_URL_PDF.test(f.url));
    return candidato ? candidato.url : null;
  } catch (err) {
    console.warn('[Crypto-Pulse] webNavigation.getAllFrames falló:', err);
    return null;
  }
}

/** Fallback: barrido del DOM (embed/object/iframe/enlace/regex de última instancia) por si webNavigation no encontró nada. */
async function buscarPdfEnDom(tabId) {
  try {
    const resultados = await api.scripting.executeScript({
      target: { tabId, allFrames: true },
      files: ['src/content/find-pdf-url.js'],
    });
    const encontrado = resultados.find((r) => r && r.result);
    return encontrado ? encontrado.result : null;
  } catch (err) {
    console.warn('[Crypto-Pulse] Barrido del DOM en busca de PDF falló:', err);
    return null;
  }
}

/**
 * Intenta descargar y parsear un PDF. Si está en un origen distinto al de la
 * página y no tenemos permiso todavía, NO lo pide automáticamente (requiere
 * gesto de usuario explícito): deja pdfPendiente listo para el botón
 * "Permitir acceso" y actualiza el estado en consecuencia.
 */
async function intentarExtraerPdf(urlPdf, urlPagina) {
  let origenPdf;
  try {
    origenPdf = new URL(urlPdf).origin;
  } catch (err) {
    mostrarEstadoFuente('error', '❌ Se encontró un PDF pero su URL no es válida.');
    return { texto: '', esPdf: true };
  }

  if (!esMismoOrigen(urlPdf, urlPagina)) {
    const patron = `${origenPdf}/*`;
    const concedido = await api.permissions.contains({ origins: [patron] }).catch(() => false);
    if (!concedido) {
      pdfPendiente = { url: urlPdf, origen: origenPdf };
      mostrarEstadoFuente('pdf', `📄 PDF detectado en ${origenPdf}.`);
      textoPdfPermiso.textContent = `🔒 Falta tu permiso para descargar el PDF de ${origenPdf}.`;
      avisoPdfPermiso.hidden = false;
      return { texto: '', esPdf: true };
    }
  }

  return await descargarYParsearPdf(urlPdf);
}

async function descargarYParsearPdf(urlPdf) {
  mostrarEstadoFuente('pdf', '📄 PDF detectado. Cargando lector de PDF…');

  const mod = await cargarModuloPdf();
  if (!mod) {
    mostrarEstadoFuente('error', '❌ No se pudo cargar el lector de PDF. Pega el texto manualmente.');
    return { texto: '', esPdf: true };
  }

  try {
    if (!workerPdfConfigurado) {
      mod.configurarWorkerPdf(api.runtime.getURL('vendor/pdfjs/pdf.worker.min.mjs'));
      workerPdfConfigurado = true;
    }

    mostrarEstadoFuente('pdf', '📄 PDF detectado. Extrayendo texto…');
    const respuesta = await fetch(urlPdf);
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    const bytes = await respuesta.arrayBuffer();
    // pdf.js transfiere (detach) el ArrayBuffer al worker dentro de
    // getDocument(), dejándolo inutilizable después: si más abajo hace falta
    // reintentar con OCR sobre los mismos bytes, hay que guardar una copia
    // aparte ANTES de esta primera llamada, o el segundo getDocument() del
    // módulo de OCR falla con "Cannot perform Construct on a detached
    // ArrayBuffer".
    const bytesParaOcr = bytes.slice(0);
    const { texto, totalPaginas, paginasLeidas } = await mod.extraerTextoDePdf(bytes);
    const textoFinal = texto.trim().slice(0, MAX_CHARS_EXTRAIDOS);

    if (!textoFinal) {
      mostrarEstadoFuente('error', '❌ El PDF no contiene texto extraíble (¿está escaneado como imagen?).');
      return { texto: '', esPdf: true };
    }

    // Algunos PDFs (frecuente en documentos exportados desde herramientas
    // de diseño) incrustan una fuente sin tabla ToUnicode: el texto "real"
    // es irrecuperable por software normal (ni copiándolo a mano desde
    // cualquier visor se arregla), pero SÍ se puede leer con OCR
    // (renderizando las páginas como imagen). Se ofrece como acción
    // explícita del usuario, nunca automática, porque es mucho más lenta.
    if (!pareceTextoLegible(textoFinal)) {
      ocrPendiente = { bytes: bytesParaOcr, paginas: paginasLeidas };
      mostrarEstadoFuente('error', '⚠️ Este PDF usa una fuente que impide leer su texto directamente.');
      textoOcrPendiente.textContent = `El texto extraído no es legible (fuente sin codificación estándar). Puedes intentar leerlo con OCR (${paginasLeidas} pág${paginasLeidas === 1 ? '.' : 's.'}, más lento).`;
      avisoOcrPendiente.hidden = false;
      return { texto: '', esPdf: true };
    }

    const notaPaginas = paginasLeidas < totalPaginas ? ` (primeras ${paginasLeidas} de ${totalPaginas} págs.)` : ` (${totalPaginas} págs.)`;
    mostrarEstadoFuente('pdf', `📄 PDF leído correctamente${notaPaginas}.`);
    return { texto: textoFinal, esPdf: true };
  } catch (err) {
    console.error('[Crypto-Pulse] Error descargando/parseando el PDF:', err);
    mostrarEstadoFuente('error', '❌ No se pudo descargar o leer el PDF. Pega el texto manualmente.');
    return { texto: '', esPdf: true };
  }
}

async function intentarOcr() {
  if (!ocrPendiente) return;
  const { bytes } = ocrPendiente;
  avisoOcrPendiente.hidden = true;

  const mod = await cargarModuloOcr();
  if (!mod) {
    mostrarEstadoFuente('error', '❌ No se pudo cargar el módulo de OCR. Pega el texto manualmente.');
    return;
  }

  try {
    mostrarEstadoFuente('pdf', '🔍 Leyendo con OCR (puede tardar, hasta varios segundos por página)…');
    const { texto, totalPaginas, paginasLeidas } = await mod.extraerTextoConOcr(bytes, {
      workerPath: api.runtime.getURL('vendor/tesseract/worker.min.js'),
      corePath: api.runtime.getURL('vendor/tesseract/tesseract-core-simd-lstm.wasm.js'),
      langPath: api.runtime.getURL('vendor/tesseract/lang'),
      onProgreso: ({ pagina, totalPaginasOcr }) => {
        mostrarEstadoFuente('pdf', `🔍 Leyendo con OCR… página ${pagina}/${totalPaginasOcr}`);
      },
    });
    ocrPendiente = null;
    const textoFinal = texto.trim().slice(0, MAX_CHARS_EXTRAIDOS);

    if (!textoFinal) {
      mostrarEstadoFuente('error', '❌ El OCR no reconoció ningún texto legible en este PDF.');
      return;
    }

    const notaPaginas = paginasLeidas < totalPaginas ? ` (primeras ${paginasLeidas} de ${totalPaginas} págs., vía OCR)` : ` (${totalPaginas} págs., vía OCR)`;
    mostrarEstadoFuente('pdf', `📄 PDF leído con OCR${notaPaginas}.`);
    textoInput.value = textoFinal;
    await sugerirModoYAnalizar(textoFinal, true);
    // El OCR es justo el caso donde más vale la pena cachear: es el más
    // lento con diferencia, así que reabrir el popup sobre esta misma
    // pestaña no debe repetirlo.
    await guardarCacheTexto(tabActivaId, tabActivaUrl, textoFinal, true);
  } catch (err) {
    console.error('[Crypto-Pulse] Error en el reconocimiento OCR:', err);
    mostrarEstadoFuente('error', '❌ Error al leer el PDF con OCR. Pega el texto manualmente.');
  }
}

function esMismoOrigen(urlA, urlB) {
  try {
    return new URL(urlA).origin === new URL(urlB).origin;
  } catch (err) {
    return false;
  }
}

async function solicitarPermisoYReintentarPdf() {
  if (!pdfPendiente) return;
  const { url, origen } = pdfPendiente;
  const patron = `${origen}/*`;

  const concedido = await api.permissions.request({ origins: [patron] }).catch(() => false);
  if (!concedido) return; // el usuario denegó el permiso, dejamos el aviso tal cual

  avisoPdfPermiso.hidden = true;
  const { texto, esPdf } = await descargarYParsearPdf(url);
  pdfPendiente = null;

  if (texto.trim()) {
    await guardarCacheTexto(tabActivaId, tabActivaUrl, texto, esPdf);
    textoInput.value = texto;
    await sugerirModoYAnalizar(texto, esPdf);
  }
}

async function ejecutarAnalisis() {
  const texto = textoInput.value;
  const cfg = MODOS[modoActual];

  if (!texto.trim()) {
    resultadoSection.hidden = true;
    sinResultado.textContent = MENSAJE_SIN_RESULTADO;
    sinResultado.hidden = false;
    return;
  }

  estadoCarga.hidden = false;
  resultadoSection.hidden = true;
  sinResultado.hidden = true;

  try {
    const pesosCrudos = {};
    Object.keys(cfg.sliders).forEach((clave) => {
      pesosCrudos[clave] = Number(cfg.sliders[clave].value);
    });
    const pesos = cfg.normalizarPesos(pesosCrudos);
    const resultado = cfg.analizar(texto, pesos);

    if (resultado === null) {
      sinResultado.textContent = cfg.mensajeSinResultado;
      sinResultado.hidden = false;
    } else {
      renderResultado(resultado, cfg);
    }
  } catch (err) {
    // Nunca debe quedarse "colgado" sin feedback: si el motor de reglas
    // lanza algo inesperado, se avisa en vez de dejar "Procesando..." fijo.
    console.error('[Crypto-Pulse] Error ejecutando el análisis:', err);
    sinResultado.textContent = '❌ Ocurrió un error inesperado analizando el texto. Revisa la consola para más detalles.';
    sinResultado.hidden = false;
  } finally {
    estadoCarga.hidden = true;
  }
}

function renderResultado(r, cfg) {
  sinResultado.hidden = true;
  resultadoSection.hidden = false;

  const estilo = ESTILO_ESTADO[r.estado] || { clase: 'verde', icono: 'ℹ️' };

  porcentajeTotalEl.textContent = r.porcentaje_total;
  barraTotal.style.width = `${r.porcentaje_total}%`;
  barraTotal.className = `barra-fill ${estilo.clase}`;

  cfg.columnas.forEach((col, i) => {
    actualizarSubBarra(i + 1, r[col.campo]);
  });

  veredictoEl.textContent = `${estilo.icono} CONSEJO: ${r.estado} — ${r.mensaje}`;
  veredictoEl.className = `veredicto ${estilo.clase}`;

  bitacoraList.innerHTML = '';
  r.bitacora.forEach((linea) => {
    const li = document.createElement('li');
    li.textContent = linea;
    // Las líneas de "categoría sin datos" (ni a favor ni en contra) empiezan
    // por ⚠️ en vez de "-" (ver risk-engine.js/market-engine.js) — se
    // remarcan aparte para que se distingan a simple vista de las que sí
    // tienen un riesgo calculado.
    if (linea.startsWith('⚠️')) {
      li.classList.add('bitacora-sin-dato');
    }
    bitacoraList.appendChild(li);
  });
}

function actualizarSubBarra(indice, valor) {
  const barra = document.getElementById(`barra-col-${indice}`);
  const pct = document.getElementById(`pct-col-${indice}`);
  barra.style.width = `${valor}%`;
  barra.className = 'barra-fill';
  pct.textContent = valor;
}

document.addEventListener('DOMContentLoaded', init);
