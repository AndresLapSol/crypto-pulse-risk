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

// pdf-extractor.js
//
// Extrae el TEXTO REAL de un PDF (no una captura del visor) usando pdf.js,
// vendorizado localmente en vendor/pdfjs/ (ver vendor/pdfjs/README.md para
// procedencia y licencia). Esto es necesario porque muchos "whitepapers"
// (p. ej. en whitepaper.io) están embebidos como PDF y no exponen su texto
// vía document.body.innerText — hay que parsear el archivo de verdad.
//
// Nota: este módulo depende de la API de Worker/DOM del navegador (a través
// de pdf.js), así que no es ejecutable en Node sin un entorno tipo browser;
// se verifica manualmente cargando la extensión (ver tests/README de la
// carpeta tests/ y el plan de verificación).

import * as pdfjsLib from '../../vendor/pdfjs/pdf.min.mjs';

let workerConfigurado = false;

/**
 * Debe llamarse una única vez, antes de la primera llamada a
 * extraerTextoDePdf(), con la URL local (chrome-extension://.../...) del
 * worker de pdf.js.
 * @param {string} workerUrl - Normalmente api.runtime.getURL('vendor/pdfjs/pdf.worker.min.mjs').
 */
export function configurarWorkerPdf(workerUrl) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
  workerConfigurado = true;
}

const MAX_PAGINAS = 60; // límite defensivo para whitepapers extremadamente largos

/**
 * Extrae y concatena el texto de todas las páginas (hasta MAX_PAGINAS) de
 * un PDF a partir de sus bytes crudos.
 * @param {ArrayBuffer} arrayBuffer
 * @returns {Promise<{texto: string, totalPaginas: number, paginasLeidas: number}>}
 */
export async function extraerTextoDePdf(arrayBuffer) {
  if (!workerConfigurado) {
    throw new Error('configurarWorkerPdf() debe llamarse antes de extraerTextoDePdf().');
  }

  // OJO: destroy() vive en el "loading task" (lo que devuelve getDocument()
  // directamente), NO en el documento ya resuelto (documento.destroy no
  // existe en PDFDocumentProxy y lanza TypeError si se llama ahí).
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const documento = await loadingTask.promise;
  const totalPaginas = documento.numPages;
  const paginasLeidas = Math.min(totalPaginas, MAX_PAGINAS);
  const partes = [];

  try {
    for (let numeroPagina = 1; numeroPagina <= paginasLeidas; numeroPagina++) {
      const pagina = await documento.getPage(numeroPagina);
      const contenido = await pagina.getTextContent();
      partes.push(contenido.items.map((item) => item.str).join(' '));
    }
  } finally {
    await loadingTask.destroy();
  }

  return { texto: partes.join('\n\n'), totalPaginas, paginasLeidas };
}
