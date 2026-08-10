// risk-engine.test.js
//
// Pruebas del motor puro con el test runner nativo de Node (>=18):
//   node --test extension/tests/risk-engine.test.js
//
// Cubren los mismos casos del plan de migración, para verificar paridad
// exacta con la app Streamlit original (crypto_riesgos.py).

import test from 'node:test';
import assert from 'node:assert/strict';
import { analizarNoticia, normalizarPesos } from '../src/lib/risk-engine.js';

const PESOS_DEFECTO = normalizarPesos(40, 40, 20);

test('Caso 1: las 3 categorías al máximo -> DENEGADO, total 100%', () => {
  const texto = 'El equipo es anonimo y el codigo esta sin auditoria. Se reporta una volatilidad del 45%.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_equipo, 100);
  assert.equal(r.riesgo_seguridad, 100);
  assert.equal(r.riesgo_mercado, 100);
  assert.equal(r.porcentaje_total, 100);
  assert.equal(r.estado, 'DENEGADO');
  assert.equal(r.bitacora.length, 3);
});

test('Caso 2: severidad media -> PRECAUCIÓN, sub-barras 50/50/50', () => {
  const texto = 'El fundador opera bajo un pseudonimo. El proyecto tiene una revision basica del codigo. Su volatilidad es del 25%.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_equipo, 50);
  assert.equal(r.riesgo_seguridad, 50);
  assert.equal(r.riesgo_mercado, 50);
  assert.equal(r.porcentaje_total, 50);
  assert.equal(r.estado, 'PRECAUCIÓN');
});

test('Caso 3: "no se reporta volatilidad" igualmente dispara riesgo de mercado (gotcha preservado)', () => {
  const texto = 'El equipo es publico y conocido. El codigo esta auditado e inspeccionado, no se reporta volatilidad.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_equipo, 0);
  assert.equal(r.riesgo_seguridad, 0);
  // Sin número explícito y sin "extrema"/"fuerte" -> volatilidad=20 -> certeza (20-10)/30 = 0.333... -> 33%
  assert.equal(r.riesgo_mercado, 33);
  assert.equal(r.estado, 'ACEPTABLE');
});

test('Caso 4: texto sin ninguna keyword -> null', () => {
  const texto = 'El clima de hoy es soleado y agradable para pasear por el parque.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r, null);
});

test('Caso 5: frontera exacta 40% -> PRECAUCIÓN, no ACEPTABLE', () => {
  const texto = 'El equipo es anonimo.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.porcentaje_total, 40);
  assert.equal(r.estado, 'PRECAUCIÓN');
  // 3 líneas siempre que se detecte AL MENOS una categoría: las otras dos
  // (Seguridad, Mercado) dejan constancia explícita de que no hay señal, en
  // vez de omitirse en silencio.
  assert.equal(r.bitacora.length, 3);
  assert.ok(r.bitacora.some((l) => l.includes('Seguridad Técnica') && l.includes('no se encontró')));
  assert.ok(r.bitacora.some((l) => l.includes('Comportamiento del Mercado') && l.includes('no se menciona')));
});

test('Caso 6: pesos a 0 -> total 0% ACEPTABLE, pero sub-barras siguen en 100/100/100', () => {
  const texto = 'El equipo es anonimo y el codigo esta sin auditoria. Se reporta una volatilidad del 45%.';
  const pesosCero = normalizarPesos(0, 0, 0);
  const r = analizarNoticia(texto, pesosCero);
  assert.equal(r.riesgo_equipo, 100);
  assert.equal(r.riesgo_seguridad, 100);
  assert.equal(r.riesgo_mercado, 100);
  assert.equal(r.porcentaje_total, 0);
  assert.equal(r.estado, 'ACEPTABLE');
});

test('Truncamiento (no redondeo): certeza de volatilidad 39 -> 96%, no 97%', () => {
  // (39-10)/30 = 0.9666... * 100 = 96.66... -> Math.trunc = 96 (Math.round daría 97)
  const texto = 'Se reporta una volatilidad del 39%.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_mercado, 96);
});

test('Prioridad if/elif/elif: "sin revision" (alta) gana sobre "revision basica" si ambas aparecen', () => {
  const texto = 'El proyecto tiene sin revision del codigo, aunque hubo una revision basica preliminar.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_seguridad, 100);
});

test('Vocabulario ampliado: mencionar una auditora real (CertiK) cuenta como seguridad baja', () => {
  const texto = 'El contrato inteligente fue auditado por CertiK antes del lanzamiento.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_seguridad, 0);
});

test('Vocabulario ampliado: "equipo doxxed" cuenta como opacidad de equipo baja', () => {
  const texto = 'Nuestro equipo doxxed está verificado públicamente.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_equipo, 0);
});

test('Bilingüe: whitepaper en inglés con equipo anónimo y sin auditar -> DENEGADO', () => {
  const texto = 'The team behind this project is anonymous and the smart contract is unaudited. Volatility of 45%.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_equipo, 100);
  assert.equal(r.riesgo_seguridad, 100);
  assert.equal(r.estado, 'DENEGADO');
});

test('Bug real: un número lejano al inicio del documento (versión, fecha...) ya NO se confunde con la volatilidad', () => {
  // Reproduce el caso encontrado analizando un whitepaper real: "Version 1.2"
  // en la portada, seguido mucho más adelante por una mención de
  // volatilidad SIN ningún número cerca. Antes del fix, el "1" de "1.2" se
  // colaba como si fuera el valor de volatilidad (certeza 0%, resultado sin
  // sentido). Ahora, al no haber ningún número EN LA VENTANA cercana a la
  // mención real, debe caer al valor por defecto (20 -> certeza 33%).
  const texto = 'Whitepaper Version 1.2. '
    + 'x'.repeat(200) // relleno para simular distancia real en un documento largo
    + ' Cryptocurrencies are inherently volatile assets in this industry.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  // certeza por defecto: (20-10)/30 = 0.333... -> 33%, NO 0%.
  assert.equal(r.riesgo_mercado, 33);
});

test('Bug real: un año cercano a la mención de volatilidad no se confunde con un porcentaje', () => {
  // Reproduce el segundo bug real encontrado con el mismo whitepaper: tras
  // acotar la búsqueda a una ventana cercana, el texto real dice algo como
  // "...will continue to rise in 2021 and beyond. Derivatives are used to
  // hedge cryptocurrency volatility risk..." — el "2021" cae DENTRO de la
  // ventana cercana a "volatility" y, sin este fix, se interpretaba como
  // "volatilidad del 2021%" (certeza 100%, sin sentido). Debe descartarse
  // por parecer un año y caer al valor por defecto (33%), no a un "%" real
  // si tampoco lo hay.
  const texto = 'Crypto derivatives will continue to rise in 2021 and beyond. '
    + 'Derivatives are used to hedge cryptocurrency volatility risk in this industry.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_mercado, 33);
});

test('Un porcentaje real sigue ganando aunque haya un año cerca', () => {
  const texto = 'In 2021, the token volatility was 45%, a notable spike for the market.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_mercado, 100); // certeza: (45>=40) -> 1.0 -> 100%
});

test('Bilingüe: whitepaper en inglés citando una auditora conocida -> seguridad baja', () => {
  // "public"/"well known" sueltos ya NO cuentan (ver test de colisión de
  // substring más abajo); hace falta la frase referida al equipo.
  const texto = 'Our smart contract was audited by CertiK prior to launch, and we have a well known team that is fully public.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_seguridad, 0);
  assert.equal(r.riesgo_equipo, 0);
  assert.equal(r.estado, 'ACEPTABLE');
  // riesgo_equipo=0 es una señal POSITIVA detectada (equipo transparente),
  // no ausencia de datos -> el texto debe leerse en positivo, no como alerta.
  assert.ok(r.bitacora.some((l) => l.includes('Equipo Fundador') && l.includes('Señal positiva')));
});

test('Bug real: "Public-sale price" en una tabla de tokenomics NO cuenta como equipo transparente', () => {
  // Bug real encontrado analizando el whitepaper de MemeBank: la palabra
  // suelta "public" (de "Public-sale price", nada que ver con el equipo)
  // disparaba antes una falsa señal de transparencia del equipo.
  const texto = 'Public-sale price $0.1. Our roadmap includes an audit by third party before launch.';
  const r = analizarNoticia(texto, PESOS_DEFECTO);
  assert.ok(r.bitacora.some((l) => l.includes('Equipo Fundador') && l.includes('no se encontró')));
  assert.equal(r.riesgo_seguridad, 0); // "audit by third party" sí se detecta
});
