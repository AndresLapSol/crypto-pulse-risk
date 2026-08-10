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

// extract-text.js
//
// Script standalone inyectado bajo demanda con `scripting.executeScript`
// (NO se declara en `content_scripts` del manifest, así se evita pedir
// host_permissions amplios o persistentes). Su valor de retorno se recoge
// como "completion value" del último statement ejecutado.
//
// Prioriza el contenido del ARTÍCULO sobre el body entero: document.body.innerText
// arrastra menús de navegación, "noticias relacionadas", pies de página, avisos
// de cookies, etc. — ruido que puede contener palabras clave sueltas (p. ej.
// "colapso", "caída") que distorsionan el análisis aunque no tengan nada que
// ver con el texto que el usuario realmente quiere analizar.
(function extractPageText() {
  try {
    const SELECTORES_ARTICULO = [
      'article',
      '[itemprop="articleBody"]',
      'main article',
      '.post-content',
      '.entry-content',
      '.article-body',
      '.article-content',
      'main',
      '[role="main"]',
    ];

    const MIN_CHARS_ARTICULO = 200; // por debajo de esto, probablemente el selector no es el contenido real

    for (const selector of SELECTORES_ARTICULO) {
      const el = document.querySelector(selector);
      const texto = el ? el.innerText.trim() : '';
      if (texto.length >= MIN_CHARS_ARTICULO) return texto;
    }

    // Fallback: nada que se parezca a un contenedor de artículo con
    // suficiente texto -> el body entero, como antes.
    return document.body ? document.body.innerText : '';
  } catch (err) {
    return '';
  }
})();
