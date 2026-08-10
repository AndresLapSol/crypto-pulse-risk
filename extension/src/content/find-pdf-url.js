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

// find-pdf-url.js
//
// Script standalone inyectado bajo demanda (con allFrames:true, para
// también mirar dentro de iframes) que busca en el DOM/HTML de la página una
// URL de PDF embebido. Muchos plugins de WordPress (p. ej. "PDF Embedder",
// muy común en sitios de whitepapers) no usan <embed>/<object>/<iframe> en
// absoluto: renderizan el PDF como <canvas> vía JS, así que hace falta un
// último recurso más agresivo (pasadas 4 y 5) además de las estructuras
// "clásicas" (embed/object/iframe).
//
// Devuelve la URL absoluta del PDF (string) o null si no encuentra ninguna.
// No descarga nada: solo localiza la URL, la descarga la hace popup.js.
(function encontrarUrlPdf() {
  const REGEX_PDF = /\.pdf(\?|#|$)/i;

  try {
    // Caso: la propia página ES un PDF servido inline (poco común llegar
    // aquí por esta vía, normalmente se detecta antes por tab.url, pero se
    // deja como red de seguridad).
    if (document.contentType === 'application/pdf') {
      return location.href;
    }

    // Pasada 1: <embed>/<object>. Apenas se usan hoy para otra cosa que no
    // sea un PDF (el plugin Flash que los popularizó ya no existe), así que
    // cualquiera se toma como candidato aunque su URL no contenga
    // literalmente ".pdf" (rutas firmadas o proxies de backend sin extensión
    // visible).
    const embed = document.querySelector('embed[src]');
    if (embed && embed.src) return embed.src;

    const object = document.querySelector('object[data]');
    if (object && object.data) return object.data;

    // Pasada 2: <iframe> — match fuerte (la URL, o un parámetro de query
    // dentro de ella tipo ?file=..., contiene literalmente ".pdf").
    const CLAVES_VISOR = ['file', 'url', 'src', 'pdf'];
    const iframes = Array.from(document.querySelectorAll('iframe[src]'));
    for (const frame of iframes) {
      const src = frame.src;
      if (!src) continue;
      if (REGEX_PDF.test(src)) return src;

      try {
        const url = new URL(src);
        for (const clave of CLAVES_VISOR) {
          const valor = url.searchParams.get(clave);
          if (valor && REGEX_PDF.test(valor)) {
            return new URL(valor, src).href;
          }
        }
      } catch (err) {
        // src no es una URL absoluta parseable, seguir con el siguiente iframe.
      }
    }

    // Pasada 2b: <iframe> sin ".pdf" literal en ningún sitio, pero que se
    // autodescribe como visor de PDF vía title/id/class.
    for (const frame of iframes) {
      const pistas = `${frame.title || ''} ${frame.id || ''} ${frame.className || ''}`.toLowerCase();
      if (/\bpdf\b/.test(pistas) && frame.src) return frame.src;
    }

    // Pasada 3: atributos data-* (patrón habitual de visores JS tipo
    // "PDF Embedder" de WordPress, que guardan la URL real del archivo en
    // data-pdf, data-src, data-file, data-url, etc. sobre un <div>/<canvas>).
    const CANDIDATOS_DATA = Array.from(
      document.querySelectorAll('[data-pdf], [data-pdf-url], [data-src], [data-file], [data-url]')
    );
    for (const el of CANDIDATOS_DATA) {
      for (const attr of ['data-pdf', 'data-pdf-url', 'data-src', 'data-file', 'data-url']) {
        const valor = el.getAttribute(attr);
        if (valor && REGEX_PDF.test(valor)) {
          try {
            return new URL(valor, document.baseURI).href;
          } catch (err) {
            // valor no resoluble como URL, seguir probando.
          }
        }
      }
    }

    // Pasada 4: enlaces <a> — cualquier href que contenga ".pdf" (con o sin
    // query string detrás), no solo los que terminan literalmente en ".pdf".
    const enlaces = Array.from(document.querySelectorAll('a[href]'));
    const enlacePdf = enlaces.find((a) => a.href && REGEX_PDF.test(a.href));
    if (enlacePdf) return enlacePdf.href;

    // Pasada 5 (último recurso): buscar cualquier URL que termine en .pdf en
    // el HTML crudo de la página (cubre PDFs referenciados solo dentro de
    // <script>/JSON de configuración de visores JS, sin exponerse en ningún
    // atributo DOM estándar).
    const matchHtml = document.documentElement.outerHTML.match(/https?:\/\/[^\s"'<>\\]+\.pdf[^\s"'<>\\]*/i);
    if (matchHtml) return matchHtml[0];

    return null;
  } catch (err) {
    return null;
  }
})();
