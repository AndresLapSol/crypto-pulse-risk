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

// mode-detector.js
//
// Heurística simple para adivinar qué motor de análisis aplica a un texto:
//  - 'proyecto': el texto parece describir el lanzamiento de un proyecto/
//    token NUEVO (carta blanca / whitepaper) -> usar risk-engine.js.
//  - 'mercado': el texto parece una noticia de mercado sobre una
//    criptomoneda YA EXISTENTE -> usar market-engine.js.
//
// Es solo un valor por defecto sugerido: la UI siempre permite al usuario
// cambiar de modo manualmente con el toggle, así que un acierto parcial no
// es crítico.

// Bilingüe: español e inglés, ya que la mayoría de noticias/whitepapers
// reales de cripto están en inglés.
const PISTAS_PROYECTO = [
  'whitepaper', 'carta blanca', 'lanzamiento', 'ico', 'preventa', 'presale',
  'token nuevo', 'nuevo proyecto', 'nuevo token', 'lanza su token', 'airdrop',
  'oferta inicial', 'nace el proyecto',
  'launch', 'new token', 'new project', 'token launch', 'initial offering',
];

const PISTAS_MERCADO = [
  'precio', 'cotiza', 'cotizacion', 'mercado', 'trading', 'cae', 'sube',
  'caida', 'desplome', 'rally', 'ballenas', 'bitcoin', 'ethereum', 'btc', 'eth',
  'venta masiva', 'panico', 'hackeo', 'exploit', 'regulacion', 'prohibicion',
  'demanda', 'sancion', 'aprobacion', 'exchange', 'cripto sube', 'cripto cae',
  'price', 'falls', 'rises', 'crash', 'plunge', 'whales', 'panic selling',
  'hack', 'regulation', 'ban', 'lawsuit', 'sanction', 'approval',
];

function normalizar(texto) {
  return texto
    .toLowerCase()
    .replaceAll('á', 'a').replaceAll('é', 'e')
    .replaceAll('í', 'i').replaceAll('ó', 'o').replaceAll('ú', 'u');
}

function contarCoincidencias(textoNorm, lista) {
  return lista.reduce((n, p) => (textoNorm.includes(p) ? n + 1 : n), 0);
}

/**
 * Sugiere el modo de análisis más probable para un texto dado.
 * @param {string} texto - Texto libre sin normalizar.
 * @returns {'proyecto'|'mercado'}
 */
export function detectarModo(texto) {
  const textoNorm = normalizar(texto);
  const puntosProyecto = contarCoincidencias(textoNorm, PISTAS_PROYECTO);
  const puntosMercado = contarCoincidencias(textoNorm, PISTAS_MERCADO);

  // Empate (incluido 0-0) -> 'proyecto', que es el modo original/por defecto.
  return puntosMercado > puntosProyecto ? 'mercado' : 'proyecto';
}
