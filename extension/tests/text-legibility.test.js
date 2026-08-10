// text-legibility.test.js
//
//   node --test extension/tests/text-legibility.test.js

import test from 'node:test';
import assert from 'node:assert/strict';
import { pareceTextoLegible } from '../src/lib/text-legibility.js';

test('Texto normal en español se considera legible', () => {
  const texto = 'El equipo de este proyecto es público y conocido. El código ha sido auditado por una empresa externa y la volatilidad reportada es del veinte por ciento en los últimos meses de operación normal del mercado.';
  assert.equal(pareceTextoLegible(texto), true);
});

test('Texto normal en inglés se considera legible', () => {
  const texto = 'This is a whitepaper for a new cryptocurrency project. The team behind this project is public and well known, and the smart contract was audited by a reputable third party firm before the launch of the token.';
  assert.equal(pareceTextoLegible(texto), true);
});

test('Texto garbled (fuente sin ToUnicode, caso real) se considera ilegible', () => {
  // Fragmento real capturado de un PDF con este problema (fuente subset sin
  // tabla ToUnicode): pdf.js solo puede devolver los códigos de glifo tal
  // cual, sin palabras reconocibles.
  const texto = String.raw`!"#$%&'()*+,-&()&./0%/.&1-&*'/&2/,2/*"$3&4+%5(4*&1/*6//%&2,+7,/))(8/)&$%.&
    *'/&/)*$13()'#/%*9:"13(4&+,./,)&'$8/&1//%&2"*&(%&23$4/&*+&./;/%.&*'/&
    3/7(*(#$4-&$%.&6/3;$,/&+;&*'/(,&/)*$13()'/,)&6'(3/&(7%+,(%7&$%.&/<23+(*(%7&*'/&
    (%*/,/)*)&+;&*'/&#$=+,(*-9`;
  assert.equal(pareceTextoLegible(texto), false);
});

test('Texto muy corto no se bloquea (falta de datos suficientes para decidir)', () => {
  const texto = 'x1$#@2';
  assert.equal(pareceTextoLegible(texto), true);
});
