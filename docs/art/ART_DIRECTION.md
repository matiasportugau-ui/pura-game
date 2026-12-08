# PURA GAME — Dirección Artística y Moodboard (A0)

**Versión:** 1.0 · **Estado:** Propuesta provisional (pendiente de aprobación por PURA; reversible sin bloquear E1)  
**Alcance:** Vertical Slice E1 (`540 × 960` lógico, `1080 × 1920` referencia)  
**Fuentes de marca verificadas:** `PURA-CONTEXT.md`, `pura-restaurant/docs/design/BRAND-IDENTITY.md`, `BRAND-DECISIONS.md` (D-01 a D-30), `pura-app.css` y `pura-estilo.css`.

---

## 1. Reconocimiento de Marca y Procedencia de Recursos

Antes de definir la estética del juego se auditó la identidad oficial vigente (**Brand v2**) de **PURA — Postres & Panes inclusivos** (`@pura_en_el_este`, Maldonado/Solanas y Punta Ballena `CAFÉ · CANTINA`).

### 1.1 Reglas de identidad heredadas (Brand v2)
- **Descartar Brand v1:** Quedan prohibidos los tonos cacao `#1A120E`, crema v1 `#F4E7D4`, cobre `#8C4A32` y los logos Didona generados (`logo-light.*` / `logo-dark.*`).
- **Paleta oficial de app:** Blanco hueso `#F8F8F8`, superficie `#FFFFFF`, crema cálida `#F8E8D8` (uso exclusivo en bloques tipo carta), negro tinta `#080808`, bordó marca `#781808`, hover `#5E1306`, gris secundario `#6B6B6B` (prohibido sobre crema `#F8E8D8` por D-29), gris vidrio `#575757`, borde sutil `#E2DCD8`.
- **Regla D-28 (Amarillo del logo):** El amarillo pastel `#E8E898` vive **únicamente** dentro del logo circular y su favicon/variante; jamás se utiliza como color de fondo, botones o decoración de interfaz.
- **Tipografía:** `Bodoni Moda` para display/títulos (`≥ 24 px`, cursiva `<em>` peso 400 para énfasis) y `Figtree` para UI, controles y lectura (`≥ 16 px`), con pilas de respaldo para latino, cirílico y chino simplificado.
- **Materiales Liquid Glass:** Vidrio claro (`rgba(255,255,255,0.64)`), vidrio fuerte (`rgba(255,255,255,0.76)`), vidrio oscuro (`rgba(18,8,5,0.58)`) y botón bordó translúcido (`rgba(120,24,8,0.86)`), siempre con respaldos sólidos para `@supports not (backdrop-filter)` y `prefers-reduced-transparency: reduce`.
- **Tono y glosario:** Español rioplatense cercano con voseo (*"Vos la imaginás. Nosotros la hacemos."*). Usar siempre **"sin gluten"** (no "libre de gluten"), **"carta"** (no "menú"), **"por encargo"**, y prohibido usar **"masa madre"** (D-24).
- **Activos existentes y permisos:**
  - *Reales autorizados (referencia):* `logo.png` (esquinas negras → recorte circular obligatorio hasta recibir vectorial del dueño, bloqueo B5), `favicon.png`, 7 fotos reales de productos en `pura-restaurant/public/pura-media/real/menus/`.
  - *Respaldo IA (`menus/`, 47 ítems):* Solo referencia visual interna (D-08); no se presentan como fotos reales ni se incrustan en el bundle de E1 (`CAP-12` diferido).
  - *Insumos pendientes de PURA:* Fotografías reales de Martín, Caroina, Diego y autorización escrita de responsables de Emma; logotipo vectorial original; confirmación de pantalla física del local.

---

## 2. Patrones de Feedback Arcade Analizados (Sin Copia de IP)

Para lograr un arcade vertical legible en 90 segundos tanto en celular como en puesto físico, se estudiaron principios de juegos de referencia (corte/captura rápida tipo *Fruit Ninja*, esquiva por carriles y apariciones humorísticas laterales):
1. **Silueta y lectura en < 180 ms:** Cada alimento que cae requiere un contorno nítido (halo claro + trazo definido de `2.5–3 px` en `#080808` o `#4A140B`) para separarse del fondo incluso durante el tramo 3 de mayor velocidad.
2. **Anticipación y telegrafiado:** Antes de entrar un alimento rápido o evento especial (`Delivery D`, `Rescate Diego`, `Milagro de Emma`), un marcador superior de carril o destello lateral anticipa la trayectoria sin tapar los objetos activos.
3. **Ritmo de combo y recompensa:** Hitos `3 / 5 / 10 / 15 / 20` escalan intensidad visual y sonora de forma acotada. En `10` aciertos consecutivos, el multiplicador `×2` cambia el timbre del marcador y despliega micro-partículas cálidas sin flashes estroboscópicos.
4. **Doble codificación (no solo color):** La aptitud educativa en caída nunca depende solo de verde/rojo; combina forma de bandeja/aura, insignia iconográfica y pista textual/visual cuando la dificultad lo habilita, sin regalar la respuesta en niveles avanzados.
5. **Humor en los márgenes:** Los personajes de PURA reaccionan desde zonas periféricas o bandas dedicadas para que la comedia visual jamás ocluya el carril central ni tape una pista de ingredientes.

---

## 3. Comparativa de Tres Direcciones Estéticas

| Criterio | 1. **Premium Cartoon Arcade 2D** *(Recomendada)* | 2. Editorial Gastronomic Illustration | 3. Modern Pixel Art |
|---|---|---|---|
| **Concepto visual** | Ilustración 2D vectorial/raster semirrealista con volúmenes cálidos, contornos limpios, comida apetecible y Liquid Glass de PURA. | Acuarela/tinta fina estilo revista culinaria sobre papel crema `#F8E8D8`, líneas orgánicas y sombras suaves. | Pixel art moderno de alta densidad (32-bit, paleta cálida) con HUD retro estilizado. |
| **Legibilidad a alta velocidad** | **Excelente.** Siluetas cerradas, sombreado cel/suave con alto contraste contra fondo de cocina cálida. | **Media-Baja.** Trazos finos y texturas de papel se empastan al desplazarse a 280–420 px/s en pantallas pequeñas (`360×640`). | **Alta**, pero los detalles de ingredientes (etiquetas o migas) pierden claridad al escalar entre `360px` y `1080px`. |
| **Coste de animación e iteración** | **Óptimo.** Vector/SVG limpio en E1 sustituible 1:1 por sprites/atlas PNG en E2 sin reescribir lógica ni deformar pivotes. | **Alto.** Animar cuadros en acuarela/tinta requiere mucho trabajo manual por frame y resulta frágil al escalar. | **Medio-Alto.** Cada cambio de proporción o pose exige redibujo píxel a píxel; incompatible con Liquid Glass nativo. |
| **Rendimiento y peso (`≤ 10 MB`)** | **Óptimo.** SVGs ligeros en E1 (< 400 KB totales) y atlas WebP/PNG en E2 a 60 fps estables incluso en móviles gama media. | **Medio.** Texturas de papel y pinceles requieren bitmaps grandes y mayor memoria de GPU. | **Alto** (60 fps fáciles), aunque exige nearest-neighbor estricto que choca con fuentes vectoriales `Bodoni Moda` y `Figtree`. |
| **Coherencia con PURA Brand v2** | **Muy alta.** Convive naturalmente con tarjetas Liquid Glass, `Bodoni Moda`, `#781808` y fotografía real en fichas. | **Alta** en reposo, pero poco energética para un arcade rápido de 90 s. | **Baja.** El look retro 16-bit distancia el juego de la pastelería artesanal contemporánea de PURA. |
| **Atractivo familiar y puesto** | **Muy alto.** Expresivo y simpático para todas las edades sin infantilizar la marca. | **Medio.** Más cercano a un recetario adulto que a un arcade compartible en mostrador. | **Nicho.** Atrae a público gamer clásico, menos inmediato para familias en el local. |

### Decisión provisional (Pendiente de aprobación)
Se selecciona **Premium Cartoon Arcade 2D** como dirección provisional para E1.  
- **Justificación:** Maximiza la legibilidad en movimiento vertical a 60 fps, unifica la marca real de PURA (`Brand v2` + `Liquid Glass`) con humor arcade expresivo, permite usar SVGs limpios y livianos en E1 como placeholders intercambiables por sprites/atlas definitivos en E2, y evita infantilizar la pastelería artesanal.
- **Reversibilidad:** Al estar desacoplado por `AssetManifest` e IDs semánticos (`manifest-art.json`), cualquier giro estético en E2 reemplaza archivos de arte sin tocar `game-core` ni `SCREEN_MATRIX.md`.

---

## 4. Moodboard y Lenguaje Visual (PURA Brand v2 × Arcade)

### 4.1 Atmósfera de Escenario
- **Cocina-mostrador cálida de PURA:** Luz matinal lateral de ventana (como en la fotografía real de PURA), maderas claras de roble/pino, cerámica mate hueso `#F8F8F8`, detalles de azulejo artesanal crema `#F8E8D8` y acentos bordó `#781808` en toldos, delantales y utensilios.
- **Separación Figura–Fondo:** El fondo `pura-kitchen-main.svg` mantiene baja frecuencia visual en la banda central de carriles (`y: 148..760`), con contraste de luminancia controlado para que tanto panes tostados como tortas oscuras (brownie) o verdes (palta/vegetales) destaquen al instante.

### 4.2 Tres Vistas Coherentes de Referencia (E1)

1. **Vista Inicio (`screen.home`):**
   - Fondo cálido de cocina PURA con leve desenfoque ambiental.
   - Lockup superior con logo circular `#E8E898` + wordmark `PURA` en `#781808`, selector de idioma en pill Liquid Glass y chip de estado offline.
   - Tarjeta central `pura-glass-strong` con titular en `Bodoni Moda` (`≥ 28 px`, con énfasis en cursiva `<em>`), avatar seleccionado y CTA principal `pura-btn-wine` («Jugar»).
   - Acciones secundarias en `pura-btn-line` («Cómo jugar», «Clasificación», «Ajustes») y acceso discreto a «Colección».
2. **Vista Gameplay (`screen.play`):**
   - **HUD Superior (`0..144`):** Barra de **Aura** (nombre exclusivo del recurso, según P-03) con relleno cálido, ícono `ui.aura.icon` y valor numérico `60/100`; Score tabular + badge `×2` (`ui.combo.x2`) cuando racha ≥ 10; reloj `90s`; indicador de racha y botón táctil `Poder PURA` (`ui.power.pura`) diferenciado del Aura; botón Pausa (`>= 44×44`).
   - **Zona de Carriles (`148..760`):** 3 carriles verticales centrados en `x = 110, 270, 430` con guías tenues y banda lateral para cameos de Martín, Caroina, Diego, Delivery D y Emma.
   - **Avatar (`y = 820`) y Controles (`848..944`):** Avatar neutro en el carril activo, zonas táctiles izquierda/derecha discretas en bordes inferiores y burbuja de diálogo `DynamicDialogueEngine` anclada sin tapar los carriles.
3. **Vista Resultado (`screen.results`):**
   - Tarjeta `pura-glass-strong` sobre fondo atenuado con motivo de cierre («¡Tiempo cumplido!» / «¡Aura agotada!» / «¡Nuevo récord!»).
   - Desglose limpio en números tabulares: Puntuación final, Récord local, Racha máxima, Aciertos/Verificaciones, y una **cápsula de aprendizaje educativo** con ficha destacada en crema `#F8E8D8` (texto en `#080808` / `#781808`, nunca `#6B6B6B`).
   - Botones «Volver a jugar», «Ver fichas», «Compartir» (voluntario, con fallback descarga/copiar) e «Inicio».

---

## 5. Prompts Reproducibles para Producción de Arte Final (E2)

> Nota: Para E1 se entregan 27 SVGs vectoriales limpios y autocontenidos. Cuando PURA provea fotos reales y apruebe la dirección artística, usar los siguientes prompts maestros como base para sprites raster E2.

### 5.1 Prompt Maestro de Pantalla (Mockup 9:16)
```text
Design one high-fidelity vertical 9:16 screen for PURA GAME, an original premium 2D gluten-free restaurant arcade.
Style: Premium Cartoon Arcade 2D, warm artisanal pastry shop atmosphere, crisp outlines, appetizing bakery lighting, Liquid Glass UI panels (#F8F8F8, #FFFFFF, #F8E8D8, #781808, #080808; yellow #E8E898 strictly inside the circular PURA logo only).
Typography: Bodoni Moda for display titles >=24px, Figtree for UI >=16px.
Screen: [screen ID / objective].
Layout: [HUD, safe areas, exact components, interactions and states].
Render all requested copy in natural Uruguayan Spanish only; no gendered address, no English labels except proper names. Use Aura as the resource name. Prioritize readable gameplay at phone size, clear silhouettes, non-color-only cues, and no occlusion of falling items. Keep the 540x960 (9:16) game viewport geometry stable. No invented logo, legibility-breaking decoration, copied game assets or false QR.
```

### 5.2 Prompt Maestro de Personaje (Turnaround & Poses)
```text
Create a consistent original premium cartoon arcade character based on the attached authorized identity photographs and approved PURA style sheet.
Character: [Martín | Caroina | Diego | Emma | Avatar], role: [role], costume/props: [apron/tray/phone/chef coat/golden basket in PURA Brand v2 palette #781808, #F8E8D8, #F8F8F8].
Preserve recognizable facial features and age-appropriate proportions, with readable expression and a stable silhouette. Show front, profile, 3/4 and rear; then [specific poses].
Same scale, palette and proportions in every view. Transparent background for production sprites, constant normalized pivot, clean edges, one action per frame. No unrequested likeness, no gender bias, no unsafe depiction of Emma.
```
