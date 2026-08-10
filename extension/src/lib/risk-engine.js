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

// risk-engine.js
//
// Port fiel a JavaScript del motor de reglas de `crypto_riesgos.py`
// (sistema experto original construido con `experta`).
//
// Funciones puras, sin dependencias de chrome.*/browser.* — testeables en
// aislamiento (ver tests/risk-engine.test.js) y reutilizables desde el popup.
//
// Fidelidad crítica con el original (ver plan de migración):
//  1. Truncar, no redondear: Python usa int(x*100) -> aquí Math.trunc(x*100).
//  2. Match por substring (`palabra in texto`), no por palabra completa.
//     Esto preserva falsos positivos del original a propósito.
//  3. Las sub-barras individuales NO llevan peso; solo el total se pondera.
//  4. Mencionar "volatilidad" dispara la regla de mercado aunque sea en
//     negación (p. ej. "no se reporta volatilidad").
//  5. Prioridad if/else-if/else-if: la primera categoría que matchea gana.
//
// DESVIACIONES deliberadas del port 1:1 (algoritmo, umbrales y truncamiento
// se mantienen intactos; solo se amplió el VOCABULARIO detectado):
//  a) Las listas de detectarOpacidadEquipo/detectarInseguridadCodigo se
//     ampliaron con vocabulario que sí aparece en whitepapers reales
//     (nombres de auditoras como CertiK/Hacken, "doxxed", "kyc verificado"...).
//     El original de Python se diseñó para frases críticas cortas escritas
//     por un tercero ("el equipo es anónimo"); un whitepaper real casi nunca
//     se autodescribe así.
//  b) Bilingüe: la inmensa mayoría de whitepapers reales están en inglés, no
//     en español, así que cada lista incluye también el equivalente en
//     inglés. normalizarTexto() sigue sin tocar el idioma del texto, solo
//     minúsculas + tildes españolas (inofensivo para texto en inglés).
//  c) detectarVolatilidad ya NO coge "el primer número de todo el texto"
//     (así lo hacía el Python original vía re.findall), sino el número más
//     probable CERCA de la mención de volatilidad (ventana de ±80
//     caracteres), priorizando uno pegado a "%" y descartando números que
//     parecen años (1900-2099). Con un párrafo corto pegado a mano, "el
//     primer número del texto" y "el número de la volatilidad" casi siempre
//     coincidían; con una página o PDF completos ya no — dos bugs reales
//     encontrados analizando un whitepaper real: primero capturaba el "1"
//     de "Version 1.2" de la portada (número lejano sin relación), y tras
//     acotar la ventana capturaba el "2021" de una fecha cercana a
//     "volatility" (número cercano pero tampoco relacionado).

/**
 * Normaliza el texto igual que el original: minúsculas + quita tildes.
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

/**
 * Detecta el nivel de opacidad del equipo fundador.
 * @param {string} textoNorm - Texto ya normalizado.
 * @returns {number|undefined} 1.0 / 0.5 / 0.0, o undefined si no hay match.
 */
export function detectarOpacidadEquipo(textoNorm) {
  const alta = [
    'anonimo', 'oculta', 'sin identificar', 'ocultan su identidad', 'no doxxeado', 'sin doxear',
    'anonymous', 'hidden identity', 'undisclosed team', 'unidentified team', 'not doxxed', 'undoxxed',
  ];
  const media = [
    'pseudonimo', 'dudoso', 'poco conocido',
    'pseudonymous', 'questionable', 'little known', 'unknown team',
  ];
  // Se amplían las señales de transparencia (baja) con vocabulario real de
  // whitepapers profesionales: rara vez admiten ser "anónimos" (alta), pero
  // sí suelen mencionar explícitamente si su equipo está verificado/doxxed.
  // OJO: "public"/"publico" a secas son DEMASIADO genéricos como substring
  // (bug real: "Public-sale price" en una tabla de tokenomics disparaba
  // "equipo transparente" sin que el texto dijera nada del equipo). Igual
  // que con "hack"/"panic" en market-engine.js, hace falta la frase
  // completa referida al EQUIPO, no la palabra suelta.
  const baja = [
    'equipo publico', 'fundadores publicos', 'identidad publica', 'identidades publicas', 'conocido', 'transparente', 'doxxed', 'doxxeado', 'equipo verificado', 'kyc verificado', 'verificado por kyc', 'conoce a nuestro equipo', 'conoce al equipo',
    'public team', 'publicly known team', 'public founders', 'well known team', 'transparent', 'verified team', 'kyc verified', 'meet the team', 'meet our team',
  ];

  if (alta.some((p) => textoNorm.includes(p))) return 1.0;
  if (media.some((p) => textoNorm.includes(p))) return 0.5;
  if (baja.some((p) => textoNorm.includes(p))) return 0.0;
  return undefined;
}

/**
 * Detecta el nivel de inseguridad técnica del código.
 * @param {string} textoNorm - Texto ya normalizado.
 * @returns {number|undefined} 1.0 / 0.5 / 0.0, o undefined si no hay match.
 */
export function detectarInseguridadCodigo(textoNorm) {
  const alta = [
    'sin auditoria', 'no auditado', 'opaco', 'sin revision', 'sin revision tecnica', 'contrato no verificado',
    'unverified contract', 'not audited', 'unaudited', 'no audit', 'without audit',
  ];
  const media = [
    'auditoria parcial', 'revision basica', 'en proceso', 'auditoria pendiente',
    'audit pending', 'partial audit', 'basic review', 'under review',
  ];
  // Se amplían las señales de seguridad (baja) con nombres reales de firmas
  // de auditoría de contratos inteligentes y frases que sí aparecen en
  // whitepapers legítimos al citar sus auditorías — un whitepaper real casi
  // nunca dice literalmente "no auditado" (alta), pero sí suele nombrar a
  // su auditor cuando lo tiene.
  const baja = [
    'auditado', 'codigo seguro', 'inspeccionado', 'contrato verificado', 'verified contract',
    'smart contract audit', 'auditoria de contrato inteligente', 'auditoria smart contract',
    'auditoria de terceros', 'auditoria por terceros', 'auditado por un tercero', 'auditado por terceros',
    'certik', 'hacken', 'peckshield', 'quantstamp', 'slowmist', 'trail of bits', 'openzeppelin',
    'audited', 'secure code', 'code audited', 'smart contract audited', 'security audit passed', 'audit passed',
    // "audit by third party" (frecuente en roadmaps reales, p. ej. "Audit by
    // third party" como ítem de checklist) no llevaba el sufijo "-ed" de
    // "audited" y por eso no se detectaba en absoluto — bug real encontrado
    // analizando un whitepaper real (MemeBank).
    'audit by third party', 'audit by a third party', 'third party audit', 'third-party audit',
  ];

  if (alta.some((p) => textoNorm.includes(p))) return 1.0;
  if (media.some((p) => textoNorm.includes(p))) return 0.5;
  if (baja.some((p) => textoNorm.includes(p))) return 0.0;
  return undefined;
}

// Ventana de caracteres alrededor de la mención de volatilidad en la que se
// busca un número asociado. El original de Python hacía
// `re.findall(r'\d+', texto)[0]` sobre el texto ENTERO, lo cual era
// razonable para un párrafo corto pegado a mano (el primer número del texto
// casi siempre era el de la propia volatilidad), pero deja de tener sentido
// con una página o PDF completos: coge el primer número que aparezca en
// CUALQUIER parte del documento (una versión, un año, un número de página...)
// sin relación alguna con la volatilidad real. Restringir la búsqueda al
// entorno cercano a la mención es la corrección necesaria para que el dato
// siga siendo significativo en documentos largos.
const VENTANA_VOLATILIDAD = 80;

/**
 * Dentro de un fragmento de texto, extrae el número más probable de ser un
 * porcentaje de volatilidad: prioriza uno pegado a "%" (señal fuerte), y si
 * no hay ninguno, cualquier número que NO parezca un año (4 cifras entre
 * 1900 y 2099) — un "2021" cerca de "volatility" en un whitepaper real casi
 * siempre es una fecha del texto ("en 2021 esperamos..."), no un dato de
 * volatilidad, y confundirlo dispara un 100% de riesgo sin sentido.
 * @param {string} entorno
 * @returns {number|null}
 */
function extraerNumeroVolatilidad(entorno) {
  const conPorcentaje = entorno.match(/(\d+(?:\.\d+)?)\s*%/);
  if (conPorcentaje) return parseFloat(conPorcentaje[1]);

  const numeros = entorno.match(/\d+/g) || [];
  for (const n of numeros) {
    const valor = parseFloat(n);
    const pareceAnio = n.length === 4 && valor >= 1900 && valor <= 2099;
    if (!pareceAnio) return valor;
  }
  return null;
}

/**
 * Extrae el valor numérico de volatilidad (%) mencionado en el texto, cerca
 * de la mención real (no el primer número de todo el documento).
 * @param {string} textoNorm - Texto ya normalizado.
 * @returns {number|undefined} Valor de volatilidad en %, o undefined si no
 *   se menciona ninguno de los disparadores.
 */
export function detectarVolatilidad(textoNorm) {
  const disparadores = ['volatilidad', 'movido', 'oscilacion fuerte', 'volatility', 'volatile', 'sharp swing', 'sharp movement'];

  let indice = -1;
  for (const d of disparadores) {
    const i = textoNorm.indexOf(d);
    if (i !== -1 && (indice === -1 || i < indice)) indice = i;
  }
  if (indice === -1) return undefined;

  const inicio = Math.max(0, indice - VENTANA_VOLATILIDAD);
  const fin = Math.min(textoNorm.length, indice + VENTANA_VOLATILIDAD);
  const entorno = textoNorm.slice(inicio, fin);

  const numero = extraerNumeroVolatilidad(entorno);
  if (numero !== null) return numero;
  if (['extrema', 'fuerte', 'extreme', 'sharp', 'strong'].some((p) => entorno.includes(p))) return 50.0;
  return 20.0;
}

/**
 * Interpola linealmente un valor de volatilidad (%) a una "certeza" 0-1.
 * @param {number} v - Volatilidad en %.
 * @returns {number} Certeza entre 0.0 y 1.0.
 */
export function certezaVolatilidad(v) {
  if (v <= 10) return 0.0;
  if (v >= 40) return 1.0;
  return (v - 10) / (40 - 10);
}

/**
 * Normaliza los 3 pesos del panel de experto para que sumen 1.0,
 * con la misma protección de división por cero que el sidebar de Streamlit.
 * @param {number} pesoEquipo
 * @param {number} pesoSeguridad
 * @param {number} pesoMercado
 * @returns {{equipo: number, seguridad: number, mercado: number}}
 */
export function normalizarPesos(pesoEquipo, pesoSeguridad, pesoMercado) {
  let suma = pesoEquipo + pesoSeguridad + pesoMercado;
  if (suma === 0) suma = 1;
  return {
    equipo: pesoEquipo / suma,
    seguridad: pesoSeguridad / suma,
    mercado: pesoMercado / suma,
  };
}

/**
 * Analiza un texto libre y devuelve el veredicto de riesgo, equivalente a
 * `analizar_noticia(entrada_texto, pesos_dinamicos)` en crypto_riesgos.py.
 *
 * @param {string} entradaTexto - Texto libre introducido por el usuario.
 * @param {{equipo: number, seguridad: number, mercado: number}} pesos - Pesos normalizados (suman 1.0).
 * @returns {null | {
 *   porcentaje_total: number,
 *   riesgo_equipo: number,
 *   riesgo_seguridad: number,
 *   riesgo_mercado: number,
 *   bitacora: string[],
 *   estado: 'DENEGADO'|'PRECAUCIÓN'|'ACEPTABLE',
 *   mensaje: string
 * }}
 */
export function analizarNoticia(entradaTexto, pesos) {
  const textoNorm = normalizarTexto(entradaTexto);

  const opacidad = detectarOpacidadEquipo(textoNorm);
  const inseguridad = detectarInseguridadCodigo(textoNorm);
  const volatilidad = detectarVolatilidad(textoNorm);

  // Ningún hecho detectado -> null, igual que engine.resultado quedando None.
  if (opacidad === undefined && inseguridad === undefined && volatilidad === undefined) {
    return null;
  }

  const bitacora = [];
  let rEquipo = 0.0;
  let rSeguridad = 0.0;
  let rMercado = 0.0;

  // Cada categoría deja constancia en la bitácora tanto si se detecta algo
  // (para bien o para mal) como si no: antes, una categoría sin ninguna
  // coincidencia se omitía en silencio, lo que confundía "no hay datos" con
  // "está todo bien" (p. ej. "¿por qué la caja de cristal no habla de la
  // seguridad?"). Ahora siempre queda explícito por qué falta una línea.
  // opacidad/inseguridad solo pueden valer 1.0/0.5/0.0 (nunca un valor
  // intermedio real: son 3 niveles discretos, no un conteo). El 0% NO
  // significa "no se sabe" (eso ya lo cubre el `else`/undefined de abajo):
  // significa que SÍ se encontró una señal, y era la más favorable posible
  // (p. ej. "audit by third party"). El mensaje anterior ("Alerta ... al
  // 0%") sonaba a que seguía habiendo alerta, solo que a intensidad 0 —
  // aquí se distingue el texto por nivel para que el 0% se lea como lo que
  // es: una señal positiva, no la ausencia de datos.
  if (opacidad !== undefined) {
    rEquipo = opacidad;
    if (opacidad === 0) {
      bitacora.push('- Equipo Fundador: Señal positiva — se menciona un equipo identificado/transparente. Riesgo: 0%.');
    } else if (opacidad === 0.5) {
      bitacora.push('- Equipo Fundador: Equipo bajo pseudónimo o poco conocido. Riesgo: 50%.');
    } else {
      bitacora.push('- Equipo Fundador: Alerta de ocultamiento del equipo. Riesgo: 100%.');
    }
  } else {
    // ⚠️ en vez de "-": marca visualmente en el popup que esta categoría se
    // quedó SIN datos (ni a favor ni en contra), a diferencia de las líneas
    // con un riesgo ya calculado (aunque sea 0%).
    bitacora.push('⚠️ Equipo Fundador: no se encontró ninguna mención sobre la transparencia del equipo (ni a favor ni en contra).');
  }
  if (inseguridad !== undefined) {
    rSeguridad = inseguridad;
    if (inseguridad === 0) {
      bitacora.push('- Seguridad Técnica: Señal positiva — se menciona una auditoría o revisión de código. Riesgo: 0%.');
    } else if (inseguridad === 0.5) {
      bitacora.push('- Seguridad Técnica: Revisión parcial o en curso. Riesgo: 50%.');
    } else {
      bitacora.push('- Seguridad Técnica: Alerta por falta de revisión. Riesgo: 100%.');
    }
  } else {
    bitacora.push('⚠️ Seguridad Técnica: no se encontró ninguna mención de auditoría o revisión de código (ni a favor ni en contra).');
  }
  if (volatilidad !== undefined) {
    const certeza = certezaVolatilidad(volatilidad);
    rMercado = certeza;
    bitacora.push(`- Comportamiento del Mercado: Nivel de inestabilidad al ${Math.trunc(certeza * 100)}%.`);
  } else {
    bitacora.push('⚠️ Comportamiento del Mercado: no se menciona la volatilidad del proyecto en el texto.');
  }

  const riesgoTotal = rEquipo * pesos.equipo + rSeguridad * pesos.seguridad + rMercado * pesos.mercado;
  const porcentajeFinal = Math.trunc(riesgoTotal * 100);

  let estado;
  let mensaje;
  if (porcentajeFinal >= 75) {
    estado = 'DENEGADO';
    mensaje = "El proyecto tiene demasiadas 'banderas rojas'. Altamente probable que sea una estafa (Rug-pull) o colapse.";
  } else if (porcentajeFinal >= 40) {
    estado = 'PRECAUCIÓN';
    mensaje = 'El proyecto presenta deficiencias serias. Invierta solo el dinero que esté dispuesto a perder.';
  } else {
    estado = 'ACEPTABLE';
    mensaje = 'El proyecto cumple con los estándares básicos de transparencia y seguridad.';
  }

  return {
    porcentaje_total: porcentajeFinal,
    riesgo_equipo: Math.trunc(rEquipo * 100),
    riesgo_seguridad: Math.trunc(rSeguridad * 100),
    riesgo_mercado: Math.trunc(rMercado * 100),
    bitacora,
    estado,
    mensaje,
  };
}
