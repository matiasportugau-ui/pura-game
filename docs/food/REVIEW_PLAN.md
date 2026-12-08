# Plan de Revisión Humana y Puertas de Publicación — PURA GAME

**Versión:** 1.0 (E1 → E2)  
**Estado actual:** Todos los registros (`18` entidades, `18` casos) están en `status: "draft"` y `isDemo: true`.

---

## 1. Principio rector

Ningún `FoodCase` ni traducción educativa puede pasar a `status: "reviewed"` o `status: "published"` de forma automática ni simulada. La transición exige aprobación humana registrada con `reviewer` identificable, fecha ISO-8601 en `reviewedAt` y evidencia de respaldo trazable en `sources.json`.

---

## 2. Puertas obligatorias antes de publicar (E2+)

### Puerta R1 · Revisión Bromatológica / Alimentación Sin Gluten
- **Responsable requerido:** Profesional competente en bromatología, tecnología de alimentos o nutrición especializado en alimentación sin gluten en Uruguay.
- **Alcance:**
  - Validar la exactitud factual de `class`, `reasonCode`, `correctAction`, ingredientes y preparación de cada caso.
  - Verificar que no exista lenguaje clínico/médico ni equiparación errónea de gluten con insalubridad general.
  - Revisar casos frontera antes de habilitar dificultades 4–5 (por ejemplo, avena certificada vs. convencional, maltas, almidones modificados, salsas de soja y fiambres).
  - Auditar rótulos reales y fechas de vigencia para cualquier `market_sku` con `gtin` y `manufacturer_label`.

### Puerta R2 · Validación Interna de PURA (Dueño / Cocina)
- **Responsable requerido:** Dirección y responsable de cocina de PURA.
- **Alcance:**
  - Confirmar ingredientes vigentes, proveedores y protocolos de prevención de contacto cruzado para cada `pura_dish`.
  - Cerrar los bloqueos abiertos `B1`–`B9` y `D-18` (en especial `B9 / D-24` sobre levadura vs. masa madre en el pan sarraceno, `B4` fotos reales faltantes, y separación de cocina en Punta Ballena).
  - Autorizar explícitamente qué platos aparecen en el juego y sustituir `food.plato_estrella_pura` / `food.carrot_cake_pura_demo` por fichas reales validadas o mantenerlos como ilustrativos.

### Puerta R3 · Revisión Lingüística en los 9 Idiomas
- **Responsables requeridos:** Revisores competentes en cada uno de los 9 locales (`es-UY`, `en`, `pt-BR`, `fr`, `it`, `de`, `ru`, `zh-Hans`, `uk`).
- **Alcance:**
  - Confirmar naturalidad idiomática y glosario específico de rotulado sin gluten por idioma.
  - Verificar ausencia total de marcas de género hacia quien juega.
  - Confirmar ausencia de términos prohibidos (incluido cualquier equivalente de "masa madre" mientras siga vigente `D-24`).
  - Validar que no haya cambios de sentido respecto de la ficha aprobada en `es-UY`.

### Puerta R4 · Derechos de Activos Visuales y Audio
- **Responsable requerido:** Coordinación de producto y titular de derechos de marca/fotografía.
- **Alcance:**
  - Los sprites SVG actuales en `assets/food/` son recursos propios originales creados para E1 demo (`replaceable: true`).
  - Antes de incorporar fotografías reales de PURA o de productos de mercado en E2+, verificar cesión de derechos, resolución mínima y ausencia de marcas de terceros no autorizadas.

---

## 3. Flujo de estados y criterio de retiro

1. **`draft` → `reviewed`:** Requiere aprobación en Puerta R1 (y Puerta R2 si `kind === "pura_dish"`), registrando `reviewer` y `reviewedAt`.
2. **`reviewed` → `published`:** Requiere además aprobación de Puerta R3 en los 9 idiomas activos, Puerta R4 en el manifest de assets y verificación de que `isDemo` sea `false` para producción pública.
3. **`published` → `retired`:** Se aplica de inmediato si cambia la formulación de un producto comercial, vence una etiqueta, cambia un procedimiento de cocina o se detecta un error factual. Un caso retirado nunca se elimina rompiendo replays históricos; conserva su `id` y pasa a `retired`.
