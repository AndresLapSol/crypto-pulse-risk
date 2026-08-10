// market-engine.test.js
//
//   node --test extension/tests/market-engine.test.js
//
// Casos análogos a risk-engine.test.js pero para el motor "Noticia de
// Mercado" (riesgo de caída de una cripto ya existente -> INVERTIR/MANTENER/VENDER).

import test from 'node:test';
import assert from 'node:assert/strict';
import { analizarNoticiaMercado, normalizarPesosMercado } from '../src/lib/market-engine.js';

const PESOS_DEFECTO = normalizarPesosMercado(30, 30, 40);

test('Las 3 categorías al máximo -> VENDER, total 100%', () => {
  const texto = 'La moneda enfrenta una demanda regulatoria, sufrió un hackeo y hay panico y venta masiva en el mercado.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_regulatorio, 100);
  assert.equal(r.riesgo_seguridad, 100);
  assert.equal(r.riesgo_sentimiento, 100);
  assert.equal(r.porcentaje_total, 100);
  assert.equal(r.estado, 'VENDER');
  assert.equal(r.bitacora.length, 3);
});

test('Señales favorables -> INVERTIR, total 0%', () => {
  const texto = 'La moneda obtuvo aprobacion regulatoria, sin incidentes de seguridad reportados, y hay adopcion institucional en alza.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_regulatorio, 0);
  assert.equal(r.riesgo_seguridad, 0);
  assert.equal(r.riesgo_sentimiento, 0);
  assert.equal(r.porcentaje_total, 0);
  assert.equal(r.estado, 'INVERTIR');
  // El 0% aquí es una señal POSITIVA detectada (todas las menciones eran
  // favorables), no ausencia de datos: el texto debe leerse en positivo.
  assert.ok(r.bitacora.every((l) => l.includes('Señal positiva')));
});

test('Severidad media en las 3 categorías -> MANTENER', () => {
  const texto = 'Hay incertidumbre regulatoria, se reporta una vulnerabilidad detectada en el protocolo y el mercado muestra cierta incertidumbre.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_regulatorio, 50);
  assert.equal(r.riesgo_seguridad, 50);
  assert.equal(r.riesgo_sentimiento, 50);
  assert.equal(r.porcentaje_total, 50);
  assert.equal(r.estado, 'MANTENER');
});

test('Texto sin ninguna keyword -> null', () => {
  const texto = 'El clima de hoy es soleado y agradable para pasear por el parque.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r, null);
});

test('Pesos a 0 -> total 0% pero sub-barras conservan el riesgo detectado', () => {
  const texto = 'La moneda enfrenta una demanda regulatoria, sufrió un hackeo y hay panico y venta masiva en el mercado.';
  const pesosCero = normalizarPesosMercado(0, 0, 0);
  const r = analizarNoticiaMercado(texto, pesosCero);
  assert.equal(r.riesgo_regulatorio, 100);
  assert.equal(r.riesgo_seguridad, 100);
  assert.equal(r.riesgo_sentimiento, 100);
  assert.equal(r.porcentaje_total, 0);
  assert.equal(r.estado, 'INVERTIR');
});

test('Puntuación por conteo: "hackeo" (alto) + "parche de seguridad" (medio) -> media, no el 100% de "primera coincidencia gana"', () => {
  // A diferencia de risk-engine.js (que replica el "primera coincidencia
  // gana" del Python original), market-engine.js promedia todas las
  // coincidencias distintas encontradas: (1*1.0 + 1*0.5) / 2 = 0.75 -> 75%,
  // no 100%. Esto evita que una única palabra alarmista aislada en un texto
  // largo (página/PDF completo) dispare el máximo de riesgo.
  const texto = 'Tras el hackeo del protocolo, el equipo lanzo un parche de seguridad de emergencia.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_seguridad, 75);
});

test('Bilingüe: noticia en inglés con hackeo + demanda + pánico vendedor -> VENDER', () => {
  const texto = 'The exchange was hacked and now faces a major lawsuit, triggering panic selling among investors.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_regulatorio, 100);
  assert.equal(r.riesgo_seguridad, 100);
  assert.equal(r.riesgo_sentimiento, 100);
  assert.equal(r.estado, 'VENDER');
});

test('Categorías sin señal dejan constancia explícita en la bitácora (no se omiten en silencio)', () => {
  const texto = 'La moneda enfrenta una demanda regulatoria.'; // solo dispara Regulatorio
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.bitacora.length, 3);
  assert.ok(r.bitacora.some((l) => l.includes('Entorno Regulatorio') && l.includes('Alerta legal')));
  assert.ok(r.bitacora.some((l) => l.includes('Seguridad del Ecosistema') && l.includes('no se encontraron')));
  assert.ok(r.bitacora.some((l) => l.includes('Sentimiento de Mercado') && l.includes('no se detectó')));
});

test('Una única mención bajista aislada entre varias alcistas no dispara el 100%', () => {
  // 1 mención "alto" (crash) + 3 menciones "bajo" (alza, rally, adopcion
  // institucional) -> (1*1.0 + 3*0.0) / 4 = 0.25 -> 25%, no 100%.
  const texto = 'A pesar de un breve crash puntual, el mercado sigue en alza, con un rally sostenido y fuerte adopcion institucional.';
  const r = analizarNoticiaMercado(texto, PESOS_DEFECTO);
  assert.equal(r.riesgo_sentimiento, 25);
});
