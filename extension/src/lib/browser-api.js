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

// browser-api.js
//
// Shim mínimo cross-browser: Firefox expone `browser.*` (Promises nativas),
// Chrome/Edge/Brave/Opera exponen `chrome.*` (también Promises nativas desde
// Chrome 88+ cuando no se pasa callback). No hace falta el polyfill
// `webextension-polyfill` para el subconjunto de APIs que usa esta extensión
// (storage, scripting, tabs).
export const api = (typeof globalThis.browser !== 'undefined') ? globalThis.browser : globalThis.chrome;
