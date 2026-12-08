# Copilot

Este repo es la demo jugable de Pura Game. El sitio público es GitHub Pages, generado por `.github/workflows/pages.yml` desde `dist/`. No commitees `dist/`, `node_modules/` ni `.runtime/`.

Al proponer cambios:

- Mantené `es-UY` como idioma por defecto y los nueve locales que ya existen.
- El recurso visible se llama Aura. El personaje se llama Caroina.
- No agregues cuentas, ranking global ni sincronización con servidor.
- `vite.config.ts` tiene que seguir con `base: './'` para que Pages sirva el juego bajo `/pura-game/`.
- Los paquetes `packages/shared`, `packages/game-core`, `packages/dialogue`, `packages/i18n` y `packages/content` no importan Phaser, `window`, `document` ni red.
- Node 24. TypeScript estricto, `import type`, sin `enum` ni parameter properties.
- No inventes documentación de un lanzamiento comercial. La guía de juego es `docs/JUGAR.md` y el README dice cómo correr y cómo publicar.
