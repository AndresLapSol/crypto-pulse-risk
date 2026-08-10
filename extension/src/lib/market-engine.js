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

// market-engine.js
//
// Segundo motor de reglas: "Noticia de Mercado" — a diferencia de
// risk-engine.js (que evalúa si CONFIAR en un proyecto/token nuevo a partir
// de una carta blanca), este motor evalúa el RIESGO DE CAÍDA de una
// criptomoneda YA EXISTENTE a partir de una noticia, y da un consejo de
// inversión: INVERTIR / MANTENER / VENDER.
//
// A diferencia de risk-engine.js (que replica fielmente el "primera
// coincidencia gana" del sistema experto original en Python), aquí cada
// categoría se puntúa por CONTEO de coincidencias distintas en cada nivel de
// severidad, no por la primera que aparece. Motivo: el texto de entrada
// suele ser una página o PDF completo (miles de caracteres, con ruido de
// navegación, artículos relacionados, etc.), y con "primera coincidencia
// gana" bastaba una única palabra bajista suelta en medio de un texto
// mayormente neutro/alcista para disparar el 100% de riesgo. Con conteo, una
// sola mención aislada pesa proporcionalmente poco frente al resto de
// señales detectadas.
//
// Bilingüe: cada lista de palabras clave incluye español e inglés, ya que la
// mayoría de noticias/whitepapers de cripto que circulan realmente están en
// inglés.

/**
 * Normaliza el texto: minúsculas + quita tildes (idéntico a risk-engine.js).
 * @param {string} texto
 * @returns {string}
 */
export function normalizarTexto(texto) {
  return texto
    .toLowerCase()
    .replaceAll('á', 'a')
    .replaceAll('é', 'e')
    .replaceAll('í', 'i')
    .replaceAll('ó', 'o')
    .replaceAll('ú', 'u');
}

// Cada lista incluye español E inglés: la mayoría de noticias/whitepapers
// de mercado que circulan realmente están en inglés, no en español.
const REGULATORIO_ALTO = [
  'prohibicion', 'prohibido', 'demanda', 'demandada', 'sancion', 'sancionada', 'investigacion', 'investigada', 'ilegal',
  'ban', 'banned', 'lawsuit', 'sued', 'sanction', 'sanctioned', 'investigation', 'investigated', 'illegal',
];
const REGULATORIO_MEDIO = [
  'regulacion pendiente', 'revision regulatoria', 'incertidumbre regulatoria', 'marco legal incierto',
  'pending regulation', 'regulatory review', 'regulatory uncertainty', 'unclear legal framework',
];
const REGULATORIO_BAJO = [
  'aprobacion', 'aprobado', 'marco legal claro', 'regulacion favorable', 'regulado',
  'approval', 'approved', 'clear legal framework', 'favorable regulation', 'regulated',
];

const SEGURIDAD_ALTO = [
  'hackeo', 'hackeada', 'hackeado', 'exploit', 'robo de fondos', 'vulnerabilidad explotada', 'brecha de seguridad',
  // OJO con colisiones de substring entre entradas ES/EN: puntuarPorConteo
  // cuenta coincidencias DISTINTAS, así que dos entradas que matchean el
  // mismo aviso duplican su peso en la media. No usar "hack" suelto (substring
  // de "hackeo"/"hacking"); no usar "exploited vulnerability" ("exploit" ya
  // lo cubre, es substring de "exploited"). "hacked" (con -ed) sí es seguro.
  'hacked', 'funds stolen', 'security breach',
];
const SEGURIDAD_MEDIO = [
  'vulnerabilidad detectada', 'parche de seguridad', 'alerta de seguridad',
  'vulnerability detected', 'security patch', 'security alert',
];
const SEGURIDAD_BAJO = [
  'sin incidentes', 'auditoria de seguridad superada', 'refuerzo de seguridad', 'sin vulnerabilidades',
  'no incidents', 'security audit passed', 'hardened security', 'no vulnerabilities',
];

const SENTIMIENTO_ALTO = [
  'caida', 'desplome', 'venta masiva', 'panico', 'ballenas vendiendo', 'colapso', 'crash',
  // "panic selling", no "panic" suelto: "panic" es substring de "panico" y
  // duplicaría el conteo de un mismo aviso en textos en español.
  'plunge', 'sell-off', 'sell off', 'panic selling', 'whales selling', 'collapse', 'tumbles', 'plummets',
];
const SENTIMIENTO_MEDIO = [
  'correccion', 'incertidumbre', 'volatilidad alta',
  'correction', 'uncertainty', 'high volatility',
];
const SENTIMIENTO_BAJO = [
  'alza', 'sube', 'adopcion institucional', 'partnership', 'compra masiva', 'rally',
  // "surge" ya cubre "surges" como substring (evita el mismo duplicado de conteo).
  'rising', 'surge', 'institutional adoption', 'mass buying', 'bull run',
];

/**
 * Puntúa una categoría según cuántas frases clave DISTINTAS de cada nivel
 * (alto=1.0, medio=0.5, bajo=0.0) aparecen en el texto, y devuelve la media
 * ponderada por esos conteos — no "la primera que aparece". Así, un texto
 * largo con una sola mención bajista aislada entre varias alcistas no se va
 * automáticamente al 100%.
 * @returns {number|undefined} Valor entre 0.0 y 1.0, o undefined si no hay ninguna coincidencia.
 */
function puntuarPorConteo(textoNorm, alto, medio, bajo) {
  const nAlto = alto.filter((p) => textoNorm.includes(p)).length;
  const nMedio = medio.filter((p) => textoNorm.includes(p)).length;
  const nBajo = bajo.filter((p) => textoNorm.includes(p)).length;
  const total = nAlto + nMedio + nBajo;
  if (total === 0) return undefined;
  return (nAlto * 1.0 + nMedio * 0.5 + nBajo * 0.0) / total;
}

/**
 * Detecta el nivel de riesgo regulatorio/legal.
 * @param {string} textoNorm
 * @returns {number|undefined} Entre 0.0 y 1.0, o undefined si no hay match.
 */
export function detectarRiesgoRegulatorio(textoNorm) {
  return puntuarPorConteo(textoNorm, REGULATORIO_ALTO, REGULATORIO_MEDIO, REGULATORIO_BAJO);
}

/**
 * Detecta el nivel de riesgo de seguridad del ecosistema (exchange, protocolo, etc.).
 * @param {string} textoNorm
 * @returns {number|undefined} Entre 0.0 y 1.0, o undefined si no hay match.
 */
export function detectarRiesgoSeguridad(textoNorm) {
  return puntuarPorConteo(textoNorm, SEGURIDAD_ALTO, SEGURIDAD_MEDIO, SEGURIDAD_BAJO);
}

/**
 * Detecta el sentimiento de mercado (presión bajista vs alcista).
 * @param {string} textoNorm
 * @returns {number|undefined} Entre 0.0 y 1.0, o undefined si no hay match.
 */
export function detectarSentimientoMercado(textoNorm) {
  return puntuarPorConteo(textoNorm, SENTIMIENTO_ALTO, SENTIMIENTO_MEDIO, SENTIMIENTO_BAJO);
}

/**
 * Normaliza los 3 pesos del panel de experto (modo Mercado) para que sumen 1.0.
 * @param {number} pesoRegulatorio
 * @param {number} pesoSeguridad
 * @param {number} pesoSentimiento
 * @returns {{regulatorio: number, seguridad: number, sentimiento: number}}
 */
export function normalizarPesosMercado(pesoRegulatorio, pesoSeguridad, pesoSentimiento) {
  let suma = pesoRegulatorio + pesoSeguridad + pesoSentimiento;
  if (suma === 0) suma = 1;
  return {
    regulatorio: pesoRegulatorio / suma,
    seguridad: pesoSeguridad / suma,
    sentimiento: pesoSentimiento / suma,
  };
}

/**
 * Analiza una noticia sobre una criptomoneda existente y devuelve un
 * consejo de inversión (INVERTIR / MANTENER / VENDER) según el riesgo de
 * caída detectado.
 *
 * @param {string} entradaTexto
 * @param {{regulatorio: number, seguridad: number, sentimiento: number}} pesos
 * @returns {null | {
 *   porcentaje_total: number,
 *   riesgo_regulatorio: number,
 *   riesgo_seguridad: number,
 *   riesgo_sentimiento: number,
 *   bitacora: string[],
 *   estado: 'VENDER'|'MANTENER'|'INVERTIR',
 *   mensaje: string
 * }}
 */
export function analizarNoticiaMercado(entradaTexto, pesos) {
  const textoNorm = normalizarTexto(entradaTexto);

  const regulatorio = detectarRiesgoRegulatorio(textoNorm);
  const seguridad = detectarRiesgoSeguridad(textoNorm);
  const sentimiento = detectarSentimientoMercado(textoNorm);

  if (regulatorio === undefined && seguridad === undefined && sentimiento === undefined) {
    return null;
  }

  const bitacora = [];
  let rRegulatorio = 0.0;
  let rSeguridad = 0.0;
  let rSentimiento = 0.0;

  // Igual que en risk-engine.js: cada categoría deja constancia tanto si
  // detecta algo (para bien o para mal) como si no, para no confundir "sin
  // datos" con "sin riesgo". Aquí el valor es un CONTEO promediado (no 3
  // niveles fijos como en risk-engine.js), así que solo los extremos exactos
  // (0% = únicamente señales favorables encontradas, 100% = únicamente
  // señales desfavorables) tienen un texto dedicado; los valores intermedios
  // (mezcla de señales) siguen con el "Alerta ... al X%" neutro, que ahí sí
  // tiene sentido como nivel en una escala continua.
  if (regulatorio !== undefined) {
    rRegulatorio = regulatorio;
    if (regulatorio === 0) {
      bitacora.push('- Entorno Regulatorio: Señal positiva — solo se encontraron menciones legales/regulatorias favorables. Riesgo: 0%.');
    } else {
      bitacora.push(`- Entorno Regulatorio: Alerta legal al ${Math.trunc(regulatorio * 100)}%.`);
    }
  } else {
    // ⚠️ en vez de "-": marca visualmente en el popup que esta categoría se
    // quedó SIN datos (ni a favor ni en contra).
    bitacora.push('⚠️ Entorno Regulatorio: no se encontraron señales legales ni regulatorias en el texto (ni a favor ni en contra).');
  }
  if (seguridad !== undefined) {
    rSeguridad = seguridad;
    if (seguridad === 0) {
      bitacora.push('- Seguridad del Ecosistema: Señal positiva — solo se encontraron menciones de seguridad favorables (sin incidentes/auditoría superada). Riesgo: 0%.');
    } else {
      bitacora.push(`- Seguridad del Ecosistema: Alerta de vulnerabilidad al ${Math.trunc(seguridad * 100)}%.`);
    }
  } else {
    bitacora.push('⚠️ Seguridad del Ecosistema: no se encontraron incidentes ni menciones de seguridad en el texto (ni a favor ni en contra).');
  }
  if (sentimiento !== undefined) {
    rSentimiento = sentimiento;
    if (sentimiento === 0) {
      bitacora.push('- Sentimiento de Mercado: Señal positiva — solo se encontró tono alcista. Riesgo: 0%.');
    } else {
      bitacora.push(`- Sentimiento de Mercado: Presión bajista al ${Math.trunc(sentimiento * 100)}%.`);
    }
  } else {
    bitacora.push('⚠️ Sentimiento de Mercado: no se detectó un tono claramente alcista ni bajista en el texto.');
  }

  const riesgoTotal = rRegulatorio * pesos.regulatorio + rSeguridad * pesos.seguridad + rSentimiento * pesos.sentimiento;
  const porcentajeFinal = Math.trunc(riesgoTotal * 100);

  let estado;
  let mensaje;
  if (porcentajeFinal >= 75) {
    estado = 'VENDER';
    mensaje = 'Múltiples señales apuntan a una caída significativa (regulación adversa, incidentes de seguridad y/o pánico vendedor). Considere reducir su exposición.';
  } else if (porcentajeFinal >= 40) {
    estado = 'MANTENER';
    mensaje = 'Hay señales mixtas de riesgo. Mantenga sus posiciones con precaución y siga de cerca la evolución antes de tomar una decisión.';
  } else {
    estado = 'INVERTIR';
    mensaje = 'Las señales actuales son mayormente favorables (bajo riesgo regulatorio, de seguridad y de sentimiento bajista). El contexto sugiere una oportunidad razonable.';
  }

  return {
    porcentaje_total: porcentajeFinal,
    riesgo_regulatorio: Math.trunc(rRegulatorio * 100),
    riesgo_seguridad: Math.trunc(rSeguridad * 100),
    riesgo_sentimiento: Math.trunc(rSentimiento * 100),
    bitacora,
    estado,
    mensaje,
  };
}
