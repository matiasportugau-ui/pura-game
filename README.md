# Pura Game

Demo jugable de un arcade vertical sobre alimentación sin gluten.

**Jugar la última versión:** [https://matiasportugau-ui.github.io/pura-game/](https://matiasportugau-ui.github.io/pura-game/)

La primera visita necesita red. Después el service worker puede servir la partida desde la caché del navegador. Cómo se juega está en [docs/JUGAR.md](docs/JUGAR.md).

Esto es una demo pública para abrir y jugar. No es el lanzamiento comercial: no hay cuentas, ni ranking global, ni sincronización con un servidor. Esas piezas quedan para una etapa posterior.

## Qué incluye esta versión

- Partida de 90 segundos, tres carriles, Phaser 3 en un lienzo de 540×960.
- Español de Uruguay (`es-UY`) por defecto y ocho idiomas más: `en`, `pt-BR`, `fr`, `it`, `de`, `ru`, `zh-Hans`, `uk`. Cada uno se muestra con su autodenominación.
- Voces grabadas en `es-UY` (123 líneas, una sola voz). Los otros idiomas usan la voz del navegador (`speechSynthesis`) cuando el archivo no existe.
- Catálogo de comida de la demo: 18 casos. Aura es el recurso de la partida. No es un consejo médico, y el gluten no se presenta como sinónimo de comida insalubre.
- El personaje se llama Caroina.

## Requisitos para correrlo en esta máquina

- Node.js 24 o mayor
- npm 10 o mayor

Python 3 hace falta solo si vas a correr `npm run test:e2e` en local. Ese comando no entra en el deploy de GitHub Pages.

## Comandos

```bash
npm ci
npm run dev
npm test
npm run typecheck
npm run lint
npm run build
npm run preview
```

`npm run dev` agrega los manifiestos y levanta Vite en `127.0.0.1:5173`. `npm test` valida el contenido y corre las pruebas unitarias puras. `npm run build` genera `dist/`, copia assets y contenido, y audita el bundle. `npm run preview` sirve ese build en `127.0.0.1:4173`.

## Sin conexión

En desarrollo el service worker no precachea: el botón de Ajustes informa caché incompleta. El build de producción usa `CACHE_NAME = pura-game-e1-v1.1` en `public/sw.js`. Abrí el preview o el sitio una vez con red, entrá a **Ajustes** y verificá la preparación offline. Idioma, audio, perfil local y récords quedan en IndexedDB (`pura_game_db`).

## Arquitectura

- `packages/shared/` — contratos compartidos (`FoodEntity`, `RunConfig`, `GameState`, los nueve locales). Sin Phaser ni DOM.
- `packages/game-core/` — simulación determinista a 60 Hz (`Mulberry32`, `FairSpawner`, `GameEngine`). Sin Phaser, DOM ni red.
- `packages/dialogue/` — bolsas de variantes, enfriamientos y prioridad para avisos críticos.
- `packages/i18n/` — `es-UY` por defecto, sin detectar el idioma del dispositivo al arrancar.
- `packages/content/` — esquemas y catálogo.
- `content/i18n/` — textos de interfaz y diálogo en los nueve idiomas.
- `apps/web/` — cliente Phaser, input (tacto, teclado, gamepad), `SoundEngine`, IndexedDB y la UI.
- `assets/voice/es-UY/` — las líneas grabadas y su índice. `SoundEngine` reproduce el archivo si está en el índice. Si no está, usa la voz del navegador. Los efectos y la música de la demo siguen siendo audio procedural.
- `scripts/` — agrega manifiestos, verifica contenido y audita `dist/`.
- `.github/workflows/pages.yml` — en cada push a `main` corre `npm ci`, `npm test` y `npm run build`, y publica `dist/` en GitHub Pages.

`vite.config.ts` usa `base: './'`, así que el mismo build sirve en la raíz local y bajo `/pura-game/` en Pages.

## Banderas de la URL

- `?qa=1` muestra la barra para disparar los eventos de demostración. También se puede activar en Ajustes. Viene apagada.
- `?look=open` mueve al personaje libre en horizontal mientras la comida sigue cayendo en tres carriles.

## Publicación

El sitio sale de la rama `main` por GitHub Actions. No hace falta commitear `dist/`. El workflow no corre `test:e2e`.
