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

// ocr-extractor.js
//
// Fallback de última instancia para PDFs cuya capa de texto es ilegible
// (fuente sin tabla ToUnicode — ver text-legibility.js para el detector y
// el porqué). Renderiza cada página como imagen (con pdf.js) y usa OCR
// (tesseract.js, vendorizado localmente en vendor/tesseract/, bilingüe
// inglés+español) para reconocer el texto visualmente, ignorando la capa
// de texto rota del PDF por completo.
//
// Mucho más lento que leer la capa de texto (varios segundos por página) y
// algo menos preciso con maquetaciones complejas (columnas, tablas,
// gráficos con texto pequeño), así que solo se ofrece cuando de verdad
// hace falta y siempre bajo confirmación explícita del usuario — nunca
// como primer intento automático.

import * as pdfjsLib from '../../vendor/pdfjs/pdf.min.mjs';
// Este bundle vendorizado solo expone un export por defecto (un objeto con
// createWorker/createScheduler/... dentro, no named exports individuales).
// `import { createWorker } from '...'` fallaba en tiempo de carga del módulo
// ("no provee un export llamado createWorker"), lo que hacía que el
// import() dinámico en popup.js rechazara siempre y mostrara "No se pudo
// cargar el módulo de OCR" pase lo que pase.
import tesseractLib from '../../vendor/tesseract/tesseract.esm.min.js';
const { createWorker } = tesseractLib;

const MAX_PAGINAS_OCR = 15; // límite defensivo: el OCR es lento, no colgar el popup en documentos largos
const ESCALA_RENDER = 2; // más resolución -> mejor precisión de OCR, más lento

let workerPromise = null;

/**
 * Crea (una sola vez, reutilizable entre llamadas) el worker de OCR
 * bilingüe, apuntando a los archivos vendorizados localmente.
 * @param {{workerPath: string, corePath: string, langPath: string}} urls
 */
function obtenerWorker(urls) {
  if (!workerPromise) {
    workerPromise = createWorker(['eng', 'spa'], 1 /* OEM.LSTM_ONLY */, {
      workerPath: urls.workerPath,
      corePath: urls.corePath,
      langPath: urls.langPath,
      gzip: true,
      workerBlobURL: false, // usar directamente el archivo vendorizado, sin envolver en blob: (más simple bajo la CSP de la extensión)
      logger: () => {},
    });
  }
  return workerPromise;
}

/**
 * Extrae texto de un PDF vía OCR, página a página, en vez de su capa de
 * texto (que se asume ya comprobada como ilegible por el llamante).
 * @param {ArrayBuffer} arrayBuffer
 * @param {{
 *   workerPath: string, corePath: string, langPath: string,
 *   onProgreso?: (info: {pagina: number, totalPaginasOcr: number}) => void
 * }} opciones
 * @returns {Promise<{texto: string, totalPaginas: number, paginasLeidas: number}>}
 */
export async function extraerTextoConOcr(arrayBuffer, opciones) {
  const worker = await obtenerWorker(opciones);
  // OJO: .destroy() vive en el "loading task" que devuelve getDocument()
  // directamente, NO en el PDFDocumentProxy ya resuelto (mismo bug que hubo
  // que corregir una vez en pdf-extractor.js) — por eso se guarda la
  // referencia a la tarea aparte, antes de esperar su `.promise`.
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const documento = await loadingTask.promise;
  const totalPaginas = documento.numPages;
  const paginasLeidas = Math.min(totalPaginas, MAX_PAGINAS_OCR);
  const partes = [];

  try {
    for (let numeroPagina = 1; numeroPagina <= paginasLeidas; numeroPagina++) {
      opciones.onProgreso?.({ pagina: numeroPagina, totalPaginasOcr: paginasLeidas });

      const pagina = await documento.getPage(numeroPagina);
      const viewport = pagina.getViewport({ scale: ESCALA_RENDER });

      const canvas = new OffscreenCanvas(viewport.width, viewport.height);
      const contexto = canvas.getContext('2d');
      await pagina.render({ canvasContext: contexto, viewport }).promise;

      const { data } = await worker.recognize(canvas);
      partes.push(data.text);
    }
  } finally {
    await loadingTask.destroy();
  }

  return { texto: partes.join('\n\n'), totalPaginas, paginasLeidas };
}
