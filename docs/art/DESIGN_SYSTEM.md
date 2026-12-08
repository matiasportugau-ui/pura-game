# PURA GAME — Sistema de Diseño y Contratos UI (A1)

**Versión:** 1.0 · **Fuente de tokens:** [`design-tokens.json`](./design-tokens.json) · **Schema:** `contracts/schemas/design-tokens.schema.json`  
**Mundo lógico:** `540 × 960` (`9:16`) · **Lienzo de referencia:** `1080 × 1920` · **Idioma base:** Español de Uruguay (`es-UY`)

---

## 1. Arquitectura Espacial, Escalado y Geometría de Juego

### 1.1 Mundo lógico invariante (`540 × 960`)
La simulación y el renderizado del campo de juego operan siempre sobre un mundo lógico fijo de `540 × 960` unidades (`Phaser.Scale.FIT` centrado), garantizando que ningún tamaño de pantalla otorgue ventaja visual ni modifique tiempos de caída o distancias entre carriles.

| Zona / Coordenada | Rango Y (lógico) | Rango X (lógico) | Responsable | Regla de no-oclusión |
|---|---|---|---|---|
| **HUD Superior** | `16 – 144` | `16 – 524` | UI DOM / Overlay | Nunca invade `y ≥ 148`; no tapa pistas ni spawns |
| **Corredor de Carriles (3 carriles)** | `148 – 760` | `30 – 510` | Phaser | Centros exactos: `110`, `270`, `430` (ancho `160 px` c/u) |
| **Cameos de Personajes** | `156 – 270` / bordes | `12 – 110` o `430 – 528` | Phaser | Laterales o banda segura; nunca tapan ítems activos |
| **Avatar Jugable** | `776 – 864` (pivote `y=820`) | `110 / 270 / 430` | Phaser | Pivote `(0.5, 0.5)` en `(laneCenterX, 820)` |
| **Controles Táctiles y Diálogo** | `848 – 944` | `16 – 524` | UI DOM | Solo en táctil; ocultos en teclado/mando (se muestran ayudas de tecla) |

### 1.2 Adaptación Responsive y Puestos
- **Móvil compacto (`360 × 640`) y moderno (`390 × 844`):** Escala proporcional `FIT` respetando `env(safe-area-inset-top/bottom)` en la cáscara DOM sin recortar el lienzo `540 × 960`.
- **Escritorio (`1440 × 900` / `16:9`) y puesto horizontal:** El área jugable conserva `9:16` centrada. Los márgenes laterales muestran fondo neutro cálido `#F8F8F8`/`#F8E8D8` o resumen estático sin pistas en tiempo real ni ventaja competitiva.
- **Modo Teclado / Mando:** Al detectar entrada de teclado (`ArrowLeft/Right`, `A/D`, `Space`, `Enter`, `Escape`) o Gamepad API, se ocultan las zonas táctiles en pantalla y se muestra una leyenda discreta de teclas/botones fuera del corredor de caída.

---

## 2. Separación Estricta: UI DOM vs Overlays Phaser

| Capa | Tecnología | Elementos | Razón técnica |
|---|---|---|---|
| **Menús, modales y accesibilidad** | **UI DOM (HTML/CSS)** | `screen.kiosk`, `screen.home`, `screen.profile`, `screen.settings`, `screen.leaderboard`, `screen.collection`, `screen.pause`, `screen.verification`, `screen.results`, selector de idioma, skip-link | Foco de teclado nativo, lectores de pantalla (`aria-live`, `role="dialog"`), `Bodoni Moda` y `Figtree` nítidas en los 9 idiomas (incluyendo `ru`, `uk`, `zh-Hans`) y Liquid Glass real. |
| **Escena de juego** | **Phaser 3 Canvas** | Fondo `pura-kitchen-main`, guías de carriles, alimentos cayendo, avatar, Martín/Caroina/Diego/Emma/Delivery D, partículas leves | Sincronización a 60 Hz con snapshots de `game-core`, sin reflow DOM durante la caída. |
| **HUD y toast sobre partida** | **UI DOM sincronizada** | Barra de **Aura**, score tabular, multiplicador `×2`, racha, botón `Poder PURA`, botón `Pausa`, burbuja de diálogo (`aria-live="polite"`) | Tipografía accesible ≥ 16 px, botones ≥ 48×48 px y subtítulos accesibles para eventos de voz/SFX. |

---

## 3. Paleta Brand v2, Semántica y Reglas de Contraste

### 3.1 Colores Oficiales (Tokenizados en `design-tokens.json`)

| Token | Hex | Rol | Contraste / Regla obligatoria |
|---|---|---|---|
| `color.brand.bgBase` | `#F8F8F8` | Fondo base blanco hueso | Fondo general de aplicación y márgenes |
| `color.brand.surface` | `#FFFFFF` | Tarjetas sólidas y campos | Permite `textPrimary` y `textSecondaryWhiteOnly` |
| `color.brand.surfaceCarta` | `#F8E8D8` | Superficie cálida tipo carta | **D-29:** Prohibido `#6B6B6B` encima (4,45:1 falla AA). Usar `#080808` (16,71:1) o `#781808` (9,07:1) |
| `color.brand.textPrimary` | `#080808` | Texto principal | 18,86:1 sobre blanco · 16,71:1 sobre crema |
| `color.brand.titleWine` | `#781808` | Títulos y marca | 10,23:1 sobre blanco · 9,07:1 sobre crema |
| `color.brand.actionWine` | `#781808` | Botones primarios y barra Aura | Texto `#F8F8F8` (10,23:1) |
| `color.brand.actionWineHover` | `#5E1306` | Hover / activo primario | > 12,5:1 con texto `#F8F8F8` |
| `color.brand.textSecondaryWhiteOnly` | `#6B6B6B` | Texto secundario **solo** sobre `#FFFFFF` / `#F8F8F8` | 5,02:1 sobre blanco |
| `color.brand.textSecondaryGlass` | `#575757` | Texto secundario sobre vidrio claro | ≥ 6,1:1 sobre `glass.lightBg` / `glass.strongBg` |
| `color.brand.borderSubtle` | `#E2DCD8` | Bordes finos y tracks | Separadores estructurales |
| `color.brand.logoYellowOnly` | `#E8E898` | Fondo interior del logo circular | **D-28:** Exclusivo del logo y favicon; prohibido en UI |

### 3.2 Colores Semánticos de Juego (Siempre con Doble Codificación)
Nunca comunicar estado únicamente por color. Todo estado combina **color + ícono SVG + forma geométrica + etiqueta textual**:
- **Apto / Recoger (`safe`):** Fondo `#E8F4ED`, borde `#1D6B44`, texto `#124A2E` (> 8:1) + ícono `ui.action.safe` (escudo con tilde).
- **Contiene Gluten / Esquivar (`gluten`):** Fondo `#FCECEB`, borde `#B01C18`, texto `#781808` (> 7:1) + ícono `ui.action.gluten` (espiga tachada en octógono/triángulo).
- **Falta Información / Verificar (`verify`):** Fondo `#FFF5E0`, borde `#995A00`, texto `#5C3600` (> 7,5:1) + ícono `ui.action.verify` (lupa sobre tarjeta).
- **Multiplicador `×2` y Milagro Dorado (`comboGold`):** Fondo `#FFF4CC`, borde `#A67400`, texto `#4D3400` (> 9:1) + ícono `ui.combo.x2` / `ui.emma.basket`.

---

## 4. Materiales Liquid Glass y Respaldos de Accesibilidad

| Material | Token | Fondo | Backdrop-filter | Respaldo `@supports not` | Respaldo `prefers-reduced-transparency` |
|---|---|---|---|---|---|
| **Cristal claro** | `glass.light` | `rgba(255,255,255,0.64)` | `blur(26px) saturate(180%)` | `rgba(255,255,255,0.94)` | `#FFFFFF` sólido |
| **Cristal fuerte** | `glass.strong` | `rgba(255,255,255,0.76)` | `blur(30px) saturate(190%)` | `rgba(255,255,255,0.95)` | `#FFFFFF` sólido |
| **Cristal oscuro** | `glass.dark` | `rgba(18,8,5,0.58)` | `blur(22px) saturate(160%)` | `rgba(18,8,5,0.88)` | `#120805` sólido |
| **Botón bordó** | `glass.wine` | `rgba(120,24,8,0.86)` | `blur(20px) saturate(170%)` | `rgba(120,24,8,0.96)` | `#781808` sólido |

**Regla de sombras:** Todas las sombras usan base bordó/café (`rgba(120,24,8,0.08)` o `rgba(60,16,6,0.16)`), jamás negro puro sobre superficies claras.

---

## 5. Tipografía, Licencias y Expansión para 9 Locales

- **Display (`Bodoni Moda`, SIL Open Font License):** Pesos 400–600 (cursiva `<em>` peso 400 para énfasis editorial). Restricción estricta: **tamaño ≥ 24 px**.
  - Pila de respaldo: `"Bodoni Moda", "Noto Serif", "Noto Serif SC", "Iowan Old Style", Georgia, serif`
- **UI y Lectura (`Figtree`, SIL Open Font License):** Pesos 400–700. Restricción estricta: **tamaño base ≥ 16 px** en toda la interfaz, HUD legible, fichas y botones. Usar `font-variant-numeric: tabular-nums` en puntaje, tiempo, Aura y récords.
  - Pila de respaldo: `"Figtree", "Noto Sans", "Noto Sans SC", system-ui, -apple-system, "Segoe UI", sans-serif`
- **Cobertura de 9 locales:** `es-UY` (Español), `en` (English), `pt-BR` (Português), `fr` (Français), `it` (Italiano), `de` (Deutsch), `ru` (Русский, cirílico), `zh-Hans` (简体中文, CJK), `uk` (Українська, cirílico).
- **Reglas de expansión de texto:**
  - Todo contenedor de botón pill o chip reserva al menos **+35 % de holgura horizontal** respecto a `es-UY` (crítico para `de` y `ru`).
  - Ningún botón usa altura fija rígida; usar `min-height: 52px` y `padding-inline: 20px` con `flex-wrap` permitido en fichas.
  - **Cero texto traducible incrustado en SVGs:** Los badges dietarios y los botones de acción importan únicamente el pictograma SVG; la etiqueta textual se renderiza en DOM mediante clave `i18n`.
  - **Lenguaje 100 % neutral sin género** en los 9 idiomas; prohibido cualquier selector o metadato de género.

---

## 6. Movimiento y Reducción de Movimiento (`prefers-reduced-motion`)

- **Curva estándar:** `180ms cubic-bezier(0.2, 0.7, 0.2, 1)` para hover/foco; `250ms` elevación; `110ms` cambio de carril del avatar; `scale(0.97)` al presionar.
- **Con `prefers-reduced-motion: reduce` (o toggle manual en `screen.settings`):**
  - Se desactivan rebotes, sacudidas de cámara, partículas flotantes, pulso de barra Aura y transiciones de tarjeta (`0ms`).
  - El cambio de carril es instantáneo o con fade de `0ms`.
  - Los avisos de racha/poder/error sustituyen destellos por un cambio de insignia estática de alto contraste.
  - **Regla de equidad:** La velocidad de caída de los ítems y el tiempo de partida (`90 s`) **no cambian** con movimiento reducido.

---

## 7. Inventario de Componentes y Estados

| Componente | Dimensiones / Tokens | Estados obligatorios | Accesibilidad (ARIA / Teclado) | Assets asociados |
|---|---|---|---|---|
| **Botón Primario (`pura-btn-wine`)** | `min-h: 52px`, `radius: 999px`, texto `16px` `#F8F8F8` | `default`, `hover` (`brightness(1.08)`), `focus` (`2px solid #080808` / `#F8F8F8` offset `3px`), `pressed` (`scale(0.97)`), `disabled` (opacidad `0.48` + ícono/cursor + sin depender solo del color), `loading` (spinner + texto estable) | `<button type="button">`, `aria-busy` en loading, `aria-disabled` | — |
| **Botón Secundario (`pura-btn-line`)** | `min-h: 52px`, `radius: 999px`, borde `1.5px #781808`, texto `#781808` | `default`, `hover` (`#F8E8D8` tint), `focus`, `pressed`, `disabled` | `<button>`, foco visible garantizado | — |
| **Selector de Idioma (`LanguageSelector`)** | Pill `min-h: 48px`, lista desplegable o modal `max-w: 440px`, 9 autodenominaciones | `default`, `open`, `focus`, `selected` (checkmark + borde `#781808`), `error` (si falla carga de locale, fallback explícito) | `aria-haspopup="listbox"` o grupo de botones radio con `aria-checked`, preserva `lang` en `<html lang>` | — |
| **Barra de Aura (`AuraMeter`)** | Ancho `210px`, alto `26px`, `radius: 999px`, etiqueta **"Aura"** + `60/100` | `normal` (61–100), `medium` (21–60), `low` (`<=20`, ícono alerta + borde `#B01C18` + aviso textual), `recovering` (+flash sutil), `depleted` (0) | `role="progressbar"`, `aria-label="Aura"`, `aria-valuenow`, `aria-valuemin="0"`, `aria-valuemax="100"` | `ui.aura.icon` |
| **Contador de Puntos y Multiplicador (`ScoreCounter`)** | Texto `24px` `tabular-nums`, pill `×2` adyacente `min-h: 36px` | `default`, `increment` (pop `240ms`), `multiplierActive` (`×2` visible con fondo `#FFF4CC` y borde `#A67400`), `frozen` (en pausa/verificación) | `aria-live="off"` durante tick continuo (anunciar solo hitos importantes) | `ui.combo.x2` |
| **Indicador de Racha (`StreakBadge`)** | Pill compacta `min-h: 36px`, muestra `🔥/★ N` | `idle` (`0`), `active` (`1..20+`), `milestone` (`3/5/10/15/20` con halo dorado suave) | Etiqueta textual localizada de racha | — |
| **Botón Poder PURA (`PowerPuraButton`)** | Pill/botón `min-h: 48px`, `min-w: 112px`, `powerPuraBg` `#300A03` | `charging` (progreso `n/15` visible), `ready` (habilitado, borde crema `#F8E8D8`), `active` (cuenta regresiva `5s` cámara lenta), `spent` (usado en ronda, estado `disabled`) | `aria-pressed`, atajo `Space` / `E` documentado en tooltip/teclado | `ui.power.pura` |
| **Chips Dietarios (`DietaryChip`)** | `min-h: 36px`, `radius: 999px`, ícono `20×20` + texto `16px` | `default`, `active` (`aria-pressed="true"`), `disabled` | **Regla D-10:** Siempre ícono + texto, nunca solo ícono | `badge.sin_gluten`, `badge.sin_azucar`, `badge.sin_lactosa`, `badge.keto`, `badge.vegetariano` |
| **Burbuja de Diálogo (`DialogueToast`)** | Ancho máx `480px`, `glass.strong`, anclada en `y: 848..932` o superior segura | `hidden`, `entering`, `visible` (retrato mini + frase), `critical` (borde `#781808`) | `aria-live="polite"` (normal) / `assertive` (rescate/error crítico); subtítulo completo siempre visible | Retrato de personaje |
| **Ficha de Verificación (`VerificationModal`)** | Tarjeta `max-w: 492px`, `glass.strong` + bloque datos `#F8E8D8`, 3 botones `min-h: 52px` | `answering` (escena congelada, 3 opciones: Recoger / Esquivar / Falta información), `feedback_correct`, `feedback_incorrect`, `loading` | `role="dialog"`, `aria-modal="true"`, trap de foco, teclas `1/2/3` o flechas | `ui.action.safe`, `ui.action.gluten`, `ui.action.verify` |
| **Control Táctil (`TouchLaneControls`)** | Dos zonas laterales `y: 848..944`, `w: 150px` izq/der + botón central opcional o tap en carril | `touch_visible`, `pressed` (feedback sutil `0.15`), `hidden_on_keyboard` | `aria-label` («Mover izquierda», «Mover derecha») cuando se renderiza como botón accesible | — |
| **Tarjeta de Alimento (`CollectionCard`)** | `radius: 24px`, imagen `96×96`, texto en `#080808` sobre `#FFFFFF`/`#F8E8D8` | `locked` (silueta + «Por descubrir»), `unlocked` (detalle completo + fuente), `focused`, `error` | `<article>` con encabezado semántico y badges con texto | `food.*` (Workstream B) |
