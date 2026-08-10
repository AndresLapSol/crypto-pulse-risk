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

// text-legibility.js
//
// Heurística para detectar texto extraído de un PDF que en realidad es
// "basura" — típico cuando el PDF incrusta una fuente con codificación no
// estándar y sin tabla ToUnicode (frecuente en PDFs generados por
// herramientas de diseño tipo Canva). En ese caso pdf.js no tiene forma de
// recuperar los caracteres reales y devuelve los códigos de glifo tal cual,
// dando texto tipo `!"#$%&'()*+,-&()&./0%/.&1-&*'/` en vez de palabras.
//
// No hay forma de "arreglar" esa extracción por software normal (ni
// copiando el texto a mano desde cualquier visor se recupera, es una
// propiedad del propio archivo); la única vía es OCR (ver ocr-extractor.js).
// Esta función solo decide CUÁNDO ofrecer ese fallback.
//
// Se usa la DENSIDAD DE LETRAS (ratio de caracteres alfabéticos sobre el
// total, sin contar espacios) en vez de contar palabras comunes separadas
// por espacios: en la práctica, el espacio real del documento a veces se
// remapea también a un símbolo (p. ej. "&") en vez de preservarse como
// espacio en blanco, así que dividir por espacios puede dar "palabras"
// gigantes poco fiables. La densidad de letras no depende de dónde caigan
// los espacios: un texto real es mayoritariamente letras; el "ruido" de una
// fuente sin ToUnicode es mayoritariamente símbolos de puntuación y dígitos
// (los glifos reales rara vez caen, por casualidad, en el rango ASCII de
// las letras).

const MIN_CARACTERES_PARA_DECIDIR = 40; // con muy poco texto, no hay base suficiente para decidir
const RATIO_LETRAS_MINIMO = 0.6; // texto real ronda 0.8-0.95; el "ruido" observado en casos reales cae muy por debajo

/**
 * Decide si un texto extraído parece lenguaje real (aunque sea con ruido:
 * nombres propios, cifras, palabras técnicas...) o si más bien es basura de
 * codificación (símbolos sin relación con palabras reales).
 * @param {string} texto
 * @returns {boolean} true si parece legible (o si hay muy poco texto para
 *   decidir, por precaución no se bloquea); false si parece basura.
 */
export function pareceTextoLegible(texto) {
  const sinEspacios = texto.slice(0, 4000).replace(/\s+/g, ''); // muestreo: suficiente sin recorrer documentos enormes

  if (sinEspacios.length < MIN_CARACTERES_PARA_DECIDIR) return true;

  const letras = (sinEspacios.match(/\p{L}/gu) || []).length;
  return letras / sinEspacios.length > RATIO_LETRAS_MINIMO;
}
