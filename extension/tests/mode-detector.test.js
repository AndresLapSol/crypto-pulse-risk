// mode-detector.test.js
//
//   node --test extension/tests/mode-detector.test.js

import test from 'node:test';
import assert from 'node:assert/strict';
import { detectarModo } from '../src/lib/mode-detector.js';

test('Texto de lanzamiento de proyecto -> "proyecto"', () => {
  const texto = 'El equipo presenta su whitepaper para el lanzamiento de un nuevo token en preventa.';
  assert.equal(detectarModo(texto), 'proyecto');
});

test('Texto de noticia de mercado -> "mercado"', () => {
  const texto = 'El precio de Bitcoin cae tras el anuncio de una nueva regulacion y ballenas vendiendo en el exchange.';
  assert.equal(detectarModo(texto), 'mercado');
});

test('Texto ambiguo/sin pistas -> por defecto "proyecto"', () => {
  const texto = 'El clima de hoy es soleado y agradable para pasear por el parque.';
  assert.equal(detectarModo(texto), 'proyecto');
});

test('Empate exacto de pistas (1 vs 1) -> por defecto "proyecto"', () => {
  // 'whitepaper' (proyecto) vs 'mercado' (mercado): 1 pista de cada lista.
  const texto = 'El proyecto presenta su whitepaper y esto afecta el mercado.';
  assert.equal(detectarModo(texto), 'proyecto');
});
